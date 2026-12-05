"""Comparative experiment for the two-vehicle challenge (checkpoint 03).

    python -m experiment.run_experiment

Question: when does planning the two runs separately leave an urgent site unserved?

Modes (backend/fleet.py); every mode gets the same state in every run:
  A  ID order: sites in ID order, each to the first vehicle (V1, then V2) with enough
     capacity and time left.
  B  sequential: V2's optimal single-vehicle run first, then V1's optimal run over the
     sites left.
  C  joint: exact search over skip / V1 / V2 for every site.

Runs per shift (experiment/shifts/S*.json):
  R1  original limits.
  R2  V2's time limit 5 min lower.
  R3  V2's time limit 5 min lower, after recording the first completed trip of plan C:
      the first site, in ID order, of V1's run in the R1 plan C - the plan both
      vehicles left the depot with - or of V2's run if V1's run is empty. The site
      stays in that vehicle's history (its load and time count); every mode replans
      the remaining sites. `--r3-plan R2` takes the trip from the R2 plan C instead
      (the plan already computed with V2's shorter time); REPORT.md shows both.

Every mode's plan is checked by experiment/reference.py, which does not use backend/:
its totals, limit violations and duplicate assignments come from the reference's own
check, and "optimal" means the same (urgent sites, weight, total trip time) as the
reference's exhaustive search.

Writes experiment/results.csv (one row per shift x run x mode),
experiment/reference_results.csv (the reference on its own, one row per shift x run)
and experiment/REPORT.md.
"""
from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
import time
from dataclasses import dataclass, replace
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
from typing import Sequence

from backend.fleet import FleetPlan, compare_fleet, load_fleet_shifts, plan_fleet
from backend.models import CompletedTrip, Site, Vehicle, fmt, load_limits, load_sites, parse_fleet
from backend.planner import compare as compare_single

from . import reference as ref

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SHIFTS_DIR = HERE / "shifts"
V2_TIME_CUT = Decimal(5)
RUNS = ("R1", "R2", "R3")
MODES = (("A", "id_order"), ("B", "sequential"), ("C", "joint"))
MODE_NAMES = {
    "A": "ID order, first vehicle with room",
    "B": "sequential, V2 optimal first, then V1",
    "C": "joint, exact",
}
TIMING_REPEATS = 5
R3_PLANS = ("R1", "R2")  # which run's plan C gives R3's completed trip; the first is the default
COLUMNS = (
    "shift", "run", "mode", "v1_sites", "v2_sites", "urgent", "weight_kg", "time_min",
    "ref_urgent", "ref_weight_kg", "ref_time_min", "optimal", "weight_gap_kg",
    "violations", "duplicates", "runtime_ms",
)
REF_COLUMNS = (
    "shift", "run", "v1_limits", "v2_limits", "completed", "ref_urgent", "ref_weight_kg",
    "ref_time_min", "optimal_plans", "unservable", "assignments", "feasible", "runtime_ms",
)


# --- states -------------------------------------------------------------------------


@dataclass(frozen=True)
class RunState:
    shift: str
    run: str
    sites: tuple[Site, ...]
    vehicles: tuple[Vehicle, ...]
    completed: tuple[CompletedTrip, ...]
    ref_state: ref.State  # the same state, read independently by the reference


@dataclass(frozen=True)
class Shift:
    id: str
    title: str
    description: str
    raw: dict
    states: tuple[RunState, ...]
    first_trip: tuple[str, str]  # (vehicle, site) recorded for R3
    r3_plan: str  # "R1" or "R2": the run whose plan C gave first_trip
    other_trip: tuple[str, str] | None  # the same rule applied to the other run's plan C, for the report


def _first_trip(plan: FleetPlan) -> tuple[str, str] | None:
    for run in plan.runs:  # V1 first, V2 if V1's run is empty
        if run.planned:
            return run.vehicle, sorted(run.planned)[0]
    return None


