"""Comparative experiment (checkpoint 03): shift files, the independent reference and
the expected results computed independently by Claude (claude.ai), our strategy chat.

One difference from that calculation is kept visible on purpose. The team chose (Captain,
Dec 4) to take R3's completed trip from the original (R1) plan C, because the vehicles
leave the depot with that plan; mode B is then optimal in 5 of 12 runs. The strategy
chat's 4 of 12 comes out when the trip is taken from the R2 plan C instead
(test_r3_from_the_r2_plan_c_gives_the_strategy_chat_count_for_b).
"""
import ast
import csv
import json
from fractions import Fraction
from pathlib import Path

import pytest

from experiment import reference as ref
from experiment.run_experiment import (
    COLUMNS,
    REF_COLUMNS,
    csv_row,
    load_shifts,
    main,
    ref_row,
    run_all,
    summary,
)

ROOT = Path(__file__).resolve().parents[1]
EXP = ROOT / "experiment"

# The agreed shifts: (vehicles), sites as (id, fill %, load kg, round trip min).
SHIFTS = {
    "S1": (
        (("V1", 15, 60), ("V2", 45, 60)),
        (("A", 90, 15, 10), ("B", 95, 30, 10), ("C", 88, 25, 10), ("D", 86, 20, 10), ("E", 60, 10, 10), ("F", 40, 5, 10)),
    ),
    "S2": (
        (("V1", 100, 25), ("V2", 100, 40)),
        (("A", 86, 10, 20), ("B", 91, 15, 25), ("C", 89, 10, 15), ("D", 50, 30, 10), ("E", 87, 5, 20),
         ("F", 40, 20, 5), ("G", 95, 10, 10)),
    ),
    "S3": (
        (("V1", 40, 45), ("V2", 50, 50)),
        (("A", 90, 25, 15), ("B", 85, 15, 10), ("C", 60, 30, 20), ("D", 92, 20, 20), ("E", 75, 10, 5)),
    ),
    "S4": (
        (("V1", 30, 30), ("V2", 40, 40)),
        (("A", 88, 20, 15), ("B", 97, 55, 20), ("C", 90, 15, 20), ("D", 65, 10, 10), ("E", 86, 20, 15),
         ("F", 30, 5, 5), ("G", 99, 10, 45), ("H", 80, 25, 10)),
    ),
}


@pytest.fixture(scope="module")
def experiment():
    shifts = load_shifts()
    rows, refs = run_all(shifts)
    return shifts, rows, refs


def get(rows, shift, run, mode):
    return next(r for r in rows if (r.state.shift, r.state.run, r.mode) == (shift, run, mode))


# --- inputs --------------------------------------------------------------------------


@pytest.mark.parametrize("shift_id", sorted(SHIFTS))
def test_shift_file_matches_the_agreed_table(shift_id):
    raw = json.loads((EXP / "shifts" / f"{shift_id}.json").read_text(encoding="utf-8"))
    vehicles, sites = SHIFTS[shift_id]
    assert raw["id"] == shift_id
    assert [(v["id"], v["capacity_kg"], v["time_limit_min"]) for v in raw["vehicles"]] == list(vehicles)
    assert [(s["id"], s["fill_pct"], s["load_kg"], s["round_trip_min"]) for s in raw["sites"]] == list(sites)
    assert 5 <= len(sites) <= 8


def test_reference_does_not_import_the_planner():
    tree = ast.parse((EXP / "reference.py").read_text(encoding="utf-8"))
    imported = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom):
            imported.add("." * node.level + (node.module or ""))
    assert not any(name.startswith(("backend", ".", "experiment")) for name in imported), imported


# --- the reference on its own ----------------------------------------------------------------


