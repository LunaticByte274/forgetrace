# ForgeTrace Deployment Guide (`DEPLOYMENT.md`)

ForgeTrace is a two-service modular monolith:
- **Frontend (`apps/web`)**: Next.js 15 App Router — deploy directly on **Vercel**.
- **Backend (`apps/api`)**: FastAPI + SQLAlchemy + Alembic — deploy via Docker on **Render**, **Railway**, **Fly.io**, or **Google Cloud Run** backed by **PostgreSQL** (`pgvector` recommended).

---

## 1. Deploy the Backend (`apps/api`)

### Option A: Render (via `render.yaml`)
1. Connect your GitHub repository `https://github.com/LunaticByte274/forgetrace` in Render.
2. Render detects `render.yaml` and provisions:
   - `forgetrace-db` (PostgreSQL)
   - `forgetrace-api` (Docker container running `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000`)
3. Set `BACKEND_CORS_ORIGINS` to your Vercel URL (e.g. `https://forgetrace.vercel.app`).
4. Optionally set `OPENAI_API_KEY` for live LLM synthesis (otherwise `local-grounded-retrieval` runs automatically).

### Option B: Docker / Cloud Run / Any Container Host
```bash
cd apps/api
docker build -t forgetrace-api .
docker run -p 8000:8000 \
  -e DATABASE_URL="postgresql+psycopg://USER:PASS@HOST:5432/forgetrace" \
  -e JWT_SECRET_KEY="$(openssl rand -hex 32)" \
  -e BACKEND_CORS_ORIGINS="https://your-app.vercel.app" \
  forgetrace-api
```
*Note: `apps/api/app/core/config.py` automatically normalizes `postgres://` and `postgresql://` connection strings to `postgresql+psycopg://`.*

---

## 2. Deploy the Frontend on Vercel (`apps/web`)

1. Import `https://github.com/LunaticByte274/forgetrace` in **Vercel**.
2. Set **Root Directory** to `apps/web` (Framework Preset: `Next.js`).
3. Add Environment Variable in Vercel Project Settings:
   - `BACKEND_API_URL` = `https://your-forgetrace-api-url` (no trailing slash)
   - `NEXT_PUBLIC_API_URL` = `https://your-forgetrace-api-url`
4. Deploy! All browser calls go to same-origin `/api-proxy/*`, which Next.js rewrites to your FastAPI backend.

---

## 3. Production Security Checklist

- Rotate `JWT_SECRET_KEY` to a 32+ character random secret.
- Restrict `BACKEND_CORS_ORIGINS` to exact production frontend origins.
- Run PostgreSQL behind TLS and mount persistent storage (or an S3-compatible bucket) for uploaded documents.
- Keep ForgeTrace strictly **read-only** with respect to industrial OT networks.