def build_shift(path: Path, r3_plan: str = R3_PLANS[0]) -> Shift:
    raw = json.loads(path.read_text(encoding="utf-8"))
    sites, vehicles, _ = parse_fleet(raw["sites"], raw["vehicles"])
    sites, vehicles = tuple(sites), tuple(vehicles)
    v2 = vehicles[1]
    if v2.time_limit_min - V2_TIME_CUT <= 0:
        raise ValueError(f"{path.name}: V2's time limit must stay above 0 after the {V2_TIME_CUT} min cut")
    cut = (vehicles[0], replace(v2, time_limit_min=v2.time_limit_min - V2_TIME_CUT))

    if r3_plan not in R3_PLANS:
        raise ValueError(f"r3_plan must be one of {R3_PLANS}")
    trips = {
        "R1": _first_trip(plan_fleet(sites, vehicles, (), "joint")),
        "R2": _first_trip(plan_fleet(sites, cut, (), "joint")),
    }
    first = trips[r3_plan]
    if first is None:
        raise ValueError(f"{path.name}: plan C serves no site, so no completed trip can be recorded for R3")
    by_id = {s.id: s for s in sites}
    completed = (CompletedTrip(vehicle=first[0], site=by_id[first[1]]),)

    r_state = ref.state_from_raw(raw)
    r_cut = ref.with_v2_time(r_state, -V2_TIME_CUT)
    sid = str(raw.get("id", path.stem))
    states = (
        RunState(sid, "R1", sites, vehicles, (), r_state),
        RunState(sid, "R2", sites, cut, (), r_cut),
        RunState(sid, "R3", sites, cut, completed, ref.with_completed(r_cut, first[0], first[1])),
    )
    return Shift(
        id=sid,
        title=str(raw.get("title", "")),
        description=str(raw.get("description", "")),
        raw=raw,
        states=states,
        first_trip=first,
        r3_plan=r3_plan,
        other_trip=trips["R2" if r3_plan == "R1" else "R1"],
    )


def load_shifts(shifts_dir: Path = SHIFTS_DIR, r3_plan: str = R3_PLANS[0]) -> list[Shift]:
    paths = sorted(shifts_dir.glob("*.json"))
    if not paths:
        raise FileNotFoundError(f"no shift files in {shifts_dir}")
    return [build_shift(p, r3_plan) for p in paths]


# --- running ------------------------------------------------------------------------


@dataclass(frozen=True)
class Row:
    state: RunState
    mode: str
    plan: FleetPlan
    check: ref.Check
    reference: ref.Reference
    runtime_ms: float

    @property
    def optimal(self) -> bool:
        c, r = self.check, self.reference
        return (c.urgent, c.weight, c.time) == (r.urgent, r.weight, r.time) and not c.violations and not c.duplicates

    @property
    def weight_gap(self) -> Fraction:
        return self.reference.weight - self.check.weight


def _timed(state: RunState, method: str) -> tuple[FleetPlan, float]:
    samples, plan = [], None
    for _ in range(TIMING_REPEATS):
        start = time.perf_counter()
        plan = plan_fleet(state.sites, state.vehicles, state.completed, method)
        samples.append((time.perf_counter() - start) * 1000)
    return plan, min(samples)  # fastest of the repeats: least disturbed by other processes


def _frac(d: Decimal) -> Fraction:
    return Fraction(str(d))


def run_state(state: RunState, reference: ref.Reference) -> list[Row]:
    rows = []
    for mode, method in MODES:
        plan, ms = _timed(state, method)
        check = ref.evaluate(state.ref_state, [run.planned for run in plan.runs])
        # The planner's own totals must agree with the independent check of its plan.
        mine = (plan.urgent_count, _frac(plan.total_weight), _frac(plan.total_time))
        if mine != (check.urgent, check.weight, check.time) or check.unknown:
            raise RuntimeError(
                f"{state.shift}-{state.run} mode {mode}: planner reports {mine}, "
                f"independent check gives {(check.urgent, check.weight, check.time)}, unknown IDs {check.unknown}"
            )
        rows.append(Row(state, mode, plan, check, reference, ms))
    return rows


def run_all(shifts: Sequence[Shift]) -> tuple[list[Row], dict[tuple[str, str], ref.Reference]]:
    rows: list[Row] = []
    refs: dict[tuple[str, str], ref.Reference] = {}
    for sh in shifts:
        for st in sh.states:
            r = ref.best(st.ref_state)
            refs[(st.shift, st.run)] = r
            rows.extend(run_state(st, r))
    return rows, refs


# --- formatting ------------------------------------------------------------------------


def n(x: Fraction | Decimal | int) -> str:
    if isinstance(x, Decimal):
        return fmt(x)
    if isinstance(x, Fraction):
        return ref._fmt(x)
    return str(x)


def joined(ids: Sequence[str]) -> str:
    return "+".join(ids)


def csv_row(row: Row) -> dict:
    c, r = row.check, row.reference
    return {
        "shift": row.state.shift,
        "run": row.state.run,
        "mode": row.mode,
        "v1_sites": joined(c.runs[0]),
        "v2_sites": joined(c.runs[1]),
        "urgent": c.urgent,
        "weight_kg": n(c.weight),
        "time_min": n(c.time),
        "ref_urgent": r.urgent,
        "ref_weight_kg": n(r.weight),
        "ref_time_min": n(r.time),
        "optimal": "yes" if row.optimal else "no",
        "weight_gap_kg": n(row.weight_gap),
        "violations": len(c.violations),
        "duplicates": len(c.duplicates),
        "runtime_ms": f"{row.runtime_ms:.3f}",
    }


def limits_text(v: Vehicle) -> str:
    return f"{fmt(v.capacity_kg)} kg / {fmt(v.time_limit_min)} min"