def test_reference_reproduces_the_case_guide_shift_and_breakdown(guide_sites_raw):
    raw = {"sites": guide_sites_raw, "vehicles": [
        {"id": "V1", "capacity_kg": 30, "time_limit_min": 20},
        {"id": "V2", "capacity_kg": 45, "time_limit_min": 35},
    ]}
    state = ref.state_from_raw(raw)
    r = ref.best(state)
    assert (r.urgent, r.weight) == (3, 75)
    assert (("A",), ("B", "C")) in r.plans

    after = ref.with_completed(ref.with_v2_time(state, -10), "V1", "A")  # V2 35 -> 25 min
    r = ref.best(after)
    assert (r.urgent, r.weight) == (2, 65)
    assert r.plans == (((), ("C", "D")),)


def test_reference_check_catches_violations_and_duplicates():
    _, state = ref.load_state(EXP / "shifts" / "S1.json")
    too_heavy = ref.evaluate(state, [["A", "B"], []])  # 45 kg on V1, limit 15 kg
    assert too_heavy.violations == ("V1 weight 45 > 15 kg",)
    twice = ref.evaluate(state, [["A"], ["A", "C"]])
    assert twice.duplicates == ("A",)
    done_again = ref.evaluate(ref.with_completed(state, "V1", "A"), [[], ["A"]])
    assert done_again.duplicates == ("A",)


# --- expected results (independent calculation by Claude in our claude.ai strategy chat) ---


def test_every_mode_against_the_reference(experiment):
    """Strategy chat (Claude, claude.ai): C 12/12, A 7/12, B 4/12. With our R3 definition B is optimal 5 times (see module docstring)."""
    _, rows, _ = experiment
    s = {x["mode"]: x for x in summary(rows)}
    assert (s["C"]["optimal"], s["A"]["optimal"], s["B"]["optimal"]) == (12, 7, 5)
    assert all(x["runs"] == 12 and x["violations"] == 0 and x["duplicates"] == 0 for x in s.values())
    assert sorted(f"{r.state.shift}-{r.state.run}" for r in rows if r.mode == "B" and r.optimal) == [
        "S1-R3", "S2-R2", "S2-R3", "S4-R2", "S4-R3"
    ]


def test_r3_trip_is_the_first_site_of_v1_in_the_r1_plan_c(experiment):
    shifts, _, _ = experiment
    assert {sh.id: sh.first_trip for sh in shifts} == {
        "S1": ("V1", "A"), "S2": ("V1", "C"), "S3": ("V1", "A"), "S4": ("V1", "A")
    }
    for sh in shifts:
        r3 = sh.states[2]
        assert [(t.vehicle, t.site.id) for t in r3.completed] == [sh.first_trip]
        assert r3.vehicles[1].time_limit_min == sh.states[0].vehicles[1].time_limit_min - 5


def test_r3_from_the_r2_plan_c_gives_the_strategy_chat_count_for_b():
    shifts = load_shifts(r3_plan="R2")
    assert {sh.id: sh.first_trip for sh in shifts}["S2"] == ("V1", "D")
    rows, _ = run_all(shifts)
    s = {x["mode"]: x["optimal"] for x in summary(rows)}
    assert (s["C"], s["A"], s["B"]) == (12, 7, 4)
    b = get(rows, "S2", "R3", "B")
    assert (b.check.urgent, b.check.weight, b.reference.urgent, b.reference.weight) == (2, 70, 3, 80)


def test_s1_sequential_loses_urgent_site_through_site_a(experiment):
    _, rows, _ = experiment
    c, b, a = (get(rows, "S1", "R1", m) for m in "CBA")
    assert c.check.runs == (("A",), ("C", "D"))
    assert (c.check.urgent, c.check.weight) == (3, 60)
    assert c.check.loads == (15, 45)  # both vehicles exactly full: 15/15 kg and 45/45 kg
    assert b.check.runs == (("E", "F"), ("A", "B"))
    assert (b.check.urgent, b.check.weight) == (2, 60)
    assert a.check.runs == (("A",), ("B", "E", "F"))
    assert a.check.urgent == 2


def test_s2_time_bound(experiment):
    _, rows, _ = experiment
    c = get(rows, "S2", "R1", "C")
    assert (c.check.urgent, c.check.weight) == (4, 35)
    assert c.check.runs == (("C", "G"), ("A", "E"))
    assert get(rows, "S2", "R1", "A").check.urgent == 3
    assert get(rows, "S2", "R1", "B").check.urgent == 3


