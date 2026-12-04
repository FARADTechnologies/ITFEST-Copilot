"""FastAPI endpoints: results for valid input, field-level errors for invalid input."""
import re

import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.main import app

client = TestClient(app)
LIMITS = {"capacity_kg": 50, "time_limit_min": 35}
VEHICLES = [
    {"id": "V1", "capacity_kg": 30, "time_limit_min": 20},
    {"id": "V2", "capacity_kg": 45, "time_limit_min": 35},
]


def test_health():
    assert client.get("/api/health").json() == {"status": "ok"}


def test_defaults_come_from_the_data_files():
    data = client.get("/api/defaults").json()
    assert [s["id"] for s in data["sites"]] == ["A", "B", "C", "D"]
    assert data["limits"] == LIMITS
    assert any(s["id"] == "case" for s in data["fleet"]["shifts"])


def test_plan_returns_plan_baseline_and_starting_conditions(guide_sites_raw):
    r = client.post("/api/plan", json={"sites": guide_sites_raw, "limits": {"capacity_kg": 45, "time_limit_min": 35}})
    assert r.status_code == 200
    body = r.json()
    assert body["plan"]["selected"] == ["B", "C"]
    assert body["baseline"]["selected"] == ["A", "D"]
    assert body["comparison"]["urgent_gain"] == 1
    assert body["input"]["limits"] == {"capacity_kg": 45, "time_limit_min": 35}
    assert body["input"]["sites"][0]["urgent"] is True


def test_plan_reports_blocking_limits_as_lines(guide_sites_raw):
    body = client.post("/api/plan", json={"sites": guide_sites_raw, "limits": {"capacity_kg": 50, "time_limit_min": 30}}).json()
    c = next(d for d in body["plan"]["deferred"] if d["id"] == "C")
    assert c["blocking_limits"] == ["weight"]
    assert c["explanation"][0].startswith("C (urgent")


def test_invalid_input_returns_field_level_errors(guide_sites_raw):
    guide_sites_raw[1]["id"] = "A"
    guide_sites_raw[2]["fill_pct"] = 120
    r = client.post("/api/plan", json={"sites": guide_sites_raw, "limits": {"capacity_kg": 0, "time_limit_min": 35}})
    assert r.status_code == 422
    fields = {e["field"] for e in r.json()["errors"]}
    assert {"sites[1].id", "sites[2].fill_pct", "limits.capacity_kg"} <= fields


@pytest.mark.parametrize("payload", [b"not json", b"[1, 2]"])
def test_body_must_be_a_json_object(payload):
    r = client.post("/api/plan", content=payload, headers={"content-type": "application/json"})
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "body"


def test_replan_after_A_with_time_30(guide_sites_raw):
    r = client.post(
        "/api/replan",
        json={"sites": guide_sites_raw, "limits": {"capacity_kg": 50, "time_limit_min": 30}, "serviced": ["A"]},
    )
    body = r.json()["replan"]
    assert body["full_run"] == ["A", "D"]
    assert (body["remaining_capacity"], body["remaining_time"]) == (20, 15)
    assert (body["total_weight"], body["total_time"]) == (40, 25)


def test_replan_rejects_unknown_serviced_site(guide_sites_raw):
    r = client.post("/api/replan", json={"sites": guide_sites_raw, "limits": LIMITS, "serviced": ["Z"]})
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "serviced[0]"


def test_fleet_plan_case_shift(guide_sites_raw):
    body = client.post("/api/fleet/plan", json={"sites": guide_sites_raw, "vehicles": VEHICLES}).json()
    runs = {r["vehicle"]: r for r in body["joint"]["runs"]}
    assert runs["V1"]["sites"] == ["A"] and runs["V2"]["sites"] == ["B", "C"]
    assert (body["joint"]["urgent_count"], body["joint"]["total_weight"]) == (3, 75)


