"""Independent reference for the comparative experiment. Does not import backend/.

For one state of a two-vehicle shift (sites, both vehicles' limits, trips already
completed) it enumerates every assignment of each site not yet collected to
skip / V1 / V2 (3^n assignments), keeps the assignments within both vehicles' weight
and time limits and ranks them by the case guide's order:

    1. most urgent sites (fill level of at least 85 %),
    2. most weight collected,
    3. least total trip time (sum over both vehicles).

Completed trips count in the totals and use up their vehicle's capacity and time.
A vehicle whose completed trips already exceed a (new) limit can take no new site.
Every plan with the best (urgent, weight, time) is returned, so ties are visible.

`evaluate` checks any plan on its own: totals, limit violations and duplicate
assignments. The experiment computes every mode's metrics with it, not with the
numbers the planner reports.

The code is deliberately different from backend/fleet.py: exact fractions instead of
Decimal, a plain itertools.product loop instead of a pruned recursive search, its own
JSON reading. A mistake in the planner therefore cannot hide in the reference.

CLI:
    python -m experiment.reference experiment/shifts/S1.json
    python -m experiment.reference experiment/shifts/S1.json --v2-time-delta -5 --completed V1:A
"""
from __future__ import annotations

import argparse
import itertools
import json
import sys
import time
from dataclasses import dataclass, replace
from fractions import Fraction
from pathlib import Path
from typing import Any, Sequence

URGENT_PCT = 85
SKIP = 0  # assignment codes: 0 = skip, 1 = first vehicle, 2 = second vehicle


@dataclass(frozen=True)
class RefSite:
    id: str
    fill: Fraction
    load: Fraction
    trip: Fraction

    @property
    def urgent(self) -> bool:
        return self.fill >= URGENT_PCT


@dataclass(frozen=True)
class RefVehicle:
    id: str
    capacity: Fraction
    time_limit: Fraction


@dataclass(frozen=True)
class State:
    """What a run gives to every mode: sites, vehicle limits and the trips already completed."""

    sites: tuple[RefSite, ...]
    vehicles: tuple[RefVehicle, RefVehicle]
    completed: tuple[tuple[str, str], ...] = ()  # (vehicle id, site id)


@dataclass(frozen=True)
class Check:
    """A plan checked independently. Runs include the completed trips."""

    runs: tuple[tuple[str, ...], tuple[str, ...]]
    urgent: int
    weight: Fraction
    time: Fraction
    loads: tuple[Fraction, Fraction]
    times: tuple[Fraction, Fraction]
    violations: tuple[str, ...]  # one line per limit exceeded, e.g. "V2 weight 50 > 45 kg"
    duplicates: tuple[str, ...]  # one entry per extra assignment of a site
    unknown: tuple[str, ...]  # IDs that are not sites of the shift


@dataclass(frozen=True)
class Reference:
    urgent: int
    weight: Fraction
    time: Fraction
    plans: tuple[tuple[tuple[str, ...], tuple[str, ...]], ...]  # every optimal plan: new sites of V1, of V2
    assignments: int  # 3^n assignments enumerated
    feasible: int  # of which within every limit
    unservable: tuple[str, ...]  # remaining sites that no vehicle can take, even alone
    runtime_ms: float


# --- reading ----------------------------------------------------------------------


def num(value: Any) -> Fraction:
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        raise ValueError(f"not a number: {value!r}")
    return Fraction(str(value))


def state_from_raw(raw: dict) -> State:
    sites = tuple(
        RefSite(str(s["id"]), num(s["fill_pct"]), num(s["load_kg"]), num(s["round_trip_min"])) for s in raw["sites"]
    )
    ids = [s.id for s in sites]
    if len(set(ids)) != len(ids):
        raise ValueError(f"duplicate site IDs in {ids}")
    vehicles = tuple(RefVehicle(str(v["id"]), num(v["capacity_kg"]), num(v["time_limit_min"])) for v in raw["vehicles"])
    if len(vehicles) != 2:
        raise ValueError("the reference handles exactly two vehicles")
    return State(sites=tuple(sorted(sites, key=lambda s: s.id)), vehicles=vehicles)  # type: ignore[arg-type]


