import uuid
from datetime import datetime, UTC
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.machine import Machine
from app.models.operations import Incident, IncidentEvent
from app.schemas.operations import (
    IncidentConfirmRequest,
    IncidentCreate,
    IncidentEventResponse,
    IncidentNoteCreate,
    IncidentResponse,
    IncidentUpdate,
)
from app.services.ai_engine import investigate_machine_incident

router = APIRouter(prefix="/incidents", tags=["incidents"])


def _to_response(db: Session, inc: Incident, include_events: bool = True) -> IncidentResponse:
    machine = db.get(Machine, inc.machine_id)
    events = (
        db.scalars(
            select(IncidentEvent)
            .where(IncidentEvent.incident_id == inc.id)
            .order_by(IncidentEvent.created_at.asc())
        ).all()
        if include_events
        else []
    )
    return IncidentResponse(
        id=str(inc.id),
        machine_id=str(inc.machine_id),
        machine_code=machine.machine_code if machine else None,
        incident_code=inc.incident_code,
        title=inc.title,
        reported_symptom=inc.reported_symptom,
        severity=inc.severity,
        status=inc.status,
        assigned_engineer=inc.assigned_engineer,
        related_alarm_code=inc.related_alarm_code,
        related_signals=inc.related_signals,
        ai_hypothesis_summary=inc.ai_hypothesis_summary,
        confirmed_cause=inc.confirmed_cause,
        corrective_action=inc.corrective_action,
        resolution_verified=inc.resolution_verified,
        resolved_at=inc.resolved_at,
        is_synthetic_demo=inc.is_synthetic_demo,
        created_at=inc.created_at,
        updated_at=inc.updated_at,
        events=[
            IncidentEventResponse(
                id=str(ev.id),
                event_type=ev.event_type,
                author_name=ev.author_name,
                is_confirmed_knowledge=ev.is_confirmed_knowledge,
                content=ev.content,
                citations_json=ev.citations_json,
                created_at=ev.created_at,
            )
            for ev in events
        ],
    )


@router.get("", response_model=list[IncidentResponse])
def list_incidents(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    machine_id: uuid.UUID | None = Query(default=None),
) -> list[IncidentResponse]:
    stmt = select(Incident).where(Incident.organization_id == ctx.organization_id)
    if machine_id:
        stmt = stmt.where(Incident.machine_id == machine_id)
    items = db.scalars(stmt.order_by(Incident.created_at.desc())).all()
    return [_to_response(db, inc, include_events=True) for inc in items]


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentResponse:
    ctx.require_permission("write")
    try:
        m_uuid = uuid.UUID(payload.machine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="machine_id must be a valid UUID") from None

    machine = db.scalar(
        select(Machine).where(Machine.id == m_uuid, Machine.organization_id == ctx.organization_id)
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found in this organization")

    count = (
        db.query(Incident)
        .filter(Incident.organization_id == ctx.organization_id)
        .count()
    )
    code = f"INC-2026-{count + 100:03d}"

    inc = Incident(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        incident_code=code,
        title=payload.title,
        reported_symptom=payload.reported_symptom,
        severity=payload.severity,
        status="open",
        assigned_engineer=payload.assigned_engineer or ctx.user.full_name,
        related_alarm_code=payload.related_alarm_code,
        related_signals=payload.related_signals,
        is_synthetic_demo=machine.is_synthetic_demo,
    )
    db.add(inc)
    db.flush()

    db.add(
        IncidentEvent(
            organization_id=ctx.organization_id,
            incident_id=inc.id,
            event_type="reported",
            author_name=ctx.user.full_name,
            is_confirmed_knowledge=False,
            content=payload.reported_symptom,
        )
    )
    record_audit_event(
        db,
        action="incident.create",
        resource_type="incident",
        resource_id=str(inc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"incident_code": code, "severity": payload.severity},
    )
    db.commit()
    db.refresh(inc)
    return _to_response(db, inc)


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(
    incident_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentResponse:
    inc = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == ctx.organization_id
        )
    )
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return _to_response(db, inc)


