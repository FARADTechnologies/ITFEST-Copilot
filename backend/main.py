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
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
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

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
FRONTEND_DIR = ROOT / "frontend"
FRONTEND = FRONTEND_DIR / "index.html"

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


@app.middleware("http")
async def _no_cache_for_dashboard(request: Request, call_next):
    """Judges edit files and reload: never serve a stale dashboard from the browser cache."""
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/assets/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/", include_in_schema=False)
def index():
    if FRONTEND.exists():
        return FileResponse(FRONTEND)
    return {"message": "Recycling Collection Planner API. Dashboard not built yet; see /docs."}


if FRONTEND_DIR.is_dir():
    # Dashboard styles and script (frontend/app.css, frontend/app.js).
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIR), name="assets")
