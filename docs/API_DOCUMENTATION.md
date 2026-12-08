# ForgeTrace API Documentation (`API_DOCUMENTATION.md`)

All organization-scoped endpoints require:
- `Authorization: Bearer <access_token>`
- `X-Organization-Id: <organization_uuid>`

## Health
- `GET /health` — Application & database connectivity check.

## Auth
- `POST /auth/register` — Register user, create initial organization, assign `owner` membership, return JWT.
- `POST /auth/login` — Authenticate email/password, return JWT.
- `GET /auth/me` — Return authenticated user profile and memberships.

## Organizations & Demo Workspace
- `GET /organizations` — List organizations the user belongs to.
- `POST /organizations` — Create a new organization (`owner` role).
- `GET /organizations/{org_id}/members` — List members and roles.
- `POST /organizations/{org_id}/demo-seed` — Seed the Synthetic Industrial Demonstration Factory (`APL-01`) into the organization (idempotent).
- `POST /auth/demo-session` — Create or sign into an isolated synthetic demo user/organization pre-seeded with `APL-01` for immediate evaluation.

## Sites & Projects
- `GET /projects`, `POST /projects` — Manage engineering projects & sites.

## Machines & Machine Passport
- `GET /machines`, `POST /machines` — List or register machines.
- `GET /machines/{machine_id}` — Full Machine Passport payload (identity, architecture, components, relationships, signals, I/O mappings, alarms, documents, incidents, maintenance, engineering changes, quality records, audit history).
- `PATCH /machines/{machine_id}`, `DELETE /machines/{machine_id}` — Update or safely delete machine (`owner`/`admin`/`engineer`).
- `POST /machines/{machine_id}/components`, `DELETE /machines/{machine_id}/components/{component_id}` — Manage machine components.
- `POST /machines/{machine_id}/relationships` — Add verified component technical dependency.
- `POST /machines/{machine_id}/signals`, `POST /machines/{machine_id}/alarms` — Add structured signal or alarm definitions.
- `POST /machines/{machine_id}/maintenance` — Record maintenance activity.
- `POST /machines/{machine_id}/quality` — Record inspection/quality data.

## Documents & Ingestion
- `GET /documents` — List organization documents (optional `machine_id` filter).
- `POST /documents/upload` — Multipart file upload (`file`, `machine_id`, `title`, `doc_type`, optional `revision_tag`). Runs validation, SHA-256 hashing, storage, extraction, chunking, and structured I/O/alarm parsing.
- `GET /documents/{document_id}` — Document details, versions, chunks, and ingestion job status.
- `DELETE /documents/{document_id}` — Delete document (`owner`/`admin`).

## Engineering Intelligence (Evidence-Grounded AI)
- `POST /intelligence/ask` — Ask a technical question scoped to `machine_id`. Returns 8-section structured answer, verified citations, missing evidence flags, and runtime mode (`local-grounded-retrieval` or `openai`).
- `GET /intelligence/conversations` — Retrieve past Q&A history for an organization/machine.
- `POST /intelligence/evaluations/run` — Execute built-in AI evaluation benchmark against the active organization's seeded/uploaded data.

## Incidents & Autonomous Troubleshooting
- `GET /incidents`, `POST /incidents` — List or report machine incidents.
- `GET /incidents/{incident_id}` — Full incident timeline (`incident_events`) and evidence.
- `POST /incidents/{incident_id}/investigate` — Run Autonomous Troubleshooting investigation (correlates machine config, signals, vision docs, alarms, and historical confirmed incidents into checklist + hypotheses).
- `POST /incidents/{incident_id}/confirm` — Engineer records verified findings, confirms root cause, approves corrective action, and commits to Permanent Machine Memory.

## Engineering Changes
- `GET /changes`, `POST /changes/compare` — Compare two I/O revisions or document versions, compute added/removed/changed signals, and generate impact assessment & FAT/SAT checklist.

## Reports
- `GET /reports`, `POST /reports/generate` — Generate and store `machine_summary`, `service_report`, `incident_report`, `handover_report`, or `engineering_change_report` with full provenance.
