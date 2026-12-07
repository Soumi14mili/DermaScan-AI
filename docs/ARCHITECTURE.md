# DermaScan AI — System Architecture

## Overview

DermaScan AI separates user presentation, REST orchestration + deterministic skincare rules, and PyTorch computer vision inference into three cleanly decoupled tiers inside a single monorepo:

```text
frontend/ (React 19 + Vite + TypeScript + Tailwind v4 + Recharts)
    |
    | HTTPS JSON / Multipart (JWT Bearer)
    v
backend/ (FastAPI + Pydantic v2 + SQLAlchemy 2.x + SlowAPI + Argon2/PyJWT)
    |-- Deterministic Rules: Allergen / Sensitivity / Budget Filtering,
    |   Verified Catalogue Matching, AM/PM Compatibility Separation
    |-- Privacy Controls: Temporary CV memory processing by default;
    |   explicit opt-in thumbnail retention & one-click scan/account deletion
    |
    v
ml/ (PyTorch + Torchvision + OpenCV + MediaPipe [optional] + scikit-learn)
    |-- Stage 1: Image validation, EXIF normalization, blur/exposure/symmetry, face detection
    |-- Stage 2: 6-region landmark box extraction (forehead, underEyes, nose, cheeks, chin)
    |-- Stage 3: EfficientNet-B0 / MobileNetV3 multi-label cosmetic classifier + Temperature Scaling
    |-- Stage 3b: Optional Ultralytics YOLO spot localization
```

---

## Key Engineering & Integrity Boundaries

1. **No Simulated AI Results**
   - `ml/inference/predictor.py` verifies whether `MODEL_CHECKPOINT_PATH` exists and contains valid trained weights (`trained=True`).
   - When unconfigured, `GET /api/model/status` returns `status: "not_configured"` (`configured: false`, `trained: false`) and `POST /api/analysis/scan` returns HTTP `503` (`MODEL_NOT_CONFIGURED`) while still allowing `/api/analysis/validate-quality` to run genuine Stage 1 CV checks.

2. **Cosmetic Scope Only**
   - Assesses 7 visible cosmetic appearance categories (`acne`, `pigmentation`, `pores`, `redness`, `texture`, `dryness`, `darkCircles`).
   - Reports include explicit non-diagnostic disclaimers. A normal RGB photograph never claims to measure clinical hydration, sebum rate, or dermatological pathology.

3. **Privacy-by-Default Image Handling**
   - Uploaded or webcam captures are processed in memory.
   - Unless `retain_image=true` is explicitly opted in alongside `processing_consent=true`, raw images and resized thumbnails are discarded immediately (`thumbnail_data_url=None`, `image_retained=false`).
   - Users can delete individual scans (`DELETE /api/analysis/{scan_id}`) or permanently erase their entire account and scan history (`DELETE /api/auth/me`).
   - Administrator endpoints (`GET /api/admin/dashboard`, `GET /api/admin/users`) expose only aggregate platform statistics and non-sensitive account metadata (`role`, `status`, `skinType`, `scanCount`).

4. **Verified Product & Allergen Safety Engine**
   - Seeded catalogue (`backend/app/data/verified_products.json`) contains curated real skincare products with brand source URLs.
   - `backend/app/services/recommendation_service.py` enforces hard allergen exclusions (including alias mapping such as `parfum` -> fragrance, `bha` -> salicylic acid), high-sensitivity exclusion for harsh acids/retinoids, and budget constraints.
   - If strict safety + budget filtering leaves zero verified products, the API returns structured `ingredientFallbacks` instead of inventing products.
   - `backend/app/services/routine_service.py` separates mutually irritating actives (e.g., benzoyl peroxide vs. retinoids, AHA/BHA vs. L-ascorbic acid or retinoids) into alternating evenings or AM/PM slots.

---

## Database Schema (`backend/app/models/entities.py`)

- `users`: Authentication credentials (Argon2id password hash), role (`user` / `admin`), account status (`active` / `suspended`).
- `skin_profiles`: Self-reported preferences (`selected_skin_type`, `sensitivity`, `allergies`, `budget`, `skincare_goals`, `fragrance_free`, `vegan`, `climate`).
- `skin_analyses`: Cosmetic analysis results, 6-region breakdowns, quality checks, optional YOLO detections, `model_version`, and optional opt-in `thumbnail_data_url`.
- `products`: Verified skincare products with `ingredients`, `incompatibilities`, `target_concerns`, `suitable_skin_types`, `price`, `source_url`, `verified`, `active`.
- `recommendations`: Generated recommendation snapshots per user/scan.
- `routines` & `routine_logs`: Generated AM/PM/weekly regimens, separated-conflict warnings, and daily adherence logs.
- `token_blocklist` & `password_reset_tokens`: Revoked JWT identifiers (`jti`) on logout and hashed single-use password-reset tokens.