def test_fleet_plan_after_breakdown(guide_sites_raw):
    after = [VEHICLES[0], dict(VEHICLES[1], time_limit_min=25)]
    body = client.post(
        "/api/fleet/plan",
        json={"sites": guide_sites_raw, "vehicles": after, "completed": [{"vehicle": "V1", "site": "A"}]},
    ).json()
    runs = {r["vehicle"]: r for r in body["joint"]["runs"]}
    assert runs["V1"]["completed"] == ["A"]
    assert runs["V2"]["planned"] == ["C", "D"]
    assert (body["joint"]["urgent_count"], body["joint"]["total_weight"]) == (2, 65)


def test_fleet_plan_invalid_vehicle_is_named(guide_sites_raw):
    bad = [VEHICLES[0], dict(VEHICLES[1], time_limit_min=-1)]
    r = client.post("/api/fleet/plan", json={"sites": guide_sites_raw, "vehicles": bad})
    assert r.status_code == 422
    assert r.json()["errors"][0]["field"] == "vehicles[1].time_limit_min"


def test_classic_dashboard_and_its_assets_are_served_from_the_api():
    page = client.get("/classic")
    assert page.status_code == 200
    assert "text/html" in page.headers["content-type"]
    assert "/assets/app.js" in page.text and "/assets/app.css" in page.text
    assert page.headers["cache-control"] == "no-cache"
    for path, kind in (("/assets/app.js", "javascript"), ("/assets/app.css", "css")):
        r = client.get(path)
        assert r.status_code == 200 and kind in r.headers["content-type"]
        assert r.headers["cache-control"] == "no-cache"


def test_root_serves_the_built_react_dashboard():
    """frontend/dist is committed, so running the app needs only Python."""
    assert main.DIST_INDEX.exists(), "build it: cd frontend-react && npm run build"
    page = client.get("/")
    assert page.status_code == 200 and "text/html" in page.headers["content-type"]
    assert '<div id="root">' in page.text and "/assets/app.js" not in page.text
    bundles = re.findall(r'(/static/[^"]+\.(?:js|css))"', page.text)
    assert any(b.endswith(".js") for b in bundles) and any(b.endswith(".css") for b in bundles)
    for path in bundles:
        assert client.get(path).status_code == 200, path


def test_root_falls_back_to_the_classic_dashboard_without_a_build(monkeypatch, tmp_path):
    monkeypatch.setattr(main, "DIST_INDEX", tmp_path / "missing" / "index.html")
    page = client.get("/")
    assert page.status_code == 200 and "/assets/app.js" in page.text


def test_new_row_cannot_reuse_the_id_of_a_collected_site(guide_sites_raw):
    """A collected site travels as a full row; a table row with its ID is a different site."""
    a = guide_sites_raw[0]
    new_a = {"id": "a", "name": "New bin", "fill_pct": 90, "load_kg": 5, "round_trip_min": 5}
    body = {"sites": guide_sites_raw[1:] + [new_a], "limits": LIMITS, "serviced": [a]}
    r = client.post("/api/replan", json=body)
    assert r.status_code == 422
    err = r.json()["errors"]
    assert [e["field"] for e in err] == ["sites[3].id"]
    assert "already used by collected site A" in err[0]["message"]

    fleet = {"sites": guide_sites_raw[1:] + [new_a], "vehicles": VEHICLES, "completed": [{"vehicle": "V1", "site": a}]}
    r = client.post("/api/fleet/plan", json=fleet)
    assert r.status_code == 422 and [e["field"] for e in r.json()["errors"]] == ["sites[3].id"]

    # By ID the serviced site is the table row itself, and a full row without a clash is fine.
    assert client.post("/api/replan", json={"sites": guide_sites_raw, "limits": LIMITS, "serviced": ["A"]}).status_code == 200
    ok = {"sites": guide_sites_raw[1:], "limits": LIMITS, "serviced": [a]}
    assert client.post("/api/replan", json=ok).json()["replan"]["full_run"] == ["A", "B"]
