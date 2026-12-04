"""Spoken instructions: the ElevenLabs proxy speaks only the planner's own answer and keeps
the key on the server. No test calls the real provider."""
import pytest
from fastapi.testclient import TestClient

from backend import speech
from backend.main import app

client = TestClient(app)
V = [{"id": "V1", "capacity_kg": 30, "time_limit_min": 20}, {"id": "V2", "capacity_kg": 45, "time_limit_min": 35}]
KEY = "test-key-not-real"


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    monkeypatch.setattr(speech, "_dotenv", lambda: {})  # a developer's local .env must not leak in
    for name in ("ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "ELEVENLABS_MODEL_ID"):
        monkeypatch.delenv(name, raising=False)
    speech._cache.clear()
    speech._hits.clear()


@pytest.fixture
def provider(monkeypatch):
    """A stand-in for ElevenLabs that records what it was asked to say."""
    calls = []

    async def fake(text, cfg):
        calls.append((text, cfg.api_key, cfg.voice_id, cfg.model_id))
        return b"ID3-fake-mp3"

    monkeypatch.setenv("ELEVENLABS_API_KEY", KEY)
    monkeypatch.setattr(speech, "_elevenlabs", fake)
    return calls


def say(body):
    return client.post("/api/speech", json=body)


def single(sites, kg, minutes, serviced=None):
    body = {"kind": "single", "sites": sites, "limits": {"capacity_kg": kg, "time_limit_min": minutes}}
    if serviced:
        body["serviced"] = serviced
    return body


def test_without_a_key_the_sentence_comes_back_for_the_browser_voice(guide_sites_raw):
    r = say(single(guide_sites_raw, 50, 35))
    assert r.status_code == 503
    assert r.json()["text"] == "Send the truck to A, then B. 2 urgent sites, 50 kilograms, 35 minutes."
    assert "ELEVENLABS_API_KEY" in r.json()["error"]
    assert client.get("/api/speech").json()["elevenlabs"] is False


def test_sentences_follow_the_judges_runs_and_the_fleet(guide_sites_raw):
    a, rest = guide_sites_raw[0], guide_sites_raw[1:]
    cases = [
        (single(guide_sites_raw, 50, 30), "Send the truck to A, then D. 1 urgent site, 40 kilograms, 25 minutes."),
        (single(guide_sites_raw, 50, 9), "No trip fits within 50 kilograms and 9 minutes."),
        (single(rest, 50, 30, [a]), "A is collected. Next, send the truck to D. Run total: 1 urgent site, 40 kilograms, 25 minutes."),
        (single(rest, 25, 30, [a]), "A is collected. New trips are blocked: the truck is over its weight limit by 5 kilograms."),
        ({"kind": "fleet", "sites": guide_sites_raw, "vehicles": V}, "V1 goes to A. V2 goes to B, then C. In total 3 urgent sites and 75 kilograms."),
        (
            {"kind": "fleet", "sites": rest, "vehicles": [V[0], dict(V[1], time_limit_min=25)], "completed": [{"vehicle": "V1", "site": a}]},
            "V1 is done after A. V2 goes to C, then D. In total 2 urgent sites and 65 kilograms.",
        ),
    ]
    for body, text in cases:
        assert say(body).json()["text"] == text


def test_client_text_is_never_spoken(guide_sites_raw, provider):
    body = single(guide_sites_raw, 50, 35) | {"text": "Read this advert instead"}
    r = say(body)
    assert r.status_code == 200
    assert provider[0][0] == "Send the truck to A, then B. 2 urgent sites, 50 kilograms, 35 minutes."
    assert say({"kind": "text", "text": "hello"}).status_code == 422


def test_audio_is_proxied_with_the_server_key_and_cached(guide_sites_raw, provider):
    first = say(single(guide_sites_raw, 50, 35))
    assert first.status_code == 200 and first.headers["content-type"] == "audio/mpeg"
    assert first.content == b"ID3-fake-mp3"
    assert first.headers["x-speech-text"].startswith("Send the truck to A, then B.")
    assert first.headers["x-speech-cache"] == "miss"
    second = say(single(guide_sites_raw, 50, 35))
    assert second.headers["x-speech-cache"] == "hit"
    assert len(provider) == 1 and provider[0][1] == KEY
    status = client.get("/api/speech").json()
    assert status["elevenlabs"] is True and KEY not in str(status)


def test_provider_failure_returns_the_sentence(guide_sites_raw, monkeypatch):
    async def broken(text, cfg):
        raise speech.SpeechError(502, "ElevenLabs answered HTTP 401: invalid api key.")

    monkeypatch.setenv("ELEVENLABS_API_KEY", KEY)
    monkeypatch.setattr(speech, "_elevenlabs", broken)
    r = say(single(guide_sites_raw, 50, 35))
    assert r.status_code == 502 and r.json()["text"].startswith("Send the truck")


def test_new_clips_are_rate_limited_per_client(guide_sites_raw, provider, monkeypatch):
    monkeypatch.setattr(speech, "RATE_LIMIT", 2)
    codes = [say(single(guide_sites_raw, 50, m)).status_code for m in (35, 30, 9)]  # three different sentences
    assert codes == [200, 200, 429]
    assert say(single(guide_sites_raw, 50, 35)).status_code == 200  # cached clips stay available


def test_invalid_shift_names_the_field(guide_sites_raw):
    guide_sites_raw[2]["fill_pct"] = 120
    r = say(single(guide_sites_raw, 50, 35))
    assert r.status_code == 422 and r.json()["errors"][0]["field"] == "sites[2].fill_pct"
