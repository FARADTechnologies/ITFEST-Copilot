"""Judges' control runs 1-3 and the planning rules.

Source: GreenTech case guide, "Required features / Collection planning" and the
"Prototype testing" test-run table.
"""
import itertools
import random
from decimal import Decimal

from backend.models import Limits, parse_sites
from backend.planner import plan


def by_id(result):
    return {d.id: d for d in result.deferred}


# --- Judges' control runs ----------------------------------------------------


def test_control_run_1_50kg_35min_takes_A_and_B(guide_sites, limits):
    result = plan(guide_sites, limits(50, 35))

    assert result.selected == ("A", "B")
    assert result.urgent_count == 2
    assert result.total_weight == 50
    assert result.total_time == 35
    assert result.remaining_capacity == 0
    assert result.remaining_time == 0

    deferred = by_id(result)
    assert set(deferred) == {"C", "D"}
    # "Adding C would exceed both limits."
    c = deferred["C"]
    assert c.urgent
    assert c.blocking_limits == ("weight", "time")
    excess = {e.limit: (e.needed, e.allowed, e.excess) for e in c.exceeds_if_added}
    assert excess == {"weight": (75, 50, 25), "time": (50, 35, 15)}
    assert not deferred["D"].urgent


def test_control_run_2_50kg_30min_takes_A_and_D(guide_sites, limits):
    result = plan(guide_sites, limits(50, 30))

    assert result.selected == ("A", "D")
    assert result.urgent_count == 1
    assert result.total_weight == 40
    assert result.total_time == 25
    assert result.remaining_capacity == 10
    assert result.remaining_time == 5

    deferred = by_id(result)
    # "A+C exceeds the weight limit."
    c = deferred["C"]
    assert c.urgent
    assert c.blocking_check == ("A", "C")
    assert c.blocking_limits == ("weight",)
    assert {e.limit: e.excess for e in c.blocking_excess} == {"weight": 5}
    # Best plan that still contains C is C+D, which loses on weight (35 kg < 40 kg).
    assert c.best_alternative == ("C", "D")
    assert c.loses_on == "weight"
    # B is blocked by time instead: A+B needs 35 min > 30 min.
    b = deferred["B"]
    assert b.blocking_check == ("A", "B")
    assert b.blocking_limits == ("time",)


def test_deferred_urgent_explanation_lists_literal_view_first(guide_sites, limits):
    c = by_id(plan(guide_sites, limits(50, 30)))["C"]
    literal, urgent_only, best = c.explanation
    assert "adding C to the current plan A+D would exceed: weight 65 > 50 kg (+15 kg) / time 40 > 30 min (+10 min)" in literal
    assert "Even with only the urgent sites of the plan, A+C exceeds: weight 55 > 50 kg (+5 kg)" in urgent_only
    assert "Best plan containing C: C+D" in best and "loses on weight" in best


def test_control_run_3_9min_no_feasible_trip_clears_plan(guide_sites, limits):
    previous = plan(guide_sites, limits(50, 35))
    assert previous.selected == ("A", "B")

    result = plan(guide_sites, limits(50, 9))

    assert result.selected == ()
    assert result.urgent_count == 0
    assert result.total_weight == 0
    assert result.total_time == 0
    assert result.reason  # an empty plan must say why
    assert "9" in result.reason
    deferred = by_id(result)
    assert set(deferred) == {"A", "B", "C", "D"}
    for site in deferred.values():
        assert [e.limit for e in site.alone_exceeds] == ["time"]


# --- Objective order and tie-breaks -----------------------------------------


def test_more_urgent_sites_beat_more_weight(make_sites, limits):
    sites = make_sites(("U", 90, 10, 10), ("N", 10, 40, 10))
    assert plan(sites, limits(40, 20)).selected == ("U",)


def test_more_weight_beats_shorter_duration(make_sites, limits):
    sites = make_sites(("X", 90, 20, 30), ("Y", 90, 10, 5))
    assert plan(sites, limits(20, 30)).selected == ("X",)


def test_shorter_duration_breaks_weight_tie(make_sites, limits):
    sites = make_sites(("P", 90, 10, 20), ("Q", 90, 10, 10))
    assert plan(sites, limits(10, 60)).selected == ("Q",)


def test_alphabetically_first_id_list_breaks_full_tie(make_sites, limits):
    # A+D and B+C both give 1 urgent site, 20 kg, 15 min.
    sites = make_sites(("C", 10, 10, 10), ("B", 90, 10, 5), ("D", 10, 5, 5), ("A", 90, 15, 10))
    result = plan(sites, limits(20, 15))
    assert result.selected == ("A", "D")


def test_identical_sites_pick_first_id(make_sites, limits):
    sites = make_sites(("Q", 90, 10, 10), ("P", 90, 10, 10))
    assert plan(sites, limits(10, 10)).selected == ("P",)


def test_urgent_threshold_is_85_percent_inclusive(make_sites):
    sites = {s.id: s for s in make_sites(("E", 85, 1, 1), ("F", 84.9, 1, 1))}
    assert sites["E"].urgent
    assert not sites["F"].urgent


def test_decimal_loads_are_summed_exactly(make_sites, limits):
    # 0.1 + 0.2 must fit a 0.3 kg limit (binary floats would say 0.30000000000000004).
    sites = make_sites(("A", 90, 0.1, 1), ("B", 90, 0.2, 1))
    result = plan(sites, limits(0.3, 10))
    assert result.selected == ("A", "B")
    assert result.total_weight == Decimal("0.3")


# --- Cross-check against an independent brute force ---------------------------


def reference_best(sites, cap, tlim):
    """Naive exhaustive search written separately from the planner."""
    by = {s.id: s for s in sites}
    ids = sorted(by)
    best = None
    for r in range(len(ids) + 1):
        for combo in itertools.combinations(ids, r):
            w = sum((by[i].load_kg for i in combo), Decimal(0))
            t = sum((by[i].round_trip_min for i in combo), Decimal(0))
            if w > cap or t > tlim:
                continue
            u = sum(1 for i in combo if by[i].fill_pct >= 85)
            key = (-u, -w, t, combo)
            if best is None or key < best:
                best = key
    return best


def test_planner_matches_brute_force_on_random_shifts():
    rng = random.Random(2026)
    for _ in range(400):
        n = rng.randint(0, 7)
        raw = [
            {
                "id": chr(ord("A") + i),
                "fill_pct": rng.randint(0, 100),
                "load_kg": Decimal(rng.randint(2, 80)) / 2,
                "round_trip_min": rng.randint(1, 30),
            }
            for i in range(n)
        ]
        rng.shuffle(raw)
        sites = parse_sites(raw)
        lim = Limits(capacity_kg=Decimal(rng.randint(1, 100)), time_limit_min=Decimal(rng.randint(1, 60)))

        result = plan(sites, lim)
        u, neg_w, t, combo = reference_best(sites, lim.capacity_kg, lim.time_limit_min)

        assert result.selected == combo, raw
        assert result.urgent_count == -u
        assert result.total_weight == -neg_w
        assert result.total_time == t
        assert len(set(result.selected)) == len(result.selected)
        assert result.total_weight <= lim.capacity_kg and result.total_time <= lim.time_limit_min
        # Every deferred urgent site must name at least one blocking limit.
        for d in result.deferred:
            if d.urgent:
                assert d.blocking_limits, (raw, d)
