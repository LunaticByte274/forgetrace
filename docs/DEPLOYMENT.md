# ForgeTrace Deployment Guide (`DEPLOYMENT.md`)

ForgeTrace is configured to deploy **both Frontend (`apps/web`) and Backend (`apps/api`) together as ONE single project on Vercel** (including the free Hobby plan) via **Vercel Services** in `vercel.json`.

---

## Option 1: Single-Project Full-Stack Deployment on Vercel (Recommended & Free)

1. Go to **Vercel** → **Add New Project** → import **`https://github.com/LunaticByte274/forgetrace`**.
2. **Leave Root Directory EMPTY** (keep repository root `.` so Vercel reads the top-level `vercel.json`).
3. Click **Deploy**!
   - Vercel automatically builds `apps/web` (Next.js) and `apps/api` (FastAPI via `vercel_app:app` + `requirements.txt`) in one deployment.
   - All `/api-proxy/*` requests route directly to FastAPI; all UI routes route to Next.js.

### Important Note on Database Persistence on Vercel
- **Zero-Config Mode:** If you do not set `DATABASE_URL`, ForgeTrace automatically uses `/tmp/forgetrace_vercel.db` so the site, demo workspace (`APL-01`, `CNC-04`, `WLD-02`), AI intelligence, and troubleshooting work immediately. However, Vercel's `/tmp` storage is ephemeral across cold starts.
- **Permanent Database (Free Tier):** Attach a free **Neon** or **Supabase** PostgreSQL database (or Vercel Postgres) by adding `DATABASE_URL` in Vercel Project Settings → Environment Variables (`postgres://` and `postgresql://` are automatically normalized to `postgresql+psycopg://`), plus a strong `JWT_SECRET_KEY`.
- **Optional Live LLM:** Add `OPENAI_API_KEY` in Vercel Environment Variables if you want OpenAI synthesis in addition to `local-grounded-retrieval`.

---

## Option 2: Split Deployment (Docker Backend + Vercel Frontend)

If you prefer a dedicated always-on container for `apps/api`:
```bash
cd apps/api
docker build -t forgetrace-api .
docker run -p 8000:8000 \
  -e DATABASE_URL="postgresql+psycopg://USER:PASS@HOST:5432/forgetrace" \
  -e JWT_SECRET_KEY="$(openssl rand -hex 32)" \
  -e BACKEND_CORS_ORIGINS="https://your-app.vercel.app" \
  forgetrace-api
```
Then deploy `apps/web` on Vercel with `Root Directory = apps/web` and `BACKEND_API_URL=https://your-backend-url`.
