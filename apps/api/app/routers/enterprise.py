import hashlib
import hmac
import ipaddress
import json
import uuid
from datetime import datetime, UTC
from typing import Annotated
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.enterprise import AgentConfig, EnterpriseIntegration, ProductionRun
from app.models.machine import Machine
from app.models.operations import Incident, QualityRecord
from app.models.organization import Project, Site

router = APIRouter(prefix="/enterprise", tags=["phase6_enterprise"])


class SiteCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    location: str | None = None
    description: str | None = None


class AgentCreate(BaseModel):
    agent_type: str = Field(
        pattern="^(engineering|maintenance|quality|production|energy|knowledge)$"
    )
    name: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=4)
    allowed_scopes: list[str] = ["read_machines", "read_documents"]


class IntegrationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    system_type: str = Field(pattern="^(erp|mes|cmms|webhook)$")
    endpoint_url: str = Field(min_length=8, max_length=400)
    subscribed_events: list[str] = ["incident.confirmed", "report.generated"]


def _validate_webhook_url(url: str) -> None:
    parsed = urlparse(url.strip())
    if parsed.scheme.lower() not in {"https", "http"} or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Integration URL must use http:// or https://")
    host = parsed.hostname.lower()
    if host in {"169.254.169.254", "metadata.google.internal"}:
        raise HTTPException(status_code=400, detail="Endpoint blocked by SSRF guard")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local or ip.is_loopback:
            raise HTTPException(status_code=400, detail="Private/loopback webhook blocked by SSRF guard")
    except ValueError:
        pass


@router.get("/sites")
def list_sites(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict]:
    sites = db.scalars(
        select(Site)
        .where(Site.organization_id == ctx.organization_id)
        .order_by(Site.created_at.desc())
    ).all()
    m_counts = dict(
        db.execute(
            select(Machine.site_id, func.count(Machine.id))
            .where(Machine.organization_id == ctx.organization_id)
            .group_by(Machine.site_id)
        ).all()
    )
    p_counts = dict(
        db.execute(
            select(Project.site_id, func.count(Project.id))
            .where(Project.organization_id == ctx.organization_id)
            .group_by(Project.site_id)
        ).all()
    )
    return [
        {
            "id": str(s.id),
            "name": s.name,
            "location": s.location,
            "description": s.description,
            "machine_count": int(m_counts.get(s.id, 0)),
            "project_count": int(p_counts.get(s.id, 0)),
        }
        for s in sites
    ]


