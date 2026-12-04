"""Two vehicles: joint plan, breakdown, sequential and ID-order allocation.

Source: GreenTech case guide, "Required challenge" and "Comparative experiment".
"""
import itertools
import random
from decimal import Decimal

import pytest

from backend.fleet import (
    compare_fleet,
    load_fleet_shifts,
    main,
    plan_id_order,
    plan_joint,
    plan_sequential,
    record_completed,
)
from backend.models import MAX_FLEET_SITES, CompletedTrip, ValidationError, parse_fleet, parse_sites, parse_vehicles
from conftest import DATA_DIR

CASE_VEHICLES = [
    {"id": "V1", "capacity_kg": 30, "time_limit_min": 20},
    {"id": "V2", "capacity_kg": 45, "time_limit_min": 35},
]


def vehicles(v1, v2):
    return parse_vehicles(
        [
            {"id": "V1", "capacity_kg": v1[0], "time_limit_min": v1[1]},
            {"id": "V2", "capacity_kg": v2[0], "time_limit_min": v2[1]},
        ]
    )


def runs(p):
    return {r.vehicle: r for r in p.runs}


# --- The guide's test shift and breakdown -------------------------------------


def test_case_shift_joint_plan_V1_A_V2_BC(guide_sites):
    p = plan_joint(guide_sites, vehicles((30, 20), (45, 35)))
    r = runs(p)
    assert r["V1"].sites == ("A",)
    assert (r["V1"].load_kg, r["V1"].time_min) == (30, 15)
    assert r["V2"].sites == ("B", "C")
    assert (r["V2"].load_kg, r["V2"].time_min) == (45, 35)
    assert p.urgent_count == 3
    assert p.total_weight == 75
    assert p.total_time == 50
    assert [u.id for u in p.unserved] == ["D"]


def test_breakdown_V1_completed_A_and_V2_time_cut_to_25(guide_sites):
    completed = record_completed(guide_sites, vehicles((30, 20), (45, 35)), [], "V1", "A")
    p = plan_joint(guide_sites, vehicles((30, 20), (45, 25)), completed)
    r = runs(p)
    # Completed trip stays in the history; V1 is already full.
    assert r["V1"].completed == ("A",)
    assert r["V1"].planned == ()
    assert r["V1"].sites == ("A",)
    assert r["V1"].remaining_capacity == 0
    # V2's optimal remaining plan: C+D, 35 kg in 25 min.
    assert r["V2"].planned == ("C", "D")
    assert (r["V2"].load_kg, r["V2"].time_min) == (35, 25)
    # Shift total: 2 urgent sites, 65 kg.
    assert p.urgent_count == 2
    assert p.total_weight == 65
    assert not any(run.blocked for run in p.runs)


def test_limit_below_actual_usage_blocks_only_that_vehicle(guide_sites):
    completed = record_completed(guide_sites, vehicles((30, 20), (45, 35)), [], "V2", "B")  # 20 kg, 20 min
    p = plan_joint(guide_sites, vehicles((30, 20), (45, 15)), completed)
    r = runs(p)
    assert r["V2"].blocked
    assert {e.limit: e.excess for e in r["V2"].excess} == {"time": 5}
    assert r["V2"].planned == ()
    assert r["V2"].sites == ("B",)  # history kept
    assert not r["V1"].blocked
    assert r["V1"].planned == ("A",)  # V1 still plans the remaining sites
    assert any(note.startswith("V2") for note in p.notes)


def test_case_shift_modes_A_and_B(guide_sites):
    v = vehicles((30, 20), (45, 35))
    for p in (plan_sequential(guide_sites, v), plan_id_order(guide_sites, v)):
        assert runs(p)["V1"].sites == ("A",)
        assert runs(p)["V2"].sites == ("B", "C")
    # After the breakdown mode A takes B (ID order) and loses 15 kg against the joint plan.
    completed = record_completed(guide_sites, v, [], "V1", "A")
    after = vehicles((30, 20), (45, 25))
    ido = plan_id_order(guide_sites, after, completed)
    assert runs(ido)["V2"].planned == ("B",)
    assert (ido.urgent_count, ido.total_weight) == (2, 50)


# --- Joint vs sequential: our own shift --------------------------------------

OWN_SHIFT = [
    {"id": "E", "name": "Library", "fill_pct": 92, "load_kg": 30, "round_trip_min": 10},
    {"id": "F", "name": "Sports hall", "fill_pct": 90, "load_kg": 20, "round_trip_min": 20},
    {"id": "G", "name": "Canteen 2", "fill_pct": 87, "load_kg": 20, "round_trip_min": 20},
    {"id": "H", "name": "Admin office", "fill_pct": 50, "load_kg": 5, "round_trip_min": 5},
]


