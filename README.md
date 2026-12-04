# Recycling Collection Planner — Team FARAD

Co-Pilot Hackathon Final, IT FEST Astana 2026 · Student League · GreenTech track.

A campus dispatcher enters container readings and vehicle limits; the planner picks
which recycling sites are collected in a run from the depot (one vehicle, or two
vehicles planned jointly) and explains why every other site was left out.

## Setup

```
python -m venv .venv
.venv\Scripts\activate          # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

## Run

| What | Command |
|---|---|
| Tests (judges' control runs and more) | `python -m pytest` |
| Two-vehicle calculation for every shift in `data/fleet.json` | `python -m backend.fleet data/fleet.json` |
| Only the case guide's shift and its breakdown | `python -m backend.fleet data/fleet.json --shift case` |
| API server (interactive docs at http://127.0.0.1:8000/docs) | `uvicorn backend.main:app --reload` |

## What works now

- `backend/models.py` — validates the inputs. Rejects duplicate IDs, fill levels
  outside 0–100 %, non-positive loads, round trips and limits. Every error names the
  field to fix (for example `sites[2].fill_pct` or `vehicles[1].time_limit_min`).
- `backend/planner.py` — one vehicle:
  - exact planner: most urgent sites (fill ≥ 85 %) → most weight → shortest duration →
    alphabetically first ID list, each site at most once, by exhaustive search;
  - greedy baseline (A, B, C, D order, take a site if both remaining limits allow) and
    a side-by-side comparison;
  - replanning: mark a site serviced, keep the load and time already spent, optimise
    only the remaining sites; if a new limit is below actual usage, report the excess
    and block new trips;
  - for each deferred urgent site: what adding it to the current plan would exceed,
    what the plan's urgent sites plus that site exceed, and the best plan containing it.
- `backend/fleet.py` — two vehicles:
  - joint plan (mode C): exhaustive search over skip / V1 / V2 for every site;
    most urgent → most weight → least total trip time; on a full tie the plan with
    more sites on V1 wins, then V1's and V2's alphabetical ID lists;
  - sequential plan (mode B: V2 picks its best run first, then V1) and ID-order plan
    (mode A: each site to the first vehicle with room);
  - breakdown: completed trips stay in each vehicle's history, the rest is replanned
    within the new limits; a vehicle whose new limit is below actual usage reports the
    excess and gets no new sites;
  - CLI printing each vehicle's sites, load and time.
- `backend/main.py` — FastAPI: `POST /api/plan`, `/api/replan`, `/api/fleet/plan`,
  `GET /api/defaults`. Invalid input returns HTTP 422 with `{"errors": [{"field", "message"}]}`.

In progress: dashboard (`frontend/`), comparative experiment (`experiment/`).

## Data

- `data/sites.json` — site table (the case guide's starting data A–D)
- `data/limits.json` — single-vehicle limits (weight in kg, time in minutes)
- `data/fleet.json` — two-vehicle shifts: the case guide's shift with its breakdown,
  and our own shifts where sequential planning loses (`own-urgent`, `own-weight`)

Edit these files and rerun; no code changes are needed.
