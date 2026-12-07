from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd
import torch
from torch.utils.data import DataLoader
from tqdm import tqdm

from ml.datasets.skin_dataset import (
    CONCERN_CLASSES,
    FacialSkinDataset,
    build_balanced_sampler,
    build_transforms,
    compute_pos_weights,
    create_subject_splits,
)
from ml.evaluation.metrics import evaluate_multilabel_predictions, fit_temperature_scaling
from ml.models.skin_classifier import (
    BackboneName,
    DermaScanMultiLabelNet,
    MaskedMultiLabelBCEWithLogitsLoss,
)


def collect_logits(
    model: DermaScanMultiLabelNet,
    loader: DataLoader,
    device: torch.device,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    model.eval()
    all_logits: List[np.ndarray] = []
    all_targets: List[np.ndarray] = []
    all_masks: List[np.ndarray] = []
    with torch.inference_mode():
        for x, y, m in loader:
            logits = model(x.to(device))
            all_logits.append(logits.cpu().numpy())
            all_targets.append(y.numpy())
            all_masks.append(m.numpy())
    return (
        np.concatenate(all_logits, axis=0),
        np.concatenate(all_targets, axis=0),
        np.concatenate(all_masks, axis=0),
    )


def train_pipeline(
    manifest_path: str | Path,
    root_dir: str | Path = ".",
    output_path: str | Path = "ml/checkpoints/dermascan_classifier.pt",
    backbone: BackboneName = "efficientnet_b0",
    epochs: int = 20,
    freeze_epochs: int = 3,
    batch_size: int = 16,
    lr: float = 3e-4,
    image_size: int = 224,
    pretrained: bool = True,
    use_weighted_sampler: bool = False,
    seed: int = 42,
) -> Dict[str, object]:
    torch.manual_seed(seed)
    np.random.seed(seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    if device.type == "cpu" and os.cpu_count():
        torch.set_num_threads(os.cpu_count())

    df = pd.read_csv(manifest_path)
    splits = create_subject_splits(df, subject_col="subject_id", random_state=seed)

    train_ds = FacialSkinDataset(splits.train, root_dir=root_dir, transform=build_transforms(image_size, is_train=True))
    val_ds = FacialSkinDataset(splits.val, root_dir=root_dir, transform=build_transforms(image_size, is_train=False))
    test_ds = FacialSkinDataset(splits.test, root_dir=root_dir, transform=build_transforms(image_size, is_train=False))

    sampler = build_balanced_sampler(splits.train) if use_weighted_sampler else None
    train_loader = DataLoader(
        train_ds,
        batch_size=batch_size,
        shuffle=(sampler is None),
        sampler=sampler,
        num_workers=0,
    )
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=batch_size, shuffle=False, num_workers=0)

    pos_weights = compute_pos_weights(splits.train)
    criterion = MaskedMultiLabelBCEWithLogitsLoss(pos_weight=pos_weights)

    model = DermaScanMultiLabelNet(backbone=backbone, num_classes=len(CONCERN_CLASSES), pretrained=pretrained).to(device)
    if freeze_epochs > 0:
        model.freeze_backbone(True)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, epochs))

    best_val_loss = float("inf")
    best_state: Dict[str, torch.Tensor] | None = None
    patience = 6
    no_improve = 0

    for epoch in range(1, epochs + 1):
        if epoch == freeze_epochs + 1:
            model.freeze_backbone(False)

        model.train()
        running_loss = 0.0
        for x, y, m in tqdm(train_loader, desc=f"Epoch {epoch}/{epochs}", leave=False):
            x, y, m = x.to(device), y.to(device), m.to(device)
            optimizer.zero_grad(set_to_none=True)
            logits = model(x)
            loss = criterion(logits, y, m)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            running_loss += float(loss.item()) * len(x)

        scheduler.step()

        # Validation evaluation
        val_logits, val_targets, val_masks = collect_logits(model, val_loader, device)
        val_loss = float(
            criterion(
                torch.from_numpy(val_logits),
                torch.from_numpy(val_targets),
                torch.from_numpy(val_masks),
            ).item()
        )
        print(
            f"Epoch {epoch:02d} | train_loss={running_loss / max(1, len(train_ds)):.4f} | val_loss={val_loss:.4f}"
        )

        if val_loss < best_val_loss:
            best_val_loss = val_loss
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            no_improve = 0
        else:
            no_improve += 1
            if no_improve >= patience:
                print(f"Early stopping at epoch {epoch}.")
                break

    if best_state is not None:
        model.load_state_dict(best_state)

    # Calibrate temperature on validation split, then evaluate once on held-out test split
    val_logits, val_targets, val_masks = collect_logits(model, val_loader, device)
    calibrated_temp = fit_temperature_scaling(val_logits, val_targets, val_masks)
    model.temperature.fill_(calibrated_temp)

    test_logits, test_targets, test_masks = collect_logits(model, test_loader, device)
    test_metrics = evaluate_multilabel_predictions(
        test_logits,
        test_targets,
        test_masks,
        CONCERN_CLASSES,
        threshold=0.5,
        temperature=calibrated_temp,
    )

    out_file = Path(output_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    model_version = f"dermascan-{backbone}-{datetime.now(timezone.utc).strftime('%Y%m%d')}"

    checkpoint = {
        "trained": True,
        "model_version": model_version,
        "backbone": backbone,
        "image_size": image_size,
        "class_names": list(CONCERN_CLASSES),
        "temperature": calibrated_temp,
        "state_dict": model.state_dict(),
        "evaluation_metrics": test_metrics,
        "dataset_summary": {
            "manifest": str(manifest_path),
            "train_rows": len(splits.train),
            "val_rows": len(splits.val),
            "test_rows": len(splits.test),
            "unique_subjects": int(df["subject_id"].nunique()),
        },
        "trained_at": datetime.now(timezone.utc).isoformat(),
    }
    torch.save(checkpoint, out_file)

    metrics_file = out_file.with_suffix(".metrics.json")
    metrics_file.write_text(json.dumps(test_metrics, indent=2), encoding="utf-8")
    print(f"Saved trained checkpoint to {out_file} and test metrics to {metrics_file}.")
    return test_metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="Train DermaScan AI facial concern classifier.")
    parser.add_argument("--manifest", required=True, help="Path to CSV manifest with subject_id & concern columns.")
    parser.add_argument("--root-dir", default=".", help="Base directory for relative image_path entries.")
    parser.add_argument("--output", default="ml/checkpoints/dermascan_classifier.pt")
    parser.add_argument("--backbone", default="efficientnet_b0", choices=["efficientnet_b0", "mobilenet_v3_large"])
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--freeze-epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--image-size", type=int, default=224)
    parser.add_argument("--no-pretrained", action="store_true")
    parser.add_argument("--weighted-sampler", action="store_true")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train_pipeline(
        manifest_path=args.manifest,
        root_dir=args.root_dir,
        output_path=args.output,
        backbone=args.backbone,
        epochs=args.epochs,
        freeze_epochs=args.freeze_epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        image_size=args.image_size,
        pretrained=not args.no_pretrained,
        use_weighted_sampler=args.weighted_sampler,
        seed=args.seed,
    )


if __name__ == "__main__":
    main()
