from fastapi.testclient import TestClient


def test_phase4_connectivity_safety_and_trends(test_client: TestClient) -> None:
    demo = test_client.post("/auth/demo-session")
    assert demo.status_code == 200
    headers = {
        "Authorization": f"Bearer {demo.json()['access_token']}",
        "X-Organization-Id": demo.json()["default_organization_id"],
    }

    connectors = test_client.get("/connectivity/connectors", headers=headers).json()
    assert len(connectors) >= 2
    assert all(c["access_mode"] == "read_only" for c in connectors)

    # Reject write-capable connector creation
    machines = test_client.get("/machines", headers=headers).json()
    bad_conn = test_client.post(
        "/connectivity/connectors",
        headers=headers,
        json={
            "machine_id": machines[0]["id"],
            "name": "Unsafe Write",
            "protocol": "opc_ua",
            "endpoint_url": "opc.tcp://10.0.0.5:4840",
            "access_mode": "read_write",
        },
    )
    assert bad_conn.status_code == 403

    # SSRF metadata endpoint blocked
    ssrf_conn = test_client.post(
        "/connectivity/connectors",
        headers=headers,
        json={
            "machine_id": machines[0]["id"],
            "name": "SSRF Probe",
            "protocol": "vision_http",
            "endpoint_url": "http://169.254.169.254/latest/meta-data",
            "access_mode": "read_only",
        },
    )
    assert ssrf_conn.status_code == 400

    # Explicit OT write attempt must be blocked (403)
    write_block = test_client.post("/connectivity/write-attempt", headers=headers)
    assert write_block.status_code == 403

    # Synthetic poll + trends
    poll = test_client.post(f"/connectivity/connectors/{connectors[0]['id']}/poll-synthetic", headers=headers)
    assert poll.status_code == 200
    assert poll.json()["is_synthetic_demo"] is True

    trends = test_client.get("/connectivity/trends", headers=headers)
    assert trends.status_code == 200
    assert len(trends.json()["events"]) >= 10


def test_phase5_factory_oee_and_what_if_simulator(test_client: TestClient) -> None:
    demo = test_client.post("/auth/demo-session")
    headers = {
        "Authorization": f"Bearer {demo.json()['access_token']}",
        "X-Organization-Id": demo.json()["default_organization_id"],
    }

    intel = test_client.get("/factory/intelligence", headers=headers)
    assert intel.status_code == 200
    data = intel.json()
    assert data["fleet_kpis"]["fleet_oee_pct"] > 0
    assert data["fleet_kpis"]["total_energy_kwh"] > 0
    assert len(data["bottlenecks"]) >= 3

    apl_id = next(m["machine_id"] for m in data["machine_summaries"] if m["machine_code"] == "APL-01")
    sim = test_client.post(
        "/factory/what-if",
        headers=headers,
        json={
            "machine_id": apl_id,
            "cycle_time_reduction_pct": 10.0,
            "downtime_reduction_pct": 30.0,
            "energy_reduction_pct": 15.0,
        },
    )
    assert sim.status_code == 200, sim.text
    sim_data = sim.json()
    assert sim_data["projected"]["additional_units"] > 0
    assert sim_data["projected"]["energy_saved_kwh"] > 0


def test_phase6_enterprise_sites_agents_and_webhooks(test_client: TestClient) -> None:
    demo = test_client.post("/auth/demo-session")
    headers = {
        "Authorization": f"Bearer {demo.json()['access_token']}",
        "X-Organization-Id": demo.json()["default_organization_id"],
    }

    sites = test_client.get("/enterprise/sites", headers=headers).json()
    assert len(sites) >= 1
    assert sites[0]["machine_count"] >= 3

    agents = test_client.get("/enterprise/agents", headers=headers).json()
    assert len(agents) >= 5
    assert all(a["ot_write_permitted"] is False for a in agents)

    # Run all specialized agents
    for ag in agents:
        res = test_client.post(f"/enterprise/agents/{ag['id']}/run", headers=headers)
        assert res.status_code == 200
        assert res.json()["ot_write_permitted"] is False
        assert len(res.json()["summary"]) > 10

    # Integrations + signed payload preview
    ints = test_client.get("/enterprise/integrations", headers=headers).json()
    assert len(ints) >= 1
    prev = test_client.post(f"/enterprise/integrations/{ints[0]['id']}/preview-payload", headers=headers)
    assert prev.status_code == 200
    assert len(prev.json()["hmac_sha256_signature"]) == 64


def test_vercel_unified_entrypoint_strips_api_proxy_prefix() -> None:
    from fastapi.testclient import TestClient

    import vercel_app

    client = TestClient(vercel_app.app)
    res_proxy = client.get("/api-proxy/health")
    assert res_proxy.status_code == 200
    assert res_proxy.json()["status"] == "ok"

    res_direct = client.get("/health")
    assert res_direct.status_code == 200
    assert res_direct.json()["status"] == "ok"
