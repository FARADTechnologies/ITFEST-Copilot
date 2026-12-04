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
- Stack: Python 3 + FastAPI + HTML/JS, localhost. Local venv `.venv` (gitignored), `requirements.txt`.
- Data in data/*.json separate from logic: data/sites.json (A–D), data/limits.json (50 kg / 35 min).
- Claude Code allowed (organizers, verbal).
- Quantities are Decimal (exact sums; 0.1+0.2 fits 0.3). MAX_SITES = 16 for exact search (16 sites, loose limits: ~90 ms).
- Search = include/exclude tree, prune only when a limit is exceeded (valid because load/time > 0) → exact.
- "Blocking limit" of a deferred urgent site = limits broken by (urgent sites of the plan + that site); also report plan+site excess and the best plan containing the site ("loses on weight"). Matches guide: 50/30 → A+C weight, A+B time.
- Replanning: serviced sites are stored as snapshots (load kept if reading edited later); remaining limits clamped at 0, excess listed separately, blocked → no new sites.
- Tests use an inline copy of the guide table (judges may edit data/); one test checks data/sites.json still equals the guide.

## Progress
- Dec 4 14:39 — SessionStart hook verified on Windows (prints correct Astana time).
- Dec 4 ~14:45 — tests written first and committed red (8497d47): 4 control runs, 45/35 comparison + equal shift, replanning, validation, 400-shift brute-force cross-check.
- Dec 4 ~14:50 — backend/models.py + backend/planner.py (exact plan, baseline, compare, mark_serviced, replan, blocking limits). **55/55 tests green.** README with test instructions.

## Next steps
1. FastAPI (backend/main.py): GET/POST shift, plan, compare, mark serviced, replan; keep last valid result on invalid input; JSON serialisation of Decimal (models.to_number).
2. backend/fleet.py two-vehicle joint plan (3^n) + tests (V1 30/20, V2 45/35 → V1 A, V2 B+C, 75 kg; breakdown → C+D, 65 kg) — **needed for CP02 link by 19:00**.
3. Dashboard (frontend/index.html) — Kənan; tag `cp2` before 18:45, fill CP02 draft, ask Captain before Submit.

## Blockers / open questions
- (none)