@router.patch("/{incident_id}", response_model=IncidentResponse)
def update_incident(
    incident_id: uuid.UUID,
    payload: IncidentUpdate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentResponse:
    ctx.require_permission("write")
    inc = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == ctx.organization_id
        )
    )
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(inc, k, v)
    record_audit_event(
        db,
        action="incident.update",
        resource_type="incident",
        resource_id=str(inc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata=payload.model_dump(exclude_unset=True),
    )
    db.commit()
    db.refresh(inc)
    return _to_response(db, inc)


@router.post("/{incident_id}/notes", response_model=IncidentResponse)
def add_incident_note(
    incident_id: uuid.UUID,
    payload: IncidentNoteCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentResponse:
    ctx.require_permission("write")
    inc = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == ctx.organization_id
        )
    )
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    db.add(
        IncidentEvent(
            organization_id=ctx.organization_id,
            incident_id=inc.id,
            event_type="engineer_finding" if payload.is_verified_observation else "note",
            author_name=ctx.user.full_name,
            is_confirmed_knowledge=payload.is_verified_observation,
            content=payload.note,
        )
    )
    if inc.status == "open":
        inc.status = "investigating"
    db.commit()
    db.refresh(inc)
    return _to_response(db, inc)


@router.post("/{incident_id}/investigate")
def run_incident_investigation(
    incident_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    inc = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == ctx.organization_id
        )
    )
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    investigation = investigate_machine_incident(
        db,
        organization_id=ctx.organization_id,
        incident=inc,
    )
    inc.ai_hypothesis_summary = " | ".join(investigation["possible_causes_unconfirmed"][:2])
    if inc.status == "open":
        inc.status = "investigating"

    db.add(
        IncidentEvent(
            organization_id=ctx.organization_id,
            incident_id=inc.id,
            event_type="ai_investigation",
            author_name="ForgeTrace Troubleshooting Intelligence",
            is_confirmed_knowledge=False,
            content=(
                "UNCONFIRMED AI DIAGNOSTIC WORKFLOW: "
                + (inc.ai_hypothesis_summary or "")
                + f" | Historical Memory Matches: {len(investigation['historical_memory_matches'])}"
            ),
            citations_json=investigation["citations"],
        )
    )
    record_audit_event(
        db,
        action="incident.investigate",
        resource_type="incident",
        resource_id=str(inc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
    )
    db.commit()
    return investigation


@router.post("/{incident_id}/confirm", response_model=IncidentResponse)
def confirm_incident_resolution(
    incident_id: uuid.UUID,
    payload: IncidentConfirmRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> IncidentResponse:
    """Confirm engineer-verified cause & corrective action into Permanent Machine Memory."""
    ctx.require_permission("confirm_incident")
    inc = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == ctx.organization_id
        )
    )
    if inc is None:
        raise HTTPException(status_code=404, detail="Incident not found")

    inc.confirmed_cause = payload.confirmed_cause
    inc.corrective_action = payload.corrective_action
    inc.resolution_verified = True
    inc.resolved_by_user_id = ctx.user.id
    if payload.mark_resolved:
        inc.status = "resolved"
        inc.resolved_at = datetime.now(UTC)

    db.add(
        IncidentEvent(
            organization_id=ctx.organization_id,
            incident_id=inc.id,
            event_type="engineer_finding",
            author_name=ctx.user.full_name,
            is_confirmed_knowledge=True,
            content=payload.engineer_finding,
        )
    )
    db.add(
        IncidentEvent(
            organization_id=ctx.organization_id,
            incident_id=inc.id,
            event_type="resolved",
            author_name=ctx.user.full_name,
            is_confirmed_knowledge=True,
            content=f"VERIFIED PERMANENT MEMORY — Cause: {payload.confirmed_cause} | Action: {payload.corrective_action}",
        )
    )
    record_audit_event(
        db,
        action="incident.confirm_resolution",
        resource_type="incident",
        resource_id=str(inc.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"incident_code": inc.incident_code},
    )
    db.commit()
    db.refresh(inc)
    return _to_response(db, inc)