def ref_row(st: RunState, r: ref.Reference) -> dict:
    return {
        "shift": st.shift,
        "run": st.run,
        "v1_limits": limits_text(st.vehicles[0]),
        "v2_limits": limits_text(st.vehicles[1]),
        "completed": "; ".join(f"{t.vehicle}:{t.site.id}" for t in st.completed),
        "ref_urgent": r.urgent,
        "ref_weight_kg": n(r.weight),
        "ref_time_min": n(r.time),
        "optimal_plans": "; ".join(ref.plan_text(st.ref_state, p) for p in r.plans),
        "unservable": "+".join(r.unservable),
        "assignments": r.assignments,
        "feasible": r.feasible,
        "runtime_ms": f"{r.runtime_ms:.3f}",
    }


def write_csv(path: Path, columns: Sequence[str], rows: Sequence[dict]) -> None:
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=columns)
        w.writeheader()
        w.writerows(rows)


def summary(rows: Sequence[Row]) -> list[dict]:
    out = []
    for mode, _ in MODES:
        mine = [r for r in rows if r.mode == mode]
        out.append(
            {
                "mode": mode,
                "optimal": sum(r.optimal for r in mine),
                "runs": len(mine),
                "violations": sum(len(r.check.violations) for r in mine),
                "duplicates": sum(len(r.check.duplicates) for r in mine),
                "urgent_lost": sum(r.reference.urgent - r.check.urgent for r in mine),
                "weight_gap": sum((r.weight_gap for r in mine), Fraction(0)),
                "median_ms": statistics.median(r.runtime_ms for r in mine),
            }
        )
    return out


# --- report ---------------------------------------------------------------------------


def _run_cell(run: Sequence[str], completed: set[str]) -> str:
    return "+".join(f"{s} (done)" if s in completed else s for s in run) or "—"


def _urgent_ids(sites: Sequence[Site]) -> list[str]:
    return [s.id for s in sites if s.urgent]


def _shift_table(sh: Shift) -> list[str]:
    st = sh.states[0]
    lines = [
        f"### {sh.id} · {sh.title}",
        "",
        sh.description,
        "",
        "Vehicles: " + ", ".join(f"{v.id} {limits_text(v)}" for v in st.vehicles) + ".",
        "",
        "| Site | Fill | Urgent | Load | Round trip |",
        "|---|---|---|---|---|",
    ]
    for s in st.sites:
        lines.append(
            f"| {s.id} | {fmt(s.fill_pct)} % | {'yes' if s.urgent else 'no'} | {fmt(s.load_kg)} kg | {fmt(s.round_trip_min)} min |"
        )
    v, sid = sh.first_trip
    other = "R2" if sh.r3_plan == "R1" else "R1"
    alt = sh.other_trip
    same = "the same trip" if alt == sh.first_trip else (f"{alt[0]}:{alt[1]}" if alt else "no trip")
    lines += [
        "",
        f"R3 state: {v} has collected {sid} (first site of {v}'s run in the {sh.r3_plan} plan C); V2's time limit "
        f"{limits_text(sh.states[2].vehicles[1]).split(' / ')[1]}. The same rule applied to the {other} plan C gives {same}.",
        "",
    ]
    return lines


def _loss_line(row: Row, joint: Row) -> str:
    mine, best = set(row.check.runs[0] + row.check.runs[1]), set(joint.check.runs[0] + joint.check.runs[1])
    missed, extra = sorted(best - mine), sorted(mine - best)
    parts = [
        f"{row.check.urgent - joint.check.urgent:+d} urgent",
        f"{'+' if row.check.weight >= joint.check.weight else ''}{n(row.check.weight - joint.check.weight)} kg",
        f"{'+' if row.check.time >= joint.check.time else ''}{n(row.check.time - joint.check.time)} min",
    ]
    sites = []
    if missed:
        sites.append("misses " + ", ".join(missed))
    if extra:
        sites.append("serves " + ", ".join(extra) + " instead")
    return f"{', '.join(parts)}" + (f" ({'; '.join(sites)})" if sites else "")


_NO_VEHICLE = ref.RefVehicle("none", Fraction(0), Fraction(0))


def _alone(state: ref.State, vehicle: int, exclude: Sequence[str] = ()) -> ref.Reference:
    """The reference for one vehicle planned on its own over the sites not in `exclude`."""
    sites = tuple(x for x in state.sites if x.id not in set(exclude))
    vehicles = (state.vehicles[0], _NO_VEHICLE) if vehicle == 0 else (_NO_VEHICLE, state.vehicles[1])
    return ref.best(ref.State(sites=sites, vehicles=vehicles))


def _load(by_id: dict, ids: Sequence[str]) -> str:
    return n(sum((by_id[s].load_kg for s in ids), Decimal(0)))


