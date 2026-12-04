"""Two-vehicle planning (GreenTech required challenge and comparative experiment).

Three allocation methods, all given the same state (sites, vehicle limits and the
trips already completed):

- joint      (mode C): exact search over every assignment of each remaining site to
                       skip / vehicle 1 / vehicle 2. Fleet objective, in this order:
                       most urgent sites, most weight, least total trip time (sum
                       over both vehicles). Full ties: more sites on vehicle 1
                       (the lower-numbered vehicle is preferred), then vehicle 1's
                       alphabetically first ID list, then vehicle 2's. The guide
                       accepts any tied plan; this rule only makes runs
                       reproducible and keeps vehicle 1 from idling on a tie.
- sequential (mode B): vehicle 2 takes its best single-vehicle run first, then
                       vehicle 1 takes its best run from the sites left over.
- id_order   (mode A): sites in ID order; each goes to the first vehicle (in
                       numerical order) that still has enough capacity and time.

Breakdown / replanning: completed trips stay in each vehicle's history; only the
remaining sites are planned, within each vehicle's remaining capacity and time.
If a vehicle's new limit is below what it has already used, the excess is
reported and that vehicle gets no new sites.

Each selected site is collected in full by exactly one vehicle. The joint search
prunes a branch only when a vehicle would exceed a limit; loads and round trips
are > 0, so no feasible assignment is ever cut.

CLI:  python -m backend.fleet data/fleet.json [--shift ID]
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any, Iterable, Sequence

from .models import (
    CompletedTrip,
    FieldError,
    Limits,
    Site,
    ValidationError,
    Vehicle,
    fmt,
    parse_fleet,
    read_json,
)
from .planner import ZERO, LimitExcess, exceeds_text, limit_excess
from .planner import plan as plan_single

METHOD_LABELS = {
    "joint": "C · joint plan",
    "sequential": "B · sequential (vehicle 2 first, then vehicle 1)",
    "id_order": "A · ID order (first vehicle with room)",
}


# --- result types ------------------------------------------------------------


@dataclass(frozen=True)
class VehicleRun:
    vehicle: str
    capacity_kg: Decimal
    time_limit_min: Decimal
    completed: tuple[str, ...]  # history: sites already collected before this plan
    planned: tuple[str, ...]  # sites newly assigned by this plan
    sites: tuple[str, ...]  # completed + planned
    load_kg: Decimal  # total load of the run, completed trips included
    time_min: Decimal  # total time of the run, completed trips included
    urgent_count: int
    remaining_capacity: Decimal  # never negative; see `excess`
    remaining_time: Decimal
    excess: tuple[LimitExcess, ...]  # usage already above this vehicle's limits
    blocked: bool  # True -> no new sites for this vehicle


@dataclass(frozen=True)
class UnservedSite:
    id: str
    urgent: bool
    # Limits each vehicle would break if the site were added to its run.
    if_added: tuple[tuple[str, tuple[LimitExcess, ...]], ...]
    # True when the site does not fit any vehicle even with no other new site.
    no_vehicle_can_serve: bool
    explanation: tuple[str, ...]


@dataclass(frozen=True)
class FleetPlan:
    method: str  # "joint", "sequential" or "id_order"
    label: str
    runs: tuple[VehicleRun, ...]
    urgent_count: int
    total_weight: Decimal
    total_time: Decimal  # sum of both vehicles' trip times
    served: tuple[str, ...]
    unserved: tuple[UnservedSite, ...]
    notes: tuple[str, ...]  # blocked vehicles, empty plan reasons


@dataclass(frozen=True)
class PlanDelta:
    """other plan minus the joint plan."""

    urgent: int
    weight: Decimal
    time: Decimal
    missed: tuple[str, ...]  # served by the joint plan but not by the other plan
    extra: tuple[str, ...]  # served by the other plan but not by the joint plan


@dataclass(frozen=True)
class FleetComparison:
    joint: FleetPlan
    sequential: FleetPlan
    id_order: FleetPlan
    sequential_delta: PlanDelta
    id_order_delta: PlanDelta
    summary: tuple[str, ...]


# --- shared state ------------------------------------------------------------


@dataclass(frozen=True)
class _VehicleState:
    vehicle: Vehicle
    completed: tuple[Site, ...]
    spent_weight: Decimal
    spent_time: Decimal
    spent_urgent: int
    excess: tuple[LimitExcess, ...]
    capacity_left: Decimal  # 0 when blocked
    time_left: Decimal


def _totals(sites: Iterable[Site]) -> tuple[Decimal, Decimal, int]:
    w, t, u = ZERO, ZERO, 0
    for s in sites:
        w += s.load_kg
        t += s.round_trip_min
        u += 1 if s.urgent else 0
    return w, t, u


def _join(ids: Sequence[str]) -> str:
    return "+".join(ids) if ids else "—"


def _prepare(
    sites: Iterable[Site], vehicles: Sequence[Vehicle], completed: Sequence[CompletedTrip]
) -> tuple[list[Site], list[_VehicleState]]:
    done = {t.site.id.upper() for t in completed}
    remaining = sorted((s for s in sites if s.id.upper() not in done), key=lambda s: s.id)
    states = []
    for v in vehicles:
        mine = tuple(t.site for t in completed if t.vehicle.upper() == v.id.upper())
        w, t, u = _totals(mine)
        excess = limit_excess(w, t, v.capacity_kg, v.time_limit_min)
        cap_left = ZERO if excess else v.capacity_kg - w
        time_left = ZERO if excess else v.time_limit_min - t
        states.append(_VehicleState(v, mine, w, t, u, excess, cap_left, time_left))
    return remaining, states


# --- the three allocation methods ------------------------------------------


def _joint_assignment(remaining: list[Site], states: list[_VehicleState]) -> list[list[str]]:
    n, k = len(remaining), len(states)
    ids = [s.id for s in remaining]
    loads = [s.load_kg for s in remaining]
    trips = [s.round_trip_min for s in remaining]
    urgent = [1 if s.urgent else 0 for s in remaining]
    caps = [st.capacity_left for st in states]
    tlims = [st.time_left for st in states]

    used_w = [ZERO] * k
    used_t = [ZERO] * k
    assign = [-1] * n
    best: list[tuple | None] = [None]

    def visit(u: int, w: Decimal, t: Decimal) -> None:
        head = (-u, -w, t)
        current = best[0]
        if current is not None and head > current[:3]:
            return
        lists = tuple(tuple(ids[i] for i in range(n) if assign[i] == v) for v in range(k))
        # Full tie on urgent / weight / time: more sites on vehicle 1 (lower-numbered vehicle
        # first), then the alphabetically first ID lists (vehicle 1's, then vehicle 2's).
        key = head + tuple(-len(lst) for lst in lists) + lists
        if current is None or key < current:
            best[0] = key

    def walk(i: int, u: int, w: Decimal, t: Decimal) -> None:
        if i == n:
            visit(u, w, t)
            return
        li, ti = loads[i], trips[i]
        for v in range(k):  # give site i to vehicle v
            nw, nt = used_w[v] + li, used_t[v] + ti
            if nw <= caps[v] and nt <= tlims[v]:
                old_w, old_t = used_w[v], used_t[v]
                used_w[v], used_t[v], assign[i] = nw, nt, v
                walk(i + 1, u + urgent[i], w + li, t + ti)
                used_w[v], used_t[v], assign[i] = old_w, old_t, -1
        walk(i + 1, u, w, t)  # skip site i

    walk(0, 0, ZERO, ZERO)
    return [list(x) for x in best[0][3 + k :]]  # key = head (3) + site counts (k) + ID lists (k)


def _sequential_assignment(remaining: list[Site], states: list[_VehicleState]) -> list[list[str]]:
    left = list(remaining)
    result: list[list[str]] = [[] for _ in states]
    for vi in reversed(range(len(states))):  # vehicle 2 first, then vehicle 1
        st = states[vi]
        run = plan_single(left, Limits(capacity_kg=st.capacity_left, time_limit_min=st.time_left))
        result[vi] = list(run.selected)
        taken = set(run.selected)
        left = [s for s in left if s.id not in taken]
    return result


def _id_order_assignment(remaining: list[Site], states: list[_VehicleState]) -> list[list[str]]:
    used_w = [ZERO] * len(states)
    used_t = [ZERO] * len(states)
    result: list[list[str]] = [[] for _ in states]
    for s in remaining:  # already in ID order
        for v, st in enumerate(states):  # vehicles in numerical order
            if used_w[v] + s.load_kg <= st.capacity_left and used_t[v] + s.round_trip_min <= st.time_left:
                used_w[v] += s.load_kg
                used_t[v] += s.round_trip_min
                result[v].append(s.id)
                break
    return result


ASSIGNERS = {"joint": _joint_assignment, "sequential": _sequential_assignment, "id_order": _id_order_assignment}


# --- building a result -------------------------------------------------------


def _unserved(site: Site, runs: list[VehicleRun], states: list[_VehicleState]) -> UnservedSite:
    status = f"urgent, {fmt(site.fill_pct)} % ≥ 85 %" if site.urgent else f"not urgent, {fmt(site.fill_pct)} % < 85 %"
    if_added = []
    alone_fail = 0
    lines = []
    for run, st in zip(runs, states):
        ex = limit_excess(
            run.load_kg + site.load_kg, run.time_min + site.round_trip_min, run.capacity_kg, run.time_limit_min
        )
        if_added.append((run.vehicle, ex))
        alone = limit_excess(
            st.spent_weight + site.load_kg, st.spent_time + site.round_trip_min, run.capacity_kg, run.time_limit_min
        )
        if alone or run.blocked:
            alone_fail += 1
        if run.blocked:
            lines.append(f"{run.vehicle} is blocked: its limit is already exceeded ({exceeds_text(run.excess)}).")
        elif ex:
            lines.append(f"Adding {site.id} to {run.vehicle} ({_join(run.sites)}) would exceed: {exceeds_text(ex)}.")
        else:
            lines.append(f"Adding {site.id} to {run.vehicle} ({_join(run.sites)}) would still fit both limits.")
    no_vehicle = alone_fail == len(runs)
    head = f"{site.id} ({status})" + (" cannot be served by any vehicle:" if no_vehicle else " is not served:")
    return UnservedSite(
        id=site.id,
        urgent=site.urgent,
        if_added=tuple(if_added),
        no_vehicle_can_serve=no_vehicle,
        explanation=(head,) + tuple(lines),
    )


def _build(method: str, remaining: list[Site], states: list[_VehicleState], assignment: list[list[str]]) -> FleetPlan:
    by_id = {s.id: s for s in remaining}
    runs: list[VehicleRun] = []
    notes: list[str] = []
    for st, ids in zip(states, assignment):
        planned = [by_id[i] for i in sorted(ids)]
        pw, pt, pu = _totals(planned)
        v = st.vehicle
        load, time = st.spent_weight + pw, st.spent_time + pt
        runs.append(
            VehicleRun(
                vehicle=v.id,
                capacity_kg=v.capacity_kg,
                time_limit_min=v.time_limit_min,
                completed=tuple(s.id for s in st.completed),
                planned=tuple(s.id for s in planned),
                sites=tuple(s.id for s in st.completed) + tuple(s.id for s in planned),
                load_kg=load,
                time_min=time,
                urgent_count=st.spent_urgent + pu,
                remaining_capacity=max(ZERO, v.capacity_kg - load),
                remaining_time=max(ZERO, v.time_limit_min - time),
                excess=st.excess,
                blocked=bool(st.excess),
            )
        )
        if st.excess:
            notes.append(
                f"{v.id}: already used {exceeds_text(st.excess)} — the new limit is below actual usage; "
                f"no new sites for {v.id}, completed trips stay in the history."
            )
    served_new = {i for ids in assignment for i in ids}
    unserved = tuple(_unserved(s, runs, states) for s in remaining if s.id not in served_new)
    served = tuple(sid for run in runs for sid in run.sites)
    if not served:
        notes.append(
            "No feasible trip for either vehicle." if remaining else "No sites in the shift."
        )
    return FleetPlan(
        method=method,
        label=METHOD_LABELS[method],
        runs=tuple(runs),
        urgent_count=sum(r.urgent_count for r in runs),
        total_weight=sum((r.load_kg for r in runs), ZERO),
        total_time=sum((r.time_min for r in runs), ZERO),
        served=served,
        unserved=unserved,
        notes=tuple(notes),
    )


# --- public API --------------------------------------------------------------


def plan_fleet(
    sites: Iterable[Site],
    vehicles: Sequence[Vehicle],
    completed: Sequence[CompletedTrip] = (),
    method: str = "joint",
) -> FleetPlan:
    if method not in ASSIGNERS:
        raise ValueError(f"unknown method {method!r}")
    remaining, states = _prepare(sites, vehicles, completed)
    return _build(method, remaining, states, ASSIGNERS[method](remaining, states))


def plan_joint(sites, vehicles, completed=()) -> FleetPlan:
    return plan_fleet(sites, vehicles, completed, "joint")


def plan_sequential(sites, vehicles, completed=()) -> FleetPlan:
    return plan_fleet(sites, vehicles, completed, "sequential")


def plan_id_order(sites, vehicles, completed=()) -> FleetPlan:
    return plan_fleet(sites, vehicles, completed, "id_order")


def _delta(other: FleetPlan, joint: FleetPlan) -> PlanDelta:
    return PlanDelta(
        urgent=other.urgent_count - joint.urgent_count,
        weight=other.total_weight - joint.total_weight,
        time=other.total_time - joint.total_time,
        missed=tuple(sorted(set(joint.served) - set(other.served))),
        extra=tuple(sorted(set(other.served) - set(joint.served))),
    )


def _delta_line(name: str, d: PlanDelta) -> str:
    if d.urgent == 0 and d.weight == 0 and d.time == 0:
        return f"{name} matches the joint plan (same urgent sites, weight and total time)."
    parts = [
        f"{d.urgent:+d} urgent",
        f"{'+' if d.weight >= 0 else ''}{fmt(d.weight)} kg",
        f"{'+' if d.time >= 0 else ''}{fmt(d.time)} min",
    ]
    sites = []
    if d.missed:
        sites.append(f"misses {', '.join(d.missed)}")
    if d.extra:
        sites.append(f"serves {', '.join(d.extra)} instead")
    return f"{name} vs joint: {', '.join(parts)}" + (f" ({'; '.join(sites)})" if sites else "") + "."


def compare_fleet(
    sites: Iterable[Site], vehicles: Sequence[Vehicle], completed: Sequence[CompletedTrip] = ()
) -> FleetComparison:
    sites = list(sites)
    joint = plan_joint(sites, vehicles, completed)
    seq = plan_sequential(sites, vehicles, completed)
    ido = plan_id_order(sites, vehicles, completed)
    d_seq, d_ido = _delta(seq, joint), _delta(ido, joint)
    return FleetComparison(
        joint=joint,
        sequential=seq,
        id_order=ido,
        sequential_delta=d_seq,
        id_order_delta=d_ido,
        summary=(_delta_line("Sequential (B)", d_seq), _delta_line("ID order (A)", d_ido)),
    )


def record_completed(
    sites: Iterable[Site],
    vehicles: Sequence[Vehicle],
    completed: Sequence[CompletedTrip],
    vehicle_id: str,
    site_id: str,
) -> list[CompletedTrip]:
    """Record that `vehicle_id` has collected `site_id` (a snapshot of the site is kept)."""
    vehicle = next((v for v in vehicles if v.id.upper() == vehicle_id.strip().upper()), None)
    if vehicle is None:
        raise ValidationError([FieldError("completed.vehicle", f"Unknown vehicle {vehicle_id!r}.")])
    site = next((s for s in sites if s.id.upper() == site_id.strip().upper()), None)
    if site is None:
        raise ValidationError([FieldError("completed.site", f"Unknown site ID {site_id!r}.")])
    if any(t.site.id.upper() == site.id.upper() for t in completed):
        raise ValidationError([FieldError("completed.site", f"Site {site.id} is already recorded as collected.")])
    return list(completed) + [CompletedTrip(vehicle=vehicle.id, site=site)]


# --- test shifts file (data/fleet.json) ------------------------------------------


@dataclass(frozen=True)
class FleetShift:
    id: str
    title: str
    description: str
    sites: tuple[Site, ...]
    vehicles: tuple[Vehicle, ...]
    breakdown: dict | None  # {"description", "vehicles" (new limits), "completed"} parsed below
    after_vehicles: tuple[Vehicle, ...] | None
    after_completed: tuple[CompletedTrip, ...] | None


def _prefixed(errors: list[FieldError], prefix: str) -> list[FieldError]:
    return [FieldError(f"{prefix}.{e.field}", e.message) for e in errors]


def load_fleet_shifts(path: str | Path) -> list[FleetShift]:
    """Read data/fleet.json. A shift's "sites" is a list of rows or a file name next to it."""
    path = Path(path)
    raw = read_json(path)
    shifts_raw = raw.get("shifts") if isinstance(raw, dict) else None
    if not isinstance(shifts_raw, list) or not shifts_raw:
        raise ValidationError([FieldError("shifts", "fleet.json needs a non-empty \"shifts\" list.")])

    shifts: list[FleetShift] = []
    errors: list[FieldError] = []
    for i, sh in enumerate(shifts_raw):
        prefix = f"shifts[{i}]"
        if not isinstance(sh, dict):
            errors.append(FieldError(prefix, "Each shift must be an object."))
            continue
        raw_sites = sh.get("sites")
        if isinstance(raw_sites, str):
            raw_sites = read_json(path.parent / raw_sites)
        try:
            sites, vehicles, _ = parse_fleet(raw_sites, sh.get("vehicles"))
        except ValidationError as exc:
            errors.extend(_prefixed(exc.errors, prefix))
            continue

        bd = sh.get("breakdown")
        after_vehicles = after_completed = None
        if bd is not None:
            # New limits: start from the original vehicles and apply the changes listed.
            changes = {str(c.get("vehicle", "")).upper(): c for c in bd.get("limit_changes", []) if isinstance(c, dict)}
            raw_after = []
            for v in vehicles:
                row = {"id": v.id, "name": v.name, "capacity_kg": v.capacity_kg, "time_limit_min": v.time_limit_min}
                change = changes.get(v.id.upper(), {})
                for field in ("capacity_kg", "time_limit_min"):
                    if field in change:
                        row[field] = change[field]
                raw_after.append(row)
            unknown = set(changes) - {v.id.upper() for v in vehicles}
            if unknown:
                errors.append(FieldError(f"{prefix}.breakdown.limit_changes", f"Unknown vehicle(s): {sorted(unknown)}."))
                continue
            try:
                _, after_v, after_c = parse_fleet(raw_sites, raw_after, bd.get("completed", []))
            except ValidationError as exc:
                errors.extend(_prefixed(exc.errors, f"{prefix}.breakdown"))
                continue
            after_vehicles, after_completed = tuple(after_v), tuple(after_c)

        shifts.append(
            FleetShift(
                id=str(sh.get("id", f"shift-{i + 1}")),
                title=str(sh.get("title", "")),
                description=str(sh.get("description", "")),
                sites=tuple(sites),
                vehicles=tuple(vehicles),
                breakdown=bd,
                after_vehicles=after_vehicles,
                after_completed=after_completed,
            )
        )
    if errors:
        raise ValidationError(errors)
    return shifts


