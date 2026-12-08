from datetime import date, datetime
from pydantic import BaseModel, Field


class MachineCreate(BaseModel):
    machine_code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=2, max_length=200)
    project_id: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    machine_category: str | None = None
    site: str | None = None
    customer: str | None = None
    installation_date: date | None = None
    commissioning_status: str = "commissioned"
    description: str | None = None
    plc_manufacturer: str | None = None
    plc_model: str | None = None
    hmi_model: str | None = None
    vision_system: str | None = None
    robot_model: str | None = None
    network_protocols: str | None = None


class MachineUpdate(BaseModel):
    name: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    machine_category: str | None = None
    site: str | None = None
    customer: str | None = None
    commissioning_status: str | None = None
    description: str | None = None
    plc_manufacturer: str | None = None
    plc_model: str | None = None
    hmi_model: str | None = None
    vision_system: str | None = None
    robot_model: str | None = None
    network_protocols: str | None = None


class MachineResponse(MachineCreate):
    id: str
    organization_id: str
    is_synthetic_demo: bool = False
    component_count: int = 0
    document_count: int = 0
    open_incident_count: int = 0
    updated_at: datetime


class ComponentCreate(BaseModel):
    component_code: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=100)
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    firmware_version: str | None = None
    ip_address: str | None = None
    notes: str | None = None


class ComponentResponse(ComponentCreate):
    id: str
    machine_id: str
    is_synthetic_demo: bool = False


class RelationshipCreate(BaseModel):
    source_component_id: str
    target_component_id: str
    relationship_type: str = Field(min_length=2, max_length=120)
    protocol_or_signal: str | None = None
    evidence_source: str = Field(min_length=2, max_length=300)
    notes: str | None = None


class RelationshipResponse(RelationshipCreate):
    id: str
    machine_id: str
    source_component_name: str
    target_component_name: str


class SignalCreate(BaseModel):
    tag_name: str = Field(min_length=1, max_length=160)
    address: str = Field(min_length=1, max_length=120)
    data_type: str = "BOOL"
    direction: str = "input"
    description: str = Field(min_length=2)
    source_location: str | None = "Manual entry"
    revision_tag: str = "rev-1.1"


class IOMappingResponse(BaseModel):
    id: str
    revision_tag: str
    plc_address: str
    signal_name: str
    direction: str
    device_name: str
    channel_or_terminal: str | None = None
    description: str
    source_location: str | None = None


class AlarmCreate(BaseModel):
    alarm_code: str = Field(min_length=1, max_length=80)
    severity: str = Field(default="warning", pattern="^(critical|high|warning|medium|low)$")
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=2)
    probable_causes: str | None = None
    recommended_checks: str | None = None
    source_location: str | None = "Manual entry"


class AlarmResponse(BaseModel):
    id: str
    alarm_code: str
    severity: str
    title: str
    description: str
    probable_causes: str | None = None
    recommended_checks: str | None = None
    source_location: str | None = None


class MaintenanceCreate(BaseModel):
    record_type: str = "preventive"
    title: str = Field(min_length=2, max_length=240)
    performed_by: str = Field(min_length=2, max_length=200)
    parts_replaced: str | None = None
    notes: str | None = None
    status: str = "completed"


class MaintenanceResponse(MaintenanceCreate):
    id: str
    machine_id: str
    performed_at: datetime
    is_synthetic_demo: bool = False


class QualityCreate(BaseModel):
    batch_code: str = Field(min_length=1, max_length=80)
    defect_category: str = Field(min_length=2, max_length=120)
    inspection_station: str = Field(min_length=2, max_length=120)
    defect_count: int = Field(ge=0)
    sample_size: int = Field(gt=0)
    notes: str | None = None


class QualityResponse(QualityCreate):
    id: str
    machine_id: str
    recorded_at: datetime
    is_synthetic_demo: bool = False
