from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.audit import AuditLog
from app.models.document import Document, DocumentChunk
from app.models.intelligence import GeneratedReport
from app.models.machine import IOMapping, Machine
from app.models.operations import EngineeringChange, Incident, QualityRecord
from app.models.user import User

router = APIRouter(tags=["overview"])


@router.get("/overview")
def get_overview(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Real organization-scoped operational overview derived strictly from DB state."""
    org_id = ctx.organization_id
    settings = get_settings()

    machine_count = db.scalar(
        select(func.count(Machine.id)).where(Machine.organization_id == org_id)
    ) or 0
    open_incident_count = db.scalar(
        select(func.count(Incident.id)).where(
            Incident.organization_id == org_id, Incident.status != "resolved"
        )
    ) or 0
    verified_memory_count = db.scalar(
        select(func.count(Incident.id)).where(
            Incident.organization_id == org_id, Incident.resolution_verified.is_(True)
        )
    ) or 0
    doc_count = db.scalar(
        select(func.count(Document.id)).where(Document.organization_id == org_id)
    ) or 0
    chunk_count = db.scalar(
        select(func.count(DocumentChunk.id)).where(DocumentChunk.organization_id == org_id)
    ) or 0
    io_count = db.scalar(
        select(func.count(IOMapping.id)).where(IOMapping.organization_id == org_id)
    ) or 0
    change_count = db.scalar(
        select(func.count(EngineeringChange.id)).where(EngineeringChange.organization_id == org_id)
    ) or 0
    report_count = db.scalar(
        select(func.count(GeneratedReport.id)).where(GeneratedReport.organization_id == org_id)
    ) or 0

    recent_machines = db.scalars(
        select(Machine)
        .where(Machine.organization_id == org_id)
        .order_by(Machine.updated_at.desc())
        .limit(5)
    ).all()
    recent_incidents = db.scalars(
        select(Incident)
        .where(Incident.organization_id == org_id)
        .order_by(Incident.updated_at.desc())
        .limit(5)
    ).all()
    recent_docs = db.scalars(
        select(Document)
        .where(Document.organization_id == org_id)
        .order_by(Document.updated_at.desc())
        .limit(5)
    ).all()
    recent_audit = db.scalars(
        select(AuditLog)
        .where(AuditLog.organization_id == org_id)
        .order_by(AuditLog.created_at.desc())
        .limit(8)
    ).all()

    return {
        "metrics": {
            "registered_machines": int(machine_count),
            "active_incidents": int(open_incident_count),
            "verified_memory_incidents": int(verified_memory_count),
            "documents_indexed": int(doc_count),
            "knowledge_chunks": int(chunk_count),
            "io_points_indexed": int(io_count),
            "engineering_changes": int(change_count),
            "generated_reports": int(report_count),
        },
        "runtime": {
            "ai_runtime_mode": "openai-grounded" if settings.openai_api_key.strip() else "local-grounded-retrieval",
            "safety_boundary": "read-only",
            "tenant_isolation": "enforced",
        },
        "recent_machines": [
            {
                "id": str(m.id),
                "machine_code": m.machine_code,
                "name": m.name,
                "plc_model": m.plc_model,
                "vision_system": m.vision_system,
                "commissioning_status": m.commissioning_status,
                "is_synthetic_demo": m.is_synthetic_demo,
                "updated_at": m.updated_at.isoformat(),
            }
            for m in recent_machines
        ],
        "recent_incidents": [
            {
                "id": str(i.id),
                "machine_id": str(i.machine_id),
                "incident_code": i.incident_code,
                "title": i.title,
                "severity": i.severity,
                "status": i.status,
                "resolution_verified": i.resolution_verified,
                "is_synthetic_demo": i.is_synthetic_demo,
                "created_at": i.created_at.isoformat(),
            }
            for i in recent_incidents
        ],
        "recent_documents": [
            {
                "id": str(d.id),
                "machine_id": str(d.machine_id),
                "title": d.title,
                "doc_type": d.doc_type,
                "current_version": d.current_version,
                "ingestion_status": d.ingestion_status,
                "is_synthetic_demo": d.is_synthetic_demo,
            }
            for d in recent_docs
        ],
        "recent_activity": [
            {
                "id": str(a.id),
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "metadata": a.metadata_json,
                "created_at": a.created_at.isoformat(),
            }
            for a in recent_audit
        ],
    }


@router.get("/analytics")
def get_analytics(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Real database-backed analytics across fleet commissioning, incidents, docs, and quality."""
    org_id = ctx.organization_id
    machines = list(db.scalars(select(Machine).where(Machine.organization_id == org_id)).all())
    incidents = list(db.scalars(select(Incident).where(Incident.organization_id == org_id)).all())
    docs = list(db.scalars(select(Document).where(Document.organization_id == org_id)).all())
    quality = list(
        db.scalars(select(QualityRecord).where(QualityRecord.organization_id == org_id)).all()
    )

    commissioning_breakdown: dict[str, int] = {}
    for m in machines:
        commissioning_breakdown[m.commissioning_status] = (
            commissioning_breakdown.get(m.commissioning_status, 0) + 1
        )

    incident_severity: dict[str, int] = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    incident_status: dict[str, int] = {"open": 0, "investigating": 0, "resolved": 0}
    for inc in incidents:
        incident_severity[inc.severity] = incident_severity.get(inc.severity, 0) + 1
        incident_status[inc.status] = incident_status.get(inc.status, 0) + 1

    doc_health: dict[str, int] = {}
    for d in docs:
        doc_health[d.ingestion_status] = doc_health.get(d.ingestion_status, 0) + 1

    machine_lookup = {m.id: m.machine_code for m in machines}
    quality_series = [
        {
            "batch_code": q.batch_code,
            "machine_code": machine_lookup.get(q.machine_id, "—"),
            "defect_category": q.defect_category,
            "defect_count": q.defect_count,
            "sample_size": q.sample_size,
            "defect_rate_pct": round((q.defect_count / max(q.sample_size, 1)) * 100, 2),
        }
        for q in quality
    ]

    return {
        "commissioning_breakdown": commissioning_breakdown,
        "incident_severity": incident_severity,
        "incident_status": incident_status,
        "document_health": doc_health,
        "quality_series": quality_series,
    }


@router.get("/audit")
def list_audit_logs(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=40, ge=1, le=200),
) -> list[dict]:
    """Return recent security and engineering audit events for the active organization."""
    rows = db.scalars(
        select(AuditLog)
        .where(AuditLog.organization_id == ctx.organization_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ).all()
    user_ids = {r.actor_user_id for r in rows if r.actor_user_id}
    users = {
        u.id: u.full_name
        for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
    } if user_ids else {}
    return [
        {
            "id": str(r.id),
            "action": r.action,
            "resource_type": r.resource_type,
            "resource_id": r.resource_id,
            "actor_name": users.get(r.actor_user_id, "System") if r.actor_user_id else "System",
            "metadata": r.metadata_json,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
