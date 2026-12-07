from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import torch
from PIL import Image

from ml.datasets.prepare_dataset import normalize_class_label, prepare_manifest
from ml.datasets.skin_dataset import (
    CONCERN_CLASSES,
    FacialSkinDataset,
    build_transforms,
    compute_pos_weights,
    create_subject_splits,
)
from ml.evaluation.metrics import evaluate_multilabel_predictions, fit_temperature_scaling
from ml.inference.predictor import SkinAnalysisPredictor
from ml.models.skin_classifier import DermaScanMultiLabelNet, MaskedMultiLabelBCEWithLogitsLoss
from ml.preprocessing.image_quality import detect_face_and_regions


def test_subject_split_has_zero_leakage():
    rows = []
    for subj in range(12):
        for shot in range(3):
            rows.append(
                {
                    "image_path": f"s{subj}_{shot}.jpg",
                    "subject_id": f"subj_{subj}",
                    "acne": subj % 2,
                    "pigmentation": (subj + 1) % 2,
                    "pores": 1 if subj % 3 == 0 else 0,
                    "redness": 0,
                    "texture": -1,
                    "dryness": 1 if subj % 4 == 0 else 0,
                    "darkCircles": 0,
                }
            )
    df = pd.DataFrame(rows)
    splits = create_subject_splits(df, val_size=0.2, test_size=0.2, random_state=42)
    tr = set(splits.train["subject_id"])
    va = set(splits.val["subject_id"])
    te = set(splits.test["subject_id"])
    assert tr.isdisjoint(va)
    assert tr.isdisjoint(te)
    assert va.isdisjoint(te)
    assert len(splits.train) + len(splits.val) + len(splits.test) == len(df)

    weights = compute_pos_weights(splits.train)
    assert weights.shape == (len(CONCERN_CLASSES),)


def test_model_forward_metrics_calibration_and_checkpoint_roundtrip(tmp_path: Path):
    # Create tiny synthetic images on disk ONLY inside pytest tmp_path to exercise dataset + predictor
    img_paths = []
    for i in range(6):
        p = tmp_path / f"img_{i}.png"
        arr = np.full((128, 128, 3), 100 + i * 15, dtype=np.uint8)
        Image.fromarray(arr).save(p)
        img_paths.append(p)

    df = pd.DataFrame(
        [
            {
                "image_path": str(img_paths[i]),
                "subject_id": f"s_{i}",
                "acne": i % 2,
                "pigmentation": (i + 1) % 2,
                "pores": 1 if i < 3 else 0,
                "redness": 0,
                "texture": 1 if i >= 2 else 0,
                "dryness": -1,
                "darkCircles": 0,
            }
            for i in range(6)
        ]
    )
    ds = FacialSkinDataset(df, transform=build_transforms(224, is_train=False))
    x, y, m = ds[0]
    assert x.shape == (3, 224, 224)
    assert y.shape == (7,)
    assert m[5].item() == 0.0  # dryness masked as -1

    model = DermaScanMultiLabelNet(backbone="mobilenet_v3_large", pretrained=False)
    criterion = MaskedMultiLabelBCEWithLogitsLoss()
    logits = model(x.unsqueeze(0))
    assert logits.shape == (1, 7)
    loss = criterion(logits, y.unsqueeze(0), m.unsqueeze(0))
    assert float(loss.item()) > 0.0

    # Evaluation metrics & temperature scaling
    np_logits = np.array([[1.5, -1.2, 0.7, -0.5, 1.1, 0.0, -2.0], [-1.0, 1.4, -0.8, -1.2, -0.4, 0.0, -1.5], [0.9, -0.4, 1.2, 0.6, 0.8, 0.0, 0.9], [-1.2, 1.1, -1.1, -0.9, -0.7, 0.0, -1.3]], dtype=np.float32)
    np_targets = np.array([[1, 0, 1, 0, 1, 0, 0], [0, 1, 0, 0, 0, 0, 0], [1, 0, 1, 1, 1, 0, 1], [0, 1, 0, 0, 0, 0, 0]], dtype=np.float32)
    np_mask = np.array([[1, 1, 1, 1, 1, 0, 1]] * 4, dtype=np.float32)
    temp = fit_temperature_scaling(np_logits, np_targets, np_mask)
    assert 0.1 <= temp <= 10.0
    metrics = evaluate_multilabel_predictions(np_logits, np_targets, np_mask, CONCERN_CLASSES, temperature=temp)
    assert metrics["per_class"]["dryness"]["status"] == "no_labeled_samples"
    assert "roc_auc" in metrics["per_class"]["acne"]
    assert "ece" in metrics["per_class"]["acne"]

    # Untrained checkpoint is rejected by predictor
    untrained_ckpt = tmp_path / "untrained.pt"
    torch.save({"trained": False, "backbone": "mobilenet_v3_large", "state_dict": model.state_dict()}, untrained_ckpt)
    pred_untrained = SkinAnalysisPredictor(untrained_ckpt)
    assert pred_untrained.is_ready is False
    assert pred_untrained.metadata()["status"] == "untrained_checkpoint"

    # Trained checkpoint loads and predicts cleanly on hero portrait
    trained_ckpt = tmp_path / "trained_test.pt"
    torch.save(
        {
            "trained": True,
            "model_version": "test-mobilenetv3",
            "backbone": "mobilenet_v3_large",
            "image_size": 224,
            "class_names": list(CONCERN_CLASSES),
            "temperature": temp,
            "state_dict": model.state_dict(),
            "evaluation_metrics": metrics,
        },
        trained_ckpt,
    )
    pred_ready = SkinAnalysisPredictor(trained_ckpt)
    assert pred_ready.is_ready is True

    hero_path = Path(__file__).resolve().parents[2] / "frontend" / "src" / "assets" / "hero-face.png"
    hero_rgb = np.asarray(Image.open(hero_path).convert("RGB"))
    face_res = detect_face_and_regions(hero_rgb)
    out = pred_ready.predict(hero_rgb, face_res)
    assert set(out["concerns"].keys()) == set(CONCERN_CLASSES)
    assert len(out["regions"]) == 6
    assert 0 <= out["overall"] <= 100


