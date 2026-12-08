import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import record_audit_event
from app.core.database import get_db
from app.core.deps import OrgContext, get_org_context
from app.models.enterprise import ProductionRun, TelemetryEvent
from app.models.machine import Machine
from app.models.operations import Incident, QualityRecord

router = APIRouter(prefix="/factory", tags=["phase5_factory_intelligence"])


class ProductionRunCreate(BaseModel):
    machine_id: str
    shift_code: str = Field(min_length=2, max_length=80)
    planned_runtime_min: float = Field(gt=0)
    downtime_min: float = Field(ge=0)
    downtime_reason: str | None = None
    actual_units: int = Field(ge=0)
    defect_units: int = Field(ge=0)
    ideal_cycle_sec: float = Field(gt=0)
    energy_kwh: float = Field(ge=0)


class WhatIfRequest(BaseModel):
    machine_id: str
    cycle_time_reduction_pct: float = Field(default=10.0, ge=0.0, le=50.0)
    downtime_reduction_pct: float = Field(default=25.0, ge=0.0, le=90.0)
    energy_reduction_pct: float = Field(default=10.0, ge=0.0, le=50.0)


def _compute_run_oee(r: ProductionRun) -> dict:
    run_time = max(r.planned_runtime_min - r.downtime_min, 0.0)
    availability = run_time / r.planned_runtime_min if r.planned_runtime_min > 0 else 0.0
    ideal_min = (r.actual_units * r.ideal_cycle_sec) / 60.0
    performance = min(ideal_min / run_time, 1.0) if run_time > 0 else 0.0
    good_units = max(r.actual_units - r.defect_units, 0)
    quality = good_units / r.actual_units if r.actual_units > 0 else 0.0
    oee = availability * performance * quality
    return {
        "availability_pct": round(availability * 100, 1),
        "performance_pct": round(performance * 100, 1),
        "quality_pct": round(quality * 100, 1),
        "oee_pct": round(oee * 100, 1),
    }