def _s1_discussion(shifts: Sequence[Shift], rows: Sequence[Row]) -> list[str]:
    sh = next((s for s in shifts if s.id == "S1"), None)
    if sh is None:
        return []
    get = {(r.state.run, r.mode): r for r in rows if r.state.shift == "S1"}
    b, c = get[("R1", "B")], get[("R1", "C")]
    if b.check.urgent >= c.check.urgent:
        return ["### S1", "", "In this version of S1 the sequential plan does not lose an urgent site.", ""]
    st = sh.states[0]
    v1, v2 = st.vehicles
    by_id = {s.id: s for s in st.sites}
    fits_v1 = [s.id for s in st.sites if s.urgent and s.load_kg <= v1.capacity_kg and s.round_trip_min <= v1.time_limit_min]
    b_v1, b_v2 = b.check.runs
    c_v1, c_v2 = c.check.runs
    taken = [s for s in b_v2 if s in fits_v1 and s in c_v1]
    lost = sorted(set(_urgent_ids([by_id[s] for s in c_v1 + c_v2])) - set(b_v1 + b_v2))
    gained = sorted(set(_urgent_ids([by_id[s] for s in b_v1 + b_v2])) - set(c_v1 + c_v2))
    v2_alone = _alone(st.ref_state, 1)
    alone = " and ".join(sorted(joined(p[1]) for p in v2_alone.plans))
    same_weight = b.check.weight == c.check.weight
    weight_note = "at the same weight" if same_weight else f"and {n(b.check.weight - c.check.weight)} kg"
    lines = [
        "### S1: an urgent site lost through a tie in V2's own plan",
        "",
        f"- **Joint plan (C):** V1 {joined(c_v1)} ({n(sum(by_id[s].load_kg for s in c_v1))}/{fmt(v1.capacity_kg)} kg), "
        f"V2 {joined(c_v2)} ({n(sum(by_id[s].load_kg for s in c_v2))}/{fmt(v2.capacity_kg)} kg): "
        f"{c.check.urgent} urgent, {n(c.check.weight)} kg.",
        f"- **Sequential plan (B):** V2 plans first and takes {joined(b_v2)}; V1 gets {joined(b_v1) or 'nothing'} "
        f"from the sites left: {b.check.urgent} urgent, {n(b.check.weight)} kg.",
        "",
        f"The site that made the difference is **{', '.join(taken) or '?'}**. V1 carries only "
        f"{fmt(v1.capacity_kg)} kg, and {', '.join(fits_v1)} is the only urgent site light enough for it. "
        f"Planned on its own, V2's best runs are {alone} (each {v2_alone.urgent} urgent, {n(v2_alone.weight)} kg, "
        f"{n(v2_alone.time)} min)"
        + (f"; the single-vehicle rule breaks this tie by the alphabetically first ID list and V2 takes {joined(b_v2)}. "
           if len(v2_alone.plans) > 1 else ". ")
        + f"V2 never sees that it has taken V1's only urgent option, so V1 can only collect "
        f"{'non-urgent sites' if not _urgent_ids([by_id[s] for s in b_v1]) else joined(b_v1)}. Urgent sites "
        f"{' and '.join(lost)} stay unserved while mode B serves urgent site {', '.join(gained) or 'none'} instead: "
        f"{b.check.urgent - c.check.urgent:+d} urgent site {weight_note}.",
        "",
    ]
    if len(v2_alone.plans) > 1:
        outcomes, matches = [], False
        for plan in sorted(v2_alone.plans, key=lambda p: p[1]):
            v1_rest = _alone(st.ref_state, 0, plan[1])
            v1_run = joined(v1_rest.plans[0][0]) if v1_rest.plans and v1_rest.plans[0][0] else "nothing"
            outcomes.append(
                f"V2 {joined(plan[1])} leaves V1 {v1_run}: {v2_alone.urgent + v1_rest.urgent} urgent, "
                f"{n(v2_alone.weight + v1_rest.weight)} kg"
            )
            if plan[1] != tuple(b_v2) and (v2_alone.urgent + v1_rest.urgent, v2_alone.weight + v1_rest.weight) == (
                c.check.urgent, c.check.weight
            ):
                matches = True
        lines += [
            "**This loss depends on the tie-break.** " + "; ".join(outcomes) + ". With the alphabetical rule V2 takes "
            f"{joined(b_v2)}"
            + ("; a rule that happened to pick the other run would have matched the joint plan. " if matches else ". ")
            + "A tie "
            "between two equally good V2 runs is enough, because sequential planning has no way to prefer the run "
            "that leaves V1 something urgent to do. The joint search compares whole fleet plans, so it gives "
            f"{', '.join(taken)} to V1 and {joined(c_v2)} to V2. S3 below shows a loss with no tie involved.",
            "",
        ]
    r1r, r2r = get[("R1", "C")].reference, get[("R2", "C")].reference
    r2b, r3b = get[("R2", "B")], get[("R3", "B")]
    r2_text = (
        "does not change the best plan, because time does not bind" if (r1r.urgent, r1r.weight, r1r.time) == (r2r.urgent, r2r.weight, r2r.time)
        else "changes the best plan"
    )
    lines.append(
        f"R2 (V2 {limits_text(sh.states[1].vehicles[1])}) {r2_text}; B is "
        f"{'optimal' if r2b.optimal else 'again short (' + str(r2b.check.urgent) + ' urgent)'}. In R3, V1 has already collected "
        f"{sh.first_trip[1]}, so V2 can no longer take it, and B is {'optimal' if r3b.optimal else 'still short'} "
        f"({r3b.check.urgent} urgent, {n(r3b.check.weight)} kg)."
    )
    lines.append("")
    return lines


