"""Shift input validation: every error names the field to fix.

Source: GreenTech case guide, "Required features / Shift inputs" and
"Implementation requirements" (identify the field to correct).
"""
import pytest

from backend.models import (
    MAX_SITES,
    ValidationError,
    load_limits,
    load_sites,
    parse_limits,
    parse_shift,
    parse_sites,
)
from conftest import DATA_DIR, GUIDE_SITES

OK_LIMITS = {"capacity_kg": 50, "time_limit_min": 35}


def shift_errors(raw_sites, raw_limits=OK_LIMITS):
    with pytest.raises(ValidationError) as exc:
        parse_shift(raw_sites, raw_limits)
    return {e.field: e.message for e in exc.value.errors}


def test_shipped_data_files_are_valid():
    sites = load_sites(DATA_DIR / "sites.json")
    lim = load_limits(DATA_DIR / "limits.json")
    assert len(sites) >= 1
    assert lim.capacity_kg > 0 and lim.time_limit_min > 0


def test_shipped_sites_match_the_case_guide_table():
    assert load_sites(DATA_DIR / "sites.json") == parse_sites(GUIDE_SITES)


def test_starting_data_is_accepted(guide_sites_raw):
    sites, lim = parse_shift(guide_sites_raw, OK_LIMITS)
    assert [s.id for s in sites] == ["A", "B", "C", "D"]
    assert lim.capacity_kg == 50


def test_duplicate_id_is_rejected(guide_sites_raw):
    guide_sites_raw[1]["id"] = "A"
    errors = shift_errors(guide_sites_raw)
    assert "sites[1].id" in errors
    assert "duplicate" in errors["sites[1].id"].lower()


def test_duplicate_id_ignores_case_and_spaces(guide_sites_raw):
    guide_sites_raw[2]["id"] = " a "
    assert "sites[2].id" in shift_errors(guide_sites_raw)


@pytest.mark.parametrize("fill", [-1, -0.5, 100.5, 101, 150])
def test_fill_outside_0_to_100_is_rejected(guide_sites_raw, fill):
    guide_sites_raw[0]["fill_pct"] = fill
    errors = shift_errors(guide_sites_raw)
    assert "sites[0].fill_pct" in errors
    assert "Site A" in errors["sites[0].fill_pct"]


@pytest.mark.parametrize("fill", [0, 85, 100])
def test_fill_on_the_boundaries_is_accepted(guide_sites_raw, fill):
    guide_sites_raw[0]["fill_pct"] = fill
    parse_shift(guide_sites_raw, OK_LIMITS)


@pytest.mark.parametrize("field", ["load_kg", "round_trip_min"])
@pytest.mark.parametrize("value", [0, -5])
def test_nonpositive_load_or_round_trip_is_rejected(guide_sites_raw, field, value):
    guide_sites_raw[3][field] = value
    errors = shift_errors(guide_sites_raw)
    assert f"sites[3].{field}" in errors
    assert "Site D" in errors[f"sites[3].{field}"]


@pytest.mark.parametrize("field", ["capacity_kg", "time_limit_min"])
@pytest.mark.parametrize("value", [0, -1])
def test_nonpositive_limits_are_rejected(guide_sites_raw, field, value):
    raw_limits = dict(OK_LIMITS, **{field: value})
    errors = shift_errors(guide_sites_raw, raw_limits)
    assert f"limits.{field}" in errors


@pytest.mark.parametrize("value", ["abc", None, True, "", float("nan"), float("inf")])
def test_non_numeric_values_are_rejected(guide_sites_raw, value):
    guide_sites_raw[0]["load_kg"] = value
    assert "sites[0].load_kg" in shift_errors(guide_sites_raw)


def test_numeric_strings_are_accepted(guide_sites_raw):
    guide_sites_raw[0]["load_kg"] = "30"
    sites, _ = parse_shift(guide_sites_raw, OK_LIMITS)
    assert sites[0].load_kg == 30


def test_missing_field_is_named(guide_sites_raw):
    del guide_sites_raw[0]["round_trip_min"]
    errors = shift_errors(guide_sites_raw)
    assert "sites[0].round_trip_min" in errors
    assert "missing" in errors["sites[0].round_trip_min"].lower()


def test_empty_id_is_rejected(guide_sites_raw):
    guide_sites_raw[0]["id"] = "  "
    assert "sites[0].id" in shift_errors(guide_sites_raw)


def test_all_errors_are_reported_together(guide_sites_raw):
    guide_sites_raw[0]["fill_pct"] = 120
    guide_sites_raw[1]["load_kg"] = 0
    errors = shift_errors(guide_sites_raw, {"capacity_kg": 0, "time_limit_min": 35})
    assert {"sites[0].fill_pct", "sites[1].load_kg", "limits.capacity_kg"} <= set(errors)


def test_too_many_sites_for_exact_search_is_rejected():
    raw = [{"id": f"S{i:02d}", "fill_pct": 50, "load_kg": 1, "round_trip_min": 1} for i in range(MAX_SITES + 1)]
    assert "sites" in shift_errors(raw)


def test_limits_alone_can_be_parsed():
    lim = parse_limits({"capacity_kg": "45", "time_limit_min": 35})
    assert lim.capacity_kg == 45 and lim.time_limit_min == 35
