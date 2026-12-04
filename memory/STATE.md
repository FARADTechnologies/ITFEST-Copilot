# STATE — FARAD · Co-Pilot Final (update after every meaningful step; keep short)

## Goal
Win (top 3) Student League with a flawless GreenTech "Recycling Collection Planner": all judges' control runs pass, two-vehicle challenge, full comparative experiment, clean UI with explanations, strong AI log, crisp 5-min pitch.

## Strategy
- Correctness first: exhaustive search (exact) + pytest for every expected result in the guide.
- Then explanations in UI ("why deferred", "which limit blocks", trace numbers to source rows).
- Then experiment + docs + pitch. Polish over extra features.
- AI log for every prompt that sets direction, makes a decision or corrects AI output; skip trivial confirmations and slash commands (organizers, Dec 4). 25% of score.

## Team / roles
- Captain: algorithm, backend, two-vehicle, experiment, checkpoint submission.
- Kənan: frontend/dashboard, validation UX, AI-log discipline, project brief, slides, video.

## Checkpoints
- [x] 01 Choose a case — GreenTech / Recycling Collection Planner — submitted Dec 4 12:53, confirmed on the dashboard
- [x] 02 Progress submission — tag `cp2` = fbc6a79; **submitted Dec 4 16:10** after the Captain's "evet, gönder"; dashboard shows "✓ Checkpoint submitted · 12/4/26, 4:10 PM · Dadaşzadə Həsən Dadaş (Dadashzada Hasan)" (verified after reload, screenshot sent). Text: Git · repo URL · "cp2 (commit fbc6a79…)" · features + two-vehicle links at cp2 + CLI. Re-submit allowed until 19:00 (only if something important changes; move the tag only with the Captain's OK).
- [ ] 03 by Dec 5 12:00 — final tag + all materials
- [ ] 04 Dec 5 12:00–14:00 — pitch (check slot)

