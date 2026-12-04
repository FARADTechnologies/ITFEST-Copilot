"""Shared fixtures: the case guide's starting data and a limits factory.

The starting table is copied here on purpose instead of being read from
data/sites.json, so the judges can edit the data files without breaking the
control-run tests. test_validation.py checks that the shipped file matches it.
"""
import copy
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"

# GreenTech case guide, "Starting data" table.
GUIDE_SITES = [
    {"id": "A", "name": "Building 1", "material": "Paper", "fill_pct": 90, "load_kg": 30, "round_trip_min": 15},
    {"id": "B", "name": "Cafeteria", "material": "Plastic", "fill_pct": 95, "load_kg": 20, "round_trip_min": 20},
    {"id": "C", "name": "Residence hall", "material": "Glass", "fill_pct": 88, "load_kg": 25, "round_trip_min": 15},
    {"id": "D", "name": "Building 2", "material": "Paper", "fill_pct": 60, "load_kg": 10, "round_trip_min": 10},
]


@pytest.fixture
def guide_sites_raw():
    return copy.deepcopy(GUIDE_SITES)


@pytest.fixture
def guide_sites(guide_sites_raw):
    from backend.models import parse_sites

    return parse_sites(guide_sites_raw)


@pytest.fixture
def limits():
    """Factory: limits(capacity_kg, time_limit_min) -> validated Limits."""
    from backend.models import parse_limits

    def make(capacity_kg, time_limit_min):
        return parse_limits({"capacity_kg": capacity_kg, "time_limit_min": time_limit_min})

    return make


@pytest.fixture
def make_sites():
    """Factory for small synthetic shifts: make_sites(("P", fill, load, round_trip), ...)."""
    from backend.models import parse_sites

    def make(*rows):
        return parse_sites(
            [{"id": i, "fill_pct": f, "load_kg": w, "round_trip_min": t} for i, f, w, t in rows]
        )

    return make
