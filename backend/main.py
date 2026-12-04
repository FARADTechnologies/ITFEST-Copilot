"""HTTP API for the dispatcher dashboard.

Run:  uvicorn backend.main:app --reload     (then open http://127.0.0.1:8000/docs)

The API is stateless: every request carries the full shift (sites, limits or
vehicles, serviced sites or completed trips), so each call recalculates the whole
plan from its inputs. Invalid input returns HTTP 422 with
{"errors": [{"field": "sites[2].fill_pct", "message": "..."}]}; the dashboard keeps
showing its last valid result and highlights the named fields.

Endpoints
  GET  /api/health
  GET  /api/defaults        starting data from data/*.json (re-read on every call)
  POST /api/plan            {sites, limits}                    -> plan, baseline, comparison
  POST /api/replan          {sites, limits, serviced}          -> replanning after serviced sites
  POST /api/fleet/plan      {sites, vehicles, completed?}      -> joint, sequential, ID-order plans
  GET  /api/speech          whether spoken instructions use ElevenLabs on this server
  POST /api/speech          {kind: "single"|"fleet", ...shift} -> the planner's answer as MP3
                            (ElevenLabs proxy, key only in the server environment; see speech.py)

Pages
  GET  /                    React dashboard (frontend/dist, built from frontend-react/);
                            falls back to the plain dashboard when no build exists
  GET  /classic             plain HTML/JS dashboard (frontend/index.html)
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .fleet import compare_fleet
from .models import (
    FieldError,
    ValidationError,
    parse_fleet,
    parse_serviced,
    parse_shift,
    read_json,
    to_jsonable,
)
from .planner import compare, replan
from . import speech

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
FRONTEND_DIR = ROOT / "frontend"
CLASSIC = FRONTEND_DIR / "index.html"  # plain HTML/JS dashboard (no build step)
DIST_DIR = FRONTEND_DIR / "dist"  # React dashboard, built by frontend-react (npm run build)
DIST_INDEX = DIST_DIR / "index.html"

app = FastAPI(
    title="Recycling Collection Planner",
    description="Team FARAD · GreenTech · Co-Pilot Hackathon Final, IT FEST Astana 2026",
    version="0.2.0",
)


def _errors(errors: list[FieldError], status: int = 422) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"errors": [{"field": e.field, "message": e.message} for e in errors]},
    )


@app.exception_handler(ValidationError)
async def _validation_error(_: Request, exc: ValidationError) -> JSONResponse:
    return _errors(exc.errors)


async def _body(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValidationError([FieldError("body", "Request body must be valid JSON.")])
    if not isinstance(body, dict):
        raise ValidationError([FieldError("body", "Request body must be a JSON object.")])
    return body


def _input_echo(**parts: Any) -> dict[str, Any]:
    """The validated starting conditions, returned next to every result."""
    return to_jsonable(parts)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/defaults")
def defaults() -> dict[str, Any]:
    sites = read_json(DATA_DIR / "sites.json")
    return {
        "sites": sites.get("sites", sites) if isinstance(sites, dict) else sites,
        "limits": read_json(DATA_DIR / "limits.json"),
        "fleet": read_json(DATA_DIR / "fleet.json"),
    }


@app.post("/api/plan")
async def plan_endpoint(request: Request) -> dict[str, Any]:
    body = await _body(request)
    sites, limits = parse_shift(body.get("sites"), body.get("limits"))
    cmp = compare(sites, limits)
    return {
        "input": _input_echo(sites=sites, limits=limits),
        "plan": to_jsonable(cmp.optimal),
        "baseline": to_jsonable(cmp.baseline),
        "comparison": {
            "urgent_gain": cmp.urgent_gain,
            "weight_gain": to_jsonable(cmp.weight_gain),
            "time_diff": to_jsonable(cmp.time_diff),
            "equal": cmp.equal,
            "summary": cmp.summary,
        },
    }


@app.post("/api/replan")
async def replan_endpoint(request: Request) -> dict[str, Any]:
    body = await _body(request)
    sites, limits = parse_shift(body.get("sites"), body.get("limits"))
    serviced = parse_serviced(body.get("serviced"), sites)
    result = replan(sites, limits, serviced)
    return {"input": _input_echo(sites=sites, limits=limits, serviced=serviced), "replan": to_jsonable(result)}


@app.post("/api/fleet/plan")
async def fleet_endpoint(request: Request) -> dict[str, Any]:
    body = await _body(request)
    sites, vehicles, completed = parse_fleet(body.get("sites"), body.get("vehicles"), body.get("completed"))
    cmp = compare_fleet(sites, vehicles, completed)
    return {
        "input": _input_echo(sites=sites, vehicles=vehicles, completed=completed),
        "joint": to_jsonable(cmp.joint),
        "sequential": to_jsonable(cmp.sequential),
        "id_order": to_jsonable(cmp.id_order),
        "comparison": {
            "sequential_vs_joint": to_jsonable(cmp.sequential_delta),
            "id_order_vs_joint": to_jsonable(cmp.id_order_delta),
            "summary": list(cmp.summary),
        },
    }


@app.get("/api/speech")
def speech_status() -> dict[str, Any]:
    cfg = speech.config()
    return {"elevenlabs": cfg.enabled, "voice_id": cfg.voice_id, "model_id": cfg.model_id}


@app.post("/api/speech")
async def speech_endpoint(request: Request):
    """Speak the planner's own answer for the given shift; never text chosen by the client."""
    body = await _body(request)
    text = speech.sentence(body)
    client = request.client.host if request.client else "unknown"
    try:
        audio, cached = await speech.synthesize(text, client)
    except speech.SpeechError as exc:
        # The sentence comes back so the dashboard can read it with the browser's own voice.
        return JSONResponse(status_code=exc.status, content={"text": text, "error": exc.message})
    return Response(
        content=audio,
        media_type="audio/mpeg",
        headers={"X-Speech-Text": text, "X-Speech-Cache": "hit" if cached else "miss", "Cache-Control": "no-store"},
    )


@app.middleware("http")
async def _no_cache_for_dashboard(request: Request, call_next):
    """Judges edit files and reload: never serve a stale dashboard from the browser cache."""
    response = await call_next(request)
    path = request.url.path
    if path in ("/", "/classic") or path.startswith("/assets/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/", include_in_schema=False)
def index():
    """The React dashboard when it has been built (frontend/dist), else the plain one."""
    if DIST_INDEX.exists():
        return FileResponse(DIST_INDEX)
    return classic()


@app.get("/classic", include_in_schema=False)
def classic():
    """The plain HTML/JS dashboard, always available as a fallback."""
    if CLASSIC.exists():
        return FileResponse(CLASSIC)
    return {"message": "Recycling Collection Planner API. No dashboard found; see /docs."}


# React dashboard bundle (hashed file names, so normal caching is safe).
app.mount("/static", StaticFiles(directory=DIST_DIR / "static", check_dir=False), name="static")

if FRONTEND_DIR.is_dir():
    # Plain dashboard styles and script (frontend/app.css, frontend/app.js).
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIR), name="assets")