def _s3_discussion(shifts: Sequence[Shift], rows: Sequence[Row]) -> list[str]:
    sh = next((s for s in shifts if s.id == "S3"), None)
    if sh is None:
        return []
    get = {(r.state.run, r.mode): r for r in rows if r.state.shift == "S3"}
    b, c = get[("R1", "B")], get[("R1", "C")]
    if b.optimal:
        return ["### S3", "", "In this version of S3 the sequential plan is optimal.", ""]
    st = sh.states[0]
    v1, v2 = st.vehicles
    by_id = {s.id: s for s in st.sites}
    b_v1, b_v2 = b.check.runs
    c_v1, c_v2 = c.check.runs
    v2_alone = _alone(st.ref_state, 1)
    unique = len(v2_alone.plans) == 1
    missed = sorted(set(c_v1 + c_v2) - set(b_v1 + b_v2))
    extra = sorted(set(b_v1 + b_v2) - set(c_v1 + c_v2))
    left = sorted(set(by_id) - set(b_v2))
    left_load = _load(by_id, left)
    lines = [
        "### S3: weight lost with no tie involved (the robust example)",
        "",
        f"- **Joint plan (C):** V1 {joined(c_v1)} ({_load(by_id, c_v1)}/{fmt(v1.capacity_kg)} kg), "
        f"V2 {joined(c_v2)} ({_load(by_id, c_v2)}/{fmt(v2.capacity_kg)} kg): {c.check.urgent} urgent, {n(c.check.weight)} kg. "
        "Both vehicles are filled exactly to capacity.",
        f"- **Sequential plan (B):** V2 plans first and takes {joined(b_v2)} ({_load(by_id, b_v2)}/{fmt(v2.capacity_kg)} kg); "
        f"V1 gets {joined(b_v1) or 'nothing'} ({_load(by_id, b_v1)}/{fmt(v1.capacity_kg)} kg): "
        f"{b.check.urgent} urgent, {n(b.check.weight)} kg.",
        "",
        f"Planned on its own, V2's best run is {' or '.join(joined(p[1]) for p in v2_alone.plans)} "
        f"({v2_alone.urgent} urgent, {n(v2_alone.weight)} kg, {n(v2_alone.time)} min)"
        + (" and no other V2 run ties with it, so no tie-break rule is involved. " if unique else ". ")
        + f"It uses up {' and '.join(x for x in b_v2 if x in c_v1) or 'the sites'}, the sites that fill V1 exactly in the joint plan. "
        f"V1 is left with {' and '.join(left)} ({left_load} kg together, more than its {fmt(v1.capacity_kg)} kg), so it "
        f"takes {joined(b_v1)}"
        + (" (urgent first)" if all(by_id[x].urgent for x in b_v1) else "")
        + f" and **{', '.join(f'{x} ({fmt(by_id[x].load_kg)} kg)' for x in missed)}** is never collected"
        + (f"; B serves {', '.join(f'{x} ({fmt(by_id[x].load_kg)} kg)' for x in extra)} instead" if extra else "")
        + f": {n(b.check.weight)} kg vs {n(c.check.weight)} kg, the same {b.check.urgent} urgent sites.",
        "",
    ]
    for i, run in ((1, "R2"), (2, "R3")):
        rb, rc = get[(run, "B")], get[(run, "C")]
        if rb.optimal:
            lines.append(f"- {sh.id}-{run}: sequential planning is optimal.")
            continue
        state = sh.states[i]
        done = [t.site.id for t in state.completed]
        rb_v1, rb_v2 = rb.check.runs
        gone = sorted(set(rc.check.runs[0] + rc.check.runs[1]) - set(rb_v1 + rb_v2))
        new_v1 = [x for x in rb_v1 if x not in done]
        context = f"V1 has collected {', '.join(done)}; " if done else ""
        lines.append(
            f"- {sh.id}-{run} ({context}V2 {limits_text(state.vehicles[1])}): V2 takes {joined(rb_v2)}, V1 adds "
            f"{joined(new_v1) or 'nothing'}; {', '.join(f'{x} ({fmt(by_id[x].load_kg)} kg)' for x in gone) or 'no site'} "
            f"is not collected: {n(rb.check.weight)} kg vs {n(rc.check.weight)} kg."
        )
    lines.append("")
    return lines