# --- CLI ---------------------------------------------------------------------


def _limits_line(vehicles: Sequence[Vehicle]) -> str:
    return " · ".join(f"{v.id} {fmt(v.capacity_kg)} kg / {fmt(v.time_limit_min)} min" for v in vehicles)


def _plan_lines(p: FleetPlan) -> list[str]:
    out = [
        f"{p.label}: {p.urgent_count} urgent · {fmt(p.total_weight)} kg · {fmt(p.total_time)} min total trip time"
    ]
    for r in p.runs:
        done = f" (done: {_join(r.completed)})" if r.completed else ""
        flag = "  BLOCKED, excess " + exceeds_text(r.excess) if r.blocked else ""
        out.append(
            f"    {r.vehicle}: {_join(r.sites):<12} load {fmt(r.load_kg)}/{fmt(r.capacity_kg)} kg · "
            f"time {fmt(r.time_min)}/{fmt(r.time_limit_min)} min{done}{flag}"
        )
    for u in p.unserved:
        out.append("    not served — " + " ".join(u.explanation))
    for note in p.notes:
        out.append("    note: " + note)
    return out


def _comparison_lines(cmp: FleetComparison) -> list[str]:
    lines = []
    for p in (cmp.joint, cmp.sequential, cmp.id_order):
        lines += _plan_lines(p)
    lines += ["  " + s for s in cmp.summary]
    return lines


