import ipaddress
import random
import uuid
from datetime import datetime, timedelta, UTC
from typing import Annotated
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.enterprise import IndustrialConnector, TelemetryEvent
from app.models.machine import Machine

router = APIRouter(prefix="/connectivity", tags=["phase4_connectivity"])

ALLOWED_SCHEMES = {"opc.tcp", "mqtt", "mqtts", "http", "https"}


def _validate_safe_endpoint(url: str) -> None:
    parsed = urlparse(url.strip())
    if parsed.scheme.lower() not in ALLOWED_SCHEMES or not parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid endpoint URL or scheme. Allowed: {', '.join(sorted(ALLOWED_SCHEMES))}",
        )
    host = parsed.hostname.lower()
    if host in {"metadata.google.internal", "169.254.169.254"}:
        raise HTTPException(status_code=400, detail="Endpoint blocked by SSRF metadata guard")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local:
            raise HTTPException(status_code=400, detail="Link-local endpoint blocked by SSRF guard")
    except ValueError:
        pass


class ConnectorCreate(BaseModel):
    machine_id: str
    name: str = Field(min_length=2, max_length=200)
    protocol: str = Field(pattern="^(opc_ua|mqtt|vision_http)$")
    endpoint_url: str = Field(min_length=5, max_length=400)
    access_mode: str = "read_only"
    polling_interval_sec: int = Field(default=15, ge=1, le=3600)
    subscribed_nodes: list[str] = []


class TelemetryIngestRequest(BaseModel):
    machine_id: str
    connector_id: str | None = None
    metric_name: str = Field(min_length=1, max_length=120)
    metric_value: float
    unit: str = ""
    event_severity: str = Field(default="normal", pattern="^(normal|warning|critical)$")
    source_protocol: str = "mqtt"


@router.get("/connectors")
def list_connectors(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict]:
    rows = db.scalars(
        select(IndustrialConnector)
        .where(IndustrialConnector.organization_id == ctx.organization_id)
        .order_by(IndustrialConnector.created_at.desc())
    ).all()
    machines = {
        m.id: m.machine_code
        for m in db.scalars(
            select(Machine).where(Machine.organization_id == ctx.organization_id)
        ).all()
    }
    return [
        {
            "id": str(c.id),
            "machine_id": str(c.machine_id),
            "machine_code": machines.get(c.machine_id, "—"),
            "name": c.name,
            "protocol": c.protocol,
            "endpoint_url": c.endpoint_url,
            "access_mode": c.access_mode,
            "polling_interval_sec": c.polling_interval_sec,
            "subscribed_nodes": c.subscribed_nodes_json,
            "status": c.status,
            "last_polled_at": c.last_polled_at.isoformat() if c.last_polled_at else None,
            "is_synthetic_demo": c.is_synthetic_demo,
        }
        for c in rows
    ]


