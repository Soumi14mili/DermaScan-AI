# DermaScan AI — Machine Learning Pipeline

This directory contains the computer vision and PyTorch training, calibration, evaluation, and inference pipeline for **DermaScan AI**.

> **Important Scope & Honesty Policy**:
> - DermaScan AI evaluates **visible cosmetic patterns only**:
>   `acne`, `pigmentation`, `pores`, `redness`, `texture`, `dryness`, `darkCircles`.
> - Outputs are **visual pattern confidence scores**, NOT medical diagnoses or disease probabilities.
> - A normal RGB photograph cannot reliably determine biological skin hydration, oil production, or dermatological pathology.
> - If no trained checkpoint is placed at `ml/checkpoints/dermascan_classifier.pt`, the backend reports `status: "not_configured"` (`503 MODEL_NOT_CONFIGURED`) rather than inventing scores.

---

## 1. Public Datasets Investigated & License Guidance

Before training, verify both **exact target labels** and **license permissions**:

1. **ACNE04 / ACNE04-v2** (`xpwu95/LDL`, `AIpourlapeau/acne04v2`, `Layered-Labs/ACNE04` on Hugging Face)
   - ~1,457 facial images (~1,204 refined in v2) with Hayashi acne severity grades and lesion bounding boxes (useful for `acne` classification and optional YOLO spot detection).
   - **Coverage note**: Covers acne grading/counting ONLY — does NOT include `pores`, `redness`, `pigmentation`, `texture`, `dryness`, or `darkCircles`.
   - **License note**: Original academic distribution is for non-commercial research unless explicitly cleared; always verify terms before commercial deployment.

2. **Kaggle Facial Skin Cosmetic Datasets** (e.g., *Facial Skin: Acne, Pigmentation, Pores, Wrinkles* under Apache 2.0 or custom Kaggle data cards)
   - Verify every class folder/annotation manually before training; remove duplicate scraped images and ensure subject IDs are assigned so the same individual never spans train and test splits.

3. **Do NOT Substitute Clinical Skin-Lesion Datasets**
   - Datasets such as **ISIC / HAM10000 / PAD-UFES-20 / Fitzpatrick17k** capture dermoscopic or clinical lesions (melanoma, basal cell carcinoma, inflammatory dermatoses), **not** front-facing cosmetic skincare concerns (`pores`, `darkCircles`, `dryness`, etc.). Never treat them as interchangeable.

---

## 2. Manifest Format & Dataset Preparation (`prepare_dataset.py`)

Use [`ml/datasets/prepare_dataset.py`](datasets/prepare_dataset.py) to ingest an exported Roboflow Universe CC BY 4.0 dataset (`Skin-Problem-Detection-Multiple-Source`), a Kaggle MIT dataset (`skin-dataset-combined`), or any COCO / YOLO / class-folder export into a deduplicated `manifest.csv` (near-duplicates grouped into shared `subject_id` clusters via stem + 64-bit `dHash`):

```bash
# Option A — From a downloaded ZIP archive (COCO, YOLOv8, or class folders)
python -m ml.datasets.prepare_dataset --zip-path ml/datasets/skin_dataset.zip

# Option B — Via Roboflow API (reads ROBOFLOW_API_KEY from environment or ~/.env)
python -m ml.datasets.prepare_dataset --download-roboflow
```

Or prepare a CSV file manually linking images to `subject_id` and binary (`0`/`1`) cosmetic concern labels. Use `-1` (or empty) for unlabelled concerns in partially-labelled datasets (the masked `BCEWithLogitsLoss` ignores `-1` safely):

```csv
image_path,subject_id,acne,pigmentation,pores,redness,texture,dryness,darkCircles
images/subj001_a.jpg,subj001,1,0,1,0,1,0,0
images/subj001_b.jpg,subj001,1,0,1,0,1,0,0
images/subj002_a.jpg,subj002,0,1,0,1,-1,-1,1
```

---

## 3. Architecture & Leakage Prevention