def load_state(path: str | Path) -> tuple[dict, State]:
    with open(path, encoding="utf-8") as fh:
        raw = json.load(fh)
    return raw, state_from_raw(raw)


def with_v2_time(state: State, delta: Fraction | int) -> State:
    v1, v2 = state.vehicles
    return replace(state, vehicles=(v1, replace(v2, time_limit=v2.time_limit + Fraction(delta))))


def with_completed(state: State, vehicle_id: str, site_id: str) -> State:
    if vehicle_id not in {v.id for v in state.vehicles}:
        raise ValueError(f"unknown vehicle {vehicle_id!r}")
    if site_id not in {s.id for s in state.sites}:
        raise ValueError(f"unknown site {site_id!r}")
    return replace(state, completed=state.completed + ((vehicle_id, site_id),))


# --- checking one plan ------------------------------------------------------------


def _history(state: State) -> tuple[list[str], list[str]]:
    hist: tuple[list[str], list[str]] = ([], [])
    for vid, sid in state.completed:
        hist[[v.id for v in state.vehicles].index(vid)].append(sid)
    return hist


def evaluate(state: State, planned: Sequence[Sequence[str]]) -> Check:
    """Check a plan given as the new sites of each vehicle (completed trips are added here)."""
    by_id = {s.id: s for s in state.sites}
    hist = _history(state)
    runs = tuple(tuple(hist[v]) + tuple(planned[v]) for v in range(2))
    unknown = tuple(sid for run in runs for sid in run if sid not in by_id)
    every = [sid for run in runs for sid in run if sid in by_id]
    duplicates = tuple(sid for i, sid in enumerate(every) if sid in every[:i])

    loads, times, violations = [], [], []
    for v, veh in enumerate(state.vehicles):
        load = sum((by_id[s].load for s in runs[v] if s in by_id), Fraction(0))
        trip = sum((by_id[s].trip for s in runs[v] if s in by_id), Fraction(0))
        loads.append(load)
        times.append(trip)
        h_load = sum((by_id[s].load for s in hist[v]), Fraction(0))
        h_time = sum((by_id[s].trip for s in hist[v]), Fraction(0))
        # A limit already exceeded by the completed trips alone is a fact of the run, not a
        # planning error - unless the plan still adds sites to that vehicle.
        added = len(planned[v]) > 0
        if load > veh.capacity and (added or h_load <= veh.capacity):
            violations.append(f"{veh.id} weight {_fmt(load)} > {_fmt(veh.capacity)} kg")
        if trip > veh.time_limit and (added or h_time <= veh.time_limit):
            violations.append(f"{veh.id} time {_fmt(trip)} > {_fmt(veh.time_limit)} min")

    served = list(dict.fromkeys(every))  # each site counted once in the totals
    return Check(
        runs=runs,  # type: ignore[arg-type]
        urgent=sum(1 for s in served if by_id[s].urgent),
        weight=sum((by_id[s].load for s in served), Fraction(0)),
        time=sum(times, Fraction(0)),
        loads=tuple(loads),  # type: ignore[arg-type]
        times=tuple(times),  # type: ignore[arg-type]
        violations=tuple(violations),
        duplicates=duplicates,
        unknown=unknown,
    )


# --- the exhaustive search -------------------------------------------------------------