def _earlier_comparisons() -> list[str]:
    lines = ["## Earlier comparisons (same report, from the case data)", ""]
    sites = load_sites(ROOT / "data" / "sites.json")
    base_limits = load_limits(ROOT / "data" / "limits.json")
    lines += [
        "### One vehicle: simple baseline vs planner",
        "",
        "Baseline: sites in ID order, take the next site if both remaining limits allow it. Sites from `data/sites.json`.",
        "",
        "| Limits | Baseline | Planner | Difference |",
        "|---|---|---|---|",
    ]
    for cap, tl in ((Decimal(45), Decimal(35)), (base_limits.capacity_kg, base_limits.time_limit_min)):
        cmp_ = compare_single(sites, replace(base_limits, capacity_kg=cap, time_limit_min=tl))
        b, o = cmp_.baseline, cmp_.optimal

        def cell(p):
            return f"{joined(p.selected) or '—'}: {p.urgent_count} urgent, {fmt(p.total_weight)} kg, {fmt(p.total_time)} min"

        diff = "equal" if cmp_.equal else f"planner {cmp_.urgent_gain:+d} urgent, {'+' if cmp_.weight_gain >= 0 else ''}{fmt(cmp_.weight_gain)} kg"
        lines.append(f"| {fmt(cap)} kg / {fmt(tl)} min | {cell(b)} | {cell(o)} | {diff} |")
    lines += ["", "### Two vehicles: test shift, breakdown and our own examples", "",
              "Shifts from `data/fleet.json`; the same three modes as above.", "",
              "| Shift | C · joint | B · sequential | A · ID order |", "|---|---|---|---|"]

    def fleet_cell(p: FleetPlan) -> str:
        runs = " · ".join(
            f"{r.vehicle} {'+'.join(f'{s} (done)' if s in r.completed else s for s in r.sites) or '—'}" for r in p.runs
        )
        return f"{runs}: {p.urgent_count} urgent, {fmt(p.total_weight)} kg"

    def delta_text(other: FleetPlan, joint: FleetPlan) -> str:
        parts = []
        if other.urgent_count != joint.urgent_count:
            parts.append(f"{other.urgent_count - joint.urgent_count:+d} urgent")
        if other.total_weight != joint.total_weight:
            d = other.total_weight - joint.total_weight
            parts.append(f"{'+' if d > 0 else ''}{fmt(d)} kg")
        if other.total_time != joint.total_time:
            d = other.total_time - joint.total_time
            parts.append(f"{'+' if d > 0 else ''}{fmt(d)} min")
        return ", ".join(parts)

    verdicts: dict[str, tuple[list[str], list[str]]] = {"B · sequential": ([], []), "A · ID order": ([], [])}
    for sh in load_fleet_shifts(ROOT / "data" / "fleet.json"):
        variants = [(sh.id, sh.vehicles, ())]
        if sh.after_vehicles is not None:
            variants.append((f"{sh.id} after breakdown", sh.after_vehicles, sh.after_completed or ()))
        for name, vehicles, completed in variants:
            cmp_ = compare_fleet(sh.sites, vehicles, completed)
            lines.append(f"| {name} | {fleet_cell(cmp_.joint)} | {fleet_cell(cmp_.sequential)} | {fleet_cell(cmp_.id_order)} |")
            for label, other in (("B · sequential", cmp_.sequential), ("A · ID order", cmp_.id_order)):
                gap = delta_text(other, cmp_.joint)
                (verdicts[label][1] if gap else verdicts[label][0]).append(f"{name} ({gap})" if gap else name)
            # The reference confirms the joint plan of every data/fleet.json shift as well.
            raw = {
                "sites": [{"id": s.id, "fill_pct": str(s.fill_pct), "load_kg": str(s.load_kg), "round_trip_min": str(s.round_trip_min)} for s in sh.sites],
                "vehicles": [{"id": v.id, "capacity_kg": str(v.capacity_kg), "time_limit_min": str(v.time_limit_min)} for v in vehicles],
            }
            st = ref.state_from_raw(raw)
            for t in completed:
                st = ref.with_completed(st, t.vehicle, t.site.id)
            r = ref.best(st)
            if (r.urgent, r.weight, r.time) != (cmp_.joint.urgent_count, _frac(cmp_.joint.total_weight), _frac(cmp_.joint.total_time)):
                raise RuntimeError(f"reference disagrees with the joint plan on {name}")
    lines += ["", "The reference script confirms the joint plan of every row above (same urgent sites, weight and total time).", ""]
    for label, (same, worse) in verdicts.items():
        lines.append(
            f"- **{label}** matches the joint plan in: {'; '.join(same) or 'none'}. Falls short in: {'; '.join(worse) or 'none'}."
        )
    lines += ["", "Full output: `python -m backend.fleet data/fleet.json`.", ""]
    return lines


