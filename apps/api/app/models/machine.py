import uuid
from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin


class Machine(Base, IdMixin, TimestampMixin):
    __tablename__ = "machines"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    site_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("sites.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("projects.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    machine_code: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    manufacturer: Mapped[str | None] = mapped_column(String(200))
    model: Mapped[str | None] = mapped_column(String(200))
    serial_number: Mapped[str | None] = mapped_column(String(200))
    machine_category: Mapped[str | None] = mapped_column(String(120))
    site: Mapped[str | None] = mapped_column(String(200))
    customer: Mapped[str | None] = mapped_column(String(200))
    installation_date: Mapped[date | None] = mapped_column(Date)
    commissioning_status: Mapped[str] = mapped_column(
        String(60), nullable=False, default="commissioned"
    )
    description: Mapped[str | None] = mapped_column(Text)

    plc_manufacturer: Mapped[str | None] = mapped_column(String(120))
    plc_model: Mapped[str | None] = mapped_column(String(120))
    hmi_model: Mapped[str | None] = mapped_column(String(120))
    vision_system: Mapped[str | None] = mapped_column(String(200))
    robot_model: Mapped[str | None] = mapped_column(String(200))
    network_protocols: Mapped[str | None] = mapped_column(Text)
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    organization = relationship("Organization", back_populates="machines")
    site_rel = relationship("Site", back_populates="machines")
    project_rel = relationship("Project", back_populates="machines")
    components = relationship(
        "Component", back_populates="machine", cascade="all, delete-orphan"
    )
    relationships = relationship(
        "ComponentRelationship", back_populates="machine", cascade="all, delete-orphan"
    )
    signals = relationship(
        "MachineSignal", back_populates="machine", cascade="all, delete-orphan"
    )
    io_mappings = relationship(
        "IOMapping", back_populates="machine", cascade="all, delete-orphan"
    )
    alarms = relationship(
        "AlarmDefinition", back_populates="machine", cascade="all, delete-orphan"
    )
    documents = relationship(
        "Document", back_populates="machine", cascade="all, delete-orphan"
    )
    incidents = relationship(
        "Incident", back_populates="machine", cascade="all, delete-orphan"
    )
    maintenance_records = relationship(
        "MaintenanceRecord", back_populates="machine", cascade="all, delete-orphan"
    )
    engineering_changes = relationship(
        "EngineeringChange", back_populates="machine", cascade="all, delete-orphan"
    )
    quality_records = relationship(
        "QualityRecord", back_populates="machine", cascade="all, delete-orphan"
    )


class Component(Base, IdMixin, TimestampMixin):
    __tablename__ = "components"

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
    component_code: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    manufacturer: Mapped[str | None] = mapped_column(String(200))
    model: Mapped[str | None] = mapped_column(String(200))
    serial_number: Mapped[str | None] = mapped_column(String(200))
    firmware_version: Mapped[str | None] = mapped_column(String(100))
    ip_address: Mapped[str | None] = mapped_column(String(80))
    notes: Mapped[str | None] = mapped_column(Text)
    is_synthetic_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    machine = relationship("Machine", back_populates="components")


class ComponentRelationship(Base, IdMixin, TimestampMixin):
    __tablename__ = "component_relationships"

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
    source_component_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("components.id", ondelete="CASCADE"),
        nullable=False,
    )
    target_component_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("components.id", ondelete="CASCADE"),
        nullable=False,
    )
    relationship_type: Mapped[str] = mapped_column(String(120), nullable=False)
    protocol_or_signal: Mapped[str | None] = mapped_column(String(200))
    evidence_source: Mapped[str] = mapped_column(String(300), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)

    machine = relationship("Machine", back_populates="relationships")


class MachineSignal(Base, IdMixin, TimestampMixin):
    __tablename__ = "machine_signals"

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
    component_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("components.id", ondelete="SET NULL"),
        nullable=True,
    )
    tag_name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    address: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    data_type: Mapped[str] = mapped_column(String(60), nullable=False, default="BOOL")
    direction: Mapped[str] = mapped_column(String(60), nullable=False, default="input")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    source_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    source_location: Mapped[str | None] = mapped_column(String(200))
    revision_tag: Mapped[str] = mapped_column(String(60), nullable=False, default="rev-1")

    machine = relationship("Machine", back_populates="signals")


class IOMapping(Base, IdMixin, TimestampMixin):
    __tablename__ = "io_mappings"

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
    revision_tag: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    plc_address: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    signal_name: Mapped[str] = mapped_column(String(160), nullable=False)
    direction: Mapped[str] = mapped_column(String(40), nullable=False)
    device_name: Mapped[str] = mapped_column(String(200), nullable=False)
    channel_or_terminal: Mapped[str | None] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    source_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    source_location: Mapped[str | None] = mapped_column(String(200))

    machine = relationship("Machine", back_populates="io_mappings")


class AlarmDefinition(Base, IdMixin, TimestampMixin):
    __tablename__ = "alarm_definitions"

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
    alarm_code: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(40), nullable=False, default="warning")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    probable_causes: Mapped[str | None] = mapped_column(Text)
    recommended_checks: Mapped[str | None] = mapped_column(Text)
    source_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    source_location: Mapped[str | None] = mapped_column(String(200))

    machine = relationship("Machine", back_populates="alarms")
