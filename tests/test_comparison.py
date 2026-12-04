"""Simple comparison: planner vs the A, B, C, D greedy baseline.

Source: GreenTech case guide, "Prototype testing / Comparative experiment".
"""
from backend.planner import compare, plan, plan_baseline


def test_45kg_35min_baseline_takes_A_D_with_one_urgent(guide_sites, limits):
    base = plan_baseline(guide_sites, limits(45, 35))
    assert base.selected == ("A", "D")
    assert base.urgent_count == 1
    assert base.total_weight == 40
    assert base.total_time == 25


def test_45kg_35min_planner_takes_B_C_with_two_urgent(guide_sites, limits):
    opt = plan(guide_sites, limits(45, 35))
    assert opt.selected == ("B", "C")
    assert opt.urgent_count == 2
    assert opt.total_weight == 45
    assert opt.total_time == 35


def test_45kg_35min_comparison_reports_the_difference(guide_sites, limits):
    cmp = compare(guide_sites, limits(45, 35))
    assert cmp.baseline.selected == ("A", "D")
    assert cmp.optimal.selected == ("B", "C")
    assert cmp.urgent_gain == 1
    assert cmp.weight_gain == 5
    assert cmp.time_diff == 10
    assert not cmp.equal


def test_50kg_35min_both_methods_perform_equally(guide_sites, limits):
    cmp = compare(guide_sites, limits(50, 35))
    assert cmp.baseline.selected == cmp.optimal.selected == ("A", "B")
    assert cmp.urgent_gain == 0
    assert cmp.weight_gain == 0
    assert cmp.time_diff == 0
    assert cmp.equal


def test_baseline_walks_ids_in_order_regardless_of_input_order(guide_sites, limits):
    reversed_sites = list(reversed(guide_sites))
    assert plan_baseline(reversed_sites, limits(45, 35)).selected == ("A", "D")
