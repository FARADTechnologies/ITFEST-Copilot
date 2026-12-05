"""Optional "Ask FARAD" assistant: answers questions from the planner's own results.

Off by default in the dashboard. The Gemini key is read only from the server environment
(GEMINI_API_KEY, or the git-ignored .env file next to the repository root); it is never sent to
the browser, logged or committed. Without a key, or when the provider fails (e.g. quota 429),
the assistant reports "unavailable" and nothing else in the app changes.

The model receives the question and the JSON the planner API returned for the current inputs,
with an instruction to answer only from that JSON and never to invent plans or numbers.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
MODEL = os.getenv("FARAD_GEMINI_MODEL", "gemini-2.5-flash")
URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
LABEL = "Answers are generated from the planner's results by Gemini"
MAX_QUESTION = 500
MAX_CONTEXT = 60_000

INSTRUCTION = (
    "You explain a recycling collection plan to a campus depot dispatcher. "
    "Answer ONLY from the JSON below, which is the planner API's result for the current inputs. "
    "Never invent sites, plans, limits or numbers, and never compute a different plan yourself. "
    "If the JSON does not contain the answer, say that the planner's result does not say. "
    "Answer in at most four short sentences, in the language of the question."
)

router = APIRouter(prefix="/api/assistant", tags=["assistant"])
_last_error: str | None = None


def gemini_key() -> str:
    value = os.getenv("GEMINI_API_KEY", "").strip()
    if value:
        return value
    try:
        for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
            name, sep, val = line.partition("=")
            if sep and name.strip() == "GEMINI_API_KEY":
                return val.strip().strip('"').strip("'")
    except OSError:
        pass
    return ""


def _unavailable(reason: str, status: int = 503) -> JSONResponse:
    return JSONResponse(status_code=status, content={"available": False, "message": "Assistant unavailable", "reason": reason})


@router.get("/status")
def status() -> dict[str, Any]:
    if not gemini_key():
        return {"available": False, "message": "Assistant unavailable", "reason": "no_key", "provider": "Gemini"}
    if _last_error:
        return {"available": False, "message": "Assistant unavailable", "reason": _last_error, "provider": "Gemini"}
    return {"available": True, "provider": "Gemini", "model": MODEL, "label": LABEL}


@router.post("/ask")
async def ask(request: Request):
    global _last_error
    key = gemini_key()
    if not key:
        return _unavailable("no_key")
    try:
        body = await request.json()
    except ValueError:
        return JSONResponse(status_code=422, content={"errors": [{"field": "body", "message": "Body must be JSON."}]})
    question = str(body.get("question", "")).strip()[:MAX_QUESTION] if isinstance(body, dict) else ""
    context = body.get("context") if isinstance(body, dict) else None
    if not question or context is None:
        return JSONResponse(status_code=422, content={"errors": [{"field": "question", "message": "Send a question and the planner's result as context."}]})
    data = json.dumps(context, ensure_ascii=False)[:MAX_CONTEXT]
    payload = {
        "systemInstruction": {"parts": [{"text": INSTRUCTION}]},
        "contents": [{"role": "user", "parts": [{"text": f"Planner result (JSON):\n{data}\n\nQuestion: {question}"}]}],
        "generationConfig": {"temperature": 0.1, "maxOutputTokens": 300},
    }
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(URL.format(model=MODEL), headers={"x-goog-api-key": key}, json=payload)
    except httpx.HTTPError:
        _last_error = "network"
        return _unavailable("network")
    if r.status_code != 200:
        _last_error = "quota" if r.status_code == 429 else f"provider_{r.status_code}"
        return _unavailable(_last_error)
    _last_error = None
    try:
        parts = r.json()["candidates"][0]["content"]["parts"]
        answer = "".join(p.get("text", "") for p in parts).strip()
    except (KeyError, IndexError, ValueError, TypeError):
        return _unavailable("bad_response")
    return {"available": True, "answer": answer, "label": LABEL}
