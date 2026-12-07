# DermaScan AI — REST API Reference

Base prefix: `/api` (CORS configurable via `CORS_ORIGINS`; rate limiting enforced by SlowAPI).

Interactive Swagger/OpenAPI docs are available automatically when running FastAPI at `/docs` and `/redoc`.

---

## System & Model Status

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns service status, active SQL dialect, and live ML model metadata. |
| `GET` | `/api/model/status` | Public | Returns `configured`, `trained`, `status` (`"ready"` or `"not_configured"`), `model_version`, `backbone`, `supported_concerns`, and checkpoint `evaluation_metrics`. |

---

## Authentication & Profile (`/api/auth`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register account + initial `SkinProfile`; returns JWT `access_token` + user profile (`201`). |
| `POST` | `/api/auth/login` | Public | Verify email + Argon2id password; returns JWT `access_token`. Blocked if `status != "active"`. |
| `POST` | `/api/auth/logout` | Bearer | Revokes active token `jti` in `token_blocklist`. |
| `GET` | `/api/auth/me` | Bearer | Returns authenticated user account + skin preferences. |
| `PUT` | `/api/auth/profile` | Bearer | Updates name, skin type, sensitivity, allergies, budget, goals, fragrance-free/vegan flags, climate. |
| `POST` | `/api/auth/forgot-password` | Public | Creates hashed reset token (15-min TTL). Note: returns demo token notice only when `ENVIRONMENT == "development"`. |
| `POST` | `/api/auth/reset-password` | Public | Consumes valid reset token and updates password hash. |
| `DELETE` | `/api/auth/me` | Bearer | Permanently deletes user account, profile, scans, routines, and recommendations (`CASCADE`). |

---

## Quality Validation & Facial Skin Analysis (`/api/analysis`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/analysis/validate-quality` | Public | Validates multipart image upload: magic bytes, size limit, resolution, Laplacian blur, exposure, symmetry, and face detection (`MediaPipe` / OpenCV fallback). |
| `POST` | `/api/analysis/scan` | Bearer | Runs quality gate + 6-region landmark extraction + trained PyTorch inference (`source`, `processing_consent`, `retain_image`). Returns HTTP `422` if quality fails or HTTP `503` (`MODEL_NOT_CONFIGURED`) if no trained checkpoint is loaded. |
| `GET` | `/api/analysis/history` | Bearer | Returns authenticated user's scan history ordered newest-first. |
| `GET` | `/api/analysis/{scan_id}` | Bearer | Returns single scan report owned by authenticated user. |
| `DELETE` | `/api/analysis/{scan_id}` | Bearer | Permanently deletes a scan record and any opted-in thumbnail. |

---

## Products, Ingredients, Recommendations & Routines

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | Public | Lists active verified products with optional `category`, `origin` (`india` or `global`), `search`, `fragrance_free`, and `vegan` filters. |
| `GET` | `/api/products/{product_id}` | Public | Product details + matched ingredient profiles. |
| `POST` | `/api/products/compare` | Optional | Side-by-side comparison (`productIds`: 1–4 items) with allergen/goal personalization when signed in. |
| `GET` | `/api/ingredients` | Public | Returns full skincare active reference catalogue (`ingredients.json`). |
| `POST` | `/api/recommendations/generate` | Bearer | Runs rule-based scoring (`scan_id` optional) across curated global & Indian products, excludes allergens, returns ingredient fallbacks, and appends allergen-filtered gentle `homeRemedies` + `remedyDisclaimer`. |
| `GET` | `/api/recommendations/{scan_id}` | Bearer | Fetches persisted recommendation bundle for a scan. |
| `POST` | `/api/routines/generate` | Bearer | Builds structured AM, PM, and weekly routines separating conflicting actives (retinoids, acids, benzoyl peroxide, pure Vitamin C). |
| `GET` | `/api/routines` | Bearer | Returns latest saved routine plus completed step keys (`date_key`). |
| `PUT` | `/api/routines/{routine_id}` | Bearer | Toggles daily adherence completion for a given date/step. |

---

## Progress, Comparison & Skincare Assistant

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/progress/history` | Bearer | Returns longitudinal scan summaries (`createdAt`, `overall`, `quality`, `concerns`) for charts. |
| `GET` | `/api/progress/compare` | Bearer | Computes delta across two scans (`scanA`, `scanB`) for overall score, quality, and all 7 concern classes. |
| `POST` | `/api/assistant/ask` | Bearer | Answers skincare questions grounded strictly in user profile, latest scan, ingredient catalogue, and optional LLM config. Refuses medical diagnosis prompts. |

---

## Admin Console (`/api/admin`, requires `role == "admin"`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard` | Admin | Aggregate user/scan KPIs, 7-day volume, mean concern telemetry, category counts, and `modelStatus`. Strictly excludes private facial images and allergy lists. |
| `GET` | `/api/admin/users` | Admin | Lists non-sensitive user account summaries (`id`, `name`, `email`, `role`, `status`, `skinType`, `scanCount`, `createdAt`). |
| `PUT` | `/api/admin/users/{user_id}` | Admin | Updates user `status` (`active` / `suspended`) or `role`. Blocks suspending/demoting the acting admin. |
| `GET` | `/api/admin/products` | Admin | Lists all verified products (active + paused) with optional search/category filter. |
| `POST` | `/api/admin/products` | Admin | Adds a new verified skincare product (`201`). |
| `PUT` | `/api/admin/products/{product_id}` | Admin | Updates product metadata, pricing, actives, or active status. |
| `DELETE` | `/api/admin/products/{product_id}` | Admin | Deletes a product listing from the database. |
