export interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  full_name: string;
  organizations: OrgSummary[];
}

export interface Machine {
  id: string;
  organization_id: string;
  project_id?: string | null;
  machine_code: string;
  name: string;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  machine_category?: string | null;
  site?: string | null;
  customer?: string | null;
  installation_date?: string | null;
  commissioning_status: string;
  description?: string | null;
  plc_manufacturer?: string | null;
  plc_model?: string | null;
  hmi_model?: string | null;
  vision_system?: string | null;
  robot_model?: string | null;
  network_protocols?: string | null;
  is_synthetic_demo: boolean;
  component_count: number;
  document_count: number;
  open_incident_count: number;
  updated_at: string;
}

export interface ComponentItem {
  id: string;
  machine_id: string;
  component_code: string;
  name: string;
  category: string;
  manufacturer?: string | null;
  model?: string | null;
  serial_number?: string | null;
  firmware_version?: string | null;
  ip_address?: string | null;
  notes?: string | null;
  is_synthetic_demo: boolean;
}

export interface ComponentRelationship {
  id: string;
  machine_id: string;
  source_component_id: string;
  target_component_id: string;
  source_component_name: string;
  target_component_name: string;
  relationship_type: string;
  protocol_or_signal?: string | null;
  evidence_source: string;
  notes?: string | null;
}

export interface IOMappingItem {
  id: string;
  revision_tag: string;
  plc_address: string;
  signal_name: string;
  direction: string;
  device_name: string;
  channel_or_terminal?: string | null;
  description: string;
  source_location?: string | null;
}

export interface AlarmItem {
  id: string;
  alarm_code: string;
  severity: string;
  title: string;
  description: string;
  probable_causes?: string | null;
  recommended_checks?: string | null;
  source_location?: string | null;
}

export interface DocumentItem {
  id: string;
  machine_id: string;
  machine_code?: string | null;
  title: string;
  doc_type: string;
  current_version: number;
  ingestion_status: string;
  is_synthetic_demo: boolean;
  chunk_count: number;
  updated_at: string;
  latest_version?: {
    id: string;
    version_number: number;
    revision_tag: string;
    file_name: string;
    file_size_bytes: number;
    sha256_hash: string;
    ingestion_status: string;
    warning_message?: string | null;
    error_message?: string | null;
    extracted_char_count: number;
    created_at: string;
  } | null;
}

export interface CitationItem {
  source_id: string;
  source_type: string;
  document_name: string;
  document_version?: string | null;
  location: string;
  excerpt: string;
  relevance_score: number;
  is_synthetic?: boolean;
}

export interface AskResponse {
  conversation_id: string;
  machine_id: string;
  understanding: string;
  relevant_machine_information: string[];
  evidence: CitationItem[];
  analysis: string;
  possible_explanations: string[];
  missing_information: string[];
  suggested_next_steps: string[];
  confidence: string;
  runtime_mode: string;
  refused_due_to_missing_evidence: boolean;
  injection_blocked: boolean;
}

export interface IncidentEvent {
  id: string;
  event_type: string;
  author_name: string;
  is_confirmed_knowledge: boolean;
  content: string;
  citations_json: CitationItem[];
  created_at: string;
}

export interface IncidentItem {
  id: string;
  machine_id: string;
  machine_code?: string | null;
  incident_code: string;
  title: string;
  reported_symptom: string;
  severity: string;
  status: string;
  assigned_engineer?: string | null;
  related_alarm_code?: string | null;
  related_signals?: string | null;
  ai_hypothesis_summary?: string | null;
  confirmed_cause?: string | null;
  corrective_action?: string | null;
  resolution_verified: boolean;
  resolved_at?: string | null;
  is_synthetic_demo: boolean;
  created_at: string;
  updated_at: string;
  events: IncidentEvent[];
}

export interface InvestigationResult {
  incident_id: string;
  incident_code: string;
  verified_facts: string[];
  possible_causes_unconfirmed: string[];
  historical_memory_matches: {
    incident_id: string;
    incident_code: string;
    title: string;
    reported_symptom: string;
    confirmed_cause: string;
    corrective_action: string;
    resolved_at?: string | null;
    similarity_score: number;
  }[];
  troubleshooting_checklist: {
    step: number;
    check: string;
    target: string;
    expected: string;
    safety_note: string;
  }[];
  missing_information: string[];
  citations: CitationItem[];
  safety_notice: string;
}

export interface EngineeringChangeItem {
  id: string;
  machine_id: string;
  change_code: string;
  title: string;
  base_revision: string;
  target_revision: string;
  summary: string;
  diff_json: {
    added: { plc_address: string; signal_name: string; direction: string; device_name: string; description: string }[];
    removed: { plc_address: string; signal_name: string; direction: string; device_name: string; description: string }[];
    modified: { plc_address: string; signal_name: string; changes: Record<string, { from: string; to: string }> }[];
    base_count: number;
    target_count: number;
  };
  impact_assessment: string;
  fat_sat_checklist_json: { test_id: string; description: string; status: string }[];
  author_name: string;
  created_at: string;
}

export interface ReportItem {
  id: string;
  machine_id: string;
  report_type: string;
  title: string;
  content_markdown: string;
  sources_json: { type: string; id: string; label: string }[];
  generated_by: string;
  created_at: string;
}
