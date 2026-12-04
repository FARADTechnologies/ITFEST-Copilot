"""Shift inputs: sites, vehicle limits, fleets and completed trips, with field-level validation.

Every rejected value is reported as a FieldError whose `field` is a path such
as "sites[2].fill_pct", "limits.capacity_kg" or "vehicles[1].time_limit_min"
and whose `message` names the site or vehicle and says what to fix. All errors
of one input are collected and raised together, so the dispatcher can fix
everything in one pass.

Quantities are stored as Decimal: sums such as 0.1 + 0.2 kg must compare
exactly against a 0.3 kg limit, which binary floats get wrong.
"""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, fields, is_dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

# A container is urgent when it is at least 85 % full (case guide, "Starting data").
URGENT_THRESHOLD_PCT = Decimal(85)

# Exact search enumerates every feasible subset (one vehicle: 2^n, two vehicles: 3^n).
# These caps keep a recalculation around a second at worst; the case uses 4 sites,
# the experiment 5-8.
MAX_SITES = 16
MAX_FLEET_SITES = 12
FLEET_SIZE = 2

SITE_NUMBER_FIELDS = ("fill_pct", "load_kg", "round_trip_min")
LIMIT_FIELDS = ("capacity_kg", "time_limit_min")
LIMIT_NAMES = {"capacity_kg": "weight limit (kg)", "time_limit_min": "time limit (min)"}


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
class Vehicle:
    id: str
    capacity_kg: Decimal
    time_limit_min: Decimal
    name: str = ""


@dataclass(frozen=True)
class CompletedTrip:
    """A site a vehicle has already collected. `site` is a snapshot taken when the
    trip was recorded, so editing the reading later does not change the history."""

    vehicle: str
    site: Site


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


def to_jsonable(obj: Any) -> Any:
    """Dataclasses -> dicts, Decimal -> int/float, tuples -> lists. Sites also get `urgent`."""
    if isinstance(obj, Decimal):
        return to_number(obj)
    if is_dataclass(obj) and not isinstance(obj, type):
        out = {f.name: to_jsonable(getattr(obj, f.name)) for f in fields(obj)}
        if isinstance(obj, Site):
            out["urgent"] = obj.urgent
        return out
    if isinstance(obj, (list, tuple)):
        return [to_jsonable(x) for x in obj]
    if isinstance(obj, dict):
        return {str(k): to_jsonable(v) for k, v in obj.items()}
    return obj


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


def _label(raw: Any, kind: str, row: int | None) -> str:
    rid = raw.get("id") if isinstance(raw, dict) else None
    where = f" (row {row + 1})" if row is not None else ""
    if isinstance(rid, str) and rid.strip():
        return f"{kind} {rid.strip()}{where}"
    return f"{kind} in row {row + 1}" if row is not None else kind


def _positive_limits(raw: dict, path: str, who: str) -> tuple[dict[str, Decimal], list[FieldError]]:
    """capacity_kg and time_limit_min, both > 0."""
    values: dict[str, Decimal] = {}
    errors: list[FieldError] = []
    for field in LIMIT_FIELDS:
        fpath = f"{path}.{field}"
        if field not in raw:
            errors.append(FieldError(fpath, f"{who}: {LIMIT_NAMES[field]} is missing."))
            continue
        number = _parse_decimal(raw[field])
        if number is None:
            errors.append(FieldError(fpath, f"{who}: {LIMIT_NAMES[field]} must be a number (got {raw[field]!r})."))
        elif number <= 0:
            errors.append(FieldError(fpath, f"{who}: {LIMIT_NAMES[field]} must be greater than 0 (got {fmt(number)})."))
        else:
            values[field] = number
    return values, errors


# --- sites -------------------------------------------------------------------


def _parse_site_row(raw: Any, path: str, label: str) -> tuple[Site | None, list[FieldError]]:
    """Validate one site row; `path` is e.g. "sites[2]" or "serviced[0]"."""
    if not isinstance(raw, dict):
        return None, [FieldError(path, f"{label} must be an object with site fields.")]
    errors: list[FieldError] = []

    sid = raw.get("id")
    if not isinstance(sid, str) or not sid.strip():
        errors.append(FieldError(f"{path}.id", f"{label}: ID is required (non-empty text)."))
        sid = None
    else:
        sid = sid.strip()

    texts = {}
    for field in ("name", "material"):
        value = raw.get(field, "")
        if value is None:
            value = ""
        if not isinstance(value, str):
            errors.append(FieldError(f"{path}.{field}", f"{label}: {field} must be text."))
            value = ""
        texts[field] = value.strip()

    numbers: dict[str, Decimal] = {}
    for field in SITE_NUMBER_FIELDS:
        fpath = f"{path}.{field}"
        if field not in raw:
            errors.append(FieldError(fpath, f"{label}: {field} is missing."))
            continue
        number = _parse_decimal(raw[field])
        if number is None:
            errors.append(FieldError(fpath, f"{label}: {field} must be a number (got {raw[field]!r})."))
            continue
        if field == "fill_pct" and not (0 <= number <= 100):
            errors.append(FieldError(fpath, f"{label}: fill level must be between 0 and 100 % (got {fmt(number)})."))
            continue
        if field != "fill_pct" and number <= 0:
            what = "load" if field == "load_kg" else "round-trip time"
            errors.append(FieldError(fpath, f"{label}: {what} must be greater than 0 (got {fmt(number)})."))
            continue
        numbers[field] = number

    if errors:
        return None, errors
    return Site(id=sid, name=texts["name"], material=texts["material"], **numbers), []