def test_sequential_allocation_serves_fewer_urgent_sites_on_own_shift():
    sites = parse_sites(OWN_SHIFT)
    cmp = compare_fleet(sites, vehicles((40, 10), (50, 40)))
    joint, seq = runs(cmp.joint), runs(cmp.sequential)
    # Joint: V1 takes E (the only urgent site it can reach in 10 min), V2 takes F+G.
    assert joint["V1"].sites == ("E",) and joint["V2"].sites == ("F", "G")
    assert (cmp.joint.urgent_count, cmp.joint.total_weight) == (3, 70)
    # Sequential: V2 grabs the heaviest pair E+F first; V1 can then only reach H.
    assert seq["V2"].sites == ("E", "F") and seq["V1"].sites == ("H",)
    assert (cmp.sequential.urgent_count, cmp.sequential.total_weight) == (2, 55)
    d = cmp.sequential_delta
    assert (d.urgent, d.weight) == (-1, -15)
    assert d.missed == ("G",) and d.extra == ("H",)


def test_full_tie_prefers_vehicle_1(make_sites):
    # One site both vehicles can carry: both plans tie on urgent, weight and total time.
    # The lower-numbered vehicle gets it.
    p = plan_joint(make_sites(("X", 90, 10, 10)), vehicles((50, 50), (50, 50)))
    assert runs(p)["V1"].sites == ("X",) and runs(p)["V2"].sites == ()


def test_full_tie_with_equal_site_counts_uses_alphabetical_id_lists(make_sites):
    # V1 fits one site, V2 fits both: plans with one site on V1 beat V2 taking both;
    # between V1=P and V1=Q, the alphabetically first list (P) wins.
    sites = make_sites(("Q", 90, 10, 5), ("P", 90, 10, 5))
    p = plan_joint(sites, vehicles((10, 50), (20, 50)))
    assert runs(p)["V1"].sites == ("P",) and runs(p)["V2"].sites == ("Q",)


# --- Cross-check against an independent brute force ---------------------------


def reference_fleet(sites, vehicle_list, completed):
    """Enumerate skip / V1 / V2 for every remaining site (written separately from fleet.py)."""
    done = {t.site.id for t in completed}
    remaining = sorted((s for s in sites if s.id not in done), key=lambda s: s.id)
    caps, tlims = [], []
    for v in vehicle_list:
        mine = [t.site for t in completed if t.vehicle == v.id]
        w = sum((s.load_kg for s in mine), Decimal(0))
        t = sum((s.round_trip_min for s in mine), Decimal(0))
        blocked = w > v.capacity_kg or t > v.time_limit_min
        caps.append(Decimal(0) if blocked else v.capacity_kg - w)
        tlims.append(Decimal(0) if blocked else v.time_limit_min - t)
    best = None
    for choice in itertools.product((None, 0, 1), repeat=len(remaining)):
        load = [Decimal(0), Decimal(0)]
        time = [Decimal(0), Decimal(0)]
        for s, c in zip(remaining, choice):
            if c is not None:
                load[c] += s.load_kg
                time[c] += s.round_trip_min
        if any(load[v] > caps[v] or time[v] > tlims[v] for v in (0, 1)):
            continue
        picked = [s for s, c in zip(remaining, choice) if c is not None]
        v1 = tuple(s.id for s, c in zip(remaining, choice) if c == 0)
        v2 = tuple(s.id for s, c in zip(remaining, choice) if c == 1)
        key = (
            -sum(1 for s in picked if s.fill_pct >= 85),
            -sum((s.load_kg for s in picked), Decimal(0)),
            sum((s.round_trip_min for s in picked), Decimal(0)),
            -len(v1),  # full tie: more sites on vehicle 1 ...
            -len(v2),
            v1,  # ... then alphabetical ID lists
            v2,
        )
        if best is None or key < best:
            best = key
    return best


def new_part_key(p, completed):
    done = [t.site for t in completed]
    u = p.urgent_count - sum(1 for s in done if s.urgent)
    w = p.total_weight - sum((s.load_kg for s in done), Decimal(0))
    t = p.total_time - sum((s.round_trip_min for s in done), Decimal(0))
    return (-u, -w, t)


def test_joint_plan_matches_brute_force_on_random_shifts():
    rng = random.Random(2026)
    for _ in range(300):
        n = rng.randint(0, 6)
        raw = [
            {
                "id": chr(ord("A") + i),
                "fill_pct": rng.randint(0, 100),
                "load_kg": Decimal(rng.randint(2, 60)) / 2,
                "round_trip_min": rng.randint(1, 25),
            }
            for i in range(n)
        ]
        sites = parse_sites(raw)
        vl = vehicles((rng.randint(1, 60), rng.randint(1, 50)), (rng.randint(1, 60), rng.randint(1, 50)))
        completed = []
        for s in rng.sample(sites, k=min(len(sites), rng.randint(0, 2))):
            completed.append(CompletedTrip(vehicle=rng.choice(["V1", "V2"]), site=s))

        joint = plan_joint(sites, vl, completed)
        ref = reference_fleet(sites, vl, completed)
        r = runs(joint)
        assert (r["V1"].planned, r["V2"].planned) == ref[5:], raw
        assert new_part_key(joint, completed) == ref[:3]

        # Every mode: no site twice, nothing new for a blocked vehicle, limits respected otherwise,
        # and the joint plan is never beaten.
        for p in (joint, plan_sequential(sites, vl, completed), plan_id_order(sites, vl, completed)):
            assert len(p.served) == len(set(p.served))
            for run in p.runs:
                if run.blocked:
                    assert run.planned == ()
                else:
                    v = next(x for x in vl if x.id == run.vehicle)
                    assert run.load_kg <= v.capacity_kg and run.time_min <= v.time_limit_min
            assert new_part_key(joint, completed) <= new_part_key(p, completed)