- **Stage 1 (`ml/preprocessing/image_quality.py`)**: EXIF normalization, magic-byte validation, resolution, Laplacian sharpness, exposure, contrast, lighting symmetry, and face detection (`MediaPipe FaceMesh` when available, OpenCV Haar + eye/skin check fallback).
- **Stage 2 (`ml/preprocessing/face_regions.py`)**: Extracts normalized bounding boxes & RGB crops for 6 facial regions (`forehead`, `underEyes`, `nose`, `leftCheek`, `rightCheek`, `chin`).
- **Stage 3 (`ml/models/skin_classifier.py`)**: `EfficientNet-B0` or `MobileNetV3-Large` transfer-learning backbone with a 7-class multi-label classification head and post-hoc **Temperature Scaling** calibration.
- **Optional Stage 3b (`ml/models/spot_detector.py`)**: Optional Ultralytics YOLO spot-detection wrapper when `YOLO_CHECKPOINT_PATH` is configured.
- **Leakage Guard**: `create_subject_splits()` uses `GroupShuffleSplit` strictly on `subject_id` and asserts disjoint subjects across `train`, `val`, and `test`.

---

## 4. Training & Evaluation Commands

Install ML dependencies (from repo root):

```bash
pip install -r ml/requirements.txt
```

Train with transfer learning, class-imbalance `pos_weight`, validation calibration, and held-out test evaluation:

```bash
python -m ml.training.train \
  --manifest ml/datasets/manifest.csv \
  --root-dir ml/datasets \
  --backbone efficientnet_b0 \
  --epochs 25 \
  --freeze-epochs 3 \
  --batch-size 16 \
  --output ml/checkpoints/dermascan_classifier.pt
```

Evaluate a checkpoint on the held-out test split (Precision, Recall, F1, ROC-AUC, PR-AUC, Confusion Matrix, Brier score, and Expected Calibration Error `ECE`):

```bash
python -m ml.evaluation.evaluate \
  --checkpoint ml/checkpoints/dermascan_classifier.pt \
  --manifest ml/datasets/manifest.csv \
  --root-dir ml/datasets
```

---

## 5. Loading Checkpoint in Backend

Set `MODEL_CHECKPOINT_PATH=../ml/checkpoints/dermascan_classifier.pt` in `backend/.env` and restart FastAPI. Verify live status at `GET /api/model/status`.

---

## 6. Current Trained Model & Attribution (CC BY 4.0)

- **Dataset Attribution**: `Skin-Problem-Detection-Multiple-Clean` (v2, COCO export) by Parin Kittipongdaja on Roboflow Universe (`https://universe.roboflow.com/parin-kittipongdaja-vwmn3/skin-problem-detection-multiple-clean`), licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
- **Dataset Split**: `4,717` images grouped into `3,739` deduplicated `subject_id` clusters (`seed=43` zero-leakage split: `2,907` train, `637` val, `1,173` test).
- **Trained Checkpoint**: `ml/checkpoints/dermascan_classifier.pt` (`MobileNetV3-Large`, `224x224`, 2 frozen warmup + 3 fine-tuning epochs).
- **Held-Out Test Metrics (`n=1,173`, `threshold=0.5`, `temperature=1.0`, see `ml/checkpoints/dermascan_classifier.metrics.json`)**:
  - Macro ROC-AUC: `0.9537` | Macro F1: `0.6409` | Mean ECE: `0.0476`
  - Per-class ROC-AUC / F1 (support): `acne` `0.9605` / `0.9416` (`871` pos), `redness` `0.9987` / `0.8800` (`11` pos), `dryness` `0.9458` / `0.6403` (`118` pos), `texture` `0.9689` / `0.6165` (`51` pos), `pores` `0.9589` / `0.6012` (`61` pos), `darkCircles` `0.9772` / `0.5610` (`56` pos), `pigmentation` `0.8659` / `0.2456` (`26` pos — lower support, interpret conservatively).
