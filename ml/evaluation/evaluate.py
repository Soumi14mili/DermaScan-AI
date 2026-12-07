from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd
import torch
from torch.utils.data import DataLoader

from ml.datasets.skin_dataset import CONCERN_CLASSES, FacialSkinDataset, build_transforms, create_subject_splits
from ml.evaluation.metrics import evaluate_multilabel_predictions
from ml.models.skin_classifier import DermaScanMultiLabelNet
from ml.training.train import collect_logits


def evaluate_checkpoint(
    checkpoint_path: str | Path,
    manifest_path: str | Path,
    root_dir: str | Path = ".",
    batch_size: int = 16,
    threshold: float = 0.5,
    seed: int = 42,
) -> dict:
    ckpt = torch.load(checkpoint_path, map_location="cpu", weights_only=False)
    if not ckpt.get("trained"):
        raise RuntimeError("Checkpoint is not marked as trained.")

    backbone = ckpt["backbone"]
    image_size = int(ckpt.get("image_size", 224))
    class_names = ckpt.get("class_names", list(CONCERN_CLASSES))
    temperature = float(ckpt.get("temperature", 1.0))

    df = pd.read_csv(manifest_path)
    splits = create_subject_splits(df, subject_col="subject_id", random_state=seed)
    test_ds = FacialSkinDataset(
        splits.test,
        root_dir=root_dir,
        class_names=class_names,
        transform=build_transforms(image_size, is_train=False),
    )
    test_loader = DataLoader(test_ds, batch_size=batch_size, shuffle=False, num_workers=0)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = DermaScanMultiLabelNet(backbone=backbone, num_classes=len(class_names), pretrained=False).to(device)
    model.load_state_dict(ckpt["state_dict"])

    logits, targets, masks = collect_logits(model, test_loader, device)
    return evaluate_multilabel_predictions(
        logits,
        targets,
        masks,
        class_names=class_names,
        threshold=threshold,
        temperature=temperature,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate a trained DermaScan AI checkpoint on the test split.")
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--root-dir", default=".")
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    metrics = evaluate_checkpoint(
        checkpoint_path=args.checkpoint,
        manifest_path=args.manifest,
        root_dir=args.root_dir,
        batch_size=args.batch_size,
        threshold=args.threshold,
        seed=args.seed,
    )
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
