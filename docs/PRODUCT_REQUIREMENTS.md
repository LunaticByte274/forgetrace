# ForgeTrace Product Requirements (`PRODUCT_REQUIREMENTS.md`)

## 1. Mission & Positioning

**ForgeTrace** is an AI-powered industrial machine intelligence and engineering knowledge platform.
Its defining purpose is to give every industrial machine a **persistent, structured, and searchable operational memory**.

Positioning:
> "An intelligent engineering knowledge platform that gives industrial machines a permanent memory and helps engineering teams investigate, understand, and manage their equipment."

ForgeTrace complements existing PLC IDEs, SCADA, MES, and ERP systems rather than replacing them.

## 2. Target Customer Segments

1. **Primary — Independent Automation System Integrators:** Small and medium engineering firms managing multi-vendor PLCs, HMIs, robotics, vision systems, and electrical panels across multiple customer projects.
2. **Secondary — Small & Medium Manufacturing Facilities:** Maintenance and plant engineering teams needing faster fault diagnosis, handover traceability, and permanent machine memory.
3. **Future — Machine Builders & OEMs:** Service and support teams tracking installed machine revisions and customer support history.

## 3. Initial MVP Acceptance Workflow (14-Step End-to-End Flow)

1. User creates an account.
2. User creates or selects an organization.
3. User registers an industrial machine (`Machine Passport` foundation).
4. User adds machine components and technical relationships.
5. User uploads technical documents (PDF, CSV, XLSX, TXT/MD/JSON, images).
6. System validates, stores, extracts text/tables/signals, chunks with provenance, and indexes the document.
7. User asks a technical engineering question scoped to a machine.
8. System retrieves machine facts, signals, chunks, and incidents, and answers with verified citations (or explicitly identifies missing evidence).
9. User creates a machine incident from a fault symptom.
10. Autonomous Troubleshooting workflow investigates using machine config, I/O mappings, vision docs, alarms, and historical incidents, clearly separating hypotheses from verified facts.
11. Engineer records observed findings and confirms or corrects the root cause and corrective action.
12. System preserves the confirmed resolution in Permanent Machine Memory.
13. Engineer later retrieves that historical incident when investigating similar symptoms.
14. User generates a structured technical report (Machine Summary, Service Report, Incident Report, Handover Report, Engineering Change Report).

## 4. Non-Negotiable Safety & Evidence Rules

- **Strict Read-Only Industrial Boundary:** Never write to PLC registers, modify PLC programs, operate robots, or alter safety configurations.
- **No Fabricated Engineering Facts:** Never invent PLC tags, I/O addresses, alarm definitions, electrical wiring, or source citations.
- **Hypothesis vs. Confirmation Separation:** AI-suggested causes are always labelled as hypotheses until an engineer explicitly confirms root cause and corrective action.
- **Tenant Isolation:** All data, documents, signals, incidents, and AI retrieval are strictly scoped to the user's authorized organization.
