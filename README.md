# Recycling Collection Planner — Team FARAD

Co-Pilot Hackathon Final, IT FEST Astana 2026 · Student League · GreenTech track.

A campus dispatcher enters container readings and vehicle limits; the planner picks
which recycling sites one vehicle collects in a single run from the depot, and explains
why every other site was deferred.

## What works now

- `backend/models.py` — validates the shift inputs. Rejects duplicate IDs, fill levels
  outside 0–100 %, non-positive loads, round trips and limits. Every error names the
  field to fix (for example `sites[2].fill_pct`).
- `backend/planner.py`
  - exact planner: most urgent sites (fill ≥ 85 %) → most weight → shortest duration →
    alphabetically first ID list, each site at most once, by exhaustive search;
  - greedy baseline (A, B, C, D order, take a site if both remaining limits allow) and
    a side-by-side comparison;
  - replanning: mark a site serviced, keep the load and time already spent, optimise
    only the remaining sites; if a new limit is below actual usage, report the excess
    and block new trips;
  - for each deferred urgent site, the limit(s) that block it.

In progress: FastAPI dashboard, two-vehicle planning, comparative experiment.

## Data

- `data/sites.json` — site table (the case guide's starting data A–D)
- `data/limits.json` — vehicle limits (weight in kg, time in minutes)

Edit these files and rerun; no code changes are needed.

## Run the tests

```
python -m venv .venv
.venv\Scripts\activate          # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m pytest
```

`tests/` holds the four judges' control runs, the 45 kg / 35 min baseline comparison,
replanning, validation, and a cross-check of the planner against an independent brute
force on 400 random shifts.
