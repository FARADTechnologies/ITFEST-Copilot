"""The optional assistant must report "unavailable" when no Gemini key is configured."""
import pytest
from fastapi.testclient import TestClient

from backend import assistant
from backend.main import app


@pytest.fixture
def no_key(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(assistant, "ENV_FILE", tmp_path / "missing.env")
    monkeypatch.setattr(assistant, "_last_error", None)


def test_assistant_status_is_unavailable_without_a_key(no_key):
    r = TestClient(app).get("/api/assistant/status")
    assert r.status_code == 200
    assert r.json()["available"] is False
    assert r.json()["message"] == "Assistant unavailable"
    assert r.json()["reason"] == "no_key"


def test_assistant_ask_is_unavailable_without_a_key_and_sends_nothing(no_key, monkeypatch):
    def fail(*_a, **_k):
        raise AssertionError("no request may leave the server without a key")

    monkeypatch.setattr(assistant.httpx, "AsyncClient", fail)
    r = TestClient(app).post("/api/assistant/ask", json={"question": "Why does C wait?", "context": {"plan": {}}})
    assert r.status_code == 503
    assert r.json() == {"available": False, "message": "Assistant unavailable", "reason": "no_key"}


def test_planner_endpoints_unchanged_by_the_assistant(no_key):
    r = TestClient(app).post("/api/plan", json={
        "sites": [
            {"id": "A", "fill_pct": 90, "load_kg": 30, "round_trip_min": 15},
            {"id": "B", "fill_pct": 95, "load_kg": 20, "round_trip_min": 20},
            {"id": "C", "fill_pct": 88, "load_kg": 25, "round_trip_min": 15},
            {"id": "D", "fill_pct": 60, "load_kg": 10, "round_trip_min": 10},
        ],
        "limits": {"capacity_kg": 50, "time_limit_min": 35},
    })
    assert r.status_code == 200
    assert r.json()["plan"]["selected"] == ["A", "B"]
