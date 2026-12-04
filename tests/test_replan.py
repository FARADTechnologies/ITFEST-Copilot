"""Judges' control run 4 and replanning a run in progress.

Source: GreenTech case guide, "Prototype testing / Replanning a collection run".
"""
import pytest

from backend.models import ValidationError, parse_sites
from backend.planner import mark_serviced, plan, replan


def test_control_run_4_mark_A_then_cut_time_then_cut_weight(guide_sites, limits):
    start = plan(guide_sites, limits(50, 35))
    assert start.selected == ("A", "B")

    serviced = mark_serviced(guide_sites, [], "A")

    # Right after marking A, the limits are unchanged: B still fits.
    same = replan(guide_sites, limits(50, 35), serviced)
    assert same.full_run == ("A", "B")

    # Reduce the time limit to 30 min.
    cut_time = replan(guide_sites, limits(50, 30), serviced)
    assert cut_time.serviced == ("A",)
    assert cut_time.spent_weight == 30
    assert cut_time.spent_time == 15
    assert cut_time.remaining_capacity == 20  # "After A, 20 kg ...
    assert cut_time.remaining_time == 15  # ... and 15 minutes remain."
    assert not cut_time.blocked
    assert cut_time.new_plan.selected == ("D",)  # "D fits."
    assert cut_time.full_run == ("A", "D")
    assert cut_time.total_weight == 40  # "The full run A+D totals 40 kg ...
    assert cut_time.total_time == 25  # ... and 25 minutes."

    # Then lower the weight limit to 25 kg.
    cut_weight = replan(guide_sites, limits(25, 30), serviced)
    assert cut_weight.blocked
    excess = {e.limit: (e.needed, e.allowed, e.excess) for e in cut_weight.excess}
    assert excess == {"weight": (30, 25, 5)}  # "30 kg already loaded exceeds capacity by 5 kg"
    assert cut_weight.new_plan.selected == ()  # "No new sites are added."
    assert cut_weight.full_run == ("A",)  # A stays in the history
    assert cut_weight.total_weight == 30
    assert cut_weight.reason and "5" in cut_weight.reason


def test_time_limit_below_spent_time_is_reported_and_blocks(guide_sites, limits):
    serviced = mark_serviced(guide_sites, [], "A")
    result = replan(guide_sites, limits(50, 10), serviced)
    assert result.blocked
    assert {e.limit: e.excess for e in result.excess} == {"time": 5}
    assert result.new_plan.selected == ()


def test_limit_equal_to_usage_is_not_an_excess(guide_sites, limits):
    serviced = mark_serviced(guide_sites, [], "A")
    result = replan(guide_sites, limits(30, 15), serviced)
    assert not result.blocked
    assert result.excess == ()
    assert result.remaining_capacity == 0 and result.remaining_time == 0
    assert result.full_run == ("A",)


def test_only_remaining_sites_are_optimised(guide_sites, limits):
    serviced = mark_serviced(guide_sites, [], "B")
    result = replan(guide_sites, limits(50, 35), serviced)
    # 30 kg / 15 min left: A (30 kg) beats C (25 kg); B is never planned twice.
    assert result.new_plan.selected == ("A",)
    assert result.full_run == ("B", "A")
    assert result.urgent_count == 2
    assert result.total_weight == 50
    assert result.total_time == 35


def test_collected_load_is_kept_when_the_reading_is_edited_later(guide_sites_raw, limits):
    sites = parse_sites(guide_sites_raw)
    serviced = mark_serviced(sites, [], "A")
    guide_sites_raw[0]["load_kg"] = 5  # dispatcher edits A's reading afterwards
    edited = parse_sites(guide_sites_raw)
    result = replan(edited, limits(50, 30), serviced)
    assert result.spent_weight == 30


def test_marking_unknown_or_repeated_site_is_rejected(guide_sites):
    with pytest.raises(ValidationError):
        mark_serviced(guide_sites, [], "Z")
    serviced = mark_serviced(guide_sites, [], "A")
    with pytest.raises(ValidationError):
        mark_serviced(guide_sites, serviced, "A")