def render_shift(shift: FleetShift) -> str:
    lines = [f"=== {shift.id}: {shift.title} ==="]
    if shift.description:
        lines.append(shift.description)
    lines.append(
        "Sites: "
        + " | ".join(
            f"{s.id} {fmt(s.fill_pct)}% {fmt(s.load_kg)} kg {fmt(s.round_trip_min)} min{' (urgent)' if s.urgent else ''}"
            for s in shift.sites
        )
    )
    lines.append("Vehicles: " + _limits_line(shift.vehicles))
    lines += _comparison_lines(compare_fleet(shift.sites, shift.vehicles))
    if shift.after_vehicles is not None:
        desc = (shift.breakdown or {}).get("description", "")
        done = ", ".join(f"{t.vehicle} collected {t.site.id}" for t in shift.after_completed) or "none"
        lines.append("")
        lines.append(f"--- After breakdown{': ' + desc if desc else ''} ---")
        lines.append(f"Completed trips: {done}. New limits: {_limits_line(shift.after_vehicles)}")
        lines += _comparison_lines(compare_fleet(shift.sites, shift.after_vehicles, shift.after_completed))
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m backend.fleet", description="Two-vehicle collection planning.")
    parser.add_argument("path", nargs="?", default="data/fleet.json", help="fleet shifts file (default data/fleet.json)")
    parser.add_argument("--shift", help="only this shift ID")
    args = parser.parse_args(argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    try:
        shifts = load_fleet_shifts(args.path)
    except ValidationError as exc:
        for e in exc.errors:
            print(f"error: {e.field}: {e.message}", file=sys.stderr)
        return 2
    if args.shift:
        shifts = [s for s in shifts if s.id == args.shift]
        if not shifts:
            print(f"error: no shift with id {args.shift!r}", file=sys.stderr)
            return 2
    print("\n\n".join(render_shift(s) for s in shifts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
