"""Spoken dispatch instructions: a server-side proxy to the ElevenLabs text-to-speech API.

The browser never sees the API key. It lives only in the server's environment
(ELEVENLABS_API_KEY, set on Railway for the hosted demo, or in a local .env file that
git ignores). The endpoint never speaks text sent by the client: it receives the same
shift as the planning endpoints, runs the planner and speaks the planner's own answer
("Send the truck to A, then B. ..."), so the speech quota cannot be spent on arbitrary
text. Clips are cached by sentence and misses are rate-limited per client.

Without a key the app still works: the endpoint returns the sentence with HTTP 503 and the
dashboard reads it with the browser's built-in voice, so no paid service is required.
"""
from __future__ import annotations

import os
import time
from collections import OrderedDict, deque
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

import httpx

from .fleet import compare_fleet
from .models import FieldError, ValidationError, fmt, parse_fleet, parse_serviced, parse_shift
from .planner import compare, replan

ROOT = Path(__file__).resolve().parents[1]
API_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice}"
DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"  # a premade ElevenLabs voice; override with ELEVENLABS_VOICE_ID
DEFAULT_MODEL = "eleven_flash_v2_5"
OUTPUT_FORMAT = "mp3_44100_128"
MAX_CHARS = 600
CACHE_SIZE = 64
RATE_WINDOW_S = 600  # new clips per client per 10 minutes
RATE_LIMIT = 30


def _dotenv() -> dict[str, str]:
    """ELEVENLABS_* values from a local .env (git-ignored); real environment variables win."""
    path = ROOT / ".env"
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.partition("=")
        key = key.strip()
        if sep and key.startswith("ELEVENLABS_"):
            out[key] = value.strip().strip('"').strip("'")
    return out


@dataclass(frozen=True)
class SpeechConfig:
    api_key: str | None
    voice_id: str
    model_id: str

    @property
    def enabled(self) -> bool:
        return bool(self.api_key)


def config() -> SpeechConfig:
    """Read on every call, so a key added on Railway or in .env applies after a restart or edit."""
    env = {**_dotenv(), **{k: v for k, v in os.environ.items() if k.startswith("ELEVENLABS_")}}
    return SpeechConfig(
        api_key=env.get("ELEVENLABS_API_KEY") or None,
        voice_id=env.get("ELEVENLABS_VOICE_ID") or DEFAULT_VOICE,
        model_id=env.get("ELEVENLABS_MODEL_ID") or DEFAULT_MODEL,
    )


# --- the sentence (built from the planner's result, never from client text) ---------


def _kg(x: Decimal) -> str:
    return f"{fmt(x)} kilogram{'' if x == 1 else 's'}"


def _min(x: Decimal) -> str:
    return f"{fmt(x)} minute{'' if x == 1 else 's'}"


def _urgent(n: int) -> str:
    return f"{n} urgent site{'' if n == 1 else 's'}"


def _stops(ids: tuple[str, ...] | list[str]) -> str:
    ids = list(ids)
    if len(ids) <= 1:
        return "".join(ids)
    return f"{', '.join(ids[:-1])}, then {ids[-1]}"


def _limits(excess) -> str:
    return " and ".join(f"{e.limit} limit by {_kg(e.excess) if e.limit == 'weight' else _min(e.excess)}" for e in excess)


def single_sentence(body: dict[str, Any]) -> str:
    sites, limits = parse_shift(body.get("sites"), body.get("limits"))
    serviced = parse_serviced(body.get("serviced"), sites)
    if not serviced:
        p = compare(sites, limits).optimal
        if not p.selected:
            return f"No trip fits within {_kg(limits.capacity_kg)} and {_min(limits.time_limit_min)}."
        return (
            f"Send the truck to {_stops(p.selected)}. "
            f"{_urgent(p.urgent_count)}, {_kg(p.total_weight)}, {_min(p.total_time)}."
        )
    r = replan(sites, limits, serviced)
    done = f"{_stops(r.serviced).replace(', then', ' and')} {'is' if len(r.serviced) == 1 else 'are'} collected."
    if r.blocked:
        return f"{done} New trips are blocked: the truck is over its {_limits(r.excess)}."
    if not r.new_plan.selected:
        return f"{done} Nothing else fits. Return to the depot."
    return (
        f"{done} Next, send the truck to {_stops(r.new_plan.selected)}. "
        f"Run total: {_urgent(r.urgent_count)}, {_kg(r.total_weight)}, {_min(r.total_time)}."
    )