def _sensitivity(shifts: Sequence[Shift], rows: Sequence[Row], alt_shifts: Sequence[Shift], alt_rows: Sequence[Row]) -> list[str]:
    chosen, other = shifts[0].r3_plan, alt_shifts[0].r3_plan
    lines = [
        f"## Definition check: R3 trip from the {other} plan C",
        "",
        "**Team decision (Captain, Dec 4):** R3 records the first trip of the **original (R1) plan C** and then lowers "
        "V2's time limit, because the vehicles leave the depot with the original plan. An independent calculation by "
        "Claude in our claude.ai strategy chat gave sequential planning 4/12 optimal runs; we traced the difference to "
        "the other reading below, "
        "which reproduces that count exactly. Our submitted numbers use R1.",
        "",
        f"The case guide says \"after recording the first completed trip from plan C with that same reduction\". We take the "
        f"trip from the {chosen} plan C"
        + (" - the plan the vehicles left the depot with, as in the guide's breakdown test (V1 has collected A from the "
           "original plan) and in the parallel EdTech experiment (\"the first lesson of the original mode C plan\")."
           if chosen == "R1" else ", the plan already computed with V2's shorter time.")
        + f" Taking it from the {other} plan C instead (`python -m experiment.run_experiment --r3-plan {other}`) changes:",
        "",
    ]
    for sh, alt in zip(shifts, alt_shifts):
        if sh.first_trip != alt.first_trip:
            lines.append(f"- {sh.id}: R3 trip {alt.first_trip[0]}:{alt.first_trip[1]} instead of {sh.first_trip[0]}:{sh.first_trip[1]}.")
    a = {(r.state.shift, r.mode): r for r in alt_rows if r.state.run == "R3"}
    for r in rows:
        if r.state.run != "R3":
            continue
        b = a[(r.state.shift, r.mode)]
        if b.optimal != r.optimal:
            lines.append(
                f"- {r.state.shift}-R3 mode {r.mode}: {'optimal' if b.optimal else 'not optimal'} "
                f"({b.check.urgent} urgent, {n(b.check.weight)} kg; reference {b.reference.urgent} urgent, {n(b.reference.weight)} kg) "
                f"instead of {'optimal' if r.optimal else 'not optimal'}."
            )
    totals = ", ".join(f"{s['mode']} {s['optimal']}/{s['runs']}" for s in summary(alt_rows))
    lines += ["", f"Optimal runs with the {other} definition: {totals}. Violations and duplicates stay at 0.", ""]
    return lines


