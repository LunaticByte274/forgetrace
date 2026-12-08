import difflib
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.machine import IOMapping, Machine
from app.models.operations import EngineeringChange


def compare_io_revisions(
    db: Session,
    *,
    organization_id: uuid.UUID,
    machine_id: uuid.UUID,
    base_revision: str,
    target_revision: str,
    title: str,
    author_name: str,
) -> EngineeringChange:
    """Compare two I/O mapping revisions for a machine and generate impact + FAT/SAT checklist."""
    machine = db.scalar(
        select(Machine).where(
            Machine.id == machine_id,
            Machine.organization_id == organization_id,
        )
    )
    if machine is None:
        raise ValueError("Machine not found in this organization.")

    base_rows = list(
        db.scalars(
            select(IOMapping).where(
                IOMapping.organization_id == organization_id,
                IOMapping.machine_id == machine_id,
                IOMapping.revision_tag == base_revision,
            )
        ).all()
    )
    target_rows = list(
        db.scalars(
            select(IOMapping).where(
                IOMapping.organization_id == organization_id,
                IOMapping.machine_id == machine_id,
                IOMapping.revision_tag == target_revision,
            )
        ).all()
    )

    if not base_rows and not target_rows:
        raise ValueError(
            f"No I/O mappings found for revisions '{base_revision}' or '{target_revision}'."
        )

    base_map = {r.plc_address: r for r in base_rows}
    target_map = {r.plc_address: r for r in target_rows}

    added: list[dict] = []
    removed: list[dict] = []
    modified: list[dict] = []

    for addr, t_row in sorted(target_map.items()):
        if addr not in base_map:
            added.append(
                {
                    "plc_address": addr,
                    "signal_name": t_row.signal_name,
                    "direction": t_row.direction,
                    "device_name": t_row.device_name,
                    "description": t_row.description,
                }
            )
        else:
            b_row = base_map[addr]
            changes: dict[str, dict[str, str]] = {}
            for field in ("signal_name", "direction", "device_name", "description"):
                old_val = getattr(b_row, field) or ""
                new_val = getattr(t_row, field) or ""
                if old_val != new_val:
                    changes[field] = {"from": old_val, "to": new_val}
            if changes:
                modified.append(
                    {
                        "plc_address": addr,
                        "signal_name": t_row.signal_name,
                        "changes": changes,
                    }
                )

    for addr, b_row in sorted(base_map.items()):
        if addr not in target_map:
            removed.append(
                {
                    "plc_address": addr,
                    "signal_name": b_row.signal_name,
                    "direction": b_row.direction,
                    "device_name": b_row.device_name,
                    "description": b_row.description,
                }
            )

    summary = (
        f"Comparison {base_revision} -> {target_revision} on {machine.machine_code}: "
        f"{len(added)} added, {len(removed)} removed, {len(modified)} modified signal(s)."
    )

    checklist: list[dict] = []
    for item in added:
        checklist.append(
            {
                "test_id": f"FAT-ADD-{item['plc_address']}",
                "description": f"Verify new {item['direction']} signal {item['plc_address']} ({item['signal_name']}) wired to {item['device_name']}.",
                "status": "pending",
            }
        )
    for item in modified:
        checklist.append(
            {
                "test_id": f"FAT-MOD-{item['plc_address']}",
                "description": f"Regression-test modified signal {item['plc_address']} ({item['signal_name']}) and verify HMI/PLC cross-references.",
                "status": "pending",
            }
        )
    for item in removed:
        checklist.append(
            {
                "test_id": f"FAT-REM-{item['plc_address']}",
                "description": f"Confirm removed signal {item['plc_address']} ({item['signal_name']}) has no dangling interlocks or unmasked alarms.",
                "status": "pending",
            }
        )
    if not checklist:
        checklist.append(
            {
                "test_id": "FAT-NO-CHANGE",
                "description": "No I/O table differences detected between selected revisions.",
                "status": "passed",
            }
        )

    impact_parts = [
        f"Revision Delta: +{len(added)} / -{len(removed)} / ~{len(modified)} I/O points.",
    ]
    if added or modified:
        impact_parts.append(
            "PLC tag table, HMI alarm/diagnostic bindings, and electrical terminal schedules should be verified during FAT/SAT."
        )
    if removed:
        impact_parts.append(
            "Removed addresses require interlock audit to ensure safety/cycle-stop rungs are not left waiting on decommissioned inputs."
        )

    count = (
        db.query(EngineeringChange)
        .filter(EngineeringChange.organization_id == organization_id)
        .count()
    )
    change_code = f"ECN-{machine.machine_code}-{count + 1:03d}"

    record = EngineeringChange(
        organization_id=organization_id,
        machine_id=machine_id,
        change_code=change_code,
        title=title,
        base_revision=base_revision,
        target_revision=target_revision,
        summary=summary,
        diff_json={
            "added": added,
            "removed": removed,
            "modified": modified,
            "base_count": len(base_rows),
            "target_count": len(target_rows),
        },
        impact_assessment=" ".join(impact_parts),
        fat_sat_checklist_json=checklist,
        author_name=author_name,
        is_synthetic_demo=machine.is_synthetic_demo,
    )
    db.add(record)
    db.flush()
    return record


def diff_text_revisions(base_text: str, target_text: str, base_label: str, target_label: str) -> str:
    """Compute a unified text diff between two supported text-based configuration revisions."""
    return "\n".join(
        difflib.unified_diff(
            base_text.splitlines(),
            target_text.splitlines(),
            fromfile=base_label,
            tofile=target_label,
            lineterm="",
        )
    )