def fleet_sentence(body: dict[str, Any]) -> str:
    sites, vehicles, completed = parse_fleet(body.get("sites"), body.get("vehicles"), body.get("completed"))
    plan = compare_fleet(sites, vehicles, completed).joint
    parts = []
    for run in plan.runs:
        if run.blocked:
            parts.append(f"{run.vehicle} is blocked: over its {_limits(run.excess)}.")
        elif run.planned:
            lead = f"{run.vehicle} has collected {_stops(run.completed).replace(', then', ' and')} and goes next to" if run.completed else f"{run.vehicle} goes to"
            parts.append(f"{lead} {_stops(run.planned)}.")
        elif run.completed:
            parts.append(f"{run.vehicle} is done after {_stops(run.completed).replace(', then', ' and')}.")
        else:
            parts.append(f"{run.vehicle} stays at the depot.")
    parts.append(f"In total {_urgent(plan.urgent_count)} and {_kg(plan.total_weight)}.")
    return " ".join(parts)


def sentence(body: dict[str, Any]) -> str:
    kind = body.get("kind")
    if kind == "single":
        text = single_sentence(body)
    elif kind == "fleet":
        text = fleet_sentence(body)
    else:
        raise ValidationError([FieldError("kind", 'Choose "single" (one vehicle) or "fleet" (two vehicles).')])
    if len(text) > MAX_CHARS:
        raise ValidationError([FieldError("sites", f"The instruction is too long to speak ({len(text)} > {MAX_CHARS} characters).")])
    return text


# --- cache, rate limit, provider call ------------------------------------------------


class SpeechError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


_cache: OrderedDict[tuple[str, str, str], bytes] = OrderedDict()
_hits: dict[str, deque[float]] = {}


def _allow(client: str) -> bool:
    now = time.monotonic()
    q = _hits.setdefault(client, deque())
    while q and now - q[0] > RATE_WINDOW_S:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return False
    q.append(now)
    return True


async def _elevenlabs(text: str, cfg: SpeechConfig) -> bytes:
    """One call to the provider. Kept separate so tests can replace it."""
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(
            API_URL.format(voice=cfg.voice_id),
            params={"output_format": OUTPUT_FORMAT},
            headers={"xi-api-key": cfg.api_key or "", "accept": "audio/mpeg"},
            json={"text": text, "model_id": cfg.model_id},
        )
    if r.status_code != 200:
        detail = ""
        try:
            d = r.json().get("detail")
            detail = d.get("message", "") if isinstance(d, dict) else str(d or "")
        except ValueError:
            pass
        raise SpeechError(502, f"ElevenLabs answered HTTP {r.status_code}{': ' + detail if detail else ''}.")
    return r.content


async def synthesize(text: str, client: str, cfg: SpeechConfig | None = None) -> tuple[bytes, bool]:
    """Audio for `text` and whether it came from the cache."""
    cfg = cfg or config()
    if not cfg.enabled:
        raise SpeechError(503, "ElevenLabs is not configured on this server (ELEVENLABS_API_KEY is not set).")
    key = (cfg.voice_id, cfg.model_id, text)
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key], True
    if not _allow(client):
        raise SpeechError(429, "Too many new spoken instructions from this address; try again in a few minutes.")
    try:
        audio = await _elevenlabs(text, cfg)
    except httpx.HTTPError as exc:
        raise SpeechError(502, f"ElevenLabs could not be reached ({type(exc).__name__}).") from exc
    _cache[key] = audio
    while len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return audio, False