def best(state: State) -> Reference:
    start = time.perf_counter()
    done = {sid for _, sid in state.completed}
    remaining = [s for s in state.sites if s.id not in done]
    by_id = {s.id: s for s in state.sites}
    hist = _history(state)
    h_load = [sum((by_id[s].load for s in hist[v]), Fraction(0)) for v in range(2)]
    h_time = [sum((by_id[s].trip for s in hist[v]), Fraction(0)) for v in range(2)]
    h_urgent = sum(1 for v in range(2) for s in hist[v] if by_id[s].urgent)
    caps = [v.capacity for v in state.vehicles]
    tlims = [v.time_limit for v in state.vehicles]

    best_key = None
    plans: list[tuple[int, ...]] = []
    assignments = feasible = 0
    for choice in itertools.product((SKIP, 1, 2), repeat=len(remaining)):
        assignments += 1
        load, trip, new = list(h_load), list(h_time), [0, 0]
        urgent = h_urgent
        for site, c in zip(remaining, choice):
            if c != SKIP:
                load[c - 1] += site.load
                trip[c - 1] += site.trip
                new[c - 1] += 1
                urgent += site.urgent
        if any(new[v] and (load[v] > caps[v] or trip[v] > tlims[v]) for v in range(2)):
            continue
        feasible += 1
        key = (urgent, load[0] + load[1], -(trip[0] + trip[1]))
        if best_key is None or key > best_key:
            best_key, plans = key, [choice]
        elif key == best_key:
            plans.append(choice)

    def fits(v: int, s: RefSite) -> bool:
        return h_load[v] + s.load <= caps[v] and h_time[v] + s.trip <= tlims[v]

    unservable = tuple(s.id for s in remaining if not fits(0, s) and not fits(1, s))
    decoded = tuple(
        tuple(tuple(s.id for s, c in zip(remaining, choice) if c == v) for v in (1, 2)) for choice in plans
    )
    assert best_key is not None  # skipping every site is always feasible
    return Reference(
        urgent=best_key[0],
        weight=best_key[1],
        time=-best_key[2],
        plans=decoded,  # type: ignore[arg-type]
        assignments=assignments,
        feasible=feasible,
        unservable=unservable,
        runtime_ms=(time.perf_counter() - start) * 1000,
    )


# --- output ------------------------------------------------------------------------


def _fmt(x: Fraction) -> str:
    return str(x.numerator) if x.denominator == 1 else f"{float(x):g}"


def plan_text(state: State, planned: Sequence[Sequence[str]]) -> str:
    hist = _history(state)
    parts = []
    for v, veh in enumerate(state.vehicles):
        done = [f"{s} (done)" for s in hist[v]]
        parts.append(f"{veh.id} " + ("+".join(done + list(planned[v])) or "-"))
    return " | ".join(parts)


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Exhaustive skip / V1 / V2 reference for one two-vehicle shift.")
    ap.add_argument("shift", help="shift file, e.g. experiment/shifts/S1.json")
    ap.add_argument("--v2-time-delta", type=Fraction, default=Fraction(0), help="change of V2's time limit, e.g. -5")
    ap.add_argument("--completed", action="append", default=[], metavar="VEHICLE:SITE", help="a trip already completed")
    args = ap.parse_args(argv)

    _, state = load_state(args.shift)
    if args.v2_time_delta:
        state = with_v2_time(state, args.v2_time_delta)
    for item in args.completed:
        vid, _, sid = item.partition(":")
        state = with_completed(state, vid, sid)

    ref = best(state)
    limits = ", ".join(f"{v.id} {_fmt(v.capacity)} kg / {_fmt(v.time_limit)} min" for v in state.vehicles)
    print(f"Limits: {limits}" + (f"; completed: {', '.join(f'{v}:{s}' for v, s in state.completed)}" if state.completed else ""))
    print(f"Best: {ref.urgent} urgent, {_fmt(ref.weight)} kg, {_fmt(ref.time)} min total trip time")
    print(f"Optimal plans ({len(ref.plans)}):")
    for p in ref.plans:
        print(f"  {plan_text(state, p)}")
    print(f"Sites no vehicle can serve: {', '.join(ref.unservable) or 'none'}")
    print(f"{ref.assignments} assignments enumerated, {ref.feasible} within the limits, {ref.runtime_ms:.1f} ms")
    return 0


if __name__ == "__main__":
    sys.exit(main())
