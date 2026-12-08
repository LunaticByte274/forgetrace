import io

from fastapi.testclient import TestClient
from openpyxl import Workbook


def test_demo_session_endpoint_and_overview(test_client: TestClient) -> None:
    res = test_client.post("/auth/demo-session")
    assert res.status_code == 200, res.text
    data = res.json()
    headers = {
        "Authorization": f"Bearer {data['access_token']}",
        "X-Organization-Id": data["default_organization_id"],
    }

    me = test_client.get("/auth/me", headers={"Authorization": headers["Authorization"]})
    assert me.status_code == 200, me.text
    assert me.json()["email"] == "demo.engineer@forgetrace.io"
    assert len(me.json()["organizations"]) >= 1

    ov = test_client.get("/overview", headers=headers)
    assert ov.status_code == 200
    ov_data = ov.json()
    assert ov_data["metrics"]["registered_machines"] >= 1
    assert ov_data["metrics"]["documents_indexed"] >= 4
    assert ov_data["metrics"]["verified_memory_incidents"] >= 1
    assert ov_data["runtime"]["safety_boundary"] == "read-only"


def test_rbac_viewer_cannot_mutate(test_client: TestClient) -> None:
    # Owner registers org
    owner_res = test_client.post(
        "/auth/register",
        json={
            "email": "owner@rbac.com",
            "full_name": "Owner",
            "password": "OwnerPassword!123",
            "organization_name": "RBAC Org",
        },
    )
    assert owner_res.status_code == 201
    owner_token = owner_res.json()["access_token"]
    org_id = owner_res.json()["default_organization_id"]
    owner_headers = {"Authorization": f"Bearer {owner_token}", "X-Organization-Id": org_id}

    # Viewer registers own account first
    viewer_res = test_client.post(
        "/auth/register",
        json={
            "email": "viewer@rbac.com",
            "full_name": "Viewer",
            "password": "ViewerPassword!123",
            "organization_name": "Viewer Personal",
        },
    )
    assert viewer_res.status_code == 201
    viewer_token = viewer_res.json()["access_token"]

    # Owner invites viewer to RBAC Org as viewer
    inv = test_client.post(
        "/organizations/current/members",
        headers=owner_headers,
        json={"email": "viewer@rbac.com", "role": "viewer"},
    )
    assert inv.status_code == 200

    viewer_headers = {"Authorization": f"Bearer {viewer_token}", "X-Organization-Id": org_id}

    # Viewer CAN read machines
    assert test_client.get("/machines", headers=viewer_headers).status_code == 200

    # Viewer CANNOT create a machine
    deny = test_client.post(
        "/machines",
        headers=viewer_headers,
        json={"machine_code": "X-1", "name": "Unauthorized"},
    )
    assert deny.status_code == 403


