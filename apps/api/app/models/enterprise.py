import uuid
from datetime import datetime, UTC

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, JSONType, TimestampMixin


class IndustrialConnector(Base, IdMixin, TimestampMixin):
    """Phase 4: Strictly read-only OPC UA / MQTT / Vision connector registry."""

    __tablename__ = "industrial_connectors"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    machine_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("machines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    protocol: Mapped[str] = mapped_column(String(40), nullable=False)  # opc_ua | mqtt | vision_http
    endpoint_url: Mapped[str] = mapped_column(String(400), nullable=False)
    access_mode: Mapped[str] = mapped_column(String(30), nullable=False, default="read_only")
    polling_interval_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    subscribed_nodes_json: Mapped[list] = mapped_column(JSONType, default=list)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="simulated_standby")
    last_polled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class TelemetryEvent(Base, IdMixin):
    """Phase 4: Read-only time-series signal samples & machine events."""

    __tablename__ = "telemetry_events"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    machine_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("machines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    connector_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("industrial_connectors.id", ondelete="SET NULL"),
        nullable=True,
    )
    metric_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    metric_value: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    event_severity: Mapped[str] = mapped_column(String(30), nullable=False, default="normal")
    source_protocol: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic")
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False, index=True
    )
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ProductionRun(Base, IdMixin, TimestampMixin):
    """Phase 5: Recorded production shifts/runs for OEE, downtime, bottleneck & energy analytics."""

    __tablename__ = "production_runs"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    machine_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("machines.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shift_code: Mapped[str] = mapped_column(String(80), nullable=False)
    planned_runtime_min: Mapped[float] = mapped_column(Float, nullable=False)
    downtime_min: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    downtime_reason: Mapped[str | None] = mapped_column(String(240))
    actual_units: Mapped[int] = mapped_column(Integer, nullable=False)
    defect_units: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ideal_cycle_sec: Mapped[float] = mapped_column(Float, nullable=False, default=2.0)
    energy_kwh: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AgentConfig(Base, IdMixin, TimestampMixin):
    """Phase 6: Configurable specialized industrial AI agents with explicit read-only guardrails."""

    __tablename__ = "agent_configs"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    agent_type: Mapped[str] = mapped_column(
        String(60), nullable=False
    )  # engineering | maintenance | quality | production | energy | knowledge
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    allowed_scopes_json: Mapped[list] = mapped_column(JSONType, default=list)
    ot_write_permitted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_run_summary: Mapped[str | None] = mapped_column(Text)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class EnterpriseIntegration(Base, IdMixin, TimestampMixin):
    """Phase 6: Read-only ERP/MES/CMMS outbound webhook & sync connectors."""

    __tablename__ = "enterprise_integrations"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    system_type: Mapped[str] = mapped_column(String(60), nullable=False)  # erp | mes | cmms | webhook
    endpoint_url: Mapped[str] = mapped_column(String(400), nullable=False)
    subscribed_events_json: Mapped[list] = mapped_column(JSONType, default=list)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_status: Mapped[str | None] = mapped_column(String(80))
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