## Done (as of Dec 5 00:32) — 113 tests green (`python -m pytest`)
- Data: data/sites.json (A–D), data/limits.json (50/35), data/fleet.json (shifts `case` + breakdown, `own-urgent`, `own-weight`).
- backend/models.py: validation with field paths, Decimal quantities, Vehicle, CompletedTrip, parse_shift / parse_serviced / parse_fleet, to_jsonable.
- backend/planner.py: exact single-vehicle plan, greedy baseline, compare, mark_serviced, replan, deferred-site explanations.
- backend/fleet.py: joint (C), sequential (B), id_order (A), breakdown via completed trips, compare_fleet, CLI.
- backend/main.py: FastAPI (endpoints below). docs/REQUIREMENTS.md ticked (logic/API vs UI split).
- Dashboard (Kənan's prompt, 16:15–16:55): frontend/index.html + app.css + app.js served at / (assets at /assets), `python run.py` (opens browser). Tabs: One vehicle (scenarios start/J1–J4/45-35/equal with live "matches the case guide" check, J4 step buttons; bars with one segment per site + red overflow ghost on hover; run with weight/time so far; formulas; deferred lines; empty-plan reason; hover links result ↔ input row), validation (red fields + "Showing last valid result (hh:mm) — fix: …"), replanning (Mark serviced → locked Completed + Undo, blocked banner), Two vehicles (V1/V2 cards, Mark serviced per vehicle, unserved reasons per vehicle, joint vs sequential with deciding site ringed, breakdown step), Compare (baseline trace vs planner), operation log (before → after, localStorage, Reset to starting data). All judges' runs + fleet shift + breakdown verified by clicking in the browser pane. README has Dashboard + Sources (Lucide = ISC).
- Dashboard v2 (Kənan's prompt, 18:14–18:50): React in frontend-react/ (Vite, TS, Tailwind v4, shadcn/ui copied in, sonner, NumberFlow, lucide-react, Inter variable bundled); build committed in frontend/dist and served at / (bundle at /static); plain v1 at /classic and as fallback. Tabs: One vehicle (headline "Send the truck to A, then B.", 3 animated numbers, waiting lines + Why?, depot map: spoke = round trip, rings, node size = load, red ring = urgent, stop numbers, hover sync, tweened redraw; run progress with Mark collected/Undo/blocked banner; calculation details + operation log on demand), Two vehicles (headline per vehicle, V1 emerald solid / V2 blue #2563EB dashed, sequential comparison naming the deciding site), Compare, Case checks (12 rows incl. live experiment C 12/12, A 7/12, B 5/12; nav badge 12/12; Load buttons). Detailed view toggle persisted (localStorage key farad.collection-planner.v2). UX plan: frontend-react/UX_PLAN.md. Backend fix: new site row reusing a collected site's ID → 422 on sites[i].id (replan + fleet). Rebuild: `cd frontend-react && npm install && npm run build` (Node 20+). Commits (author Kənan): 9fb40fa, b45ce11, d3e502f, 6618f08, 0889d80 + state/log commit.
- Spoken instruction (Captain, Dec 4 23:20 – Dec 5 00:32): an ElevenLabs proxy + Railway deploy (aa65266) was **rejected and reverted** with `git revert` (c734bdd): ElevenLabs is not an allowed AI tool, no paid service may be required, judges run on localhost. Kept "Read aloud" in v2 with the browser's own speechSynthesis only (installed voices, offline; hidden without a voice; sentence built in frontend-react/src/lib/speech.ts) — c9fa4f4, pushed. No /api/speech, no Dockerfile/railway.json. Do not re-add a hosted TTS.
- Experiment (CP03 core, 17:10–17:30): experiment/shifts/S1–S4.json (Captain's exact tables: S1 weight-bound, S2 time-bound, S3 exact fill, S4 unservable B/G), experiment/reference.py (no backend import; Fraction + itertools.product over skip/V1/V2; `evaluate` = independent totals/violations/duplicates; CLI `--v2-time-delta -5 --completed V1:A`), experiment/run_experiment.py (`python -m experiment.run_experiment [--r3-plan R1|R2]`) → results.csv (36 rows, Captain's columns), reference_results.csv (12 rows, all tied optimal plans), REPORT.md (method, summary, shifts, results, where A/B lose, discussion: S1 = urgent site lost via V2's alphabetical tie A+B vs C+D (site A), S3 = robust tie-free loss (V2's unique A+B+E, C 30 kg never collected, 70 vs 90 kg in R1–R3), R3 definition check with the Captain's decision + coach's 4/12 note, earlier comparisons 45/35 + equal + case/breakdown/own shifts with reference confirmation, rerun). Result: C 12/12, A 7/12, B 5/12, 0 violations, 0 duplicates. tests/test_experiment.py (18 tests). README: run table + "Comparative experiment" section. Commits d7228e7 (AI-log policy), 354fb43 (experiment), 69e774f (R3 decision + S3 discussion, REQUIREMENTS §6.4), pushed.
- README (cp2): setup, run table, endpoint table with example bodies, demo data table, control-run table (input → expected → test name, `python -m pytest -k control_run -v`), two-vehicle shift + breakdown (CLI `--shift case`, test selector, output excerpt). Examples checked against the real API.
- Tests: control runs 1–4, 45/35 + equal shift, validation, replan, fleet case + breakdown + own shift, tie-breaks, API; brute-force cross-checks (400 single, 300 fleet random shifts); mutation check of fleet tests done.
- Commits: 8497d47 (red tests), 792772f (planner), c9cc4c3 (fleet + API), 3f70d16 (tie-break + process rule), fbc6a79 (README for cp2) = **tag cp2** (annotated, pushed). UI commits (author Kənan): 523dbb1 (authorship rule), b8a69fb, 256ab57, 150bbd6, deedbb8, cc4e3c8, 8063391, 4a34422 + docs commit.
- Site AI log: Entries #1–#12 saved, count = 12 (verified after reload, no duplicates). #13 (Kənan, dashboard) saved locally and on the site as Contributor "Kənan Paşazadə" (POST /api/final/log → 200; count = 13 after reload). Rule: add every new entry to the site right after writing it locally. #14 (Captain, experiment + AI-log policy) and #15 (Captain, R3 decision + S3) written locally and on the site. #16 (Kənan, dashboard v2) written locally; **site entry pending**: the site session expired at 18:50 (sign-in page), Captain to sign in again, then save #16 on the site. #17 (Captain, ElevenLabs rejected → browser-only voice) written locally; **site entries #16 and #17 pending** (sign-in needed). Next entry = **#18**. Site form: expand the "AI log" section, scroll with the mouse wheel until "Add entry" is in view, click it, then fill the fields.

## Decisions
- AI-log policy (organizers, Dec 4, CLAUDE.md §5): log prompts that set direction, make decisions or check/correct AI output; skip trivial confirmations ("yes", "continue") and slash commands.
- Experiment R3 = V2 time −5 after recording the first completed trip = first site (ID order) of V1's run in the **R1** plan C (V2's if V1 empty); guide's EdTech twin says "original mode C plan". Coach's B 4/12 = R3 taken from the R2 plan C (S2 trip V1:D instead of V1:C); ours gives B 5/12. **Captain decided R1 (17:40)**: vehicles leave with the original plan, as in the breakdown test. Final numbers C 12/12, A 7/12, B 5/12; coach's 4/12 noted in REPORT and REQUIREMENTS §6.4.
- Authorship (CLAUDE.md §8): commits + AI-log entries default to the Captain; prompts starting "This prompt is from Kənan" → `--author="Kənan Paşazadə <…asoiu.edu.az>"` and Contributor: Kənan.
- UI v2 (Kənan, Dec 4): React build committed so judges need only Python; v1 kept at /classic; waiting reasons worded from the planner's structured fields (not the mockup's "the truck is full"); Inter variable font instead of static @fontsource/inter.
- UI: one accent (emerald), red = urgent/errors, amber = warnings/blocking limits; expected results for J1–J4, fleet shift/breakdown and own examples live in frontend/app.js and apply only while inputs equal the scenario's.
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
- Pages: GET / = React dashboard (frontend/dist; falls back to v1 if missing) · GET /classic = plain v1
- GET /api/health · GET /api/defaults → {sites:[rows], limits:{capacity_kg,time_limit_min}, fleet:{shifts:[…]}} (files re-read per call)
- POST /api/plan {sites, limits} → {input, plan, baseline, comparison{urgent_gain, weight_gain, time_diff, equal, summary}}
- POST /api/replan {sites, limits, serviced:["A"] or [site rows]} → {input, replan{serviced, spent_*, remaining_*, excess[], blocked, new_plan, full_run, totals, reason}}
- POST /api/fleet/plan {sites, vehicles:[{id,capacity_kg,time_limit_min}×2], completed?:[{vehicle, site:"A" or row}]} → {input, joint, sequential, id_order, comparison{sequential_vs_joint, id_order_vs_joint, summary}}; plan = {runs[{vehicle, completed, planned, sites, load_kg, time_min, remaining_*, excess, blocked}], urgent_count, total_weight, total_time, served, unserved[{id, explanation[]}], notes}
- Site row: {id, name?, material?, fill_pct 0–100, load_kg > 0, round_trip_min > 0}; output sites also carry `urgent`.
- data/fleet.json shift: {id, title, description, sites: [rows] or "sites.json", vehicles, breakdown?: {description, completed[], limit_changes[{vehicle, capacity_kg?, time_limit_min?}]}}
- CLI: python -m backend.fleet data/fleet.json [--shift case]

