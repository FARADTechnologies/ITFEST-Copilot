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
- Stack: Python 3 + FastAPI + HTML/JS, localhost.
- Data in data/*.json separate from logic.
- Claude Code allowed (organizers, verbal).

## Progress
- (empty — start)

## Next steps
1. Scaffold repo layout per CLAUDE.md §7; add docs/CASE_GUIDE_EN.md, docs/RULES_EXTRA.md.
2. Write pytest for 4 judges' control runs + 45/35 comparison; implement planner.py until green.
3. FastAPI endpoints + dashboard; then fleet.py (two vehicles) for CP02.

## Blockers / open questions
- (none)