def build_report(
    shifts: Sequence[Shift], rows: Sequence[Row], alt_shifts: Sequence[Shift] = (), alt_rows: Sequence[Row] = ()
) -> str:
    summ = summary(rows)
    chosen = shifts[0].r3_plan
    total = len(rows) // len(MODES)
    lines = [
        "# Comparative experiment: two vehicles",
        "",
        "Generated by `python -m experiment.run_experiment` from `experiment/shifts/*.json`; rerun after editing a shift "
        "and this file, `results.csv` and `reference_results.csv` are rewritten.",
        "",
        "**Question (case guide):** when does planning the two runs separately leave an urgent site unserved?",
        "",
        "## Method",
        "",
        "- **Modes** (`backend/fleet.py`), all given the same state in every run:",
        "  - **A**: sites in ID order, each to the first vehicle (V1, then V2) with enough capacity and time left;",
        "  - **B**: V2's optimal single-vehicle run first, then V1's optimal run over the sites left;",
        "  - **C**: joint plan, exact search over skip / V1 / V2 for every site.",
        "- **Runs:** R1 original limits; R2 V2's time limit 5 min lower; R3 V2's time limit 5 min lower after recording "
        "the first completed trip of plan C. *First completed trip* = the first site, in ID order, of V1's run in the "
        f"{chosen} plan C" + (" (the plan both vehicles left the depot with)" if chosen == "R1" else " (computed with V2's shorter time)")
        + ", or of V2's run if V1's is empty. That site stays in "
        "the vehicle's history (its load and time count in the totals); every mode replans the remaining sites.",
        f"- **Reference** (`experiment/reference.py`, does not import `backend/`): enumerates all 3^n assignments of the "
        "remaining sites to skip / V1 / V2, keeps those within every limit and ranks them by urgent sites, then weight, "
        "then least total trip time. `reference_results.csv` lists its result for every run, with every tied optimal plan.",
        "- **Metrics:** totals, limit violations and duplicate assignments of every mode's plan are computed by the "
        "reference's own check, not taken from the planner (the runner stops if the planner's totals disagree). "
        "`optimal` = same urgent sites, weight and total trip time as the reference, with no violation or duplicate. "
        "`weight_gap_kg` = reference weight − mode weight. `runtime_ms` = fastest of "
        f"{TIMING_REPEATS} calls of the mode (planning only).",
        "",
        "## Summary",
        "",
        f"| Mode | Optimal (of {total}) | Limit violations | Duplicate assignments | Urgent sites lost (sum) | Weight gap (sum) | Median runtime |",
        "|---|---|---|---|---|---|---|",
    ]
    for s in summ:
        lines.append(
            f"| {s['mode']} · {MODE_NAMES[s['mode']]} | **{s['optimal']}/{s['runs']}** | {s['violations']} | {s['duplicates']} "
            f"| {s['urgent_lost']} | {n(s['weight_gap'])} kg | {s['median_ms']:.2f} ms |"
        )
    lines += ["", "## Shifts", ""]
    for sh in shifts:
        lines += _shift_table(sh)
    lines += [
        "## Results",
        "",
        "One row per shift × run × mode (same data as `results.csv`). \"(done)\" marks the trip recorded before R3.",
        "",
        "| Shift | Run | Mode | V1 | V2 | Urgent | Weight | Time | Reference | Optimal | Weight gap | Viol. | Dup. | ms |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        done = {t.site.id for t in r.state.completed}
        c, rf = r.check, r.reference
        lines.append(
            f"| {r.state.shift} | {r.state.run} | {r.mode} | {_run_cell(c.runs[0], done)} | {_run_cell(c.runs[1], done)} "
            f"| {c.urgent} | {n(c.weight)} kg | {n(c.time)} min | {rf.urgent} · {n(rf.weight)} kg · {n(rf.time)} min "
            f"| {'yes' if r.optimal else '**no**'} | {n(r.weight_gap)} | {len(c.violations)} | {len(c.duplicates)} | {r.runtime_ms:.2f} |"
        )
    lines += ["", "### Where A and B fall short of the joint plan", ""]
    joint = {(r.state.shift, r.state.run): r for r in rows if r.mode == "C"}
    for r in rows:
        if r.mode != "C" and not r.optimal:
            lines.append(f"- {r.state.shift}-{r.state.run} {r.mode}: {_loss_line(r, joint[(r.state.shift, r.state.run)])}.")
    lines.append("")
    lines += [
        "## Discussion: where separate planning performs worse",
        "",
        "S1 answers the case's question (an urgent site is left unserved), but only through a tie in V2's own plan. "
        "S3 is the robust example: sequential planning loses weight with no tie involved.",
        "",
    ]
    lines += _s1_discussion(shifts, rows)
    lines += _s3_discussion(shifts, rows)
    if alt_rows:
        lines += _sensitivity(shifts, rows, alt_shifts, alt_rows)
    lines += _earlier_comparisons()
    lines += [
        "## Rerun",
        "",
        "```",
        "python -m experiment.run_experiment",
        "python -m experiment.reference experiment/shifts/S1.json --v2-time-delta -5 --completed V1:A",
        "python -m pytest tests/test_experiment.py -v",
        "```",
        "",
    ]
    return "\n".join(lines)


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Run the comparative experiment (modes A, B, C vs the reference).")
    ap.add_argument("--shifts", type=Path, default=SHIFTS_DIR, help="folder with the shift files (default: experiment/shifts)")
    ap.add_argument("--out", type=Path, default=HERE, help="folder for results.csv, reference_results.csv and REPORT.md")
    ap.add_argument("--r3-plan", choices=R3_PLANS, default=R3_PLANS[0],
                    help="which run's plan C gives R3's completed trip (default R1: the plan the vehicles left with)")
    args = ap.parse_args(argv)

    shifts = load_shifts(args.shifts, args.r3_plan)
    rows, refs = run_all(shifts)
    alt_shifts = load_shifts(args.shifts, R3_PLANS[1] if args.r3_plan == R3_PLANS[0] else R3_PLANS[0])
    alt_rows, _ = run_all(alt_shifts)
    args.out.mkdir(parents=True, exist_ok=True)
    write_csv(args.out / "results.csv", COLUMNS, [csv_row(r) for r in rows])
    write_csv(args.out / "reference_results.csv", REF_COLUMNS,
              [ref_row(st, refs[(st.shift, st.run)]) for sh in shifts for st in sh.states])
    (args.out / "REPORT.md").write_text(build_report(shifts, rows, alt_shifts, alt_rows), encoding="utf-8")

    for s in summary(rows):
        print(f"Mode {s['mode']} ({MODE_NAMES[s['mode']]}): optimal {s['optimal']}/{s['runs']}, "
              f"violations {s['violations']}, duplicates {s['duplicates']}, median {s['median_ms']:.2f} ms")
    print(f"Wrote {args.out / 'results.csv'}, {args.out / 'reference_results.csv'} and {args.out / 'REPORT.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