@router.post("/sites", status_code=status.HTTP_201_CREATED)
def create_site(
    payload: SiteCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    site = Site(
        organization_id=ctx.organization_id,
        name=payload.name,
        location=payload.location,
        description=payload.description,
    )
    db.add(site)
    db.flush()
    record_audit_event(
        db,
        action="enterprise.site_create",
        resource_type="site",
        resource_id=str(site.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"name": site.name},
    )
    db.commit()
    return {"id": str(site.id), "name": site.name, "location": site.location}


@router.delete("/sites/{site_id}", status_code=204)
def delete_site(
    site_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("delete")
    site = db.scalar(
        select(Site).where(Site.id == site_id, Site.organization_id == ctx.organization_id)
    )
    if site is None:
        raise HTTPException(status_code=404, detail="Site not found")
    db.delete(site)
    db.commit()


@router.get("/agents")
def list_agents(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict]:
    rows = db.scalars(
        select(AgentConfig)
        .where(AgentConfig.organization_id == ctx.organization_id)
        .order_by(AgentConfig.created_at.asc())
    ).all()
    return [
        {
            "id": str(a.id),
            "agent_type": a.agent_type,
            "name": a.name,
            "description": a.description,
            "allowed_scopes": a.allowed_scopes_json,
            "ot_write_permitted": a.ot_write_permitted,
            "is_enabled": a.is_enabled,
            "last_run_summary": a.last_run_summary,
            "last_run_at": a.last_run_at.isoformat() if a.last_run_at else None,
        }
        for a in rows
    ]


@router.post("/agents", status_code=status.HTTP_201_CREATED)
def create_agent(
    payload: AgentCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("manage_org")
    agent = AgentConfig(
        organization_id=ctx.organization_id,
        agent_type=payload.agent_type,
        name=payload.name,
        description=payload.description,
        allowed_scopes_json=payload.allowed_scopes,
        ot_write_permitted=False,  # Hard-locked read-only safety boundary
        is_enabled=True,
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return {"id": str(agent.id), "name": agent.name, "ot_write_permitted": False}


@router.post("/agents/{agent_id}/toggle")
def toggle_agent(
    agent_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("manage_org")
    agent = db.scalar(
        select(AgentConfig).where(
            AgentConfig.id == agent_id, AgentConfig.organization_id == ctx.organization_id
        )
    )
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    agent.is_enabled = not agent.is_enabled
    db.commit()
    return {"id": str(agent.id), "is_enabled": agent.is_enabled}


@router.post("/agents/{agent_id}/run")
def run_specialized_agent(
    agent_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Execute a configurable read-only specialized agent against real org records."""
    ctx.require_permission("write")
    agent = db.scalar(
        select(AgentConfig).where(
            AgentConfig.id == agent_id, AgentConfig.organization_id == ctx.organization_id
        )
    )
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    if not agent.is_enabled:
        raise HTTPException(status_code=400, detail="Agent is currently paused")

    org_id = ctx.organization_id
    machines = list(db.scalars(select(Machine).where(Machine.organization_id == org_id)).all())
    incidents = list(db.scalars(select(Incident).where(Incident.organization_id == org_id)).all())
    runs = list(db.scalars(select(ProductionRun).where(ProductionRun.organization_id == org_id)).all())
    quality = list(db.scalars(select(QualityRecord).where(QualityRecord.organization_id == org_id)).all())

    if agent.agent_type == "maintenance":
        open_inc = [i for i in incidents if i.status != "resolved"]
        verified = [i for i in incidents if i.resolution_verified]
        summary = (
            f"Scanned {len(machines)} machine(s): {len(open_inc)} open incident(s) requiring attention, "
            f"{len(verified)} verified resolution(s) stored in Permanent Machine Memory."
        )
    elif agent.agent_type == "quality":
        total_def = sum(q.defect_count for q in quality)
        total_smp = sum(q.sample_size for q in quality)
        rate = round((total_def / max(total_smp, 1)) * 100, 2)
        summary = (
            f"Analyzed {len(quality)} quality inspection batch(es): {total_def} defects across "
            f"{total_smp} inspected units ({rate}% cumulative defect rate)."
        )
    elif agent.agent_type == "production":
        total_down = sum(r.downtime_min for r in runs)
        total_units = sum(r.actual_units for r in runs)
        summary = (
            f"Evaluated {len(runs)} shift run(s): {total_units} total units produced with "
            f"{round(total_down, 1)} cumulative downtime minutes."
        )
    elif agent.agent_type == "energy":
        total_kwh = round(sum(r.energy_kwh for r in runs), 2)
        total_units = sum(r.actual_units for r in runs)
        intensity = round(total_kwh / max(total_units, 1), 4)
        summary = (
            f"Audited {len(runs)} run(s): {total_kwh} kWh total consumption ({intensity} kWh/unit average)."
        )
    else:
        summary = (
            f"Indexed {len(machines)} machine passport(s) and {len(incidents)} operational history record(s) "
            f"under strict read-only governance."
        )

    agent.last_run_summary = summary
    agent.last_run_at = datetime.now(UTC)
    record_audit_event(
        db,
        action="enterprise.agent_run",
        resource_type="agent_config",
        resource_id=str(agent.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"agent_type": agent.agent_type},
    )
    db.commit()
    return {
        "agent_id": str(agent.id),
        "agent_type": agent.agent_type,
        "ot_write_permitted": False,
        "summary": summary,
        "ran_at": agent.last_run_at.isoformat(),
    }


@router.get("/integrations")
def list_integrations(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict]:
    rows = db.scalars(
        select(EnterpriseIntegration)
        .where(EnterpriseIntegration.organization_id == ctx.organization_id)
        .order_by(EnterpriseIntegration.created_at.desc())
    ).all()
    return [
        {
            "id": str(i.id),
            "name": i.name,
            "system_type": i.system_type,
            "endpoint_url": i.endpoint_url,
            "subscribed_events": i.subscribed_events_json,
            "is_enabled": i.is_enabled,
            "last_status": i.last_status,
            "last_synced_at": i.last_synced_at.isoformat() if i.last_synced_at else None,
        }
        for i in rows
    ]


@router.post("/integrations", status_code=status.HTTP_201_CREATED)
def create_integration(
    payload: IntegrationCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("manage_org")
    _validate_webhook_url(payload.endpoint_url)
    item = EnterpriseIntegration(
        organization_id=ctx.organization_id,
        name=payload.name,
        system_type=payload.system_type,
        endpoint_url=payload.endpoint_url,
        subscribed_events_json=payload.subscribed_events,
        last_status="configured",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": str(item.id), "name": item.name, "system_type": item.system_type}


@router.delete("/integrations/{integration_id}", status_code=204)
def delete_integration(
    integration_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("manage_org")
    item = db.scalar(
        select(EnterpriseIntegration).where(
            EnterpriseIntegration.id == integration_id,
            EnterpriseIntegration.organization_id == ctx.organization_id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")
    db.delete(item)
    db.commit()


@router.post("/integrations/{integration_id}/preview-payload")
def preview_signed_erp_payload(
    integration_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Construct a signed read-only ERP/MES sync payload preview without external side effects."""
    item = db.scalar(
        select(EnterpriseIntegration).where(
            EnterpriseIntegration.id == integration_id,
            EnterpriseIntegration.organization_id == ctx.organization_id,
        )
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Integration not found")

    machine_count = db.scalar(
        select(func.count(Machine.id)).where(Machine.organization_id == ctx.organization_id)
    ) or 0
    payload_body = json.dumps(
        {
            "event": "forgetrace.sync.preview",
            "organization_id": str(ctx.organization_id),
            "system_type": item.system_type,
            "machines_count": int(machine_count),
            "timestamp": datetime.now(UTC).isoformat(),
            "safety_boundary": "read-only-metadata-only",
        },
        sort_keys=True,
    )
    signature = hmac.new(
        b"forgetrace-preview-signing-key", payload_body.encode(), hashlib.sha256
    ).hexdigest()
    return {
        "integration_name": item.name,
        "endpoint_url": item.endpoint_url,
        "hmac_sha256_signature": signature,
        "payload": json.loads(payload_body),
    }
