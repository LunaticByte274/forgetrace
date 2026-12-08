# ForgeTrace Development Roadmap (`DEVELOPMENT_ROADMAP.md`)

## Phase 1: Machine Intelligence Foundation (MVP — Implemented in Current Build)
- Authentication, Organizations, Memberships, RBAC (`owner`, `admin`, `engineer`, `viewer`), Audit Logging
- Sites, Projects, Machine Registry, Components, Technical Relationships
- 8-Tab Machine Passport Workspace
- Secure Document Upload, Validation, Hashing, Versioning, Extraction & Provenance Chunking
- Structured Signal / I/O Mapping / Alarm Extraction
- Hybrid Evidence-Grounded AI Assistant with Citation Verification & Missing-Evidence Refusal
- Autonomous Troubleshooting Workflow & Permanent Machine Memory (Hypothesis vs. Confirmed Cause/Action)
- Engineering Change Revision Comparison & Impact/FAT-SAT Checklist Generation
- Technical Reporting (Machine Summary, Service, Incident, Handover, Engineering Change)
- Synthetic Industrial Demonstration Factory (`APL-01`) covering Scenarios A–E

## Phase 2: Production Hardening & Deep Parsing
- PostgreSQL Row-Level Security (RLS) migration & pgvector cosine similarity indexing
- Asynchronous Celery/Redis worker queue for high-volume PDF/OCR ingestion
- Tesseract/Vision OCR pipeline with confidence scoring & human review flags
- S3 / GCS / MinIO object storage driver

## Phase 3: Industrial Connectivity (Read-Only)
- Read-only OPC UA tag browser & event collector
- Read-only MQTT telemetry listener with strict OT/IT network segmentation
- Automated alarm correlation against historical incident memory

## Phase 4: Factory & Quality Intelligence
- Vision defect image analytics (validated against production datasets)
- Cross-line downtime & bottleneck analysis
- Multi-site enterprise governance, SSO (OIDC/SAML), and private VPC deployment
