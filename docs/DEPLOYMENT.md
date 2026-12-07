# DermaScan AI — Deployment & Operations Guide

## 1. Environment Configuration

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and set production secrets before deploying:

- `DATABASE_URL`: PostgreSQL SQLAlchemy URL (`postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require`), or SQLite for local dev (`sqlite:///./dermascan.db`).
- `JWT_SECRET_KEY`: Random 32+ character secret (`openssl rand -hex 32`).
- `CORS_ORIGINS`: Comma-separated allowed frontend origins (e.g. `https://dermascan.vercel.app`).
- `MODEL_CHECKPOINT_PATH`: Path to trained PyTorch `.pt` checkpoint (e.g. `/app/ml/checkpoints/dermascan_classifier.pt`). Leave unset or absent until trained weights exist so the API honestly reports `not_configured`.
- `YOLO_CHECKPOINT_PATH`: Optional path to trained YOLO lesion detector `.pt` weights.
- `ADMIN_BOOTSTRAP_EMAIL` & `ADMIN_BOOTSTRAP_PASSWORD`: Optional startup bootstrap credentials if no admin account exists yet.
- `LLM_API_KEY` / `LLM_MODEL` / `LLM_API_BASE_URL`: Optional LLM credentials for the skincare assistant; when blank, the deterministic knowledge-base assistant answers safely offline.

### Frontend (`frontend/.env`)

- `VITE_API_URL`: Public backend API base URL including `/api` (e.g. `https://dermascan-api.onrender.com/api`). For Docker/Nginx proxy builds, leave `/api`.

---

## 2. Local Docker Compose Deployment

Builds the React/Nginx frontend, FastAPI + CPU PyTorch backend, and PostgreSQL 16 database:

```bash
docker compose up --build -d
```

- Frontend UI: `http://localhost:5173` (Nginx serves SPA and proxies `/api/` to `backend:8000`)
- Backend API: `http://localhost:8000/api/health`
- Mount your trained checkpoint at `./ml/checkpoints/dermascan_classifier.pt` (read-only volume already wired in `docker-compose.yml`).

To create an administrator inside the running backend container:

```bash
docker compose exec backend python scripts/create_admin.py \
  --email admin@example.com \
  --name "Admin User" \
  --password "ChangeMeStrongPass123!"
```

---

## 3. Cloud Production Hosting

### Frontend on Vercel
1. Connect repository with **Root Directory** set to `frontend`.
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Add environment variable `VITE_API_URL=https://<your-backend-host>/api` (must include `/api` with no trailing `/`), then **Redeploy** so Vite bakes it into the static build.
4. SPA rewrites are pre-configured via `frontend/vercel.json`.

### Backend + PyTorch Inference on Render or Railway
1. For **Railway**, root `railway.toml` configures `builder = "DOCKERFILE"`, `dockerfilePath = "backend/Dockerfile"`, and `healthcheckPath = "/api/health"` automatically (keep Root Directory empty / `.` so both `backend/` and `ml/` are packaged).
2. Attach a managed **PostgreSQL** database and set `DATABASE_URL` (e.g. `${{Postgres.DATABASE_URL}}` on Railway — `backend/app/database/session.py` automatically normalizes `postgres://` and `postgresql://` URIs to `postgresql+psycopg://`).
3. Set `ENVIRONMENT=production`, a strong `JWT_SECRET_KEY`, and `CORS_ORIGINS=https://<your-vercel-domain>` (comma-separated if supporting multiple Vercel domains; trailing slashes are stripped cleanly).
4. `ml/checkpoints/dermascan_classifier.pt` is packaged inside `/app/ml/checkpoints/`; optionally mount a persistent disk/volume if swapping checkpoints independently of Git.
5. Verify health after deploy: `GET https://<your-backend-host>/api/health` and `GET https://<your-backend-host>/api/model/status`.

---

## 4. Security & Privacy Verification Checklist

- [ ] Replace default `JWT_SECRET_KEY` before public exposure.
- [ ] Set `ENVIRONMENT=production` so `POST /api/auth/forgot-password` never echoes demo reset tokens in HTTP responses.
- [ ] Confirm `DATABASE_URL` uses SSL (`sslmode=require`) on managed PostgreSQL.
- [ ] Confirm facial images are processed in-memory unless users explicitly opt in to retention.
- [ ] Train and validate an authentic facial skincare dataset model (`ml/README.md`) before enabling live scan scoring in production.
