# ForgeTrace Security Model (`SECURITY_MODEL.md`)

## 1. Threat Model & Core Principles

1. **Strict Multi-Tenant Isolation:** No user in Organization A may read, search, retrieve via AI, upload to, or modify resources belonging to Organization B.
2. **Untrusted Document & Prompt-Injection Defense:** Uploaded manuals, CSVs, and spreadsheets are untrusted input. Extracted text is wrapped in explicit data-only context boundaries and screened for instruction-override patterns so embedded instructions cannot alter system behavior or leak cross-tenant data.
3. **Read-Only OT Boundary:** ForgeTrace contains zero PLC/robot write paths.
4. **Evidence Grounding:** AI responses may only cite verified database IDs, document chunks, signals, and confirmed incidents belonging to the active organization and machine.

## 2. Implemented Controls

- **Password Security:** `bcrypt` password hashing (`passlib` / `bcrypt`), minimum 8–12 character policy enforced on registration, constant-time verification.
- **Session & Token Auth:** Signed JWT (`HS256`) bearer tokens with expiration (`exp`, `iat`, `sub`) validated on every protected route.
- **Tenant & RBAC Enforcement:** `X-Organization-Id` header verified against `Membership` table in `get_org_context` dependency. Role-based permissions differentiate `owner` / `admin` / `engineer` / `viewer` (read-only `viewer` cannot mutate machines, upload documents, confirm incidents, or delete records).
- **Upload Hardening:**
  - Extension & MIME allowlist (`.pdf`, `.csv`, `.xlsx`, `.txt`, `.md`, `.json`, `.yaml`, `.yml`, `.png`, `.jpg`, `.jpeg`).
  - Maximum upload size enforcement (`MAX_UPLOAD_BYTES`, default 25 MB).
  - Filename sanitization + UUID-keyed object storage paths (prevents path traversal).
  - Zip-bomb / workbook cell limits when parsing `.xlsx` files.
  - SHA-256 content hashing for integrity and duplicate detection.
- **Error Handling & Log Hygiene:** Generic client error messages for auth failures; secrets (`JWT_SECRET_KEY`, `OPENAI_API_KEY`) never returned in API responses or written to audit logs.
- **Audit Logging:** Security-relevant mutations (register, login, org creation, machine CRUD, document upload/delete, incident creation/confirmation, report generation) recorded in `audit_logs`.

## 3. PostgreSQL Production Hardening Notes

When deploying on PostgreSQL (`docker-compose.yml`), enable Row-Level Security (RLS) policies keyed on `app.current_organization_id` alongside application-layer filtering for defense in depth, run behind TLS termination, rotate `JWT_SECRET_KEY`, and add reverse-proxy / Redis-backed distributed rate limiting.
