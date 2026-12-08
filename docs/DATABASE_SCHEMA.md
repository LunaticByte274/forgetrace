# ForgeTrace Database Schema (`DATABASE_SCHEMA.md`)

All organization-owned records carry `organization_id` with foreign keys to `organizations.id` (`ON DELETE CASCADE` where appropriate) and indexed tenant lookups.

## 1. Organization & Access
- `users`: `id`, `email` (unique), `full_name`, `password_hash`, `is_active`, `created_at`, `updated_at`
- `organizations`: `id`, `name`, `slug` (unique), `created_at`, `updated_at`
- `memberships`: `id`, `organization_id`, `user_id`, `role` (`owner`, `admin`, `engineer`, `viewer`), `created_at`, `updated_at` (`UNIQUE(organization_id, user_id)`)

## 2. Industrial Hierarchy
- `sites`: `id`, `organization_id`, `name`, `location`, `description`
- `projects`: `id`, `organization_id`, `site_id`, `code`, `name`, `customer_name`, `status`, `description`
- `machines`: `id`, `organization_id`, `site_id`, `project_id`, `machine_code`, `name`, `manufacturer`, `model`, `serial_number`, `machine_category`, `site`, `customer`, `installation_date`, `commissioning_status`, `description`, `plc_manufacturer`, `plc_model`, `hmi_model`, `vision_system`, `robot_model`, `network_protocols`, `is_synthetic_demo`
- `components`: `id`, `organization_id`, `machine_id`, `component_code`, `name`, `category`, `manufacturer`, `model`, `serial_number`, `firmware_version`, `ip_address`, `notes`, `is_synthetic_demo`
- `component_relationships`: `id`, `organization_id`, `machine_id`, `source_component_id`, `target_component_id`, `relationship_type`, `protocol_or_signal`, `evidence_source`, `notes`

## 3. Engineering Knowledge & Provenance
- `documents`: `id`, `organization_id`, `machine_id`, `title`, `doc_type`, `current_version`, `ingestion_status`, `is_synthetic_demo`
- `document_versions`: `id`, `organization_id`, `document_id`, `version_number`, `file_name`, `content_type`, `file_size_bytes`, `sha256_hash`, `storage_key`, `ingestion_status`, `warning_message`, `error_message`, `extracted_char_count`, `uploaded_by_user_id`
- `document_chunks`: `id`, `organization_id`, `machine_id`, `document_id`, `document_version_id`, `chunk_index`, `page_number`, `section_heading`, `sheet_name`, `cell_range`, `content`, `extraction_method`, `extraction_confidence`
- `ingestion_jobs`: `id`, `organization_id`, `document_id`, `document_version_id`, `status`, `started_at`, `finished_at`, `warnings_json`, `error_message`
- `machine_signals`: `id`, `organization_id`, `machine_id`, `component_id`, `tag_name`, `address`, `data_type`, `direction`, `description`, `source_document_id`, `source_location`, `revision_tag`
- `io_mappings`: `id`, `organization_id`, `machine_id`, `revision_tag`, `plc_address`, `signal_name`, `direction`, `device_name`, `channel_or_terminal`, `description`, `source_document_id`, `source_location`
- `alarm_definitions`: `id`, `organization_id`, `machine_id`, `alarm_code`, `severity`, `title`, `description`, `probable_causes`, `recommended_checks`, `source_document_id`, `source_location`

## 4. Operations & Permanent Machine Memory
- `incidents`: `id`, `organization_id`, `machine_id`, `incident_code`, `title`, `reported_symptom`, `severity`, `status`, `assigned_engineer`, `ai_hypothesis_summary`, `confirmed_cause`, `corrective_action`, `resolution_verified`, `resolved_at`, `resolved_by_user_id`, `is_synthetic_demo`
- `incident_events`: `id`, `organization_id`, `incident_id`, `event_type` (`reported`, `ai_investigation`, `engineer_finding`, `cause_confirmed`, `action_confirmed`, `resolved`, `reopened`), `author_name`, `is_confirmed_knowledge`, `content`, `citations_json`
- `maintenance_records`: `id`, `organization_id`, `machine_id`, `record_type`, `title`, `performed_by`, `performed_at`, `parts_replaced`, `notes`, `status`
- `engineering_changes`: `id`, `organization_id`, `machine_id`, `change_code`, `title`, `base_revision`, `target_revision`, `summary`, `diff_json`, `impact_assessment`, `fat_sat_checklist_json`, `author_name`, `approved_by`
- `quality_records`: `id`, `organization_id`, `machine_id`, `batch_code`, `defect_category`, `inspection_station`, `defect_count`, `sample_size`, `notes`, `recorded_at`

## 5. AI, Reporting & Governance
- `conversations` & `messages`: Stores machine-scoped Q&A threads, retrieved citation payloads, confidence levels, and runtime mode (`local-grounded-retrieval` vs `openai`).
- `generated_reports`: Stores generated Markdown/HTML technical reports with source references.
- `ai_evaluations`: Stores automated evaluation run summaries and per-case pass/fail metrics.
- `audit_logs`: Immutable log of auth, machine, document, incident, change, and report actions per organization.
