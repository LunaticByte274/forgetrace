from datetime import datetime
from pydantic import BaseModel, Field


class DocumentVersionResponse(BaseModel):
    id: str
    version_number: int
    revision_tag: str
    file_name: str
    content_type: str
    file_size_bytes: int
    sha256_hash: str
    ingestion_status: str
    warning_message: str | None = None
    error_message: str | None = None
    extracted_char_count: int
    created_at: datetime


class DocumentResponse(BaseModel):
    id: str
    machine_id: str
    machine_code: str | None = None
    title: str
    doc_type: str
    current_version: int
    ingestion_status: str
    is_synthetic_demo: bool = False
    chunk_count: int = 0
    latest_version: DocumentVersionResponse | None = None
    updated_at: datetime


class AskQuestionRequest(BaseModel):
    machine_id: str
    question: str = Field(min_length=3, max_length=2000)
    conversation_id: str | None = None


class AskQuestionResponse(BaseModel):
    conversation_id: str
    machine_id: str
    understanding: str
    relevant_machine_information: list[str]
    evidence: list[dict]
    analysis: str
    possible_explanations: list[str]
    missing_information: list[str]
    suggested_next_steps: list[str]
    confidence: str
    runtime_mode: str
    refused_due_to_missing_evidence: bool
    injection_blocked: bool = False


class IncidentCreate(BaseModel):
    machine_id: str
    title: str = Field(min_length=3, max_length=240)
    reported_symptom: str = Field(min_length=5)
    severity: str = Field(default="high", pattern="^(critical|high|medium|low)$")
    assigned_engineer: str | None = None
    related_alarm_code: str | None = None
    related_signals: str | None = None


class IncidentUpdate(BaseModel):
    assigned_engineer: str | None = None
    severity: str | None = Field(default=None, pattern="^(critical|high|medium|low)$")
    status: str | None = Field(default=None, pattern="^(open|investigating|resolved)$")


class IncidentNoteCreate(BaseModel):
    note: str = Field(min_length=3)
    is_verified_observation: bool = True


class IncidentConfirmRequest(BaseModel):
    engineer_finding: str = Field(min_length=3)
    confirmed_cause: str = Field(min_length=3)
    corrective_action: str = Field(min_length=3)
    mark_resolved: bool = True


class IncidentEventResponse(BaseModel):
    id: str
    event_type: str
    author_name: str
    is_confirmed_knowledge: bool
    content: str
    citations_json: list
    created_at: datetime


class IncidentResponse(BaseModel):
    id: str
    machine_id: str
    machine_code: str | None = None
    incident_code: str
    title: str
    reported_symptom: str
    severity: str
    status: str
    assigned_engineer: str | None = None
    related_alarm_code: str | None = None
    related_signals: str | None = None
    ai_hypothesis_summary: str | None = None
    confirmed_cause: str | None = None
    corrective_action: str | None = None
    resolution_verified: bool
    resolved_at: datetime | None = None
    is_synthetic_demo: bool = False
    created_at: datetime
    updated_at: datetime
    events: list[IncidentEventResponse] = []


class CompareRevisionsRequest(BaseModel):
    machine_id: str
    base_revision: str = Field(min_length=1, max_length=60)
    target_revision: str = Field(min_length=1, max_length=60)
    title: str = Field(min_length=3, max_length=240)


class EngineeringChangeResponse(BaseModel):
    id: str
    machine_id: str
    change_code: str
    title: str
    base_revision: str
    target_revision: str
    summary: str
    diff_json: dict
    impact_assessment: str
    fat_sat_checklist_json: list
    author_name: str
    approved_by: str | None = None
    is_synthetic_demo: bool = False
    created_at: datetime


class ReportGenerateRequest(BaseModel):
    machine_id: str
    report_type: str = Field(
        pattern="^(machine_summary|service_report|incident_report|handover_report|engineering_change_report)$"
    )
    incident_id: str | None = None


class ReportResponse(BaseModel):
    id: str
    machine_id: str
    report_type: str
    title: str
    content_markdown: str
    sources_json: list
    generated_by: str
    created_at: datetime
