import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.audit import AuditLog
from app.models.document import Document
from app.models.machine import (
    AlarmDefinition,
    Component,
    ComponentRelationship,
    IOMapping,
    Machine,
    MachineSignal,
)
from app.models.operations import (
    EngineeringChange,
    Incident,
    MaintenanceRecord,
    QualityRecord,
)
from app.schemas.machine import (
    AlarmCreate,
    AlarmResponse,
    ComponentCreate,
    ComponentResponse,
    IOMappingResponse,
    MachineCreate,
    MachineResponse,
    MachineUpdate,
    MaintenanceCreate,
    MaintenanceResponse,
    QualityCreate,
    QualityResponse,
    RelationshipCreate,
    RelationshipResponse,
    SignalCreate,
)

router = APIRouter(prefix="/machines", tags=["machines"])


def _get_machine_or_404(db: Session, organization_id: uuid.UUID, machine_id: uuid.UUID) -> Machine:
    machine = db.scalar(
        select(Machine).where(
            Machine.id == machine_id,
            Machine.organization_id == organization_id,
        )
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found in this organization")
    return machine


def _machine_to_response(db: Session, machine: Machine) -> MachineResponse:
    comp_count = db.scalar(
        select(func.count(Component.id)).where(Component.machine_id == machine.id)
    ) or 0
    doc_count = db.scalar(
        select(func.count(Document.id)).where(Document.machine_id == machine.id)
    ) or 0
    open_inc_count = db.scalar(
        select(func.count(Incident.id)).where(
            Incident.machine_id == machine.id,
            Incident.status != "resolved",
        )
    ) or 0
    return MachineResponse(
        id=str(machine.id),
        organization_id=str(machine.organization_id),
        project_id=str(machine.project_id) if machine.project_id else None,
        machine_code=machine.machine_code,
        name=machine.name,
        manufacturer=machine.manufacturer,
        model=machine.model,
        serial_number=machine.serial_number,
        machine_category=machine.machine_category,
        site=machine.site,
        customer=machine.customer,
        installation_date=machine.installation_date,
        commissioning_status=machine.commissioning_status,
        description=machine.description,
        plc_manufacturer=machine.plc_manufacturer,
        plc_model=machine.plc_model,
        hmi_model=machine.hmi_model,
        vision_system=machine.vision_system,
        robot_model=machine.robot_model,
        network_protocols=machine.network_protocols,
        is_synthetic_demo=machine.is_synthetic_demo,
        component_count=int(comp_count),
        document_count=int(doc_count),
        open_incident_count=int(open_inc_count),
        updated_at=machine.updated_at,
    )


@router.get("", response_model=list[MachineResponse])
def list_machines(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[MachineResponse]:
    machines = db.scalars(
        select(Machine)
        .where(Machine.organization_id == ctx.organization_id)
        .order_by(Machine.updated_at.desc())
    ).all()
    return [_machine_to_response(db, m) for m in machines]


@router.post("", response_model=MachineResponse, status_code=status.HTTP_201_CREATED)
def create_machine(
    payload: MachineCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> MachineResponse:
    ctx.require_permission("write")
    data = payload.model_dump()
    proj_id = data.pop("project_id", None)
    machine = Machine(
        organization_id=ctx.organization_id,
        project_id=uuid.UUID(proj_id) if proj_id else None,
        **data,
    )
    db.add(machine)
    db.flush()
    record_audit_event(
        db,
        action="machine.create",
        resource_type="machine",
        resource_id=str(machine.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"machine_code": machine.machine_code},
    )
    db.commit()
    db.refresh(machine)
    return _machine_to_response(db, machine)


@router.get("/{machine_id}")
def get_machine_passport(
    machine_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Return the complete Machine Passport workspace payload."""
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)

    components = db.scalars(
        select(Component)
        .where(Component.organization_id == ctx.organization_id, Component.machine_id == machine.id)
        .order_by(Component.component_code.asc())
    ).all()
    comp_map = {c.id: c.name for c in components}

    relationships = db.scalars(
        select(ComponentRelationship).where(
            ComponentRelationship.organization_id == ctx.organization_id,
            ComponentRelationship.machine_id == machine.id,
        )
    ).all()

    io_mappings = db.scalars(
        select(IOMapping)
        .where(IOMapping.organization_id == ctx.organization_id, IOMapping.machine_id == machine.id)
        .order_by(IOMapping.revision_tag.desc(), IOMapping.plc_address.asc())
    ).all()

    alarms = db.scalars(
        select(AlarmDefinition)
        .where(
            AlarmDefinition.organization_id == ctx.organization_id,
            AlarmDefinition.machine_id == machine.id,
        )
        .order_by(AlarmDefinition.alarm_code.asc())
    ).all()

    documents = db.scalars(
        select(Document)
        .where(Document.organization_id == ctx.organization_id, Document.machine_id == machine.id)
        .order_by(Document.updated_at.desc())
    ).all()

    incidents = db.scalars(
        select(Incident)
        .where(Incident.organization_id == ctx.organization_id, Incident.machine_id == machine.id)
        .order_by(Incident.created_at.desc())
    ).all()

    maintenance = db.scalars(
        select(MaintenanceRecord)
        .where(
            MaintenanceRecord.organization_id == ctx.organization_id,
            MaintenanceRecord.machine_id == machine.id,
        )
        .order_by(MaintenanceRecord.performed_at.desc())
    ).all()

    changes = db.scalars(
        select(EngineeringChange)
        .where(
            EngineeringChange.organization_id == ctx.organization_id,
            EngineeringChange.machine_id == machine.id,
        )
        .order_by(EngineeringChange.created_at.desc())
    ).all()

    quality = db.scalars(
        select(QualityRecord)
        .where(
            QualityRecord.organization_id == ctx.organization_id,
            QualityRecord.machine_id == machine.id,
        )
        .order_by(QualityRecord.recorded_at.desc())
    ).all()

    audit_events = db.scalars(
        select(AuditLog)
        .where(
            AuditLog.organization_id == ctx.organization_id,
            AuditLog.resource_id == str(machine.id),
        )
        .order_by(AuditLog.created_at.desc())
        .limit(20)
    ).all()

    return {
        "machine": _machine_to_response(db, machine).model_dump(),
        "components": [
            ComponentResponse(
                id=str(c.id),
                machine_id=str(c.machine_id),
                component_code=c.component_code,
                name=c.name,
                category=c.category,
                manufacturer=c.manufacturer,
                model=c.model,
                serial_number=c.serial_number,
                firmware_version=c.firmware_version,
                ip_address=c.ip_address,
                notes=c.notes,
                is_synthetic_demo=c.is_synthetic_demo,
            ).model_dump()
            for c in components
        ],
        "relationships": [
            RelationshipResponse(
                id=str(r.id),
                machine_id=str(r.machine_id),
                source_component_id=str(r.source_component_id),
                target_component_id=str(r.target_component_id),
                source_component_name=comp_map.get(r.source_component_id, "Unknown"),
                target_component_name=comp_map.get(r.target_component_id, "Unknown"),
                relationship_type=r.relationship_type,
                protocol_or_signal=r.protocol_or_signal,
                evidence_source=r.evidence_source,
                notes=r.notes,
            ).model_dump()
            for r in relationships
        ],
        "io_mappings": [
            IOMappingResponse(
                id=str(io.id),
                revision_tag=io.revision_tag,
                plc_address=io.plc_address,
                signal_name=io.signal_name,
                direction=io.direction,
                device_name=io.device_name,
                channel_or_terminal=io.channel_or_terminal,
                description=io.description,
                source_location=io.source_location,
            ).model_dump()
            for io in io_mappings
        ],
        "alarms": [
            AlarmResponse(
                id=str(a.id),
                alarm_code=a.alarm_code,
                severity=a.severity,
                title=a.title,
                description=a.description,
                probable_causes=a.probable_causes,
                recommended_checks=a.recommended_checks,
                source_location=a.source_location,
            ).model_dump()
            for a in alarms
        ],
        "documents": [
            {
                "id": str(d.id),
                "title": d.title,
                "doc_type": d.doc_type,
                "current_version": d.current_version,
                "ingestion_status": d.ingestion_status,
                "is_synthetic_demo": d.is_synthetic_demo,
                "updated_at": d.updated_at.isoformat(),
            }
            for d in documents
        ],
        "incidents": [
            {
                "id": str(i.id),
                "incident_code": i.incident_code,
                "title": i.title,
                "reported_symptom": i.reported_symptom,
                "severity": i.severity,
                "status": i.status,
                "assigned_engineer": i.assigned_engineer,
                "confirmed_cause": i.confirmed_cause,
                "corrective_action": i.corrective_action,
                "resolution_verified": i.resolution_verified,
                "is_synthetic_demo": i.is_synthetic_demo,
                "created_at": i.created_at.isoformat(),
            }
            for i in incidents
        ],
        "maintenance_records": [
            MaintenanceResponse(
                id=str(m.id),
                machine_id=str(m.machine_id),
                record_type=m.record_type,
                title=m.title,
                performed_by=m.performed_by,
                performed_at=m.performed_at,
                parts_replaced=m.parts_replaced,
                notes=m.notes,
                status=m.status,
                is_synthetic_demo=m.is_synthetic_demo,
            ).model_dump()
            for m in maintenance
        ],
        "engineering_changes": [
            {
                "id": str(ch.id),
                "change_code": ch.change_code,
                "title": ch.title,
                "base_revision": ch.base_revision,
                "target_revision": ch.target_revision,
                "summary": ch.summary,
                "diff_json": ch.diff_json,
                "impact_assessment": ch.impact_assessment,
                "fat_sat_checklist_json": ch.fat_sat_checklist_json,
                "author_name": ch.author_name,
                "created_at": ch.created_at.isoformat(),
            }
            for ch in changes
        ],
        "quality_records": [
            QualityResponse(
                id=str(q.id),
                machine_id=str(q.machine_id),
                batch_code=q.batch_code,
                defect_category=q.defect_category,
                inspection_station=q.inspection_station,
                defect_count=q.defect_count,
                sample_size=q.sample_size,
                notes=q.notes,
                recorded_at=q.recorded_at,
                is_synthetic_demo=q.is_synthetic_demo,
            ).model_dump()
            for q in quality
        ],
        "history": [
            {
                "id": str(ev.id),
                "action": ev.action,
                "metadata": ev.metadata_json,
                "created_at": ev.created_at.isoformat(),
            }
            for ev in audit_events
        ],
    }


@router.patch("/{machine_id}", response_model=MachineResponse)
def update_machine(
    machine_id: uuid.UUID,
    payload: MachineUpdate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> MachineResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(machine, k, v)
    record_audit_event(
        db,
        action="machine.update",
        resource_type="machine",
        resource_id=str(machine.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
    )
    db.commit()
    db.refresh(machine)
    return _machine_to_response(db, machine)


@router.delete("/{machine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_machine(
    machine_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("delete")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    record_audit_event(
        db,
        action="machine.delete",
        resource_type="machine",
        resource_id=str(machine.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"machine_code": machine.machine_code},
    )
    db.delete(machine)
    db.commit()


@router.post("/{machine_id}/components", response_model=ComponentResponse, status_code=201)
def add_component(
    machine_id: uuid.UUID,
    payload: ComponentCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> ComponentResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    comp = Component(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        is_synthetic_demo=machine.is_synthetic_demo,
        **payload.model_dump(),
    )
    db.add(comp)
    db.flush()
    record_audit_event(
        db,
        action="component.create",
        resource_type="machine",
        resource_id=str(machine.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"component_code": comp.component_code, "name": comp.name},
    )
    db.commit()
    db.refresh(comp)
    return ComponentResponse(
        id=str(comp.id),
        machine_id=str(comp.machine_id),
        is_synthetic_demo=comp.is_synthetic_demo,
        **payload.model_dump(),
    )


@router.delete("/{machine_id}/components/{component_id}", status_code=204)
def delete_component(
    machine_id: uuid.UUID,
    component_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("write")
    _get_machine_or_404(db, ctx.organization_id, machine_id)
    comp = db.scalar(
        select(Component).where(
            Component.id == component_id,
            Component.machine_id == machine_id,
            Component.organization_id == ctx.organization_id,
        )
    )
    if comp is None:
        raise HTTPException(status_code=404, detail="Component not found")
    db.delete(comp)
    db.commit()


@router.post("/{machine_id}/relationships", response_model=RelationshipResponse, status_code=201)
def add_relationship(
    machine_id: uuid.UUID,
    payload: RelationshipCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> RelationshipResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    src = db.scalar(
        select(Component).where(
            Component.id == uuid.UUID(payload.source_component_id),
            Component.machine_id == machine.id,
        )
    )
    dst = db.scalar(
        select(Component).where(
            Component.id == uuid.UUID(payload.target_component_id),
            Component.machine_id == machine.id,
        )
    )
    if src is None or dst is None:
        raise HTTPException(status_code=404, detail="Source or target component not found on machine")

    rel = ComponentRelationship(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        source_component_id=src.id,
        target_component_id=dst.id,
        relationship_type=payload.relationship_type,
        protocol_or_signal=payload.protocol_or_signal,
        evidence_source=payload.evidence_source,
        notes=payload.notes,
    )
    db.add(rel)
    db.commit()
    db.refresh(rel)
    return RelationshipResponse(
        id=str(rel.id),
        machine_id=str(machine.id),
        source_component_id=str(src.id),
        target_component_id=str(dst.id),
        source_component_name=src.name,
        target_component_name=dst.name,
        relationship_type=rel.relationship_type,
        protocol_or_signal=rel.protocol_or_signal,
        evidence_source=rel.evidence_source,
        notes=rel.notes,
    )


@router.post("/{machine_id}/signals", status_code=201)
def add_signal(
    machine_id: uuid.UUID,
    payload: SignalCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    sig = MachineSignal(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        **payload.model_dump(),
    )
    io_row = IOMapping(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        revision_tag=payload.revision_tag,
        plc_address=payload.address,
        signal_name=payload.tag_name,
        direction=payload.direction,
        device_name="Manual Signal Registry",
        description=payload.description,
        source_location=payload.source_location,
    )
    db.add(sig)
    db.add(io_row)
    db.commit()
    return {"id": str(sig.id), "tag_name": sig.tag_name, "address": sig.address}


@router.delete("/{machine_id}/io/{io_id}", status_code=204)
def delete_io_mapping(
    machine_id: uuid.UUID,
    io_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("write")
    _get_machine_or_404(db, ctx.organization_id, machine_id)
    io_row = db.scalar(
        select(IOMapping).where(
            IOMapping.id == io_id,
            IOMapping.machine_id == machine_id,
            IOMapping.organization_id == ctx.organization_id,
        )
    )
    if io_row is None:
        raise HTTPException(status_code=404, detail="I/O mapping not found")
    db.delete(io_row)
    db.commit()


@router.delete("/{machine_id}/relationships/{relationship_id}", status_code=204)
def delete_relationship(
    machine_id: uuid.UUID,
    relationship_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("write")
    _get_machine_or_404(db, ctx.organization_id, machine_id)
    rel = db.scalar(
        select(ComponentRelationship).where(
            ComponentRelationship.id == relationship_id,
            ComponentRelationship.machine_id == machine_id,
            ComponentRelationship.organization_id == ctx.organization_id,
        )
    )
    if rel is None:
        raise HTTPException(status_code=404, detail="Relationship not found")
    db.delete(rel)
    db.commit()


@router.post("/{machine_id}/alarms", response_model=AlarmResponse, status_code=201)
def add_alarm(
    machine_id: uuid.UUID,
    payload: AlarmCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> AlarmResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    alarm = AlarmDefinition(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        **payload.model_dump(),
    )
    db.add(alarm)
    db.flush()
    record_audit_event(
        db,
        action="alarm.create",
        resource_type="machine",
        resource_id=str(machine.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"alarm_code": alarm.alarm_code},
    )
    db.commit()
    db.refresh(alarm)
    return AlarmResponse(
        id=str(alarm.id),
        alarm_code=alarm.alarm_code,
        severity=alarm.severity,
        title=alarm.title,
        description=alarm.description,
        probable_causes=alarm.probable_causes,
        recommended_checks=alarm.recommended_checks,
        source_location=alarm.source_location,
    )


@router.delete("/{machine_id}/alarms/{alarm_id}", status_code=204)
def delete_alarm(
    machine_id: uuid.UUID,
    alarm_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("write")
    _get_machine_or_404(db, ctx.organization_id, machine_id)
    alarm = db.scalar(
        select(AlarmDefinition).where(
            AlarmDefinition.id == alarm_id,
            AlarmDefinition.machine_id == machine_id,
            AlarmDefinition.organization_id == ctx.organization_id,
        )
    )
    if alarm is None:
        raise HTTPException(status_code=404, detail="Alarm not found")
    db.delete(alarm)
    db.commit()


@router.post("/{machine_id}/maintenance", response_model=MaintenanceResponse, status_code=201)
def add_maintenance(
    machine_id: uuid.UUID,
    payload: MaintenanceCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> MaintenanceResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    rec = MaintenanceRecord(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        is_synthetic_demo=machine.is_synthetic_demo,
        **payload.model_dump(),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return MaintenanceResponse(
        id=str(rec.id),
        machine_id=str(rec.machine_id),
        performed_at=rec.performed_at,
        is_synthetic_demo=rec.is_synthetic_demo,
        **payload.model_dump(),
    )


@router.post("/{machine_id}/quality", response_model=QualityResponse, status_code=201)
def add_quality_record(
    machine_id: uuid.UUID,
    payload: QualityCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> QualityResponse:
    ctx.require_permission("write")
    machine = _get_machine_or_404(db, ctx.organization_id, machine_id)
    rec = QualityRecord(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        is_synthetic_demo=machine.is_synthetic_demo,
        **payload.model_dump(),
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return QualityResponse(
        id=str(rec.id),
        machine_id=str(rec.machine_id),
        recorded_at=rec.recorded_at,
        is_synthetic_demo=rec.is_synthetic_demo,
        **payload.model_dump(),
    )
