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
- [ ] 02 by Dec 4 19:00 — repo URL + `cp2` + features + two-vehicle interim link
- [ ] 03 by Dec 5 12:00 — final tag + all materials
- [ ] 04 Dec 5 12:00–14:00 — pitch (check slot)

## Decisions
- Stack: Python 3 + FastAPI + HTML/JS, localhost. Local venv `.venv` (gitignored), `requirements.txt` (fastapi, uvicorn, pytest, httpx).
- Data in data/*.json separate from logic: sites.json (A–D), limits.json (50/35), fleet.json (shifts `case` + breakdown, `own-urgent`, `own-weight`; "sites": "sites.json" = reference).
- docs/REQUIREMENTS.md (Captain, commit ad9b2d9) = checklist + documented assumptions; tick items as done.
- Quantities are Decimal. Caps: MAX_SITES 16 (single, ~90 ms worst), MAX_FLEET_SITES 12 (3^n, ~360 ms worst). Fleet = exactly 2 vehicles.
- Search: include/exclude (or skip/V1/V2) tree, prune only on limit excess (loads/times > 0) → exact.
- Deferred urgent site explanation (Captain-approved): lines in order (1) literal "adding X to current plan would exceed: weight a>b kg / time c>d min", (2) "even with only the urgent sites of the plan, P+X exceeds …", (3) best plan containing X + criterion it loses on. Field `explanation` is a list of lines.
- Fleet tie-break: V1's ID list first, then V2's, empty list sorts first (a lone tied site goes to V2). Documented in REQUIREMENTS §6.3.
- Replanning / breakdown: serviced/completed sites stored as snapshots; remaining limits clamped at 0; excess listed; blocked vehicle gets no new sites, the other vehicle still plans.
- API is stateless (every call = full recalculation). 422 + {"errors":[{field,message}]}. "Keep last valid result" is the UI's job.
- Tests use inline copies of guide data; separate tests check the shipped data files.

## Progress
- Dec 4 14:39 — SessionStart hook verified (correct Astana time).
- Dec 4 ~14:45 — tests first, committed red (8497d47). ~14:50 models + planner, 55 green (792772f).
- Dec 4 ~15:20 — explanation order changed as approved; backend/fleet.py (joint/sequential/id_order, breakdown, CLI); backend/main.py (FastAPI); data/fleet.json; **90/90 tests green**; mutation check: 3 injected fleet bugs all caught; uvicorn smoke test OK.
- Site AI log: entries #7, #8 saved (count 0 → 2). Entries #1–#6 were never saved on the site — ask Captain whether to add them.

## Next steps
1. CP02 (by 19:00, tag `cp2` before 18:45): fill draft — Git, repo URL, tag cp2, features list, link to two-vehicle calculation (README "Run" table + backend/fleet.py + data/fleet.json; CLI output). Ask Captain before "Submit checkpoint".
2. Dashboard frontend/index.html (Kənan): single vehicle + fleet views, explanations, starting conditions, keep last valid result, operation log (REQUIREMENTS §6.6).
3. Experiment: experiment/reference.py (separate brute force), run_experiment.py, 4 shifts × 3 runs × 3 modes → results.csv (Dec 5 CP03).

## Blockers / open questions
- Entries #1–#6 missing on the site AI log (site count = 2).