def test_xlsx_ingestion_and_corrupt_pdf_handling(test_client: TestClient) -> None:
    reg = test_client.post(
        "/auth/register",
        json={
            "email": "xlsx@plant.com",
            "full_name": "Plant Eng",
            "password": "PlantPassword!123",
            "organization_name": "Plant Eng Org",
        },
    )
    headers = {
        "Authorization": f"Bearer {reg.json()['access_token']}",
        "X-Organization-Id": reg.json()["default_organization_id"],
    }
    m = test_client.post(
        "/machines",
        headers=headers,
        json={"machine_code": "CELL-09", "name": "Excel Test Cell"},
    )
    machine_id = m.json()["id"]

    # Build real XLSX workbook in memory
    wb = Workbook()
    ws = wb.active
    ws.title = "IO_Map"
    ws.append(["plc_address", "signal_name", "direction", "device_name", "description"])
    ws.append(["X050", "Door_Interlock_OK", "input", "Schmersal Guard", "Safety door closed"])
    buf = io.BytesIO()
    wb.save(buf)

    up_xlsx = test_client.post(
        "/documents/upload",
        headers=headers,
        data={"machine_id": machine_id, "title": "Door Interlock Workbook", "doc_type": "io_list"},
        files={
            "file": (
                "io_map.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert up_xlsx.status_code == 201, up_xlsx.text
    assert up_xlsx.json()["job_status"] == "completed"

    # Verify extracted signal is queryable via AI Assistant
    ask = test_client.post(
        "/intelligence/ask",
        headers=headers,
        json={"machine_id": machine_id, "question": "Which PLC signal monitors Door_Interlock_OK?"},
    )
    assert ask.status_code == 200
    assert "X050" in ask.json()["analysis"]

    # Corrupt PDF records failed status gracefully without crashing server
    up_bad_pdf = test_client.post(
        "/documents/upload",
        headers=headers,
        data={"machine_id": machine_id, "title": "Corrupt Manual", "doc_type": "manual"},
        files={"file": ("broken.pdf", b"%PDF-1.4-corrupt-garbage", "application/pdf")},
    )
    assert up_bad_pdf.status_code == 201
    assert up_bad_pdf.json()["job_status"] == "failed"
    assert up_bad_pdf.json()["error"] is not None


def test_search_analytics_audit_and_enhanced_workflows(test_client: TestClient) -> None:
    demo = test_client.post("/auth/demo-session")
    assert demo.status_code == 200
    headers = {
        "Authorization": f"Bearer {demo.json()['access_token']}",
        "X-Organization-Id": demo.json()["default_organization_id"],
    }

    # Verify 3-machine synthetic factory (APL-01, CNC-04, WLD-02)
    machines = test_client.get("/machines", headers=headers).json()
    codes = {m["machine_code"] for m in machines}
    assert {"APL-01", "CNC-04", "WLD-02"}.issubset(codes)
    apl_id = next(m["id"] for m in machines if m["machine_code"] == "APL-01")

    # Global search finds X010 and ALM-101
    s_res = test_client.get("/search?q=X010", headers=headers)
    assert s_res.status_code == 200
    assert len(s_res.json()["io_mappings"]) >= 1

    # Analytics & Audit endpoints
    an = test_client.get("/analytics", headers=headers)
    assert an.status_code == 200
    assert len(an.json()["quality_series"]) >= 3

    aud = test_client.get("/audit", headers=headers)
    assert aud.status_code == 200
    assert len(aud.json()) >= 1

    # Add custom alarm & incident note
    alm = test_client.post(
        f"/machines/{apl_id}/alarms",
        headers=headers,
        json={
            "alarm_code": "ALM-999",
            "severity": "warning",
            "title": "Test Guard Sensor",
            "description": "Custom alarm verification",
        },
    )
    assert alm.status_code == 201

    incidents = test_client.get("/incidents", headers=headers).json()
    open_inc = next(i for i in incidents if i["status"] != "resolved")
    note_res = test_client.post(
        f"/incidents/{open_inc['id']}/notes",
        headers=headers,
        json={"note": "Checked TB1-11 voltage: 0VDC during trigger.", "is_verified_observation": True},
    )
    assert note_res.status_code == 200
    assert any("TB1-11" in ev["content"] for ev in note_res.json()["events"])

    # Toggle FAT/SAT checklist item and approve engineering change
    changes = test_client.get("/changes", headers=headers).json()
    ch = changes[0]
    first_test_id = ch["fat_sat_checklist_json"][0]["test_id"]
    tog = test_client.post(f"/changes/{ch['id']}/checklist/{first_test_id}/toggle", headers=headers)
    assert tog.status_code == 200
    assert tog.json()["fat_sat_checklist_json"][0]["status"] == "passed"

    app_res = test_client.post(f"/changes/{ch['id']}/approve", headers=headers)
    assert app_res.status_code == 200
    assert app_res.json()["approved_by"] is not None

    # Download document
    docs = test_client.get("/documents", headers=headers).json()
    dl = test_client.get(f"/documents/{docs[0]['id']}/download", headers=headers)
    assert dl.status_code == 200
    assert len(dl.content) > 0


def test_database_url_normalization_for_paas() -> None:
    from app.core.config import Settings

    s1 = Settings(database_url="postgres://u:p@host:5432/db")
    s2 = Settings(database_url="postgresql://u:p@host:5432/db")
    assert s1.database_url == "postgresql+psycopg://u:p@host:5432/db"
    assert s2.database_url == "postgresql+psycopg://u:p@host:5432/db"
