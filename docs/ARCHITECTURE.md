# ForgeTrace Architecture (`ARCHITECTURE.md`)

## 1. Architectural Pattern: Modular Monolith

ForgeTrace uses a clean modular monolith architecture split into two primary applications:

- `apps/api` — **FastAPI Backend** (Python 3.12+, SQLAlchemy 2.0, Alembic, Pydantic v2)
- `apps/web` — **Next.js Frontend** (Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4)

### Why Modular Monolith First?
- Enforces strict transactional integrity and tenant isolation without distributed-system overhead.
- Keeps domain modules decoupled behind clean routers, schemas, and service modules so ingestion or AI workers can be extracted later if throughput requires it.

## 2. Backend Domain Modules (`apps/api/app/`)

- `core/` — Environment config, database session lifecycle, bcrypt/JWT security, RBAC & tenant dependency guards, audit helper, object storage abstraction.
- `models/` — Normalized SQLAlchemy models covering Identity/Tenancy, Industrial Hierarchy, Engineering Knowledge, Operations, AI/Reporting, and Governance.
- `services/` — Domain logic isolated from HTTP handlers:
  - `storage.py`: S3-compatible storage interface with local filesystem driver (`LOCAL_STORAGE_PATH`), SHA-256 content hashing, path-traversal prevention.
  - `ingestion.py`: Format validation, PDF (`pypdf`), CSV/XLSX (`openpyxl`), text/JSON/YAML extraction, structural table/signal/alarm parsing, page/section/sheet/cell provenance chunking, idempotency, prompt-injection sanitization markers.
  - `retrieval.py`: Hybrid evidence retrieval combining keyword/BM25-style scoring with structured lookups (`machine_signals`, `io_mappings`, `alarm_definitions`, `components`, confirmed `incidents`), bounded context assembly, and citation verification.
  - `ai_engine.py`: Provider-independent AI architecture supporting a deterministic **Local Evidence-Grounded Engine** (always available with zero external API keys) and an optional **OpenAI API Runtime Adapter** (when `OPENAI_API_KEY` is supplied). Produces the 8-section engineering response and autonomous troubleshooting diagnostic plan.
  - `change_diff.py`: Revision comparison across document revisions and structured I/O mappings, outputting added/removed/changed signals, change-impact summaries, and FAT/SAT regression checklists.
  - `reporting.py`: Data-grounded technical report generator (Machine Summary, Service Report, Incident Report, Handover Report, Engineering Change Report) preserving source provenance.
  - `demo_seed.py`: Synthetic Industrial Demonstration Factory seeder (`APL-01`) covering Scenarios A–E, explicitly marked `[SYNTHETIC DEMO]`.
- `routers/` — Versioned REST endpoints with OpenAPI schemas.

## 3. Database & Vector Strategy

- **Primary Production Target:** PostgreSQL 17+ with `pgvector` extension (`docker-compose.yml`).
- **Local Development Compatibility:** Dialect-portable SQLAlchemy types (`Uuid`, `JSON`) allow running full integration, security, and UI workflows on SQLite when Docker PostgreSQL is not running, without changing application code.

## 4. Mandatory Industrial Safety Boundary

ForgeTrace maintains zero write pathways to operational technology (OT). No industrial fieldbus driver, OPC UA write client, or controller write API exists in the platform.
