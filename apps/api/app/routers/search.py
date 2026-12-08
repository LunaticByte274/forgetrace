from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.document import Document, DocumentChunk
from app.models.machine import AlarmDefinition, Component, IOMapping, Machine
from app.models.operations import Incident

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
def global_search(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    q: str = Query(min_length=1, max_length=200),
) -> dict:
    """Tenant-scoped engineering search across machines, components, I/O tags, alarms, docs & incidents."""
    term = q.strip().lower()
    org_id = ctx.organization_id

    machines = [
        {
            "id": str(m.id),
            "machine_code": m.machine_code,
            "name": m.name,
            "subtitle": f"{m.plc_model or ''} • {m.vision_system or m.robot_model or ''}".strip(" •"),
            "href": f"/machines/{m.id}",
        }
        for m in db.scalars(select(Machine).where(Machine.organization_id == org_id)).all()
        if term
        in f"{m.machine_code} {m.name} {m.plc_model or ''} {m.vision_system or ''} {m.robot_model or ''} {m.site or ''}".lower()
    ][:8]

    io_hits = [
        {
            "id": str(io.id),
            "machine_id": str(io.machine_id),
            "plc_address": io.plc_address,
            "signal_name": io.signal_name,
            "device_name": io.device_name,
            "revision_tag": io.revision_tag,
            "description": io.description,
            "href": f"/machines/{io.machine_id}",
        }
        for io in db.scalars(select(IOMapping).where(IOMapping.organization_id == org_id)).all()
        if term
        in f"{io.plc_address} {io.signal_name} {io.device_name} {io.description}".lower()
    ][:10]

    alarm_hits = [
        {
            "id": str(a.id),
            "machine_id": str(a.machine_id),
            "alarm_code": a.alarm_code,
            "severity": a.severity,
            "title": a.title,
            "href": f"/machines/{a.machine_id}",
        }
        for a in db.scalars(
            select(AlarmDefinition).where(AlarmDefinition.organization_id == org_id)
        ).all()
        if term in f"{a.alarm_code} {a.title} {a.description}".lower()
    ][:8]

    incident_hits = [
        {
            "id": str(i.id),
            "machine_id": str(i.machine_id),
            "incident_code": i.incident_code,
            "title": i.title,
            "status": i.status,
            "resolution_verified": i.resolution_verified,
            "href": "/troubleshooting",
        }
        for i in db.scalars(select(Incident).where(Incident.organization_id == org_id)).all()
        if term
        in f"{i.incident_code} {i.title} {i.reported_symptom} {i.confirmed_cause or ''}".lower()
    ][:8]

    doc_hits = [
        {
            "id": str(d.id),
            "machine_id": str(d.machine_id),
            "title": d.title,
            "doc_type": d.doc_type,
            "href": "/documents",
        }
        for d in db.scalars(select(Document).where(Document.organization_id == org_id)).all()
        if term in f"{d.title} {d.doc_type}".lower()
    ][:8]

    comp_hits = [
        {
            "id": str(c.id),
            "machine_id": str(c.machine_id),
            "component_code": c.component_code,
            "name": c.name,
            "category": c.category,
            "model": c.model,
            "href": f"/machines/{c.machine_id}",
        }
        for c in db.scalars(select(Component).where(Component.organization_id == org_id)).all()
        if term in f"{c.component_code} {c.name} {c.manufacturer or ''} {c.model or ''}".lower()
    ][:8]

    chunk_hits = []
    if not doc_hits:
        for ch in db.scalars(
            select(DocumentChunk).where(DocumentChunk.organization_id == org_id).limit(100)
        ).all():
            if term in ch.content.lower():
                chunk_hits.append(
                    {
                        "id": str(ch.id),
                        "machine_id": str(ch.machine_id),
                        "excerpt": ch.content[:180],
                        "location": ch.section_heading or f"Chunk #{ch.chunk_index + 1}",
                        "href": "/documents",
                    }
                )
            if len(chunk_hits) >= 5:
                break

    return {
        "query": q,
        "machines": machines,
        "components": comp_hits,
        "io_mappings": io_hits,
        "alarms": alarm_hits,
        "incidents": incident_hits,
        "documents": doc_hits,
        "chunk_matches": chunk_hits,
    }
