import uuid
from datetime import datetime, UTC

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, JSONType, TimestampMixin


class Incident(Base, IdMixin, TimestampMixin):
    __tablename__ = "incidents"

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
    incident_code: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    reported_symptom: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(String(40), nullable=False, default="high")
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="open")
    assigned_engineer: Mapped[str | None] = mapped_column(String(200))
    related_alarm_code: Mapped[str | None] = mapped_column(String(80))
    related_signals: Mapped[str | None] = mapped_column(String(300))

    ai_hypothesis_summary: Mapped[str | None] = mapped_column(Text)
    confirmed_cause: Mapped[str | None] = mapped_column(Text)
    corrective_action: Mapped[str | None] = mapped_column(Text)
    resolution_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    machine = relationship("Machine", back_populates="incidents")
    events = relationship(
        "IncidentEvent",
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentEvent.created_at.asc()",
    )


class IncidentEvent(Base, IdMixin):
    __tablename__ = "incident_events"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    incident_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(60), nullable=False)
    author_name: Mapped[str] = mapped_column(String(200), nullable=False)
    is_confirmed_knowledge: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    citations_json: Mapped[list] = mapped_column(JSONType, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )

    incident = relationship("Incident", back_populates="events")


class MaintenanceRecord(Base, IdMixin, TimestampMixin):
    __tablename__ = "maintenance_records"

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
    record_type: Mapped[str] = mapped_column(String(60), nullable=False, default="preventive")
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    performed_by: Mapped[str] = mapped_column(String(200), nullable=False)
    performed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    parts_replaced: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="completed")
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    machine = relationship("Machine", back_populates="maintenance_records")


class EngineeringChange(Base, IdMixin, TimestampMixin):
    __tablename__ = "engineering_changes"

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
    change_code: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    base_revision: Mapped[str] = mapped_column(String(60), nullable=False)
    target_revision: Mapped[str] = mapped_column(String(60), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    diff_json: Mapped[dict] = mapped_column(JSONType, default=dict)
    impact_assessment: Mapped[str] = mapped_column(Text, nullable=False)
    fat_sat_checklist_json: Mapped[list] = mapped_column(JSONType, default=list)
    author_name: Mapped[str] = mapped_column(String(200), nullable=False)
    approved_by: Mapped[str | None] = mapped_column(String(200))
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    machine = relationship("Machine", back_populates="engineering_changes")


class QualityRecord(Base, IdMixin, TimestampMixin):
    __tablename__ = "quality_records"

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
    batch_code: Mapped[str] = mapped_column(String(80), nullable=False)
    defect_category: Mapped[str] = mapped_column(String(120), nullable=False)
    inspection_station: Mapped[str] = mapped_column(String(120), nullable=False)
    defect_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    notes: Mapped[str | None] = mapped_column(Text)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), nullable=False
    )
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    machine = relationship("Machine", back_populates="quality_records")