def _collect_site_errors(raw_sites: Any, max_sites: int = MAX_SITES) -> tuple[list[Site], list[FieldError]]:
    if isinstance(raw_sites, dict) and "sites" in raw_sites:
        raw_sites = raw_sites["sites"]
    if not isinstance(raw_sites, list):
        return [], [FieldError("sites", "Sites must be a list of site rows.")]
    if len(raw_sites) > max_sites:
        return [], [
            FieldError(
                "sites",
                f"{len(raw_sites)} sites entered; exact search supports at most {max_sites} here. Remove some rows.",
            )
        ]

    sites: list[Site] = []
    errors: list[FieldError] = []
    seen: dict[str, int] = {}
    for i, raw in enumerate(raw_sites):
        label = _label(raw, "Site", i)
        site, row_errors = _parse_site_row(raw, f"sites[{i}]", label)
        rid = raw.get("id") if isinstance(raw, dict) else None
        if isinstance(rid, str) and rid.strip():
            key = rid.strip().upper()
            if key in seen:
                row_errors.append(
                    FieldError(
                        f"sites[{i}].id",
                        f"{label}: duplicate ID '{rid.strip()}' — already used in row {seen[key] + 1}. "
                        f"Each site needs a unique ID.",
                    )
                )
                site = None
            else:
                seen[key] = i
        errors.extend(row_errors)
        if site is not None and not row_errors:
            sites.append(site)
    return sites, errors


def parse_sites(raw_sites: Any) -> list[Site]:
    """Validate site rows (a list, or {"sites": [...]}) and return Site objects."""
    sites, errors = _collect_site_errors(raw_sites)
    if errors:
        raise ValidationError(errors)
    return sites


def _find_site(sites: list[Site], site_id: str) -> Site | None:
    wanted = site_id.strip().upper()
    return next((s for s in sites if s.id.upper() == wanted), None)


def _site_ref(raw: Any, path: str, sites: list[Site]) -> tuple[Site | None, list[FieldError]]:
    """A site given by ID (looked up in the current sites) or as a full snapshot row."""
    if isinstance(raw, str) and raw.strip():
        site = _find_site(sites, raw)
        if site is None:
            return None, [FieldError(path, f"Unknown site ID '{raw.strip()}'.")]
        return site, []
    if isinstance(raw, dict):
        return _parse_site_row(raw, path, _label(raw, "Site", None))
    return None, [FieldError(path, "Give a site ID or a full site row.")]


def _reused_collected_ids(sites: list[Site], collected_rows: list[Site]) -> list[FieldError]:
    """A collected site sent as a full row has left the sites table. A table row with the
    same ID is therefore a new site; planning would drop it without a word, so name it."""
    done = {s.id.upper(): s.id for s in collected_rows}
    return [
        FieldError(
            f"sites[{i}].id",
            f"ID {s.id} is already used by collected site {done[s.id.upper()]}; give the new site a different ID.",
        )
        for i, s in enumerate(sites)
        if s.id.upper() in done
    ]


# --- limits ------------------------------------------------------------------


def _collect_limit_errors(raw_limits: Any) -> tuple[Limits | None, list[FieldError]]:
    if not isinstance(raw_limits, dict):
        return None, [FieldError("limits", "Limits must be an object with capacity_kg and time_limit_min.")]
    values, errors = _positive_limits(raw_limits, "limits", "Vehicle")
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


def parse_serviced(raw: Any, sites: list[Site]) -> list[Site]:
    """Serviced sites for single-vehicle replanning: IDs or snapshot rows, each at most once."""
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise ValidationError([FieldError("serviced", "Serviced sites must be a list of site IDs.")])
    out: list[Site] = []
    rows: list[Site] = []  # serviced sites sent as full rows (no longer in the sites table)
    errors: list[FieldError] = []
    for i, item in enumerate(raw):
        site, errs = _site_ref(item, f"serviced[{i}]", sites)
        if errs:
            errors.extend(errs)
        elif any(s.id.upper() == site.id.upper() for s in out):
            errors.append(FieldError(f"serviced[{i}]", f"Site {site.id} is already marked as serviced."))
        else:
            out.append(site)
            if isinstance(item, dict):
                rows.append(site)
    errors.extend(_reused_collected_ids(sites, rows))
    if errors:
        raise ValidationError(errors)
    return out