def test_prepare_manifest_coco_and_duplicate_grouping(tmp_path: Path):
    import json

    assert normalize_class_label("Englarged Pores") == "pores"
    assert normalize_class_label("skinredness") == "redness"
    assert normalize_class_label("Dark Circle") == "darkCircles"
    assert normalize_class_label("Dry Skin") == "dryness"

    ds_dir = tmp_path / "coco_ds" / "train"
    ds_dir.mkdir(parents=True)
    img1 = ds_dir / "faceA_jpg.rf.aaa111.jpg"
    img2 = ds_dir / "faceA_jpg.rf.bbb222.jpg"
    img3 = ds_dir / "faceB.jpg"
    Image.new("RGB", (64, 64), (210, 170, 150)).save(img1)
    Image.new("RGB", (64, 64), (210, 170, 150)).save(img2)
    Image.new("RGB", (64, 64), (40, 90, 160)).save(img3)

    coco = {
        "categories": [
            {"id": 1, "name": "Acne"},
            {"id": 2, "name": "Englarged Pores"},
            {"id": 3, "name": "dark spots"},
            {"id": 4, "name": "skinredness"},
        ],
        "images": [
            {"id": 1, "file_name": img1.name},
            {"id": 2, "file_name": img2.name},
            {"id": 3, "file_name": img3.name},
        ],
        "annotations": [
            {"id": 10, "image_id": 1, "category_id": 1},
            {"id": 11, "image_id": 2, "category_id": 2},
            {"id": 12, "image_id": 3, "category_id": 3},
        ],
    }
    (ds_dir / "_annotations.coco.json").write_text(json.dumps(coco), encoding="utf-8")

    manifest = tmp_path / "manifest.csv"
    summary = prepare_manifest(tmp_path / "coco_ds", root_dir=tmp_path, output_manifest=manifest)
    assert summary["layout"] == "coco"
    assert summary["total_images"] == 3
    assert summary["unique_subjects"] <= 2  # faceA copies clustered cleanly
    df = pd.read_csv(manifest)
    assert df.loc[0, "subject_id"] == df.loc[1, "subject_id"]
    assert int(df.loc[0, "dryness"]) == -1  # uncovered concern stays masked
