"""Shift inputs: sites and vehicle limits, with field-level validation.

Every rejected value is reported as a FieldError whose `field` is a path such
as "sites[2].fill_pct" or "limits.capacity_kg" and whose `message` names the
site and says what to fix. All errors of one input are collected and raised
together, so the dispatcher can fix everything in one pass.

Quantities are stored as Decimal: sums such as 0.1 + 0.2 kg must compare
exactly against a 0.3 kg limit, which binary floats get wrong.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

# A container is urgent when it is at least 85 % full (case guide, "Starting data").
URGENT_THRESHOLD_PCT = Decimal(85)

# Exact search enumerates every feasible subset; 16 sites (65 536 subsets) keeps a
# recalculation well under a second. The case uses 4 sites, the experiment 5-8.
MAX_SITES = 16

SITE_NUMBER_FIELDS = ("fill_pct", "load_kg", "round_trip_min")
LIMIT_FIELDS = ("capacity_kg", "time_limit_min")


@dataclass(frozen=True)
class Site:
    id: str
    name: str
    material: str
    fill_pct: Decimal
    load_kg: Decimal
    round_trip_min: Decimal

    @property
    def urgent(self) -> bool:
        return self.fill_pct >= URGENT_THRESHOLD_PCT


@dataclass(frozen=True)
class Limits:
    capacity_kg: Decimal
    time_limit_min: Decimal


@dataclass(frozen=True)
class FieldError:
    field: str
    message: str


class ValidationError(ValueError):
    """Raised with every problem found in one input, each tied to a field."""

    def __init__(self, errors: list[FieldError]):
        self.errors = list(errors)
        super().__init__("; ".join(f"{e.field}: {e.message}" for e in self.errors))


# --- helpers -----------------------------------------------------------------


def to_number(value: Decimal) -> int | float:
    """Decimal -> int when whole, else float (for JSON output)."""
    return int(value) if value == value.to_integral_value() else float(value)


def fmt(value: Decimal) -> str:
    """Human-readable number without trailing zeros or exponent: 50, 12.5."""
    return f"{value.normalize():f}"


def _parse_decimal(value: Any) -> Decimal | None:
    """Accept int, float, Decimal or a numeric string; None if not a finite number."""
    if isinstance(value, bool):
        return None
    if isinstance(value, Decimal):
        number = value
    elif isinstance(value, int):
        number = Decimal(value)
    elif isinstance(value, float):
        if not math.isfinite(value):
            return None
        number = Decimal(str(value))
    elif isinstance(value, str) and value.strip():
        try:
            number = Decimal(value.strip())
        except InvalidOperation:
            return None
    else:
        return None
    return number if number.is_finite() else None


def _site_label(raw: Any, index: int) -> str:
    sid = raw.get("id") if isinstance(raw, dict) else None
    if isinstance(sid, str) and sid.strip():
        return f"Site {sid.strip()} (row {index + 1})"
    return f"Site in row {index + 1}"


# --- sites -------------------------------------------------------------------


def _collect_site_errors(raw_sites: Any) -> tuple[list[Site], list[FieldError]]:
    if isinstance(raw_sites, dict) and "sites" in raw_sites:
        raw_sites = raw_sites["sites"]
    if not isinstance(raw_sites, list):
        return [], [FieldError("sites", "Sites must be a list of site rows.")]
    if len(raw_sites) > MAX_SITES:
        return [], [
            FieldError(
                "sites",
                f"{len(raw_sites)} sites entered; exact search supports at most {MAX_SITES}. Remove some rows.",
            )
        ]

    sites: list[Site] = []
    errors: list[FieldError] = []
    seen: dict[str, int] = {}

    for i, raw in enumerate(raw_sites):
        label = _site_label(raw, i)
        if not isinstance(raw, dict):
            errors.append(FieldError(f"sites[{i}]", f"Row {i + 1} must be an object with site fields."))
            continue
        row_errors: list[FieldError] = []

        sid = raw.get("id")
        if not isinstance(sid, str) or not sid.strip():
            row_errors.append(FieldError(f"sites[{i}].id", f"{label}: ID is required (non-empty text)."))
            sid = None
        else:
            sid = sid.strip()
            key = sid.upper()
            if key in seen:
                row_errors.append(
                    FieldError(
                        f"sites[{i}].id",
                        f"{label}: duplicate ID '{sid}' — already used in row {seen[key] + 1}. Each site needs a unique ID.",
                    )
                )
            else:
                seen[key] = i

        texts = {}
        for field in ("name", "material"):
            value = raw.get(field, "")
            if value is None:
                value = ""
            if not isinstance(value, str):
                row_errors.append(FieldError(f"sites[{i}].{field}", f"{label}: {field} must be text."))
                value = ""
            texts[field] = value.strip()

        numbers: dict[str, Decimal] = {}
        for field in SITE_NUMBER_FIELDS:
            path = f"sites[{i}].{field}"
            if field not in raw:
                row_errors.append(FieldError(path, f"{label}: {field} is missing."))
                continue
            number = _parse_decimal(raw[field])
            if number is None:
                row_errors.append(FieldError(path, f"{label}: {field} must be a number (got {raw[field]!r})."))
                continue
            if field == "fill_pct" and not (0 <= number <= 100):
                row_errors.append(
                    FieldError(path, f"{label}: fill level must be between 0 and 100 % (got {fmt(number)}).")
                )
                continue
            if field != "fill_pct" and number <= 0:
                what = "load" if field == "load_kg" else "round-trip time"
                row_errors.append(FieldError(path, f"{label}: {what} must be greater than 0 (got {fmt(number)})."))
                continue
            numbers[field] = number

        if row_errors:
            errors.extend(row_errors)
            continue
        sites.append(Site(id=sid, name=texts["name"], material=texts["material"], **numbers))

    return sites, errors


def parse_sites(raw_sites: Any) -> list[Site]:
    """Validate site rows (a list, or {"sites": [...]}) and return Site objects."""
    sites, errors = _collect_site_errors(raw_sites)
    if errors:
        raise ValidationError(errors)
    return sites


# --- limits ------------------------------------------------------------------


def _collect_limit_errors(raw_limits: Any) -> tuple[Limits | None, list[FieldError]]:
    if not isinstance(raw_limits, dict):
        return None, [FieldError("limits", "Limits must be an object with capacity_kg and time_limit_min.")]
    errors: list[FieldError] = []
    values: dict[str, Decimal] = {}
    names = {"capacity_kg": "weight limit (kg)", "time_limit_min": "time limit (min)"}
    for field in LIMIT_FIELDS:
        path = f"limits.{field}"
        if field not in raw_limits:
            errors.append(FieldError(path, f"Vehicle {names[field]} is missing."))
            continue
        number = _parse_decimal(raw_limits[field])
        if number is None:
            errors.append(FieldError(path, f"Vehicle {names[field]} must be a number (got {raw_limits[field]!r})."))
        elif number <= 0:
            errors.append(FieldError(path, f"Vehicle {names[field]} must be greater than 0 (got {fmt(number)})."))
        else:
            values[field] = number
    if errors:
        return None, errors
    return Limits(**values), []


def parse_limits(raw_limits: Any) -> Limits:
    limits, errors = _collect_limit_errors(raw_limits)
    if errors:
        raise ValidationError(errors)
    return limits


def parse_shift(raw_sites: Any, raw_limits: Any) -> tuple[list[Site], Limits]:
    """Validate sites and limits together; raise one error listing every problem."""
    sites, site_errors = _collect_site_errors(raw_sites)
    limits, limit_errors = _collect_limit_errors(raw_limits)
    errors = site_errors + limit_errors
    if errors:
        raise ValidationError(errors)
    return sites, limits


# --- files -------------------------------------------------------------------


def _read_json(path: str | Path) -> Any:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def load_sites(path: str | Path) -> list[Site]:
    return parse_sites(_read_json(path))


def load_limits(path: str | Path) -> Limits:
    return parse_limits(_read_json(path))