# --- fleet -------------------------------------------------------------------


def _collect_vehicle_errors(raw_vehicles: Any) -> tuple[list[Vehicle], list[FieldError]]:
    if not isinstance(raw_vehicles, list):
        return [], [FieldError("vehicles", "Vehicles must be a list of vehicle rows.")]
    if len(raw_vehicles) != FLEET_SIZE:
        return [], [FieldError("vehicles", f"The fleet needs exactly {FLEET_SIZE} vehicles (got {len(raw_vehicles)}).")]
    vehicles: list[Vehicle] = []
    errors: list[FieldError] = []
    seen: dict[str, int] = {}
    for i, raw in enumerate(raw_vehicles):
        path = f"vehicles[{i}]"
        label = _label(raw, "Vehicle", i)
        if not isinstance(raw, dict):
            errors.append(FieldError(path, f"{label} must be an object with id, capacity_kg and time_limit_min."))
            continue
        row_errors: list[FieldError] = []
        vid = raw.get("id")
        if not isinstance(vid, str) or not vid.strip():
            row_errors.append(FieldError(f"{path}.id", f"{label}: ID is required (non-empty text)."))
        else:
            vid = vid.strip()
            if vid.upper() in seen:
                row_errors.append(
                    FieldError(f"{path}.id", f"{label}: duplicate vehicle ID '{vid}' (row {seen[vid.upper()] + 1}).")
                )
            else:
                seen[vid.upper()] = i
        name = raw.get("name", "") or ""
        if not isinstance(name, str):
            row_errors.append(FieldError(f"{path}.name", f"{label}: name must be text."))
            name = ""
        values, limit_errors = _positive_limits(raw, path, label)
        row_errors.extend(limit_errors)
        if row_errors:
            errors.extend(row_errors)
        else:
            vehicles.append(Vehicle(id=vid, name=name.strip(), **values))
    return vehicles, errors


def parse_vehicles(raw_vehicles: Any) -> list[Vehicle]:
    vehicles, errors = _collect_vehicle_errors(raw_vehicles)
    if errors:
        raise ValidationError(errors)
    return vehicles


def _collect_completed_errors(
    raw: Any, sites: list[Site], vehicles: list[Vehicle]
) -> tuple[list[CompletedTrip], list[FieldError]]:
    if raw is None:
        return [], []
    if not isinstance(raw, list):
        return [], [FieldError("completed", "Completed trips must be a list of {vehicle, site} rows.")]
    trips: list[CompletedTrip] = []
    rows: list[Site] = []  # completed sites sent as full rows (no longer in the sites table)
    errors: list[FieldError] = []
    for i, item in enumerate(raw):
        path = f"completed[{i}]"
        if not isinstance(item, dict):
            errors.append(FieldError(path, "Each completed trip needs a vehicle and a site."))
            continue
        vid = item.get("vehicle")
        vehicle = None
        if isinstance(vid, str) and vid.strip():
            vehicle = next((v for v in vehicles if v.id.upper() == vid.strip().upper()), None)
        if vehicle is None:
            known = ", ".join(v.id for v in vehicles)
            errors.append(FieldError(f"{path}.vehicle", f"Unknown vehicle {vid!r}; use one of: {known}."))
        site, site_errors = _site_ref(item.get("site"), f"{path}.site", sites)
        errors.extend(site_errors)
        if site is not None and any(t.site.id.upper() == site.id.upper() for t in trips):
            errors.append(FieldError(f"{path}.site", f"Site {site.id} is already recorded as collected."))
            continue
        if vehicle is not None and site is not None:
            trips.append(CompletedTrip(vehicle=vehicle.id, site=site))
            if isinstance(item.get("site"), dict):
                rows.append(site)
    errors.extend(_reused_collected_ids(sites, rows))
    return trips, errors


def parse_fleet(
    raw_sites: Any, raw_vehicles: Any, raw_completed: Any = None
) -> tuple[list[Site], list[Vehicle], list[CompletedTrip]]:
    """Validate a two-vehicle shift: sites, vehicles and (optionally) trips already completed."""
    sites, site_errors = _collect_site_errors(raw_sites, MAX_FLEET_SITES)
    vehicles, vehicle_errors = _collect_vehicle_errors(raw_vehicles)
    errors = site_errors + vehicle_errors
    completed: list[CompletedTrip] = []
    if not errors:
        completed, completed_errors = _collect_completed_errors(raw_completed, sites, vehicles)
        errors += completed_errors
    if errors:
        raise ValidationError(errors)
    return sites, vehicles, completed


# --- files -------------------------------------------------------------------


def read_json(path: str | Path) -> Any:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def load_sites(path: str | Path) -> list[Site]:
    return parse_sites(read_json(path))


def load_limits(path: str | Path) -> Limits:
    return parse_limits(read_json(path))
