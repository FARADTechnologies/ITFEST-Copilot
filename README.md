# Recycling Collection Planner — Team FARAD

Co-Pilot Hackathon Final, IT FEST Astana 2026 · Student League · GreenTech track.

**Live demo:** https://farad-collection-planner.onrender.com (see [Deploy](#deploy)).

A campus dispatcher enters container readings and vehicle limits; the planner picks
which recycling sites are collected in a run from the depot (one vehicle, or two
vehicles planned jointly) and explains why every other site was left out.

## Setup

Python 3 (developed and tested on 3.13). Run from the repository root:

```
python -m venv .venv
.venv\Scripts\activate          # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

`requirements.txt` installs FastAPI, uvicorn, pytest and httpx. Nothing else is needed:
no database, no paid service, no internet connection at run time. (Two optional extras use the
network when it is there: the campus map's OpenStreetMap tiles and the off-by-default
assistant; both are described under Dashboard.)

## Run

| What | Command |
|---|---|
| **Dashboard** (starts the server and opens the browser) | `python run.py` |
| Rebuild the dashboard after editing `frontend-react/` (Node 20+; the build is committed) | `cd frontend-react`, `npm install`, `npm run build` |
| All tests (judges' control runs and more) | `python -m pytest` |
| Two-vehicle calculation for every shift in `data/fleet.json` | `python -m backend.fleet data/fleet.json` |
| Only the case guide's two-vehicle shift and its breakdown | `python -m backend.fleet data/fleet.json --shift case` |
| API server | `uvicorn backend.main:app --reload` |
| Comparative experiment (rewrites `experiment/results.csv` and `REPORT.md`) | `python -m experiment.run_experiment` |
| Reference result for one shift (independent brute force) | `python -m experiment.reference experiment/shifts/S1.json` |

`python run.py` serves the dashboard at http://127.0.0.1:8000 (the next free port if 8000
is busy; `--port 9000` to choose, `--no-browser` to skip opening a window). Stop it with
Ctrl+C. Running needs only Python: the React dashboard is committed already built in
`frontend/dist`. The plain dashboard stays available at `/classic`.

## Dashboard

Two front ends on the same FastAPI app; neither plans on its own, every number comes from
the API.

- **`/` (v2, React)**: source in `frontend-react/` (Vite, React, TypeScript, Tailwind,
  shadcn/ui components copied into the project, sonner, NumberFlow, Lucide icons, Inter
  bundled so it works offline). `npm run build` writes `frontend/dist`, which is committed.
  The design brief is in [`frontend-react/UX_PLAN.md`](frontend-react/UX_PLAN.md).
  Each planning tab answers first ("Send the truck to A, then B."), with the urgent sites,
  load and time, every waiting site in one line with *Why?*, and a depot map: the depot in
  the centre, spoke length proportional to the round trip in minutes, node size to load, a
  red ring for urgent sites. *Detailed view* (top right, remembered) brings back the full
  density below: all explanation lines, load and time bars, formulas and the route table.
  *Read aloud* speaks the current instruction for the driver ("Send the truck to A, then B.
  2 urgent sites, 50 kilograms, 35 minutes.") with the browser's built-in speech synthesis
  only: no server endpoint, no external service, and only voices installed on the device,
  so it works offline. The sentence is built from the plan on screen
  (`frontend-react/src/lib/speech.ts`); without an installed voice the button is hidden.
  **Present** (header button or key `P`) starts a guided tour of the main scenario for the pitch
  and the backup video: → / Space / PageDown next step, ← / PageUp back, Esc exit, so any
  presentation clicker works. Each of the 11 steps performs the real action through the normal
  dashboard state and API (judges' run 1, the three numbers, the map, *Why?* on C, time limit
  30 min, A collected, weight limit 25 kg, the two-vehicle test shift, the breakdown, joint vs
  sequential on our own example, Case checks), dims everything except the region it is about
  and shows a caption computed from the live result. ← restores the inputs of the previous
  step and recalculates them; Esc leaves the dashboard as the tour left it.
  A fourth tab, **Case checks**, runs every expected result of the case guide and the
  experiment summary against the API and shows expected vs actual with a Load button.
  **Campus map** (switch above the depot map; the depot map stays the default) draws the same
  plan over OpenStreetMap tiles when the browser is online and falls back by itself to a plain
  sketch when it is offline, a tile fails or none has loaded within 6 s. The case gives only
  round-trip times, so every position there is illustrative (as the caption says); the lines
  are straight from the depot and labelled with each row's round-trip minutes — no road
  routing, no distances.
  **Ask FARAD** (settings menu, gear icon) is an optional assistant, **off by default**. It
  sends the question and the planner API's result for the open tab to `/api/assistant/ask`;
  the server forwards both to Google Gemini with the instruction to answer only from that
  result and never to invent plans or numbers. The key is read only on the server, from the
  `GEMINI_API_KEY` environment variable or a git-ignored `.env` file (`.env.example` shows the
  name, empty); it is never sent to the browser. Without a key, switching it on says
  "Assistant not configured" and nothing else changes; a provider error (e.g. quota 429)
  says "Assistant unavailable".
- **`/classic` (v1)**: plain HTML, CSS and JavaScript in `frontend/` (no build step), the
  fallback when `frontend/dist` is missing. The list below describes v1; v2 keeps every
  item and its own extras are listed above.

- **One vehicle**: pick a scenario (starting data, judges' runs J1–J4, the two baseline
  comparisons), edit sites and limits, and the plan recalculates on every valid change.
  The result shows the starting conditions it was calculated from, urgent sites served,
  weight and time against the limits as bars with one segment per site, the run with
  weight and time so far, totals as formulas (`30 + 20 = 50 kg`) and every deferred site
  with the limit that blocks it. Pointing at a deferred site draws it on the bars past
  the limit; pointing at any result row highlights its source row in the inputs.
  Each judges' run shows the case guide's expected result and whether ours matches.
- **Replanning**: *Mark serviced* moves a planned site into a locked Completed list (its
  load and time stay in the run); the rest is replanned. If a lowered limit is below
  actual usage, a red banner shows the excess and no new sites are added.
- **Invalid input**: the fields the API names turn red with its message; the last valid
  result stays on screen, labelled with its time and the field to fix.
- **Two vehicles**: V1 and V2 side by side with their sites, load and time bars and
  completed trips; fleet totals; why each unserved site fits neither vehicle; joint vs
  sequential with the site that made the difference ringed. Scenarios come from
  `data/fleet.json` (test shift, breakdown, our two examples).
- **Compare**: the simple baseline and the planner side by side, with the baseline's
  decision for every site.
- **Operation log**: every input change, serviced mark, scenario and recalculation with
  plan, urgent sites, weight and time before → after. Inputs and log are kept in the
  browser (localStorage); *Reset to starting data* reloads `data/*.json`.

To check a judges' run in the dashboard: choose *J1*–*J4* under Scenario (J4 has step
buttons, or make the same changes by hand) and read the green "Result matches the case
guide" line. On *Two vehicles*, the test shift's breakdown step does the same for the
breakdown.

## API

With the server running, open http://127.0.0.1:8000/docs: every endpoint can be tried
there with "Try it out". `GET /api/defaults` returns the demo data from `data/`, ready to
paste into a request body.

| Endpoint | Body | Returns |
|---|---|---|
| `POST /api/plan` | `{"sites": [...], "limits": {"capacity_kg": 50, "time_limit_min": 35}}` | exact plan, greedy baseline, comparison, deferred sites with explanations |
| `POST /api/replan` | `{"sites": [...], "limits": {...}, "serviced": ["A"]}` | spent load/time, remaining limits, excess, new plan for the remaining sites |
| `POST /api/fleet/plan` | `{"sites": [...], "vehicles": [{"id": "V1", "capacity_kg": 30, "time_limit_min": 20}, {...}], "completed": [{"vehicle": "V1", "site": "A"}]}` | joint (C), sequential (B) and ID-order (A) plans, per-vehicle load and time, comparison |
| `GET /api/defaults` | — | `data/sites.json`, `data/limits.json`, `data/fleet.json` |
| `GET /api/assistant/status` | — | optional assistant: `{"available": true}` or `{"available": false, "message": "Assistant unavailable", "reason": "no_key"}` (never the key) |
| `POST /api/assistant/ask` | `{"question": "Why does C wait?", "context": <planner JSON>}` | `{"answer", "label"}` from Gemini, or HTTP 503 "Assistant unavailable" without a key or on a provider error |

A site row is `{"id", "name", "material", "fill_pct", "load_kg", "round_trip_min"}`
(`name` and `material` optional). Invalid input returns HTTP 422 with every problem and the
field to fix, for example
`{"errors": [{"field": "sites[2].fill_pct", "message": "Site C (row 3): fill level must be between 0 and 100 % (got 120)."}]}`.

## Demo data

The files in `data/` are read on every run; edit them and rerun, no code changes needed.

- `data/sites.json` — the case guide's starting table:

  | ID | Name | Material | Fill | Load | Round trip |
  |---|---|---|---|---|---|
  | A | Building 1 | Paper | 90 % | 30 kg | 15 min |
  | B | Cafeteria | Plastic | 95 % | 20 kg | 20 min |
  | C | Residence hall | Glass | 88 % | 25 kg | 15 min |
  | D | Building 2 | Paper | 60 % | 10 kg | 10 min |

  A site is urgent when its fill level is at least 85 %.
- `data/limits.json` — one vehicle: 50 kg, 35 min.
- `data/fleet.json` — two-vehicle shifts:
  - `case` — the case guide's shift (V1 30 kg / 20 min, V2 45 kg / 35 min) with its breakdown;
  - `own-urgent` — our shift where sequential planning serves one urgent site fewer;
  - `own-weight` — the case sites with a smaller V1, where sequential planning collects less weight.

## Judges' control runs

Each control run from the case guide is an automated test:

```
python -m pytest -k control_run -v
```

| Run | Input | Expected | Test |
|---|---|---|---|
| 1 | 50 kg / 35 min | A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits | `tests/test_planner.py::test_control_run_1_50kg_35min_takes_A_and_B` |
| 2 | 50 kg / 30 min | A+D: 1 urgent, 40 kg, 25 min; A+C exceeds the weight limit | `tests/test_planner.py::test_control_run_2_50kg_30min_takes_A_and_D` |
| 3 | time limit 9 min | no feasible trip, totals 0, previous plan cleared | `tests/test_planner.py::test_control_run_3_9min_no_feasible_trip_clears_plan` |
| 4 | A+B at 50/35, mark A serviced, time → 30, then weight → 25 | 20 kg and 15 min remain, run A+D = 40 kg / 25 min; at 25 kg the 30 kg already loaded exceeds capacity by 5 kg, no new sites | `tests/test_replan.py::test_control_run_4_mark_A_then_cut_time_then_cut_weight` |

The comparison with the simple baseline (A, B, C, D order, take the next site if both
remaining limits allow):

```
python -m pytest tests/test_comparison.py -v
```

At 45 kg / 35 min the baseline takes A+D (1 urgent site), our planner B+C (2 urgent
sites); at 50 kg / 35 min both pick A+B.

The same runs through the API: start the server, open http://127.0.0.1:8000/docs and send
the site table from `GET /api/defaults` to `POST /api/plan` with the limits above (run 4:
`POST /api/replan` with `"serviced": ["A"]`).

## Two vehicles: test shift and breakdown

```
python -m backend.fleet data/fleet.json --shift case
python -m pytest tests/test_fleet.py -k "case_shift or breakdown or sequential_allocation" -v
```

- Test shift: V1 30 kg / 20 min, V2 45 kg / 35 min → **V1: A** (30 kg, 15 min),
  **V2: B+C** (45 kg, 35 min); 3 urgent sites, 75 kg. D is not served and the output says
  which limits it would exceed on each vehicle.
- Breakdown: V1 has collected A (kept in its history), V2's time limit drops to 25 min →
  **V2: C+D** (35 kg, 25 min); shift total 2 urgent sites, 65 kg. B is not served.
- Joint vs sequential (V2 picks its best run first, then V1): `own-urgent` — sequential
  misses urgent site G (−1 urgent, −15 kg); `own-weight` — sequential misses A (−10 kg).
  Run `python -m backend.fleet data/fleet.json` to see all shifts, with mode A (ID order,
  first vehicle with room) as well.

Excerpt of `python -m backend.fleet data/fleet.json --shift case`:

```
C · joint plan: 3 urgent · 75 kg · 50 min total trip time
    V1: A            load 30/30 kg · time 15/20 min
    V2: B+C          load 45/45 kg · time 35/35 min
--- After breakdown: V1 has collected A; V2's time limit drops to 25 min after departure ---
C · joint plan: 2 urgent · 65 kg · 40 min total trip time
    V1: A            load 30/30 kg · time 15/20 min (done: A)
    V2: C+D          load 35/45 kg · time 25/25 min
```

## Comparative experiment

When does planning the two runs separately leave an urgent site unserved? Full report:
[`experiment/REPORT.md`](experiment/REPORT.md).

```
python -m experiment.run_experiment
python -m pytest tests/test_experiment.py -v
```

- **Shifts** `experiment/shifts/S1.json` … `S4.json` (5–8 sites each): S1 weight-bound,
  S2 time-bound, S3 both vehicles filled exactly to capacity, S4 two sites neither vehicle
  can serve (B 55 kg, G 45 min). Edit a file and rerun; nothing else needs to change.
- **Runs:** R1 original limits; R2 V2's time limit −5 min; R3 V2's time limit −5 min after
  recording the first completed trip of plan C = the first site (ID order) of V1's run in
  the R1 plan C, or of V2's run if V1's is empty. That site stays in the vehicle's history;
  every mode replans the rest. `--r3-plan R2` takes the trip from the R2 plan C instead;
  the report shows what changes.
- **Modes** A (ID order, first vehicle with room), B (V2 optimal first, then V1) and C
  (joint) from `backend/fleet.py`, all given the same state.
- **Reference** `experiment/reference.py` does not import `backend/`: it enumerates skip /
  V1 / V2 for every remaining site (3^n), checks the limits and ranks by urgent sites →
  weight → least total time. Every mode's totals, limit violations and duplicate
  assignments come from its independent check.
- **Output:** `experiment/results.csv` (one row per shift × run × mode: shift, run, mode,
  v1_sites, v2_sites, urgent, weight_kg, time_min, ref_urgent, ref_weight_kg, ref_time_min,
  optimal, weight_gap_kg, violations, duplicates, runtime_ms), `experiment/reference_results.csv`
  (the reference alone, with every tied optimal plan) and `experiment/REPORT.md`.

| Mode | Optimal runs | Limit violations | Duplicate assignments |
|---|---|---|---|
| C · joint | 12/12 | 0 | 0 |
| A · ID order | 7/12 | 0 | 0 |
| B · sequential | 5/12 | 0 | 0 |

- **S1, an urgent site lost through a tie:** V2 planned on its own takes A+B, tied with C+D
  (2 urgent, 45 kg, 20 min each) and picked by the alphabetical rule. Site A is the only
  urgent site that fits V1's 15 kg, so V1 is left with non-urgent E+F: 2 urgent sites instead
  of 3. Had V2 picked C+D, the result would have matched the joint plan.
- **S3, the robust example (no tie):** V2's unique best run on its own is A+B+E (50 kg), which
  uses up the pair that fills V1 exactly in the joint plan; V1 then fits only D, and C (30 kg)
  is never collected: 70 kg instead of 90 kg in all three runs.
- **R3 definition (team decision):** the trip comes from the original (R1) plan C, because
  the vehicles leave the depot with that plan, as in the case's breakdown test. An
  independent calculation by Claude in our claude.ai strategy chat gave B 4/12, which is what
  the other reading (trip from the R2 plan C, S2-R3 changes) produces; `--r3-plan R2` reruns it.

To repeat one row by hand, for example S1-R3:
`python -m experiment.reference experiment/shifts/S1.json --v2-time-delta -5 --completed V1:A`.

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
- `backend/main.py` — FastAPI endpoints listed above; serves the dashboard at `/`.
- `frontend-react/` — dashboard v2 source; `frontend/dist` — its committed build;
  `frontend/` — plain dashboard (`/classic`). See [Dashboard](#dashboard); `run.py` starts it.
- `tests/` — 113 tests, including random-shift cross-checks of both planners against an
  independent brute force (400 single-vehicle and 300 two-vehicle shifts).

- `experiment/` — comparative experiment: 4 shifts × 3 runs × 3 modes against an
  independent reference (see [Comparative experiment](#comparative-experiment)).

## Deploy

The `main` branch runs online at **https://farad-collection-planner.onrender.com** as a free
Render web service (Frankfurt), set up by hand in the Render dashboard with the native Python
runtime (no Docker, no `render.yaml`):

| Setting | Value |
|---|---|
| Runtime | Python (native) |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` |
| Environment | `PYTHON_VERSION=3.12.8`; optional `GEMINI_API_KEY` (secret, only for the assistant) |
| Health check | `/api/health` |
| Auto-deploy | on every push to `main` |

Nothing is built on the server: the React dashboard is committed in `frontend/dist`, and all
API calls are relative (`/api/...`), so the same files work on localhost and online. On the
free plan the service sleeps when idle; the first request after that takes up to a minute.
Because `main` is the judges' demo, UI changes are tested first on the `preview` branch (and
a separate preview service) and reach `main` only after the Captain has checked them.

## Sources

- [FastAPI](https://fastapi.tiangolo.com/), [uvicorn](https://www.uvicorn.org/),
  [pytest](https://pytest.org/), [httpx](https://www.python-httpx.org/) — installed from
  `requirements.txt`.
- [Lucide](https://lucide.dev/) icons (ISC license; includes icons from Feather, MIT),
  copied as inline SVG paths into `frontend/app.js`; in v2 through `lucide-react` (ISC).
- Dashboard v2 (`frontend-react/package.json`, added Dec 4 during the hackathon):
  [React](https://react.dev/) (MIT), [Vite](https://vite.dev/) (MIT),
  [TypeScript](https://www.typescriptlang.org/) (Apache-2.0),
  [Tailwind CSS](https://tailwindcss.com/) (MIT), [shadcn/ui](https://ui.shadcn.com/)
  component sources copied into `src/components/ui` (MIT) on
  [Radix UI](https://www.radix-ui.com/) primitives (MIT), [sonner](https://sonner.emilkowal.ski/)
  (MIT), [NumberFlow](https://number-flow.barvian.me/) (MIT),
  [Inter](https://rsms.me/inter/) via Fontsource (SIL OFL 1.1), clsx, tailwind-merge,
  class-variance-authority, tw-animate-css (MIT).
- Map tiles for the campus map: [OpenStreetMap](https://www.openstreetmap.org/copyright)
  (© OpenStreetMap contributors, ODbL), loaded by the browser only when online.
- Optional assistant: [Google Gemini API](https://ai.google.dev/) (off by default; needs a key
  on the server).
- Hosting: [Render](https://render.com/) free web service.
- Case data: the case guide's site table and control runs (`docs/CASE_GUIDE_EN.md`).
