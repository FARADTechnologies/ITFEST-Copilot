# Recycling Collection Planner — Project Brief

<p class="meta"><strong>Team FARAD</strong> · Co-Pilot Hackathon Final, IT FEST Astana 2026 · Student League · Track: GreenTech</p>
<p class="meta">Repository: https://github.com/FARADTechnologies/ITFEST-Copilot · Final version: git tag <code>final</code> · Live: https://farad-collection-planner.onrender.com</p>
<p class="meta">Team: Dadaşzadə Həsən (Captain) · Paşazadə Kənan · Mentor: Gadim Gadimov (ADNSU)</p>

## 1. Problem and users

A campus recycling coordinator sends one collection vehicle from the depot per run. The vehicle has a weight limit and a time limit, and every container has a fill level, a load and a fixed round-trip time from the depot. Collecting in table order can leave an overflowing container until tomorrow while the vehicle drives to a half-empty one.

**User:** the dispatcher. They need to know, in seconds, *where to send the vehicle*, *why a full container was left out*, and *what changes* when a reading, a limit or the run itself changes (a site collected, a breakdown).

**Model (from the case guide):** one run starts at the depot; the round-trip times of the selected sites add up; the vehicle unloads once at the end (we assume this adds no time, as the guide's numbers imply); each load is collected in full or not at all; a site is **urgent** when its container is at least 85 % full.

## 2. What the prototype does

| Feature | What the dispatcher sees |
|---|---|
| Shift inputs | Edit containers and limits in place, or load a preset (starting data, the judges' runs, comparison shifts, fleet shifts). Invalid input turns the field red and names it ("fix: Site C (row 3) fill %"; the API reports `sites[2].fill_pct`), and the last valid result stays on screen. |
| Exact single-vehicle plan | The plan with the most urgent sites → then most weight → then shortest duration → then alphabetically first site list. Each site at most once. |
| Answer first | A headline ("Send the truck to A, then B."), three numbers (urgent collected, load, time) and a schematic **depot map** (line length = round-trip time, circle size = load, red ring = urgent). *Read aloud* speaks the instruction with the browser's built-in voice (offline, no external service). |
| Why a site waits | One line per waiting site; "Why?" opens (1) the limit(s) exceeded if it were added to the current plan, (2) for an urgent site, the same check with only the plan's urgent sites, (3) the best plan that includes it and the criterion it loses on; a site too big on its own says so in one line. |
| Replanning during a run | "Mark collected" keeps the load and time already spent and re-optimizes only the remaining sites within the remaining limits. If a new limit is below actual usage, the excess is shown and new trips are blocked. |
| Two vehicles | Joint plan of both runs (each site by one vehicle, never twice), breakdown handling with completed trips kept in history, per-vehicle reasons for unserved sites, and a comparison with sequential planning. |
| Compare / Case checks | Baseline (A, B, C, D order) vs planner side by side; a live checklist of every expected result in the case guide. |
| Operation log | Every input change, collected stop and recalculation with before → after numbers, for tracing a result back to its inputs. |
| Presenter mode | *Present* (key P) walks through the main scenario for the pitch: each step performs the real action through the dashboard and the API, spotlights the region it is about and captions the live result. |
| Campus map, assistant | Optional *Campus map* over OpenStreetMap (offline sketch without internet; positions illustrative, lines labelled with round-trip minutes) and *Ask FARAD* (off by default; Gemini answers only from the planner's result). |

![One vehicle, judges' run 1 (50 kg, 35 min), simple view: inputs on the left; the answer, the three numbers, why C and D wait, the depot map and the run progress. Real screenshot of the dashboard.](img/brief-one-vehicle.png "70")

## 3. Architecture and logic

```
data/*.json ─► backend/models.py   validation, exact Decimal quantities, field-level errors
               backend/planner.py  single vehicle: exact search, baseline, replanning, explanations
               backend/fleet.py    two vehicles: joint (C), sequential (B), ID order (A), breakdown
               backend/main.py     FastAPI: /api/plan, /api/replan, /api/fleet/plan, /api/defaults
frontend-react/ React + TypeScript dashboard (Vite, Tailwind, shadcn/ui, Sonner, NumberFlow);
               its build is committed in frontend/dist and served at / (only Python needed)
frontend/      the first plain HTML/JS dashboard, kept at /classic as a fallback
experiment/    shifts, independent reference.py, run_experiment.py → results.csv, REPORT.md
tests/         pytest (113 tests)
```

- **Data separate from logic.** Inputs live in `data/*.json` and `experiment/shifts/*.json`; the API is stateless (every call is a full recalculation), so judges can edit any value and rerun.
- **Exact search, not a heuristic.** The single-vehicle planner explores include/exclude for every site; the fleet planner explores skip / vehicle 1 / vehicle 2 for every site. Branches are pruned only when adding a site would exceed a limit, so the result is always the true optimum under the case's ordering. Caps: 16 sites for one vehicle (~90 ms worst case), 12 sites for two vehicles (~360 ms; both measured on our laptop).
- **Exact arithmetic.** Loads and times are `Decimal`, so 0.1 + 0.2 kg fits a 0.3 kg limit.
- **Deterministic ties.** One vehicle: alphabetically first site list (case rule). Two vehicles (the case accepts any tied plan): more sites on vehicle 1, then more sites on vehicle 2, then vehicle 1's alphabetical ID list, then vehicle 2's — so the same input always gives the same plan.
- **Run:** `pip install -r requirements.txt` → `python run.py` (starts the server, opens the dashboard). CLI: `python -m backend.fleet data/fleet.json`.

## 4. Results on the case's test runs

| Case test | Expected (case guide) | Our result |
|---|---|---|
| 50 kg / 35 min | A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits | ✓ identical |
| 50 kg / 30 min | A+D: 1 urgent, 40 kg, 25 min; A+C exceeds the weight limit | ✓ identical |
| 9 min | no feasible trip, totals zero, previous plan cleared | ✓ identical |
| A+B → A collected → 30 min → 25 kg | 20 kg / 15 min left, A+D 40 kg / 25 min; then 5 kg over capacity, no new sites | ✓ identical |
| Baseline 45 kg / 35 min | baseline A+D (1 urgent) vs planner B+C (2 urgent) | ✓ identical |
| Fleet: V1 30 kg/20 min, V2 45 kg/35 min | V1: A; V2: B+C; 3 urgent, 75 kg | ✓ identical |
| Breakdown: V1 collected A, V2 → 25 min | V2: C+D (35 kg, 25 min); shift 2 urgent, 65 kg | ✓ identical |

**Our own example (sequential planning loses):** V1 40 kg/10 min, V2 50 kg/40 min (`own-urgent`). Joint: V1 E, V2 F+G → 3 urgent, 70 kg. Sequential (V2 first): V2 E+F, V1 H → 2 urgent, 55 kg; urgent site G is never collected.

![Two vehicles, the case's test shift after the breakdown: V1 keeps A in its history, V2 is re-planned to C then D; 2 urgent sites, 65 kg; B is not served and says why.](img/brief-two-vehicles.png "58")

## 5. Comparative experiment (full report: `experiment/REPORT.md`)

**Question:** when does planning the two runs separately leave an urgent site unserved?
**Modes:** A — sites in ID order, each to the first vehicle with room; B — vehicle 2's optimal run first, then vehicle 1's over the rest; C — joint exact plan.
**Inputs:** four shifts of 5–8 sites — S1 weight-bound, S2 time-bound, S3 both vehicles filled exactly to capacity, S4 two sites no vehicle can serve (55 kg; 45 min). Each shift runs three times: R1 original limits; R2 vehicle 2's time −5 min; R3 the same −5 min after recording the first completed trip of the original plan C (first site, in ID order, of vehicle 1's run). 12 runs × 3 modes.
**Reference:** `experiment/reference.py` does not import the planner; it enumerates all 3^n assignments, checks every limit and ranks plans. Every metric (totals, violations, duplicates) comes from the reference's own check.

| Mode | Optimal (of 12) | Limit violations | Duplicate assignments |
|---|---|---|---|
| A · ID order | 7/12 | 0 | 0 |
| B · sequential (V2 first) | **5/12** | 0 | 0 |
| C · joint | **12/12** | 0 | 0 |

**Finding:** by the number of optimal runs, sequential planning (5/12) does worse than the naive ID order (7/12), although ID order loses more urgent sites in total (5 vs 3). In **S3** (no tie involved), vehicle 2 planned alone takes A+B+E. That uses up A and B, the pair that fills vehicle 1 exactly in the joint plan; vehicle 1 is left with C and D (50 kg, more than its 40 kg), takes D, and **site C (30 kg) is never collected**: 70 kg instead of 90 kg. In R3 vehicle 1 has already collected A, so vehicle 2 takes B+D+E instead and C is again left out — 70 vs 90 kg in all three runs. In **S1**, vehicle 2 takes **site A**, the only urgent site light enough for vehicle 1, so an urgent site is lost (2 urgent instead of 3) — this case depends on a tie in vehicle 2's own plan, which the report states openly.
**A definition we had to choose:** the guide does not say from which plan C the R3 trip is taken. An independent calculation by Claude in our claude.ai strategy chat (R2 plan) gave B 4/12; our reference gave 5/12 (R1 plan). We traced the difference to this definition and chose the original plan, as in the case's breakdown test. Both readings are reproducible (`--r3-plan R2`).

## 6. Testing and verification

- **113 automated tests** (`python -m pytest`): the four judges' runs, the baseline comparisons, validation of every rejected input, replanning, the fleet test shift and breakdown, tie-breaks, the API and the experiment numbers.
- **Test-first:** the judges' runs were written as failing tests before any planner code (commit `8497d47` red → `792772f` green).
- **Independent cross-checks:** the planners agree with separately written brute-force searches on 400 random single-vehicle and 300 random two-vehicle shifts.
- **Mutation checks:** deliberately broken fleet code (`<` instead of `<=`, vehicle 1 planned first in mode B, ranking without total trip time, joint search ignoring vehicle 2's time limit) makes the fleet and experiment tests fail.
- **UI checks:** every judges' run, the fleet test shift and the breakdown were also clicked through in the dashboard; the *Case checks* tab reruns all expected results against the API.

![Case checks (top of the list): each expected result of the case guide is sent to the planner API and compared live; 12 of 12 match, including the two-vehicle checks and the experiment summary further down.](img/brief-case-checks.png)

## 7. How we worked with AI

Tools: Claude (claude.ai) for analysis, strategy, design mockups and review; Claude Code for implementation, tests, documentation and checkpoint drafts (allowed by the organizers). The full log is on the dashboard (AI log, more than 25 entries; local copy in `memory/AI_LOG_LOCAL.md`); highlights:

| Stage | What AI produced | What we decided / checked |
|---|---|---|
| Case choice | Comparison of all five tracks | Checked the regulation ourselves (same criteria for all tracks) before choosing GreenTech |
| Rules → code | Instruction file, memory file, test-first plan | Hook bugs found and fixed (line endings, Astana time on Windows) |
| Explanations | "Blocking limit" = the plan's urgent sites + the waiting site (the guide's run 2 says "A+C") | We required the literal view ("adding C to the current plan A+D would exceed…") first, the urgent-only view second |
| Fleet ties | Alphabetical tie-break left vehicle 1 idle on ties | We changed the rule to prefer vehicle 1 |
| Experiment | Two independent calculations disagreed (B 4/12 vs 5/12) | Traced to the R3 definition; chose the original plan with a stated reason |
| UI | First dashboard was correct but too dense | Redesigned answer-first with a depot map; nothing removed, "Detailed view" keeps all data |
| Licences | Prompt said Lucide is MIT | AI checked and corrected it to ISC |

Rules we kept: every AI output was checked against the case guide or an independent calculation before it was accepted; no passwords, keys or personal correspondence in prompts or the repository.

## 8. Individual contributions

- **Captain (Dadaşzadə Həsən):** Chose the GreenTech track after checking the rules; planned the stages and wrote the Claude Code prompts for the planner, the two-vehicle part and the experiment; made the key decisions — how a waiting site is explained, the fleet tie-break, the R3 definition — and checked AI output against the case guide; submitted the checkpoints.
- **Kənan (Paşazadə Kənan):** Owned the dashboard: wrote the prompts for dashboard v1 and the React v2, reviewed the UX plan and every screen, and tested the judges' runs in the UI; reviewed the slides and the pitch script.
- **Mentor (Gadim Gadimov):** organisation and coordination only; no code or defence work.

## 9. Limitations

- The model is a star around the depot: no travel between sites, no road network; the depot map is schematic, the campus map's positions illustrative.
- Exact search is exponential: inputs are capped at 16 sites (one vehicle) and 12 sites (two vehicles); larger campuses would need an ILP solver or a heuristic with a bound.
- Exactly two vehicles in fleet mode; one unload per run; no time windows or material-specific vehicles.
- State in the browser (localStorage) is per device; there are no user accounts.

**Next steps:** routing once real coordinates exist, a solver for bigger campuses, sensor fill levels.

## 10. Sources

Case guide and regulation (IT FEST 2026 Co-Pilot, Student League, GreenTech) · Python 3, FastAPI, Uvicorn, pytest, httpx · React, Vite, TypeScript, Tailwind CSS, shadcn/ui, Sonner, NumberFlow · Radix UI primitives, clsx, tailwind-merge, class-variance-authority, tw-animate-css (MIT) · Inter typeface via Fontsource (SIL OFL 1.1) · Lucide icons (ISC; includes Feather icons, MIT) · Docs tooling (not needed to run): Playwright, Python-Markdown, pypdf, segno · OpenStreetMap tiles (© OpenStreetMap contributors, ODbL) · Google Gemini API (optional assistant) · Render (hosting) · AI tools: Claude (claude.ai), Claude Code. All data is the case's sample data or synthetic.
