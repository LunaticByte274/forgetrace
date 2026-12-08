import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.operations import EngineeringChange
from app.schemas.operations import CompareRevisionsRequest, EngineeringChangeResponse
from app.services.change_diff import compare_io_revisions

router = APIRouter(prefix="/changes", tags=["engineering_changes"])


def _to_response(ch: EngineeringChange) -> EngineeringChangeResponse:
    return EngineeringChangeResponse(
        id=str(ch.id),
        machine_id=str(ch.machine_id),
        change_code=ch.change_code,
        title=ch.title,
        base_revision=ch.base_revision,
        target_revision=ch.target_revision,
        summary=ch.summary,
        diff_json=ch.diff_json,
        impact_assessment=ch.impact_assessment,
        fat_sat_checklist_json=ch.fat_sat_checklist_json,
        author_name=ch.author_name,
        approved_by=ch.approved_by,
        is_synthetic_demo=ch.is_synthetic_demo,
        created_at=ch.created_at,
    )


@router.get("", response_model=list[EngineeringChangeResponse])
def list_changes(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    machine_id: uuid.UUID | None = Query(default=None),
) -> list[EngineeringChangeResponse]:
    stmt = select(EngineeringChange).where(EngineeringChange.organization_id == ctx.organization_id)
    if machine_id:
        stmt = stmt.where(EngineeringChange.machine_id == machine_id)
    rows = db.scalars(stmt.order_by(EngineeringChange.created_at.desc())).all()
    return [_to_response(r) for r in rows]


@router.post("/compare", response_model=EngineeringChangeResponse, status_code=status.HTTP_201_CREATED)
def compare_revisions(
    payload: CompareRevisionsRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> EngineeringChangeResponse:
    ctx.require_permission("write")
    try:
        m_uuid = uuid.UUID(payload.machine_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="machine_id must be a valid UUID") from None

    try:
        record = compare_io_revisions(
            db,
            organization_id=ctx.organization_id,
            machine_id=m_uuid,
            base_revision=payload.base_revision,
            target_revision=payload.target_revision,
            title=payload.title,
            author_name=ctx.user.full_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from None

    record_audit_event(
        db,
        action="engineering_change.compare",
        resource_type="engineering_change",
        resource_id=str(record.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"base": payload.base_revision, "target": payload.target_revision},
    )
    db.commit()
    db.refresh(record)
    return _to_response(record)


@router.post("/{change_id}/checklist/{test_id}/toggle", response_model=EngineeringChangeResponse)
def toggle_fat_sat_item(
    change_id: uuid.UUID,
    test_id: str,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> EngineeringChangeResponse:
    ctx.require_permission("write")
    rec = db.scalar(
        select(EngineeringChange).where(
            EngineeringChange.id == change_id,
            EngineeringChange.organization_id == ctx.organization_id,
        )
    )
    if rec is None:
        raise HTTPException(status_code=404, detail="Engineering change not found")

    updated_list = []
    found = False
    for item in rec.fat_sat_checklist_json or []:
        new_item = dict(item)
        if new_item.get("test_id") == test_id:
            found = True
            new_item["status"] = "passed" if new_item.get("status") != "passed" else "pending"
        updated_list.append(new_item)
    if not found:
        raise HTTPException(status_code=404, detail="Checklist item not found")

    rec.fat_sat_checklist_json = updated_list
    db.commit()
    db.refresh(rec)
    return _to_response(rec)


@router.post("/{change_id}/approve", response_model=EngineeringChangeResponse)
def approve_engineering_change(
    change_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> EngineeringChangeResponse:
    ctx.require_permission("confirm_incident")
    rec = db.scalar(
        select(EngineeringChange).where(
            EngineeringChange.id == change_id,
            EngineeringChange.organization_id == ctx.organization_id,
        )
    )
    if rec is None:
        raise HTTPException(status_code=404, detail="Engineering change not found")
    rec.approved_by = ctx.user.full_name
    record_audit_event(
        db,
        action="engineering_change.approve",
        resource_type="engineering_change",
        resource_id=str(rec.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"change_code": rec.change_code},
    )
    db.commit()
    db.refresh(rec)
    return _to_response(rec)
