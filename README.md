# DermaScan AI

**Understand Your Skin. Discover Your Routine.**

DermaScan AI is a full-stack facial skin cosmetic assessment and personalized skincare recommendation platform built with React, Vite, TypeScript, Tailwind CSS, FastAPI, SQLAlchemy (PostgreSQL/SQLite), OpenCV/MediaPipe, and PyTorch.

> **Important Scope & Integrity Policy**
> - DermaScan AI evaluates **visible cosmetic patterns only**: `acne`, `pigmentation`, `pores`, `redness`, `texture`, `dryness`, and `darkCircles`.
> - Outputs are visual pattern assessments, **not** medical diagnoses, clinical hydration/sebum measurements, or disease probabilities.
> - **No simulated AI**: if no trained PyTorch checkpoint is present at `MODEL_CHECKPOINT_PATH`, `/api/model/status` explicitly returns `status: "not_configured"` and `/api/analysis/scan` returns HTTP `503 MODEL_NOT_CONFIGURED` rather than fabricating predictions.
> - **Privacy by default**: uploaded photographs are processed in memory and discarded immediately unless a user explicitly opts into image retention. Users can delete scans or their entire account at any time.

---

## Repository Structure

```text
DermaScan Ai/
├── frontend/              # React 19 + Vite + TypeScript + Tailwind v4 + Motion + Recharts
│   ├── src/pages/         # Landing, Auth, Dashboard, Scan, Report, Products, Recommendations,
│   │                      # Routine, Progress, History, Compare, Ingredients, Profile, Admin
│   ├── Dockerfile         # Multi-stage Node 22 build + Nginx SPA & /api proxy
│   └── nginx.conf
├── backend/               # FastAPI + Pydantic + SQLAlchemy + Argon2/PyJWT + SlowAPI
│   ├── app/api/           # Modular routers: auth, analysis, products, recommendations,
│   │                      # routines, progress, assistant, admin
│   ├── app/data/          # Curated verified products & active ingredient reference JSON
│   ├── app/services/      # Vision integration, rule-based recommender, routine builder
│   ├── scripts/           # Admin CLI bootstrapper (create_admin.py)
│   ├── tests/             # End-to-end pytest suite
│   └── Dockerfile
├── ml/                    # PyTorch computer vision pipeline
│   ├── preprocessing/     # Image quality gate & 6-region landmark extraction
│   ├── datasets/          # Subject-level GroupShuffleSplit loader & imbalance weighting
│   ├── models/            # EfficientNet-B0 / MobileNetV3 classifier & optional YOLO spot detector
│   ├── training/          # Transfer learning training & checkpoint export
│   ├── evaluation/        # Precision, Recall, F1, ROC-AUC, PR-AUC, Confusion Matrix, ECE calibration
│   └── README.md          # Dataset guidance, license policy & training guide
├── docs/                  # ARCHITECTURE.md, API.md, DEPLOYMENT.md
└── docker-compose.yml     # Local PostgreSQL + FastAPI + Nginx full stack
```

---

## Quick Start (Local Development)

### 1. Backend & ML Environment

```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
source .venv/bin/activate

pip install -r backend/requirements.txt
# Optional for PyTorch training/inference:
pip install -r ml/requirements.txt
```

Note: `mediapipe` and `ultralytics` in `ml/requirements.txt` may depend on Python version/wheel availability (`image_quality.py` automatically falls back to OpenCV Haar cascades + eye/skin geometry when `mediapipe` is absent).

Configure environment and run FastAPI:

```bash
cd backend
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Create an administrator account:

```bash
python scripts/create_admin.py --email admin@dermascan.example --password "StrongAdminPassword123!"
```

### 2. Frontend Development Server

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173`. Vite proxies `/api` to `http://127.0.0.1:8000` by default (configurable via `frontend/.env`).

---

## Machine Learning Training & Included Checkpoint

See [`ml/README.md`](ml/README.md) for dataset requirements, **CC BY 4.0** attribution (`Skin-Problem-Detection-Multiple-Clean` v2, `4,717` images / `3,739` deduplicated subjects), held-out test metrics (`Macro ROC-AUC = 0.9537`, `Macro F1 = 0.6409`, `Mean ECE = 0.0476`), and training commands:

```bash
python -m ml.datasets.prepare_dataset --zip-path ml/datasets/skin_dataset.zip
python -m ml.training.train \
  --manifest ml/datasets/manifest.csv \
  --root-dir ml/datasets \
  --backbone mobilenet_v3_large \
  --epochs 5 \
  --output ml/checkpoints/dermascan_classifier.pt
```

The trained `MobileNetV3-Large` checkpoint (`ml/checkpoints/dermascan_classifier.pt`) is loaded automatically via `MODEL_CHECKPOINT_PATH`. Also includes **verified Indian formulations** (`Minimalist`, `Re'equil`, `The Derma Co`, `Plum Goodness`, `Dot & Key`) and allergen-filtered **gentle home-remedy alternatives** surfaced alongside post-scan reports. Verify live status at `GET /api/model/status`.

---

## Verification & Testing

### Backend Automated Tests (`pytest`)

```bash
cd backend
pytest -v
```

Covers health & honest `not_configured` model status, auth/profile/reset/logout, CV quality validation & scan gates, subject-level ML zero-leakage & checkpoint roundtrip calibration, verified products & allergen/routine conflict logic, progress/comparison/assistant guardrails, and admin RBAC + privacy isolation.

### Frontend Typecheck & Production Build

```bash
cd frontend
npm run build
```

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Deployment Guide (Docker, Vercel, Render/Railway, PostgreSQL)](docs/DEPLOYMENT.md)
- [ML Training & Dataset Guide](ml/README.md)