# --- Validation ----------------------------------------------------------------


def fleet_errors(sites, vehicle_rows, completed=None):
    with pytest.raises(ValidationError) as exc:
        parse_fleet(sites, vehicle_rows, completed)
    return {e.field: e.message for e in exc.value.errors}


def test_fleet_needs_exactly_two_vehicles(guide_sites_raw):
    assert "vehicles" in fleet_errors(guide_sites_raw, CASE_VEHICLES[:1])


@pytest.mark.parametrize("field", ["capacity_kg", "time_limit_min"])
@pytest.mark.parametrize("value", [0, -5, "x"])
def test_vehicle_limits_must_be_positive_numbers(guide_sites_raw, field, value):
    rows = [dict(CASE_VEHICLES[0]), dict(CASE_VEHICLES[1], **{field: value})]
    errors = fleet_errors(guide_sites_raw, rows)
    assert f"vehicles[1].{field}" in errors
    assert "V2" in errors[f"vehicles[1].{field}"]


def test_duplicate_vehicle_id_is_rejected(guide_sites_raw):
    rows = [dict(CASE_VEHICLES[0]), dict(CASE_VEHICLES[1], id="v1")]
    assert "vehicles[1].id" in fleet_errors(guide_sites_raw, rows)


def test_completed_trip_must_name_known_vehicle_and_site(guide_sites_raw):
    errors = fleet_errors(guide_sites_raw, CASE_VEHICLES, [{"vehicle": "V9", "site": "Z"}])
    assert {"completed[0].vehicle", "completed[0].site"} <= set(errors)


def test_site_cannot_be_completed_twice(guide_sites_raw):
    errors = fleet_errors(
        guide_sites_raw, CASE_VEHICLES, [{"vehicle": "V1", "site": "A"}, {"vehicle": "V2", "site": "A"}]
    )
    assert "completed[1].site" in errors


def test_fleet_site_cap(guide_sites_raw):
    raw = [{"id": f"S{i:02d}", "fill_pct": 50, "load_kg": 1, "round_trip_min": 1} for i in range(MAX_FLEET_SITES + 1)]
    assert "sites" in fleet_errors(raw, CASE_VEHICLES)


def test_record_completed_rejects_unknown_and_repeated(guide_sites):
    v = vehicles((30, 20), (45, 35))
    with pytest.raises(ValidationError):
        record_completed(guide_sites, v, [], "V3", "A")
    done = record_completed(guide_sites, v, [], "V1", "A")
    with pytest.raises(ValidationError):
        record_completed(guide_sites, v, done, "V2", "A")


# --- data/fleet.json and the CLI ---------------------------------------------------


def test_shipped_fleet_file_loads_and_has_a_shift_where_sequential_loses():
    shifts = load_fleet_shifts(DATA_DIR / "fleet.json")
    ids = [s.id for s in shifts]
    assert "case" in ids
    case = shifts[ids.index("case")]
    assert [(v.id, v.capacity_kg, v.time_limit_min) for v in case.vehicles] == [("V1", 30, 20), ("V2", 45, 35)]
    assert case.after_vehicles is not None and case.after_completed
    losses = []
    for s in shifts:
        d = compare_fleet(s.sites, s.vehicles).sequential_delta
        if d.urgent < 0 or (d.urgent == 0 and d.weight < 0):
            losses.append(s.id)
    assert losses


def test_cli_prints_each_vehicle_with_load_and_time(capsys):
    assert main([str(DATA_DIR / "fleet.json"), "--shift", "case"]) == 0
    out = capsys.readouterr().out
    assert "V1: A" in out and "load 30/30 kg" in out and "time 15/20 min" in out
    assert "V2: B+C" in out and "load 45/45 kg" in out and "time 35/35 min" in out
    assert "3 urgent · 75 kg" in out
    assert "V2: C+D" in out and "load 35/45 kg" in out and "time 25/25 min" in out
    assert "2 urgent · 65 kg" in out


def test_cli_reports_invalid_file(tmp_path, capsys):
    bad = tmp_path / "fleet.json"
    bad.write_text('{"shifts": [{"id": "x", "sites": [], "vehicles": [{"id": "V1", "capacity_kg": 0, "time_limit_min": 5}]}]}')
    assert main([str(bad)]) == 2
    assert "shifts[0].vehicles" in capsys.readouterr().err