## Next steps
1. ~~CP02~~ done (16:10).
2. ~~UI~~ done (16:55); ~~UI v2 in React~~ done (18:50, /); Kənan to review it in the browser and adjust wording if he wants.
3. ~~Experiment~~ done (17:45); R3 = R1 plan C (Captain's decision). S1 = tie-dependent example, S3 = robust example.
4. docs/PROJECT_BRIEF.md (≤ 5 pages, from REPORT.md + AI_LOG_LOCAL.md + Sources), PDF 5–7 slides, backup video ≤ 3 min.
5. Tag `final` before 11:30 Dec 5; fill CP03 form (draft), ask before Submit.

## Open issues
- My 15:20 broad `taskkill /IM python.exe` may have closed other Python processes — Captain to check. Rule now in CLAUDE.md §8 (stop only own processes by PID).
- Site session expires (HTTP 401 at ~15:25; sign-in page again at 18:50); if a save fails, ask Captain to log in again. AI log #16 and #17 wait for that.
- Starlette TestClient deprecation warning (httpx) — harmless.
- Commits authored by Kənan carry his university e-mail in public git metadata (his request); if he prefers, switch the rule to his GitHub noreply address.
- Dashboard keeps state in the browser's localStorage (v1 and v2 use separate keys): before the demo press "Reset to starting data" (or "Clear log").
- v2 bundle is ~540 kB (Vite warns above 500 kB); fine offline on localhost. Editing frontend-react/ needs a rebuild + commit of frontend/dist.
