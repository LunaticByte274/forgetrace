# ForgeTrace

**The AI Operating System for Industrial Machine Intelligence.**

ForgeTrace gives every industrial machine a persistent, structured, and searchable operational memory — connecting technical documentation, automation configurations, I/O mappings, alarms, engineering modifications, and verified incident resolutions.

> **Mandatory Industrial Safety Boundary:** ForgeTrace is strictly **read-only** with respect to physical industrial equipment. It never writes to PLC registers, modifies PLC programs, operates industrial robots, or changes safety configurations.

## Architecture Overview

- `apps/api` — FastAPI modular monolith backend (Python 3.12+, SQLAlchemy 2.0, Alembic, Pydantic v2, JWT auth, RBAC, tenant isolation, document ingestion, hybrid evidence retrieval, autonomous troubleshooting workflows, revision diffing, report generation).
- `apps/web` — Next.js 16 + React + TypeScript + Tailwind CSS v4 dark industrial command center with optimistic UI mutations, 8-tab Machine Passport workspace, Engineering Intelligence assistant, Autonomous Troubleshooting, Engineering Change diffing, and Report generation.
- `docs/` — Product requirements, architecture, database schema, security model, roadmap, API documentation, AI evaluation plan, competitive landscape, and live implementation status.

## Quick Start (Local Development)

### 1. Backend (`apps/api`)

Using `uv` (recommended) or `python -m venv`:

```bash
cd apps/api
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -e ".[dev]"
cp ../../.env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

> **Note on Database:** If Docker is running, start PostgreSQL + pgvector with `docker compose up -d postgres` and set `DATABASE_URL=postgresql+psycopg://forgetrace:forgetrace_dev_password@localhost:5432/forgetrace` in `apps/api/.env`. When Docker is unavailable, `.env.example` defaults to local SQLite (`./forgetrace_dev.db`) so every workflow and test runs locally without external dependencies.

### 2. Frontend (`apps/web`)

```bash
cd apps/web
npm install
npm run dev
```

Open:
- Web Workspace: `http://localhost:3000`
- Backend API Docs (OpenAPI): `http://localhost:8000/docs`

### 3. One-Click Synthetic Demo Factory

From the login page or Overview workspace, sign in or use **Launch Synthetic Demo Workspace** to provision an isolated organization pre-seeded with **`APL-01` — Synthetic Automated Packing Line** (Mitsubishi iQ-R PLC, Keyence IV3 Vision Sensor, Cognex In-Sight Camera, Epson SCARA Robot, GOT2000 HMI, Conveyor, Proximity Sensors, Pneumatic Actuators, Servo Drives) and synthetic manuals, I/O lists, alarm definitions, historical incidents, and revision diffs.

*All demonstration records are explicitly marked `[SYNTHETIC DEMO]` and do not represent official vendor specifications.*

## Running Tests

```bash
cd apps/api
source .venv/bin/activate
pytest -v
```