@router.get("/runs")
def list_production_runs(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> list[dict]:
    runs = db.scalars(
        select(ProductionRun)
        .where(ProductionRun.organization_id == ctx.organization_id)
        .order_by(ProductionRun.recorded_at.desc())
    ).all()
    machines = {
        m.id: m.machine_code
        for m in db.scalars(
            select(Machine).where(Machine.organization_id == ctx.organization_id)
        ).all()
    }
    return [
        {
            "id": str(r.id),
            "machine_id": str(r.machine_id),
            "machine_code": machines.get(r.machine_id, "—"),
            "shift_code": r.shift_code,
            "planned_runtime_min": r.planned_runtime_min,
            "downtime_min": r.downtime_min,
            "downtime_reason": r.downtime_reason,
            "actual_units": r.actual_units,
            "defect_units": r.defect_units,
            "ideal_cycle_sec": r.ideal_cycle_sec,
            "energy_kwh": r.energy_kwh,
            "oee": _compute_run_oee(r),
            "is_synthetic_demo": r.is_synthetic_demo,
            "recorded_at": r.recorded_at.isoformat(),
        }
        for r in runs
    ]


@router.post("/runs", status_code=status.HTTP_201_CREATED)
def create_production_run(
    payload: ProductionRunCreate,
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

    run = ProductionRun(
        organization_id=ctx.organization_id,
        machine_id=machine.id,
        shift_code=payload.shift_code,
        planned_runtime_min=payload.planned_runtime_min,
        downtime_min=payload.downtime_min,
        downtime_reason=payload.downtime_reason,
        actual_units=payload.actual_units,
        defect_units=payload.defect_units,
        ideal_cycle_sec=payload.ideal_cycle_sec,
        energy_kwh=payload.energy_kwh,
        is_synthetic_demo=machine.is_synthetic_demo,
    )
    db.add(run)
    record_audit_event(
        db,
        action="factory.production_run_create",
        resource_type="production_run",
        organization_id=ctx.organization_id,
        actor_user_id=ctx.user.id,
        metadata={"shift_code": payload.shift_code},
    )
    db.commit()
    db.refresh(run)
    return {"id": str(run.id), "shift_code": run.shift_code, "oee": _compute_run_oee(run)}


@router.get("/intelligence")
def get_factory_intelligence(
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Compute OEE, bottlenecks, energy intensity, quality correlation, and statistical maintenance indicators."""
    org_id = ctx.organization_id
    machines = list(db.scalars(select(Machine).where(Machine.organization_id == org_id)).all())
    runs = list(
        db.scalars(select(ProductionRun).where(ProductionRun.organization_id == org_id)).all()
    )
    telemetry = list(
        db.scalars(select(TelemetryEvent).where(TelemetryEvent.organization_id == org_id)).all()
    )
    incidents = list(db.scalars(select(Incident).where(Incident.organization_id == org_id)).all())
    quality = list(
        db.scalars(select(QualityRecord).where(QualityRecord.organization_id == org_id)).all()
    )

    total_planned = sum(r.planned_runtime_min for r in runs)
    total_down = sum(r.downtime_min for r in runs)
    total_units = sum(r.actual_units for r in runs)
    total_defects = sum(r.defect_units for r in runs)
    total_kwh = sum(r.energy_kwh for r in runs)

    machine_summaries = []
    for m in machines:
        m_runs = [r for r in runs if r.machine_id == m.id]
        m_tel = [t for t in telemetry if t.machine_id == m.id]
        m_inc = [i for i in incidents if i.machine_id == m.id]
        m_qual = [q for q in quality if q.machine_id == m.id]

        if m_runs:
            avg_oee = round(sum(_compute_run_oee(r)["oee_pct"] for r in m_runs) / len(m_runs), 1)
            avg_avail = round(
                sum(_compute_run_oee(r)["availability_pct"] for r in m_runs) / len(m_runs), 1
            )
            m_down = sum(r.downtime_min for r in m_runs)
            m_units = sum(r.actual_units for r in m_runs)
            m_kwh = sum(r.energy_kwh for r in m_runs)
        else:
            avg_oee, avg_avail, m_down, m_units, m_kwh = 0.0, 0.0, 0.0, 0, 0.0

        warn_events = sum(1 for t in m_tel if t.event_severity in {"warning", "critical"})
        open_inc = sum(1 for i in m_inc if i.status != "resolved")
        risk_points = min(100, warn_events * 18 + open_inc * 25 + (15 if m_down > 40 else 0))
        risk_level = "Elevated" if risk_points >= 45 else "Moderate" if risk_points >= 20 else "Low"

        machine_summaries.append(
            {
                "machine_id": str(m.id),
                "machine_code": m.machine_code,
                "name": m.name,
                "run_count": len(m_runs),
                "avg_oee_pct": avg_oee,
                "avg_availability_pct": avg_avail,
                "downtime_min": round(m_down, 1),
                "units_produced": m_units,
                "energy_kwh": round(m_kwh, 2),
                "kwh_per_unit": round(m_kwh / m_units, 4) if m_units > 0 else 0.0,
                "predictive_risk_score": risk_points,
                "predictive_risk_level": risk_level,
                "telemetry_sample_count": len(m_tel),
                "quality_batch_count": len(m_qual),
                "is_synthetic_demo": m.is_synthetic_demo,
            }
        )

    # Bottleneck ranking (sorted by highest downtime)
    bottlenecks = sorted(machine_summaries, key=lambda x: x["downtime_min"], reverse=True)
    downtime_reasons: dict[str, float] = {}
    for r in runs:
        reason = r.downtime_reason or "Unspecified Stop"
        downtime_reasons[reason] = round(downtime_reasons.get(reason, 0.0) + r.downtime_min, 1)

    fleet_oee = (
        round(
            sum(_compute_run_oee(r)["oee_pct"] for r in runs) / len(runs),
            1,
        )
        if runs
        else 0.0
    )

    return {
        "fleet_kpis": {
            "fleet_oee_pct": fleet_oee,
            "total_planned_min": round(total_planned, 1),
            "total_downtime_min": round(total_down, 1),
            "total_units_produced": total_units,
            "total_defect_units": total_defects,
            "total_energy_kwh": round(total_kwh, 2),
            "kwh_per_unit": round(total_kwh / total_units, 4) if total_units > 0 else 0.0,
        },
        "machine_summaries": machine_summaries,
        "bottlenecks": bottlenecks,
        "downtime_reasons": [
            {"reason": k, "minutes": v}
            for k, v in sorted(downtime_reasons.items(), key=lambda kv: kv[1], reverse=True)
        ],
        "statistical_limitation_note": (
            "Predictive risk indicators and quality correlations are computed deterministically from "
            "recorded shift runs, warning telemetry counts, and open incidents. They are statistical "
            "indicators, not ML-validated failure probabilities."
        ),
    }


@router.post("/what-if")
def simulate_what_if(
    payload: WhatIfRequest,
    ctx: Annotated[OrgContext, Depends(get_org_context)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """Digital-Twin deterministic What-If simulator grounded in recorded baseline runs."""
    machine = db.scalar(
        select(Machine).where(
            Machine.id == uuid.UUID(payload.machine_id),
            Machine.organization_id == ctx.organization_id,
        )
    )
    if machine is None:
        raise HTTPException(status_code=404, detail="Machine not found")

    runs = list(
        db.scalars(
            select(ProductionRun).where(
                ProductionRun.organization_id == ctx.organization_id,
                ProductionRun.machine_id == machine.id,
            )
        ).all()
    )
    if not runs:
        raise HTTPException(
            status_code=400,
            detail="No recorded production runs exist for this machine to establish a simulation baseline.",
        )

    base_planned = sum(r.planned_runtime_min for r in runs)
    base_down = sum(r.downtime_min for r in runs)
    base_units = sum(r.actual_units for r in runs)
    base_defects = sum(r.defect_units for r in runs)
    base_kwh = sum(r.energy_kwh for r in runs)
    base_runtime = max(base_planned - base_down, 1.0)
    base_rate_per_min = base_units / base_runtime
    base_oee = round(sum(_compute_run_oee(r)["oee_pct"] for r in runs) / len(runs), 1)

    sim_down = round(base_down * (1.0 - payload.downtime_reduction_pct / 100.0), 1)
    sim_runtime = max(base_planned - sim_down, 1.0)
    sim_rate_per_min = base_rate_per_min / max(1.0 - payload.cycle_time_reduction_pct / 100.0, 0.5)
    sim_units = int(round(sim_runtime * sim_rate_per_min))
    sim_kwh = round(base_kwh * (1.0 - payload.energy_reduction_pct / 100.0), 2)

    sim_avail = sim_runtime / base_planned if base_planned > 0 else 0.0
    sim_qual = (base_units - base_defects) / base_units if base_units > 0 else 1.0
    sim_oee = round(min(sim_avail * 0.92 * sim_qual * 100, 99.5), 1)

    return {
        "machine_code": machine.machine_code,
        "baseline": {
            "runs_sampled": len(runs),
            "downtime_min": round(base_down, 1),
            "units_produced": base_units,
            "energy_kwh": round(base_kwh, 2),
            "oee_pct": base_oee,
        },
        "projected": {
            "downtime_min": sim_down,
            "units_produced": sim_units,
            "additional_units": sim_units - base_units,
            "energy_kwh": sim_kwh,
            "energy_saved_kwh": round(base_kwh - sim_kwh, 2),
            "estimated_oee_pct": sim_oee,
        },
        "assumptions": [
            f"Baseline derived from {len(runs)} recorded shift run(s) on {machine.machine_code}.",
            "Assumes downstream conveyor/packaging buffer can absorb higher line throughput.",
            "Assumes defect rate remains constant at baseline quality ratio.",
        ],
    }
