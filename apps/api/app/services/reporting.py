import uuid
from datetime import datetime, UTC

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document
from app.models.intelligence import GeneratedReport
from app.models.machine import (
    AlarmDefinition,
    Component,
    ComponentRelationship,
    IOMapping,
    Machine,
)
from app.models.operations import EngineeringChange, Incident, MaintenanceRecord


def generate_technical_report(
    db: Session,
    *,
    organization_id: uuid.UUID,
    machine_id: uuid.UUID,
    report_type: str,
    generated_by: str,
    incident_id: uuid.UUID | None = None,
) -> GeneratedReport:
    """Generate a factual, source-attributed industrial report from verified DB records."""
    machine = db.scalar(
        select(Machine).where(
            Machine.id == machine_id,
            Machine.organization_id == organization_id,
        )
    )
    if machine is None:
        raise ValueError("Machine not found in this organization.")

    components = list(
        db.scalars(
            select(Component).where(
                Component.organization_id == organization_id,
                Component.machine_id == machine_id,
            )
        ).all()
    )
    relationships = list(
        db.scalars(
            select(ComponentRelationship).where(
                ComponentRelationship.organization_id == organization_id,
                ComponentRelationship.machine_id == machine_id,
            )
        ).all()
    )
    io_rows = list(
        db.scalars(
            select(IOMapping).where(
                IOMapping.organization_id == organization_id,
                IOMapping.machine_id == machine_id,
            )
        ).all()
    )
    alarms = list(
        db.scalars(
            select(AlarmDefinition).where(
                AlarmDefinition.organization_id == organization_id,
                AlarmDefinition.machine_id == machine_id,
            )
        ).all()
    )
    docs = list(
        db.scalars(
            select(Document).where(
                Document.organization_id == organization_id,
                Document.machine_id == machine_id,
            )
        ).all()
    )
    incidents = list(
        db.scalars(
            select(Incident).where(
                Incident.organization_id == organization_id,
                Incident.machine_id == machine_id,
            )
        ).all()
    )
    maintenance = list(
        db.scalars(
            select(MaintenanceRecord).where(
                MaintenanceRecord.organization_id == organization_id,
                MaintenanceRecord.machine_id == machine_id,
            )
        ).all()
    )
    changes = list(
        db.scalars(
            select(EngineeringChange).where(
                EngineeringChange.organization_id == organization_id,
                EngineeringChange.machine_id == machine_id,
            )
        ).all()
    )

    comp_lookup = {c.id: c for c in components}
    now_str = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    demo_banner = (
        "> **[SYNTHETIC DEMONSTRATION DATA]** Records in this report originate from the synthetic demo factory and are not official vendor specifications.\n\n"
        if machine.is_synthetic_demo
        else ""
    )

    sources = [
        {"type": "machine_passport", "id": str(machine.id), "label": f"{machine.machine_code} ({machine.name})"}
    ]
    for d in docs:
        sources.append({"type": "document", "id": str(d.id), "label": f"{d.title} (v{d.current_version})"})

    title_map = {
        "machine_summary": f"Machine Summary Report — {machine.machine_code}",
        "service_report": f"Field Service & Maintenance Report — {machine.machine_code}",
        "incident_report": f"Incident Investigation Report — {machine.machine_code}",
        "handover_report": f"Commissioning & Engineering Handover Report — {machine.machine_code}",
        "engineering_change_report": f"Engineering Change Impact Report — {machine.machine_code}",
    }
    title = title_map.get(report_type, f"Technical Report — {machine.machine_code}")

    lines: list[str] = [
        f"# {title}",
        "",
        f"**Generated:** {now_str} | **Author:** {generated_by} | **Safety Boundary:** Read-Only Intelligence Record",
        "",
        demo_banner,
        "## 1. Technical Identity",
        f"- **Machine Code:** `{machine.machine_code}`",
        f"- **Name:** {machine.name}",
        f"- **Manufacturer / Model:** {machine.manufacturer or 'N/A'} / {machine.model or 'N/A'}",
        f"- **Serial Number:** {machine.serial_number or 'N/A'}",
        f"- **Site / Customer:** {machine.site or 'N/A'} / {machine.customer or 'N/A'}",
        f"- **Commissioning Status:** {machine.commissioning_status}",
        "",
        "## 2. Automation Architecture",
        f"- **PLC:** {machine.plc_manufacturer or 'N/A'} {machine.plc_model or ''}".strip(),
        f"- **HMI:** {machine.hmi_model or 'N/A'}",
        f"- **Vision System:** {machine.vision_system or 'N/A'}",
        f"- **Robot:** {machine.robot_model or 'N/A'}",
        f"- **Network Protocols:** {machine.network_protocols or 'N/A'}",
        "",
    ]

    if report_type == "incident_report":
        target_incidents = [i for i in incidents if incident_id is None or i.id == incident_id]
        lines.append("## 3. Incident & Permanent Machine Memory Records")
        if not target_incidents:
            lines.append("_No incident records found for this filter._")
        for inc in target_incidents:
            lines.extend(
                [
                    f"### {inc.incident_code}: {inc.title}",
                    f"- **Severity / Status:** {inc.severity} / {inc.status}",
                    f"- **Reported Symptom:** {inc.reported_symptom}",
                    f"- **Confirmed Root Cause:** {inc.confirmed_cause or 'Unconfirmed (investigation open)'}",
                    f"- **Approved Corrective Action:** {inc.corrective_action or 'Pending engineer confirmation'}",
                    f"- **Verified Resolution:** {'Yes' if inc.resolution_verified else 'No'}",
                    "",
                ]
            )
    else:
        lines.append(f"## 3. Registered Components ({len(components)})")
        if components:
            lines.append("| Code | Component | Category | Manufacturer / Model | IP / Firmware |")
            lines.append("|---|---|---|---|---|")
            for c in components:
                lines.append(
                    f"| `{c.component_code}` | {c.name} | {c.category} | {c.manufacturer or ''} {c.model or ''} | {c.ip_address or '-'} / {c.firmware_version or '-'} |"
                )
        else:
            lines.append("_No components registered._")
        lines.append("")

        lines.append(f"## 4. Verified Technical Dependencies ({len(relationships)})")
        if relationships:
            for r in relationships:
                src = comp_lookup.get(r.source_component_id)
                dst = comp_lookup.get(r.target_component_id)
                lines.append(
                    f"- **{src.name if src else r.source_component_id}** -> **{dst.name if dst else r.target_component_id}** "
                    f"({r.relationship_type}; `{r.protocol_or_signal or 'N/A'}`) — _Evidence: {r.evidence_source}_"
                )
        else:
            lines.append("_No technical relationships recorded._")
        lines.append("")

        lines.append(f"## 5. I/O Mappings & Alarm Matrix ({len(io_rows)} I/O points, {len(alarms)} alarms)")
        if io_rows:
            lines.append("| Rev | PLC Address | Signal Name | Direction | Device | Source |")
            lines.append("|---|---|---|---|---|---|")
            for io in io_rows[:25]:
                lines.append(
                    f"| `{io.revision_tag}` | `{io.plc_address}` | `{io.signal_name}` | {io.direction} | {io.device_name} | {io.source_location or 'Registry'} |"
                )
        lines.append("")

        lines.append(f"## 6. Operational History ({len(incidents)} incidents, {len(maintenance)} maintenance, {len(changes)} changes)")
        for inc in incidents[:10]:
            status_badge = "VERIFIED" if inc.resolution_verified else inc.status.upper()
            lines.append(
                f"- **[{status_badge}] {inc.incident_code} — {inc.title}**: "
                f"{inc.confirmed_cause or inc.reported_symptom}"
            )
        for m in maintenance[:10]:
            lines.append(f"- **[MAINT] {m.title}** ({m.record_type}, by {m.performed_by}): {m.notes or ''}")
        for ch in changes[:10]:
            lines.append(f"- **[ECN] {ch.change_code} ({ch.base_revision} -> {ch.target_revision})**: {ch.summary}")
        lines.append("")

    lines.append("## Source Provenance")
    for s in sources:
        lines.append(f"- [{s['type']}] {s['label']} (`{s['id']}`)")

    report = GeneratedReport(
        organization_id=organization_id,
        machine_id=machine_id,
        report_type=report_type,
        title=title,
        content_markdown="\n".join(lines),
        sources_json=sources,
        generated_by=generated_by,
    )
    db.add(report)
    db.flush()
    return report