def test_s3_exact_fill(experiment):
    _, rows, _ = experiment
    c = get(rows, "S3", "R1", "C")
    assert c.check.runs == (("A", "B"), ("C", "D"))
    assert c.check.loads == (40, 50)  # 40/40 kg and 50/50 kg
    assert c.check.weight == 90
    assert get(rows, "S3", "R1", "B").check.weight == 70


def test_s1_loss_depends_on_v2s_tie_and_s3_loss_does_not():
    _, s1 = ref.load_state(EXP / "shifts" / "S1.json")
    no_v1 = ref.RefVehicle("none", Fraction(0), Fraction(0))
    v2_alone = ref.best(ref.State(sites=s1.sites, vehicles=(no_v1, s1.vehicles[1])))
    assert sorted(p[1] for p in v2_alone.plans) == [("A", "B"), ("C", "D")]  # tie: 2 urgent, 45 kg, 20 min each

    _, s3 = ref.load_state(EXP / "shifts" / "S3.json")
    v2_alone = ref.best(ref.State(sites=s3.sites, vehicles=(no_v1, s3.vehicles[1])))
    assert v2_alone.plans == (((), ("A", "B", "E")),)  # unique best run, no tie-break involved
    assert (v2_alone.urgent, v2_alone.weight) == (2, 50)


def test_s3_sequential_never_collects_c_in_any_run(experiment):
    _, rows, _ = experiment
    for run in ("R1", "R2", "R3"):
        b, c = get(rows, "S3", run, "B"), get(rows, "S3", run, "C")
        served_b = set(b.check.runs[0] + b.check.runs[1])
        assert "C" not in served_b and "C" in set(c.check.runs[0] + c.check.runs[1])
        assert (b.check.weight, c.check.weight) == (70, 90)
        assert b.check.urgent == c.check.urgent == 3


def test_s4_unservable_sites(experiment):
    _, rows, refs = experiment
    c = get(rows, "S4", "R1", "C")
    assert c.check.weight == 70
    assert get(rows, "S4", "R1", "B").check.weight == 65
    assert refs[("S4", "R1")].unservable == ("B", "G")
    unserved = {u.id: u.no_vehicle_can_serve for u in c.plan.unserved}
    assert unserved["B"] is True and unserved["G"] is True


# --- committed output stays current ---------------------------------------------------------


def _without_runtime(rows):
    return [{k: str(v) for k, v in r.items() if k != "runtime_ms"} for r in rows]


def _read(path):
    with open(path, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def test_committed_results_match_a_fresh_run(experiment):
    shifts, rows, refs = experiment
    assert list(_read(EXP / "results.csv")[0]) == list(COLUMNS)
    assert _without_runtime(_read(EXP / "results.csv")) == _without_runtime([csv_row(r) for r in rows])
    fresh_ref = [ref_row(st, refs[(st.shift, st.run)]) for sh in shifts for st in sh.states]
    assert list(_read(EXP / "reference_results.csv")[0]) == list(REF_COLUMNS)
    assert _without_runtime(_read(EXP / "reference_results.csv")) == _without_runtime(fresh_ref)


def test_command_writes_csv_and_report(tmp_path):
    assert main(["--out", str(tmp_path)]) == 0
    rows = _read(tmp_path / "results.csv")
    assert len(rows) == 4 * 3 * 3
    report = (tmp_path / "REPORT.md").read_text(encoding="utf-8")
    assert "**12/12**" in report and "**7/12**" in report and "**5/12**" in report
    assert "The site that made the difference is **A**" in report
    assert "**This loss depends on the tie-break.**" in report
    assert "### S3: weight lost with no tie involved" in report and "**C (30 kg)** is never collected" in report
    assert "original (R1) plan C" in report and "Optimal runs with the R2 definition: A 7/12, B 4/12, C 12/12." in report
    assert Fraction(rows[0]["weight_kg"]) == 60