@router.post("/connectors", status_code=status.HTTP_201_CREATED)
def create_connector(
    payload: ConnectorCreate,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    if payload.access_mode != "read_only":
        raise HTTPException(
            status_code=403,
            detail="Mandatory Industrial Safety Boundary: only 'read_only' connectors are permitted.",
        )
    _validate_safe_endpoint(payload.endpoint_url)
    machine = db.scalar(
        select(Machine).where(
            Machine.id == uuid.UUID(payload.machine_id),
            Machine.organization_id == ctx.organization_id,
        )
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found")

    conn = IndustrialConnector(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        name=payload.name,
        protocol=payload.protocol,
        endpoint_url=payload.endpoint_url,
        access_mode="read_only",
        polling_interval_sec=payload.polling_interval_sec,
        subscribed_nodes_json=payload.subscribed_nodes,
        status="configured_read_only",
        is_synthetic_demo=machine.is_synthetic_demo,
    )
    db.add(conn)
    db.flush()
    record_audit_event(
        db,
        action="connectivity.connector_create",
        resource_type="industrial_connector",
        resource_id=str(conn.id),
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"protocol": conn.protocol, "access_mode": "read_only"},
    )
    db.commit()
    return {"id": str(conn.id), "name": conn.name, "access_mode": conn.access_mode}


@router.delete("/connectors/{connector_id}", status_code=204)
def delete_connector(
    connector_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    ctx.require_permission("write")
    conn = db.scalar(
        select(IndustrialConnector).where(
            IndustrialConnector.id == connector_id,
            IndustrialConnector.organization_id == ctx.organization_id,
        )
    )
    if conn is None:
        raise HTTPException(status_code=404, detail="Connector not found")
    db.delete(conn)
    db.commit()


@router.post("/connectors/{connector_id}/poll-synthetic")
def simulate_read_only_poll(
    connector_id: uuid.UUID,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Emit explicitly labelled [SYNTHETIC DEMO] read-only telemetry samples for local validation."""
    ctx.require_permission("write")
    conn = db.scalar(
        select(IndustrialConnector).where(
            IndustrialConnector.id == connector_id,
            IndustrialConnector.organization_id == ctx.organization_id,
        )
    )
    if conn is None:
        raise HTTPException(status_code=404, detail="Connector not found")

    now = datetime.now(UTC)
    samples = [
        ("motor_current_a", round(random.uniform(3.2, 4.6), 2), "A"),
        ("conveyor_speed_mpm", round(random.uniform(17.5, 19.2), 2), "m/min"),
        ("power_kw", round(random.uniform(2.4, 3.3), 2), "kW"),
        ("vision_pass_rate_pct", round(random.uniform(98.8, 99.9), 2), "%"),
    ]
    created = []
    for name, val, unit in samples:
        sev = "warning" if (name == "motor_current_a" and val > 4.4) else "normal"
        ev = TelemetryEvent(
            organization_id=ctx.organization_id,
            machine_id=conn.machine_id,
            connector_id=conn.id,
            metric_name=name,
            metric_value=val,
            unit=unit,
            event_severity=sev,
            source_protocol=f"{conn.protocol}_synthetic",
            recorded_at=now,
            is_synthetic_demo=True,
        )
        db.add(ev)
        created.append({"metric": name, "value": val, "unit": unit, "severity": sev})

    conn.last_polled_at = now
    conn.status = "simulated_active"
    db.commit()
    return {
        "connector_id": str(conn.id),
        "is_synthetic_demo": True,
        "notice": "Simulated [SYNTHETIC DEMO] telemetry sample — no physical PLC polled.",
        "samples": created,
    }


@router.post("/ingest", status_code=status.HTTP_201_CREATED)
def ingest_read_only_telemetry(
    payload: TelemetryIngestRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    ctx.require_permission("write")
    machine = db.scalar(
        select(Machine).where(
            Machine.id == uuid.UUID(payload.machine_id),
            Machine.organization_id == ctx.organization_id,
        )
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found")

    ev = TelemetryEvent(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        connector_id=uuid.UUID(payload.connector_id) if payload.connector_id else None,
        metric_name=payload.metric_name,
        metric_value=payload.metric_value,
        unit=payload.unit,
        event_severity=payload.event_severity,
        source_protocol=payload.source_protocol,
        is_synthetic_demo=machine.is_synthetic_demo,
    )
    db.add(ev)
    db.commit()
    return {"id": str(ev.id), "metric_name": ev.metric_name, "metric_value": ev.metric_value}


@router.post("/write-attempt")
def block_ot_write_attempt(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Explicit enforcement proof: all OT write requests are blocked and audited."""
    record_audit_event(
        db,
        action="security.ot_write_blocked",
        resource_type="safety_boundary",
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"reason": "Read-only industrial boundary enforced"},
    )
    db.commit()
    raise HTTPException(
        status_code=403,
        detail=(
            "BLOCKED BY INDUSTRIAL SAFETY BOUNDARY: ForgeTrace is strictly read-only and never writes "
            "to PLC registers, robot controllers, or safety configurations."
        ),
    )


@router.get("/trends")
def get_telemetry_trends(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
    machine_id: uuid.UUID | None = Query(default=None),
    metric_name: str | None = Query(default=None),
) -> dict:
    stmt = select(TelemetryEvent).where(TelemetryEvent.organization_id == ctx.organization_id)
    if machine_id:
        stmt = stmt.where(TelemetryEvent.machine_id == machine_id)
    if metric_name:
        stmt = stmt.where(TelemetryEvent.metric_name == metric_name)

    rows = db.scalars(
        stmt.order_by(TelemetryEvent.recorded_at.desc()).limit(120)
    ).all()
    rows = list(reversed(rows))

    machines = {
        m.id: m.machine_code
        for m in db.scalars(
            select(Machine).where(Machine.organization_id == ctx.organization_id)
        ).all()
    }
    cutoff = datetime.now(UTC) - timedelta(days=30)
    recent_rows = [
        r for r in rows
        if (r.recorded_at.replace(tzinfo=UTC) if r.recorded_at.tzinfo is None else r.recorded_at) >= cutoff
    ]
    metrics = sorted({r.metric_name for r in recent_rows})

    return {
        "metrics_available": metrics,
        "events": [
            {
                "id": str(r.id),
                "machine_id": str(r.machine_id),
                "machine_code": machines.get(r.machine_id, "—"),
                "metric_name": r.metric_name,
                "metric_value": r.metric_value,
                "unit": r.unit,
                "event_severity": r.event_severity,
                "source_protocol": r.source_protocol,
                "recorded_at": r.recorded_at.isoformat(),
                "is_synthetic_demo": r.is_synthetic_demo,
            }
            for r in recent_rows
        ],
    }
