import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.intelligence import GeneratedReport
from app.schemas.operations import ReportGenerateRequest, ReportResponse
from app.services.reporting import generate_technical_report

router = APIRouter(prefix="/reports", tags=["reports"])


def _to_response(r: GeneratedReport) -> ReportResponse:
    return ReportResponse(
        id=str(r.id),
        machine_id=str(r.machine_id),
        report_type=r.report_type,
        title=r.title,
        content_markdown=r.content_markdown,
        sources_json=r.sources_json,
        generated_by=r.generated_by,
        created_at=r.created_at,
    )


@router.get("", response_model=list[ReportResponse])
def list_reports(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    machine_id: uuid.UUID | None = Query(default=None),
) -> list[ReportResponse]:
    stmt = select(GeneratedReport).where(GeneratedReport.organization_id == ctx.organization_id)
    if machine_id:
        stmt = stmt.where(GeneratedReport.machine_id == machine_id)
    rows = db.scalars(stmt.order_by(GeneratedReport.created_at.desc())).all()
    return [_to_response(r) for r in rows]


@router.post("/generate", response_model=ReportResponse, status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ReportGenerateRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> ReportResponse:
    ctx.require_permission("read")
    try:
        m_uuid = uuid.UUID(payload.machine_id)
        inc_uuid = uuid.UUID(payload.incident_id) if payload.incident_id else None
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid UUID format") from None

    try:
        report = generate_technical_report(
            db,
            organization_id=ctx.organization_id,
            machine_id=m_uuid,
            report_type=payload.report_type,
            generated_by=ctx.user.full_name,
            incident_id=inc_uuid,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from None

    record_audit_event(
        db,
        action="report.generate",
        resource_type="report",
        resource_id=str(report.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"report_type": payload.report_type},
    )
    db.commit()
    db.refresh(report)
    return _to_response(report)
