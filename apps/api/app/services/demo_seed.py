import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enterprise import (
    AgentConfig,
    EnterpriseIntegration,
    IndustrialConnector,
    ProductionRun,
    TelemetryEvent,
)

from app.models.machine import (
    Component,
    ComponentRelationship,
    IOMapping,
    Machine,
)
from app.models.operations import Incident, IncidentEvent, MaintenanceRecord, QualityRecord
from app.models.organization import Project, Site
from app.services.change_diff import compare_io_revisions
from app.services.ingestion import ingest_document_upload


def seed_synthetic_factory(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID | None,
) -> dict:
    """
    Idempotently seed the complete Synthetic Industrial Demonstration Factory (APL-01).
    Explicitly marked [SYNTHETIC DEMO] so it is never confused with official OEM specs.
    """
    existing = db.scalar(
        select(Machine).where(
            Machine.organization_id == organization_id,
            Machine.machine_code == "APL-01",
        )
    )
    if existing is not None:
        return {"machine_id": str(existing.id), "already_seeded": True}

    site = Site(
        organization_id=organization_id,
        name="Pune Automation Validation Bay [SYNTHETIC DEMO]",
        location="Pune Industrial Estate, Bay 04",
        description="Synthetic demonstration manufacturing validation facility.",
    )
    db.add(site)
    db.flush()

    project = Project(
        organization_id=organization_id,
        site_id=site.id,
        code="PRJ-APL-2026",
        name="Automated Carton Packing & Vision Cell [SYNTHETIC DEMO]",
        customer_name="Apex Consumer Packaging Pvt Ltd (Synthetic)",
        status="commissioned",
        description="Synthetic turnkey integration project demonstrating ForgeTrace Machine Passport & Permanent Memory.",
    )
    db.add(project)
    db.flush()

    machine = Machine(
        organization_id=organization_id,
        site_id=site.id,
        project_id=project.id,
        machine_code="APL-01",
        name="Synthetic Automated Packing Line [SYNTHETIC DEMO]",
        manufacturer="ForgeTrace Demo Integrator Systems",
        model="FT-PACK-400-SYNTH",
        serial_number="SYNTH-APL01-2026-004",
        machine_category="End-of-Line Vision & Robotic Packing Cell",
        site=site.name,
        customer=project.customer_name,
        installation_date=date(2026, 2, 15),
        commissioning_status="commissioned",
        description=(
            "[SYNTHETIC DEMO] Complete fictional automated packing line combining Mitsubishi iQ-R PLC, "
            "Keyence IV3 vision sensor, Cognex In-Sight camera, Epson SCARA robot, GOT2000 HMI, "
            "conveyor, inductive proximity sensors, pneumatic reject actuator, and VFD motor drive."
        ),
        plc_manufacturer="Mitsubishi Electric (Synthetic Demo)",
        plc_model="MELSEC iQ-R R04CPU (Synthetic Demo)",
        hmi_model="GOT2000 GT2710-VTBA (Synthetic Demo)",
        vision_system="Keyence IV3-G500CA + Cognex In-Sight 2800 (Synthetic Demo)",
        robot_model="Epson LS6-B602S SCARA (Synthetic Demo)",
        network_protocols="CC-Link IE Field Basic, EtherNet/IP, SLMP (Synthetic Demo)",
        is_synthetic_demo=True,
    )
    db.add(machine)
    db.flush()

    # Components
    c_plc = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="PLC-01",
        name="Main Cell Controller",
        category="PLC",
        manufacturer="Mitsubishi Electric (Synthetic)",
        model="R04CPU + RJ71EN71",
        serial_number="SYNTH-PLC-9901",
        firmware_version="v1.12-SYNTH",
        ip_address="192.168.10.10",
        notes="[SYNTHETIC DEMO] Master cell sequence and interlock controller.",
        is_synthetic_demo=True,
    )
    c_iv3 = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="VIS-IV3",
        name="Keyence IV3 Vision Sensor",
        category="Vision System",
        manufacturer="Keyence (Synthetic)",
        model="IV3-G500CA",
        serial_number="SYNTH-IV3-4421",
        firmware_version="v2.04-SYNTH",
        ip_address="192.168.10.21",
        notes="[SYNTHETIC DEMO] Label presence & cap orientation inspection above Station 2.",
        is_synthetic_demo=True,
    )
    c_cognex = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="VIS-COG",
        name="Cognex In-Sight Camera",
        category="Vision System",
        manufacturer="Cognex (Synthetic)",
        model="In-Sight 2800",
        serial_number="SYNTH-COG-7710",
        firmware_version="v6.3.1-SYNTH",
        ip_address="192.168.10.22",
        notes="[SYNTHETIC DEMO] 2D barcode verification on carton side flap.",
        is_synthetic_demo=True,
    )
    c_robot = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="ROB-01",
        name="Epson SCARA Pick & Place Robot",
        category="Industrial Robot",
        manufacturer="Epson (Synthetic)",
        model="LS6-B602S + RC90",
        serial_number="SYNTH-EPS-3012",
        firmware_version="RC+7.5-SYNTH",
        ip_address="192.168.10.30",
        notes="[SYNTHETIC DEMO] Transfers passed cartons into master shipping tray.",
        is_synthetic_demo=True,
    )
    c_hmi = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="HMI-01",
        name="Operator Interface Panel",
        category="HMI",
        manufacturer="Mitsubishi Electric (Synthetic)",
        model="GOT2000 GT2710",
        serial_number="SYNTH-GOT-1102",
        firmware_version="v1.30-SYNTH",
        ip_address="192.168.10.15",
        notes="[SYNTHETIC DEMO] Line status, alarm banner, and recipe selector.",
        is_synthetic_demo=True,
    )
    c_vfd = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="DRV-01",
        name="Infeed Conveyor Motor Drive",
        category="Motor Drive",
        manufacturer="Mitsubishi Electric (Synthetic)",
        model="FR-E800-0.75K",
        serial_number="SYNTH-VFD-5501",
        firmware_version="v1.04-SYNTH",
        ip_address="192.168.10.40",
        notes="[SYNTHETIC DEMO] Drives 3-phase geared motor on main infeed conveyor.",
        is_synthetic_demo=True,
    )
    c_prox = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="SNS-PRX-01",
        name="Station 2 Part-Present Proximity Sensor",
        category="Sensor",
        manufacturer="Omron (Synthetic)",
        model="E2E-X5ME1",
        serial_number="SYNTH-PRX-02",
        notes="[SYNTHETIC DEMO] Triggers Keyence IV3 inspection capture via PLC X002.",
        is_synthetic_demo=True,
    )
    c_act = Component(
        organization_id=organization_id,
        machine_id=machine.id,
        component_code="ACT-REJ-01",
        name="Pneumatic Reject Pusher Solenoid",
        category="Actuator",
        manufacturer="SMC (Synthetic)",
        model="SY5120-5DZ",
        serial_number="SYNTH-SMC-88",
        notes="[SYNTHETIC DEMO] Diverts NG cartons when PLC Y012 energizes.",
        is_synthetic_demo=True,
    )
    for comp in [c_plc, c_iv3, c_cognex, c_robot, c_hmi, c_vfd, c_prox, c_act]:
        db.add(comp)
    db.flush()

    # Verified Component Relationships
    rels = [
        (c_prox.id, c_plc.id, "triggers_input", "X002 (24VDC PNP)", "APL-01_PLC_IO_Mapping_Rev1.1.csv"),
        (c_plc.id, c_iv3.id, "triggers_inspection", "Y004 -> IV3 External Trigger", "Keyence_IV3_Integration_Spec_Synthetic.md"),
        (c_iv3.id, c_plc.id, "reports_inspection_result", "X010 (IV3_Inspection_OK), X011 (IV3_Inspection_NG), D100 (IV3_Result_Code)", "Keyence_IV3_Integration_Spec_Synthetic.md"),
        (c_cognex.id, c_plc.id, "reports_barcode_status", "X014 (Cognex_Read_OK), D110 (Cognex_Job_Status)", "APL-01_PLC_IO_Mapping_Rev1.1.csv"),
        (c_plc.id, c_robot.id, "dispatches_pick_cycle", "Y020 (Robot_Cycle_Start) / X020 (Robot_In_Home)", "APL-01_PLC_IO_Mapping_Rev1.1.csv"),
        (c_plc.id, c_act.id, "actuates_reject", "Y012 (Reject_Pusher_Extend)", "APL-01_PLC_IO_Mapping_Rev1.1.csv"),
        (c_plc.id, c_hmi.id, "displays_alarms_and_status", "Ethernet SLMP D200-D240", "APL-01_Alarm_And_Fault_Matrix_Synthetic.md"),
    ]
    for src_id, dst_id, r_type, proto, ev_src in rels:
        db.add(
            ComponentRelationship(
                organization_id=organization_id,
                machine_id=machine.id,
                source_component_id=src_id,
                target_component_id=dst_id,
                relationship_type=r_type,
                protocol_or_signal=proto,
                evidence_source=ev_src,
                notes="[SYNTHETIC DEMO] Verified during demo commissioning.",
            )
        )

    # Seed Rev 1.0 baseline I/O mappings for Scenario D Engineering Change Comparison
    rev10_io = [
        ("X002", "Infeed_Part_Present", "input", "Omron E2E-X5ME1", "TB1-03", "Station 2 part-in-position proximity sensor"),
        ("Y004", "IV3_Trigger_Pulse", "output", "Keyence IV3-G500CA", "TB2-05", "24VDC trigger pulse to Keyence IV3 vision sensor"),
        ("X010", "IV3_Inspection_OK", "input", "Keyence IV3-G500CA", "TB1-11", "Keyence IV3 discrete PASS/OK inspection result"),
        ("X011", "IV3_Inspection_NG", "input", "Keyence IV3-G500CA", "TB1-12", "Keyence IV3 discrete FAIL/NG inspection result"),
        ("D100", "IV3_Result_Code", "register", "Keyence IV3-G500CA", "SLMP-D100", "Keyence IV3 numeric result code (1=OK, 2=NG, 99=Timeout)"),
        ("Y012", "Reject_Pusher_Extend", "output", "SMC SY5120-5DZ", "TB2-13", "Solenoid valve to extend reject pusher on NG carton"),
        ("X020", "Robot_In_Home", "input", "Epson LS6-B602S", "TB1-21", "Epson SCARA home interlock ready signal"),
        ("Y020", "Robot_Cycle_Start", "output", "Epson LS6-B602S", "TB2-21", "Start pick-and-place cycle for passed carton"),
    ]
    for addr, sig, direction, dev, term, desc in rev10_io:
        db.add(
            IOMapping(
                organization_id=organization_id,
                machine_id=machine.id,
                revision_tag="rev-1.0",
                plc_address=addr,
                signal_name=sig,
                direction=direction,
                device_name=dev,
                channel_or_terminal=term,
                description=desc,
                source_location="Baseline I/O List rev-1.0 [SYNTHETIC DEMO]",
            )
        )

    # Upload 4 Synthetic Engineering Documents through the REAL ingestion pipeline!
    io_csv_rev11 = (
        b"plc_address,signal_name,direction,device_name,channel_or_terminal,description\n"
        b"X002,Infeed_Part_Present,input,Omron E2E-X5ME1,TB1-03,Station 2 part-in-position proximity sensor\n"
        b"Y004,IV3_Trigger_Pulse,output,Keyence IV3-G500CA,TB2-05,24VDC trigger pulse to Keyence IV3 vision sensor\n"
        b"X010,IV3_Inspection_OK,input,Keyence IV3-G500CA,TB1-11,Keyence IV3 discrete PASS/OK inspection result received by Mitsubishi PLC\n"
        b"X011,IV3_Inspection_NG,input,Keyence IV3-G500CA,TB1-12,Keyence IV3 discrete FAIL/NG inspection result received by Mitsubishi PLC\n"
        b"X012,IV3_Busy_Ready,input,Keyence IV3-G500CA,TB1-13,Keyence IV3 ready/busy handshake status\n"
        b"D100,IV3_Result_Code,register,Keyence IV3-G500CA,SLMP-D100,Keyence IV3 numeric inspection code (1=OK 2=NG 99=Timeout)\n"
        b"X014,Cognex_Read_OK,input,Cognex In-Sight 2800,TB1-15,Cognex 2D barcode pass handshake\n"
        b"Y012,Reject_Pusher_Extend,output,SMC SY5120-5DZ,TB2-13,Solenoid valve to extend reject pusher with 120ms debounce\n"
        b"X020,Robot_In_Home,input,Epson LS6-B602S,TB1-21,Epson SCARA home interlock ready signal\n"
        b"Y020,Robot_Cycle_Start,output,Epson LS6-B602S,TB2-21,Start pick-and-place cycle for passed carton\n"
        b"Y030,Conveyor_VFD_Run,output,Mitsubishi FR-E800,TB2-31,Forward run command to main conveyor VFD\n"
    )

    ingest_document_upload(
        db,
        organization_id=organization_id,
        machine_id=machine.id,
        user_id=user_id,
        title="APL-01 PLC I/O Mapping Table (Rev 1.1) [SYNTHETIC DEMO]",
        doc_type="io_list",
        revision_tag="rev-1.1",
        filename="APL-01_PLC_IO_Mapping_Rev1.1.csv",
        content_type="text/csv",
        data=io_csv_rev11,
        is_synthetic_demo=True,
    )

    iv3_spec_md = b"""# Keyence IV3 Vision Integration Specification [SYNTHETIC DEMO]

> Notice: This document contains synthetic demonstration data for APL-01 and is not an official Keyence or Mitsubishi manual.

## 1. Signal Handshake Architecture
When `X002` (`Infeed_Part_Present`) transitions TRUE, the Mitsubishi iQ-R PLC asserts `Y004` (`IV3_Trigger_Pulse`) for 25 ms.
The Keyence IV3-G500CA captures an image and evaluates label alignment.

## 2. PLC Result Signals
- **Primary Discrete PASS Input:** PLC input **`X010`** (`IV3_Inspection_OK`, Terminal `TB1-11`, 24VDC PNP).
- **Primary Discrete FAIL Input:** PLC input **`X011`** (`IV3_Inspection_NG`, Terminal `TB1-12`, 24VDC PNP).
- **Ready / Busy Status:** PLC input **`X012`** (`IV3_Busy_Ready`, Terminal `TB1-13`).
- **SLMP Result Register:** PLC data register **`D100`** (`IV3_Result_Code`: `1 = OK`, `2 = NG`, `99 = Handshake Timeout`).

## 3. Known Wiring & Polarity Requirements
Keyence IV3 discrete output wires (Pin 4 Black = OK, Pin 6 White = NG) must be configured in **PNP output mode** to match the Mitsubishi QX41 sinking input module at `X010` and `X011`.
If the sensor is accidentally set to NPN mode or the M12 8-pin pigtail shield/common is loose, the IV3 LED will flash green on the sensor head, but the PLC will never receive `X010` or `X011` and will latch alarm `ALM-101`.
"""

    ingest_document_upload(
        db,
        organization_id=organization_id,
        machine_id=machine.id,
        user_id=user_id,
        title="Keyence IV3 Integration Specification [SYNTHETIC DEMO]",
        doc_type="integration_spec",
        revision_tag="rev-1.1",
        filename="Keyence_IV3_Integration_Spec_Synthetic.md",
        content_type="text/markdown",
        data=iv3_spec_md,
        is_synthetic_demo=True,
    )

    alarm_csv = (
        b"alarm_code,severity,title,description,probable_causes,recommended_checks\n"
        b"ALM-101,critical,Keyence IV3 Result Timeout,PLC sent Y004 trigger but neither X010 (IV3_Inspection_OK) nor X011 (IV3_Inspection_NG) toggled within 350ms.,Loose M12 8-pin cable; IV3 output configured as NPN instead of PNP; 24VDC common missing at TB1-COM.,Check IV3 sensor head LED vs PLC input X010/X011 LED; verify PNP mode in IV3 Navigator; inspect M12 connector at Junction Box JB-02.\n"
        b"ALM-102,high,Cognex Barcode Read Mismatch,Cognex In-Sight 2800 did not assert X014 within cycle window.,Dirty lens; conveyor speed mismatch on FR-E800.,Inspect camera focus and lighting; verify VFD frequency reference.\n"
        b"ALM-204,critical,Epson SCARA Home Interlock Fault,X020 (Robot_In_Home) dropped during cycle.,Safety gate open or pneumatic gripper sensor drift.,Inspect light curtain and RC90 controller E-stop status.\n"
        b"ALM-305,high,Conveyor VFD Overcurrent Trip,Mitsubishi FR-E800 reported E.OC1 during startup.,Mechanical belt jam or seized idler roller.,Inspect conveyor belt tension and motor current in read-only VFD monitor.\n"
    )

    ingest_document_upload(
        db,
        organization_id=organization_id,
        machine_id=machine.id,
        user_id=user_id,
        title="APL-01 Alarm & Fault Matrix [SYNTHETIC DEMO]",
        doc_type="alarm_list",
        revision_tag="rev-1.1",
        filename="APL-01_Alarm_And_Fault_Matrix_Synthetic.csv",
        content_type="text/csv",
        data=alarm_csv,
        is_synthetic_demo=True,
    )

    handover_txt = """FORGETRACE SYNTHETIC COMMISSIONING HANDOVER NOTES — APL-01
Site: Pune Automation Validation Bay [SYNTHETIC DEMO]
Commissioning Lead: R. Kulkarni (Demo Engineer)

1. Vision Handshake Note:
During FAT, reject pusher debounce was increased in rev-1.1 and X012 (IV3_Busy_Ready) was wired to TB1-13 to prevent double-triggering on shiny carton labels.
2. Safety Note:
All ForgeTrace diagnostics are strictly read-only. Never force Y012 or Y020 from monitoring terminals while air pressure is applied.
""".encode()

    ingest_document_upload(
        db,
        organization_id=organization_id,
        machine_id=machine.id,
        user_id=user_id,
        title="APL-01 Commissioning Handover Notes [SYNTHETIC DEMO]",
        doc_type="commissioning",
        revision_tag="rev-1.1",
        filename="APL-01_Commissioning_Handover_Notes_Synthetic.txt",
        content_type="text/plain",
        data=handover_txt,
        is_synthetic_demo=True,
    )

    # Seed Historical CONFIRMED Incident in Permanent Machine Memory (Scenario C & Part V!)
    past_inc = Incident(
        organization_id=organization_id,
        machine_id=machine.id,
        incident_code="INC-2026-014",
        title="Keyence IV3 detects parts, but PLC input X010 / register D100 stays 0 [SYNTHETIC DEMO]",
        reported_symptom=(
            "Line APL-01 stopped with ALM-101. Keyence IV3 sensor head shows green OK LED on cartons, "
            "but Mitsubishi PLC is not receiving inspection result X010 or D100."
        ),
        severity="critical",
        status="resolved",
        assigned_engineer="A. Deshmukh",
        related_alarm_code="ALM-101",
        related_signals="Y004, X010, X011, D100",
        ai_hypothesis_summary=(
            "Hypothesized M12 discrete wiring break or NPN/PNP output polarity mismatch between IV3-G500CA and QX41 input module."
        ),
        confirmed_cause=(
            "After replacing the IV3 sensor head during a preventive swap, the spare unit defaulted to NPN output mode "
            "and M12 pin-2 common wire at Junction Box JB-02 terminal TB1-11 was backed out."
        ),
        corrective_action=(
            "Re-terminated Pin 4 (Black) and 24VDC common at JB-02, and switched Keyence IV3 discrete output polarity "
            "from NPN to PNP in sensor setup. Verified X010 toggles cleanly over 50 test cycles."
        ),
        resolution_verified=True,
        resolved_at=datetime(2026, 9, 18, 14, 30, tzinfo=UTC),
        resolved_by_user_id=user_id,
        is_synthetic_demo=True,
    )
    db.add(past_inc)
    db.flush()

    db.add(
        IncidentEvent(
            organization_id=organization_id,
            incident_id=past_inc.id,
            event_type="reported",
            author_name="Shift Operator",
            is_confirmed_knowledge=False,
            content=past_inc.reported_symptom,
        )
    )
    db.add(
        IncidentEvent(
            organization_id=organization_id,
            incident_id=past_inc.id,
            event_type="resolved",
            author_name="A. Deshmukh (Lead Controls Engineer)",
            is_confirmed_knowledge=True,
            content=f"Confirmed Cause: {past_inc.confirmed_cause} | Corrective Action: {past_inc.corrective_action}",
        )
    )

    # Seed an active open incident ready for Scenario C troubleshooting
    open_inc = Incident(
        organization_id=organization_id,
        machine_id=machine.id,
        incident_code="INC-2026-021",
        title="APL-01 stopped: Keyence IV3 detects objects, PLC not receiving inspection result [SYNTHETIC DEMO]",
        reported_symptom=(
            "Machine APL-01 has stopped with ALM-101. The Keyence IV3 vision system is detecting objects "
            "at Station 2, but the Mitsubishi PLC is not receiving the inspection result."
        ),
        severity="high",
        status="open",
        assigned_engineer="Unassigned",
        related_alarm_code="ALM-101",
        related_signals="X010, X011, Y004, D100",
        is_synthetic_demo=True,
    )
    db.add(open_inc)
    db.flush()
    db.add(
        IncidentEvent(
            organization_id=organization_id,
            incident_id=open_inc.id,
            event_type="reported",
            author_name="Line Supervisor",
            is_confirmed_knowledge=False,
            content=open_inc.reported_symptom,
        )
    )

    # Maintenance & Quality records
    db.add(
        MaintenanceRecord(
            organization_id=organization_id,
            machine_id=machine.id,
            record_type="preventive",
            title="Quarterly Vision Optics & Pneumatic Filter Service [SYNTHETIC DEMO]",
            performed_by="M. Joshi",
            parts_replaced="SMC Mist Separator Element, Lens Cleaning Wipe",
            notes="Verified air pressure 0.55 MPa and cleaned Keyence IV3 + Cognex optical windows.",
            status="completed",
            is_synthetic_demo=True,
        )
    )
    db.add(
        QualityRecord(
            organization_id=organization_id,
            machine_id=machine.id,
            batch_code="BATCH-2026-1201",
            defect_category="Skewed Label",
            inspection_station="Keyence IV3 (Station 2)",
            defect_count=3,
            sample_size=1200,
            notes="[SYNTHETIC DEMO] 0.25% reject rate; all 3 cartons diverted via Y012.",
            is_synthetic_demo=True,
        )
    )

    # Scenario D: Pre-compute rev-1.0 -> rev-1.1 Engineering Change Comparison
    compare_io_revisions(
        db,
        organization_id=organization_id,
        machine_id=machine.id,
        base_revision="rev-1.0",
        target_revision="rev-1.1",
        title="Add IV3_Busy_Ready (X012), Cognex Read OK (X014), VFD Run (Y030) & Reject Debounce [SYNTHETIC DEMO]",
        author_name="R. Kulkarni",
    )

    # Seed Project 2 + Machine 2 (CNC-04) & Machine 3 (WLD-02) for multi-line plant realism
    proj_cnc = Project(
        organization_id=organization_id,
        site_id=site.id,
        code="PRJ-CNC-2026",
        name="5-Axis Precision Machining & Robotic Tending [SYNTHETIC DEMO]",
        customer_name="Bharat Precision Gears (Synthetic)",
        status="active",
        description="Synthetic machining cell demonstrating Siemens + Fanuc multi-vendor passport memory.",
    )
    db.add(proj_cnc)
    db.flush()

    cnc_machine = Machine(
        organization_id=organization_id,
        site_id=site.id,
        project_id=proj_cnc.id,
        machine_code="CNC-04",
        name="5-Axis Robotic Tending Cell [SYNTHETIC DEMO]",
        manufacturer="ForgeTrace Demo Machine Tools",
        model="FT-5AX-700-SYNTH",
        serial_number="SYNTH-CNC04-2026-019",
        machine_category="CNC & Robotic Machine Tending",
        site=site.name,
        customer=proj_cnc.customer_name,
        installation_date=date(2026, 4, 10),
        commissioning_status="commissioned",
        description="[SYNTHETIC DEMO] Multi-vendor machining cell with Siemens S7-1500 safety PLC, Fanuc loader robot, and Keyence GT2 contact gauge.",
        plc_manufacturer="Siemens (Synthetic Demo)",
        plc_model="SIMATIC S7-1515F-2 PN (Synthetic Demo)",
        hmi_model="SIMATIC HMI TP1200 Comfort (Synthetic Demo)",
        vision_system="Keyence GT2-P12K Laser Probe (Synthetic Demo)",
        robot_model="Fanuc M-20iD/25 (Synthetic Demo)",
        network_protocols="PROFINET, OPC UA (Read-Only Planned) (Synthetic Demo)",
        is_synthetic_demo=True,
    )
    db.add(cnc_machine)
    db.flush()

    cnc_plc = Component(
        organization_id=organization_id,
        machine_id=cnc_machine.id,
        component_code="PLC-CNC-01",
        name="Siemens Safety Cell PLC",
        category="PLC",
        manufacturer="Siemens (Synthetic)",
        model="6ES7515-2FM02-0AB0",
        firmware_version="V3.0.3-SYNTH",
        ip_address="192.168.20.10",
        notes="[SYNTHETIC DEMO] Coordinates chuck clamp interlocks and Fanuc tending handshake.",
        is_synthetic_demo=True,
    )
    cnc_rob = Component(
        organization_id=organization_id,
        machine_id=cnc_machine.id,
        component_code="ROB-CNC-01",
        name="Fanuc Part Loader Robot",
        category="Industrial Robot",
        manufacturer="Fanuc (Synthetic)",
        model="M-20iD/25 + R-30iB Plus",
        firmware_version="V9.40-SYNTH",
        ip_address="192.168.20.30",
        notes="[SYNTHETIC DEMO] Dual-gripper billet loader.",
        is_synthetic_demo=True,
    )
    cnc_probe = Component(
        organization_id=organization_id,
        machine_id=cnc_machine.id,
        component_code="SNS-GT2",
        name="Keyence GT2 Spindle Part Gauge",
        category="Sensor",
        manufacturer="Keyence (Synthetic)",
        model="GT2-P12K",
        ip_address="192.168.20.41",
        notes="[SYNTHETIC DEMO] Verifies finished bore tolerance.",
        is_synthetic_demo=True,
    )
    for comp in [cnc_plc, cnc_rob, cnc_probe]:
        db.add(comp)
    db.flush()

    db.add(
        ComponentRelationship(
            organization_id=organization_id,
            machine_id=cnc_machine.id,
            source_component_id=cnc_plc.id,
            target_component_id=cnc_rob.id,
            relationship_type="controls_interlock",
            protocol_or_signal="PROFINET Slot 2: Chuck_Clamped_OK / Load_Permissive",
            evidence_source="CNC-04_PROFINET_IO_Synthetic.csv",
        )
    )
    db.add(
        ComponentRelationship(
            organization_id=organization_id,
            machine_id=cnc_machine.id,
            source_component_id=cnc_probe.id,
            target_component_id=cnc_plc.id,
            relationship_type="reports_gauging_result",
            protocol_or_signal="I10.2 (GT2_Tolerance_OK)",
            evidence_source="CNC-04_PROFINET_IO_Synthetic.csv",
        )
    )
    cnc_io_csv = (
        b"plc_address,signal_name,direction,device_name,channel_or_terminal,description\n"
        b"I4.1,Coolant_Press_OK,input,Spindle Coolant Manifold,DI-05,Coolant pressure switch 3.5 bar healthy input\n"
        b"I10.2,GT2_Tolerance_OK,input,Keyence GT2-P12K,PN-Slot3,Bore diameter within +/-0.015mm tolerance\n"
        b"Q2.3,Coolant_Pump_Run,output,Coolant Pump Contactor,DQ-04,High-pressure spindle coolant pump command\n"
        b"Q4.0,Fanuc_Load_Permissive,output,Fanuc M-20iD/25,PN-Slot2,Permissive to enter machining envelope when chuck clamped\n"
    )
    ingest_document_upload(
        db,
        organization_id=organization_id,
        machine_id=cnc_machine.id,
        user_id=user_id,
        title="CNC-04 PROFINET I/O & Interlock Map [SYNTHETIC DEMO]",
        doc_type="io_list",
        revision_tag="rev-1.0",
        filename="CNC-04_PROFINET_IO_Synthetic.csv",
        content_type="text/csv",
        data=cnc_io_csv,
        is_synthetic_demo=True,
    )
    db.add(
        QualityRecord(
            organization_id=organization_id,
            machine_id=cnc_machine.id,
            batch_code="GEAR-2026-884",
            defect_category="Bore Out-of-Tolerance",
            inspection_station="Keyence GT2 Gauge",
            defect_count=1,
            sample_size=600,
            notes="[SYNTHETIC DEMO] 0.17% tool wear drift caught prior to shipment.",
            is_synthetic_demo=True,
        )
    )
    db.add(
        Incident(
            organization_id=organization_id,
            machine_id=cnc_machine.id,
            incident_code="INC-2026-009",
            title="Spindle coolant pressure interlock drop during Fanuc unload [SYNTHETIC DEMO]",
            reported_symptom="S7-1500 halted cycle with Coolant_Press_Low even though pump contactor was energized.",
            severity="high",
            status="resolved",
            assigned_engineer="R. Kulkarni",
            related_alarm_code="ALM-CNC-402",
            related_signals="I4.1, Q2.3",
            confirmed_cause="Clogged 25-micron inline coolant strainer caused transient pressure dip below 3.5 bar switch threshold.",
            corrective_action="Replaced strainer cartridge and added 400ms debounce timer on I4.1.",
            resolution_verified=True,
            resolved_at=datetime(2026, 8, 12, 11, 15, tzinfo=UTC),
            resolved_by_user_id=user_id,
            is_synthetic_demo=True,
        )
    )

    wld_machine = Machine(
        organization_id=organization_id,
        site_id=site.id,
        project_id=proj_cnc.id,
        machine_code="WLD-02",
        name="Robotic Laser Seam Welding Cell [SYNTHETIC DEMO]",
        manufacturer="ForgeTrace Demo Robotics",
        model="FT-LASER-WLD-SYNTH",
        serial_number="SYNTH-WLD02-2026-007",
        machine_category="Robotic Welding & Seam Tracking",
        site=site.name,
        customer="Apex Mobility Components (Synthetic)",
        installation_date=date(2026, 11, 2),
        commissioning_status="in_commissioning",
        description="[SYNTHETIC DEMO] CompactLogix PLC + Yaskawa Motoman AR1440 + Cognex seam verification camera currently in SAT.",
        plc_manufacturer="Allen-Bradley (Synthetic Demo)",
        plc_model="CompactLogix 5380 5069-L320ER (Synthetic Demo)",
        hmi_model="PanelView Plus 7 (Synthetic Demo)",
        vision_system="Cognex In-Sight 9912 Seam Tracker (Synthetic Demo)",
        robot_model="Yaskawa Motoman AR1440 (Synthetic Demo)",
        network_protocols="EtherNet/IP, CIP Safety (Synthetic Demo)",
        is_synthetic_demo=True,
    )
    db.add(wld_machine)
    db.flush()
    db.add(
        QualityRecord(
            organization_id=organization_id,
            machine_id=wld_machine.id,
            batch_code="SEAM-SAT-01",
            defect_category="Seam Porosity",
            inspection_station="Cognex 9912",
            defect_count=2,
            sample_size=250,
            notes="[SYNTHETIC DEMO] SAT trial coupon run.",
            is_synthetic_demo=True,
        )
    )

    # Phase 4: Read-Only OPC UA & MQTT Connectors + Synthetic Telemetry Trends
    conn_apl = IndustrialConnector(
        organization_id=organization_id,
        machine_id=machine.id,
        name="APL-01 Mitsubishi SLMP / OPC UA Read-Only Bridge [SYNTHETIC DEMO]",
        protocol="opc_ua",
        endpoint_url="opc.tcp://192.168.10.10:4840/forgetrace-readonly-demo",
        access_mode="read_only",
        polling_interval_sec=15,
        subscribed_nodes_json=["ns=2;s=APL01.X010", "ns=2;s=APL01.D100", "ns=2;s=APL01.VFD_Amps"],
        status="simulated_active",
        last_polled_at=datetime.now(UTC),
        is_synthetic_demo=True,
    )
    conn_cnc = IndustrialConnector(
        organization_id=organization_id,
        machine_id=cnc_machine.id,
        name="CNC-04 PROFINET MQTT Telemetry Listener [SYNTHETIC DEMO]",
        protocol="mqtt",
        endpoint_url="mqtts://broker.plant.synthetic:8883/cnc04/readonly/#",
        access_mode="read_only",
        polling_interval_sec=10,
        subscribed_nodes_json=["cnc04/spindle/vibration_mms", "cnc04/coolant/pressure_bar"],
        status="simulated_active",
        last_polled_at=datetime.now(UTC),
        is_synthetic_demo=True,
    )
    db.add_all([conn_apl, conn_cnc])
    db.flush()

    now = datetime.now(UTC)
    apl_series = [3.4, 3.5, 3.6, 3.8, 3.7, 4.1, 4.5, 3.9]
    for idx, amp in enumerate(apl_series):
        ts = now - timedelta(minutes=(len(apl_series) - idx) * 15)
        db.add(
            TelemetryEvent(
                organization_id=organization_id,
                machine_id=machine.id,
                connector_id=conn_apl.id,
                metric_name="motor_current_a",
                metric_value=amp,
                unit="A",
                event_severity="warning" if amp >= 4.5 else "normal",
                source_protocol="opc_ua_synthetic",
                recorded_at=ts,
                is_synthetic_demo=True,
            )
        )
        db.add(
            TelemetryEvent(
                organization_id=organization_id,
                machine_id=machine.id,
                connector_id=conn_apl.id,
                metric_name="power_kw",
                metric_value=round(amp * 0.72, 2),
                unit="kW",
                event_severity="normal",
                source_protocol="opc_ua_synthetic",
                recorded_at=ts,
                is_synthetic_demo=True,
            )
        )
    for idx, vib in enumerate([1.2, 1.3, 1.4, 1.8, 2.3, 2.7]):
        ts = now - timedelta(minutes=(6 - idx) * 20)
        db.add(
            TelemetryEvent(
                organization_id=organization_id,
                machine_id=cnc_machine.id,
                connector_id=conn_cnc.id,
                metric_name="spindle_vibration_mms",
                metric_value=vib,
                unit="mm/s",
                event_severity="warning" if vib >= 2.5 else "normal",
                source_protocol="mqtt_synthetic",
                recorded_at=ts,
                is_synthetic_demo=True,
            )
        )

    # Phase 5: Production Shift Runs for OEE, Bottleneck, Energy & What-If Simulation
    db.add_all(
        [
            ProductionRun(
                organization_id=organization_id,
                machine_id=machine.id,
                shift_code="SHIFT-A-APL01",
                planned_runtime_min=480.0,
                downtime_min=46.0,
                downtime_reason="Keyence IV3 handshake timeout (ALM-101)",
                actual_units=11200,
                defect_units=28,
                ideal_cycle_sec=2.1,
                energy_kwh=94.5,
                is_synthetic_demo=True,
            ),
            ProductionRun(
                organization_id=organization_id,
                machine_id=machine.id,
                shift_code="SHIFT-B-APL01",
                planned_runtime_min=480.0,
                downtime_min=18.0,
                downtime_reason="Carton magazine reload",
                actual_units=12450,
                defect_units=19,
                ideal_cycle_sec=2.1,
                energy_kwh=91.0,
                is_synthetic_demo=True,
            ),
            ProductionRun(
                organization_id=organization_id,
                machine_id=cnc_machine.id,
                shift_code="SHIFT-A-CNC04",
                planned_runtime_min=480.0,
                downtime_min=62.0,
                downtime_reason="Coolant strainer check & tool offset",
                actual_units=580,
                defect_units=2,
                ideal_cycle_sec=38.0,
                energy_kwh=218.0,
                is_synthetic_demo=True,
            ),
            ProductionRun(
                organization_id=organization_id,
                machine_id=wld_machine.id,
                shift_code="SAT-TRIAL-WLD02",
                planned_runtime_min=240.0,
                downtime_min=35.0,
                downtime_reason="Seam tracker calibration",
                actual_units=245,
                defect_units=4,
                ideal_cycle_sec=44.0,
                energy_kwh=142.0,
                is_synthetic_demo=True,
            ),
        ]
    )

    # Phase 6: Configurable Specialized Industrial Agents (strictly ot_write_permitted=False)
    db.add_all(
        [
            AgentConfig(
                organization_id=organization_id,
                agent_type="engineering",
                name="Engineering Intelligence Agent",
                description="Analyzes I/O maps, electrical revisions, and component dependencies with source citations.",
                allowed_scopes_json=["read_machines", "read_documents", "read_io_mappings"],
                ot_write_permitted=False,
                is_enabled=True,
            ),
            AgentConfig(
                organization_id=organization_id,
                agent_type="maintenance",
                name="Maintenance & Memory Agent",
                description="Cross-references active faults against verified resolutions in Permanent Machine Memory.",
                allowed_scopes_json=["read_incidents", "read_maintenance", "read_telemetry"],
                ot_write_permitted=False,
                is_enabled=True,
            ),
            AgentConfig(
                organization_id=organization_id,
                agent_type="quality",
                name="Quality Intelligence Agent",
                description="Tracks defect frequency by inspection station and correlates with batch history.",
                allowed_scopes_json=["read_quality", "read_machines"],
                ot_write_permitted=False,
                is_enabled=True,
            ),
            AgentConfig(
                organization_id=organization_id,
                agent_type="production",
                name="Production Bottleneck Agent",
                description="Identifies shift downtime drivers and throughput bottlenecks across lines.",
                allowed_scopes_json=["read_production_runs", "read_machines"],
                ot_write_permitted=False,
                is_enabled=True,
            ),
            AgentConfig(
                organization_id=organization_id,
                agent_type="energy",
                name="Energy Efficiency Agent",
                description="Monitors kWh/unit energy intensity across machines and shift runs.",
                allowed_scopes_json=["read_production_runs", "read_telemetry"],
                ot_write_permitted=False,
                is_enabled=True,
            ),
        ]
    )

    # Phase 6: Sample ERP/CMMS Outbound Webhook Connector
    db.add(
        EnterpriseIntegration(
            organization_id=organization_id,
            name="SAP PM / CMMS Sync Webhook [SYNTHETIC DEMO]",
            system_type="cmms",
            endpoint_url="https://erp.example-plant.invalid/api/v1/forgetrace-webhook",
            subscribed_events_json=["incident.confirmed", "engineering_change.approved"],
            is_enabled=True,
            last_status="ready_preview_only",
        )
    )

    db.flush()
    return {"machine_id": str(machine.id), "already_seeded": False}
