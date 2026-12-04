# STATE — FARAD · Co-Pilot Final (update after every meaningful step; keep short)

## Goal
Win (top 3) Student League with a flawless GreenTech "Recycling Collection Planner": all judges' control runs pass, two-vehicle challenge, full comparative experiment, clean UI with explanations, strong AI log, crisp 5-min pitch.

## Strategy
- Correctness first: exhaustive search (exact) + pytest for every expected result in the guide.
- Then explanations in UI ("why deferred", "which limit blocks", trace numbers to source rows).
- Then experiment + docs + pitch. Polish over extra features.
- AI log after every prompt (25% of score).

## Team / roles
- Captain: algorithm, backend, two-vehicle, experiment, checkpoint submission.
- Kənan: frontend/dashboard, validation UX, AI-log discipline, project brief, slides, video.

## Checkpoints
- [x] 01 Choose a case — GreenTech / Recycling Collection Planner — submitted Dec 4 12:53, confirmed on the dashboard
- [ ] 02 by Dec 4 19:00 — repo URL + `cp2` + features + two-vehicle interim link → **submit early** (Captain says "yes" before Submit)
- [ ] 03 by Dec 5 12:00 — final tag + all materials
- [ ] 04 Dec 5 12:00–14:00 — pitch (check slot)

## Done (Dec 4, as of 15:45) — 91 tests green (`python -m pytest`)
- Data: data/sites.json (A–D), data/limits.json (50/35), data/fleet.json (shifts `case` + breakdown, `own-urgent`, `own-weight`).
- backend/models.py: validation with field paths, Decimal quantities, Vehicle, CompletedTrip, parse_shift / parse_serviced / parse_fleet, to_jsonable.
- backend/planner.py: exact single-vehicle plan, greedy baseline, compare, mark_serviced, replan, deferred-site explanations.
- backend/fleet.py: joint (C), sequential (B), id_order (A), breakdown via completed trips, compare_fleet, CLI.
- backend/main.py: FastAPI (endpoints below). README: setup + run table. docs/REQUIREMENTS.md ticked (logic/API vs UI split).
- Tests: control runs 1–4, 45/35 + equal shift, validation, replan, fleet case + breakdown + own shift, tie-breaks, API; brute-force cross-checks (400 single, 300 fleet random shifts); mutation check of fleet tests done.
- Commits: 8497d47 (red tests), 792772f (planner), c9cc4c3 (fleet + API), + tie-break/process-rule commit.
- Site AI log: entries #1–#10 saved, count = 10 (verified after reload, no duplicates). Kənan had entered none. Rule: add every new entry to the site right after writing it locally.

## Decisions
- Stack: Python 3.13 + FastAPI + HTML/JS, localhost. venv `.venv` (gitignored); requirements.txt = fastapi, uvicorn, pytest, httpx.
- Data separate from logic; tests use inline copies of guide data, separate tests check the shipped files.
- Quantities Decimal (exact). Caps: one vehicle ≤ 16 sites (2^n, ~90 ms worst), fleet ≤ 12 sites (3^n, ~360 ms worst). Fleet = exactly 2 vehicles. Limits must be > 0.
- Search: include/exclude (skip/V1/V2) tree, prune only on limit excess (loads/times > 0) → exact.
- Single objective: max urgent → max weight → min duration → alphabetically first ID list.
- Fleet objective: max urgent → max weight → min total trip time → **more sites on V1** → V1's ID list → V2's ID list (Captain decision, REQUIREMENTS §6.3).
- Deferred-site explanation = ordered lines: (1) literal "adding X to the current plan P would exceed: weight a > b kg (+e) / time …", (2) urgent sites only: "Even with only the urgent sites of the plan, P'+X exceeds …", (3) "Best plan containing X: … — loses on <criterion>". Fields: alone_exceeds, if_added, exceeds_if_added, blocking_check, blocking_excess, blocking_limits (from view 2), best_alternative, loses_on, explanation[].
- Replan/breakdown: serviced/completed sites are snapshots; remaining limits clamped at 0; excess listed; blocked vehicle gets no new sites, the other still plans.
- API stateless (every call = full recalculation); invalid → HTTP 422 `{"errors":[{"field","message"}]}`; "keep last valid result" + operation log = UI's job.
- Sequential (B) and ID-order (A) get the same state as joint (C).

## API (uvicorn backend.main:app --reload → http://127.0.0.1:8000/docs)
- GET /api/health · GET /api/defaults → {sites:[rows], limits:{capacity_kg,time_limit_min}, fleet:{shifts:[…]}} (files re-read per call)
- POST /api/plan {sites, limits} → {input, plan, baseline, comparison{urgent_gain, weight_gain, time_diff, equal, summary}}
- POST /api/replan {sites, limits, serviced:["A"] or [site rows]} → {input, replan{serviced, spent_*, remaining_*, excess[], blocked, new_plan, full_run, totals, reason}}
- POST /api/fleet/plan {sites, vehicles:[{id,capacity_kg,time_limit_min}×2], completed?:[{vehicle, site:"A" or row}]} → {input, joint, sequential, id_order, comparison{sequential_vs_joint, id_order_vs_joint, summary}}; plan = {runs[{vehicle, completed, planned, sites, load_kg, time_min, remaining_*, excess, blocked}], urgent_count, total_weight, total_time, served, unserved[{id, explanation[]}], notes}
- Site row: {id, name?, material?, fill_pct 0–100, load_kg > 0, round_trip_min > 0}; output sites also carry `urgent`.
- data/fleet.json shift: {id, title, description, sites: [rows] or "sites.json", vehicles, breakdown?: {description, completed[], limit_changes[{vehicle, capacity_kg?, time_limit_min?}]}}
- CLI: python -m backend.fleet data/fleet.json [--shift case]

## Next steps
1. **CP02 early**: tag `cp2` on the current commit, push tag; fill the CP02 draft (Git · https://github.com/FARADTechnologies/ITFEST-Copilot · tag cp2 · features list · two-vehicle link = README run table / backend/fleet.py / data/fleet.json + CLI output); "Save team draft"; ask Captain → "Submit checkpoint"; verify "Чекпоинт сдан" + time + sender, screenshot.
2. UI frontend/index.html (Kənan leads): single-vehicle view (inputs editable, plan, totals, remaining, deferred with explanation lines, starting conditions, keep last valid result, field highlights), replanning (mark serviced), fleet view (per-vehicle runs, breakdown, B/A comparison), operation log; served from `/`.
3. Experiment (CP03): experiment/reference.py (separate brute force), run_experiment.py, 4 shifts × 3 runs × 3 modes → results.csv + README; then brief, slides, video.

## Open issues
- My 15:20 broad `taskkill /IM python.exe` may have closed other Python processes — Captain to check. Rule now in CLAUDE.md §8 (stop only own processes by PID).
- Site session expires (got HTTP 401 once at ~15:25); if a save fails, ask Captain to log in again.
- Starlette TestClient deprecation warning (httpx) — harmless.
