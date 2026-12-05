# REQUIREMENTS — GreenTech · Recycling Collection Planner (team FARAD)

Checklist distilled from `docs/CASE_GUIDE_EN.md` (official guide, GreenTech pages + general rules).
Tick items as they are done. Section 6 lists our own documented assumptions for the guide's open points.

## 0. Problem and model
- User: campus collection coordinator (dispatcher). Goal: empty the highest-priority containers in ONE collection run.
- One run starts at the depot. Each site has a fixed round-trip time from the depot; times of selected sites are added.
- Unload once at the end of the run (no extra time; the guide's numbers confirm: A+B = 15+20 = 35 min).
- Each load is collected in full or not at all. Each container at most once.
- Urgent = fill level >= 85 %.
- Starting data (must stay available as the original example; own sample records may be added):

| Site | Material | Fill | Load | Round trip |
|---|---|---|---|---|
| A · Building 1 | Paper | 90 % | 30 kg | 15 min |
| B · Cafeteria | Plastic | 95 % | 20 kg | 20 min |
| C · Residence hall | Glass | 88 % | 25 kg | 15 min |
| D · Building 2 | Paper | 60 % | 10 kg | 10 min |

- Data stored separately from logic (judges edit inputs and rerun).

## 1. Required features (base)
- [x] Shift inputs: load or enter sites and vehicle limits; readings editable before calculation.
- [x] Validation: reject duplicate IDs, fill outside 0–100 %, non-positive load or round-trip time.
- [x] Planning order: max # urgent sites → max weight → min total duration → alphabetically first list of site IDs.
- [x] (logic/API) / [ ] (UI) Dispatcher view: selected sites, total weight and duration, remaining capacity and time, deferred sites.
- [x] (logic) / [ ] (UI) For EACH deferred urgent site: the limit that prevents adding it to the current plan.
- [x] (API: every call recalculates the whole plan from its inputs) / [ ] (UI) Recalculation of the ENTIRE plan whenever a reading or limit changes.
- [x] (logic) / [ ] (UI) Infeasible: empty plan + explanation why.
- [x] (API returns `input` next to every result) / [ ] (UI) Starting conditions displayed alongside the result.
- [x] (API: HTTP 422 with field paths) / [ ] (UI: keep the last valid result) Invalid input: identify the field to correct AND keep the last valid result on screen.
- [x] No external services / paid subscriptions required.

## 2. Prototype testing — replanning during a run
- [x] Mark a site as serviced.
- [x] On limit change: keep time already spent and load already collected; optimize only remaining sites within remaining limits.
- [x] New limit below actual usage: show the excess and block additional trips.
- Judges' control runs (automated in pytest, must stay green):
  - [x] 50 kg / 35 min → A+B: 2 urgent, 50 kg, 35 min. Adding C would exceed both limits.
  - [x] 50 kg / 30 min → A+D: 1 urgent, 40 kg, 25 min. A+C exceeds the weight limit.
  - [x] 9 min → no trips feasible; totals zero; previous plan cleared.
  - [x] A+B at 50/35 → mark A complete → time 30 → 20 kg & 15 min remain, D fits, run A+D = 40 kg / 25 min → weight 25 kg → 30 kg loaded exceeds capacity by 5 kg; no new sites.
- Simple comparison (planner vs baseline "A,B,C,D order, take next site if both remaining limits allow"):
  - [x] 45 kg / 35 min: baseline A+D (1 urgent) vs planner B+C (2 urgent).
  - [x] A shift where both methods perform equally well.
- [ ] Demo: change a limit live and trace EVERY number in the final plan to its source row.

## 3. Required challenge — two vehicles (fleet)
- [x] Two vehicles dispatched simultaneously, each with its own weight and time limits; both runs planned jointly.
- [x] One vehicle collects each selected site's entire load; no site assigned twice.
- [x] Fleet order: max urgent → max weight → min total trip time (any plan tied on all three is acceptable).
- [x] Test shift: V1 30 kg / 20 min, V2 45 kg / 35 min → V1: A; V2: B+C; 3 urgent, 75 kg. Show load and time per vehicle.
- [x] Breakdown after departure: record V1's completed trip to A; V2 time limit → 25 min; V1 already full; V2 optimal remainder C+D (35 kg, 25 min); shift total 2 urgent, 65 kg. Completed trip stays in history.
- [x] Joint vs sequential (V2 chooses its best run first, then V1 gets the remaining sites): design a shift where sequential serves fewer urgent sites or collects less weight; include inputs, both plans, calculated difference. → data/fleet.json `own-urgent` (−1 urgent, −15 kg, misses G) and `own-weight` (−10 kg, misses A); `python -m backend.fleet data/fleet.json`.
- Checkpoint extras: [x] 01 fleet constraints · [ ] 02 link to interim two-vehicle calculation · [ ] 03 initial shift, post-breakdown shift, own example.
- [ ] Pitch: judges change one limit; both runs must remain feasible.

## 4. Comparative experiment (counts toward the project score)
- One report for the whole challenge (include the comparisons from sections 2–3). Modes A and B may be a script without UI.
- Modes:
  - A: sites in ID order; assign each to the first vehicle (checked in numerical order) with enough capacity and time.
  - B: optimize V2's run first, then V1's run over the remaining sites.
  - C: optimize both runs jointly (challenge rules).
  - [x] All three modes implemented in backend/fleet.py (`id_order`, `sequential`, `joint`), same state for all modes (completed trips + remaining limits).
- Dataset: [ ] 4 shifts of 5–8 sites each. Must cover: weight constraint, time constraint, a vehicle filled exactly to capacity, a site neither vehicle can serve.
- Runs per shift (same state for all modes): [ ] original limits · [ ] V2 time −5 min · [ ] after recording the first completed trip from plan C with that same −5 reduction (choose shifts where this trip can be recorded). Total 12 runs.
- Reference: [ ] separate script enumerating 3 options per unserved site (skip / V1 / V2); compare by urgent, weight, time in that order.
- Per mode report: [ ] optimal outcomes out of 12 · [ ] number of limit violations or duplicate assignments.
- [ ] Discuss one shift where separate planning (B) performed worse and name the site that made the difference.
- At 03: [ ] inputs, separate reference results, outputs of all 3 modes, rerun instructions in the repo · [ ] one result row per scenario × mode: expected and actual outcome, metrics, runtime.
- [ ] Pitch: open one row and repeat the calculation after the judges change an input.

## 5. General rules (all tracks)
- Checkpoints (Astana time; missing one = disqualification; captain clicks "Submit checkpoint" and checks the confirmation):
  - [x] 01 Dec 4 13:00 — submitted 12:53.
  - [ ] 02 Dec 4 19:00 — Git, repo URL (judges can open it), interim commit SHA or tag, list of working features.
  - [ ] 03 Dec 5 12:00 — repo + final SHA/tag; setup instructions, demo data, demo link if available, how judges reproduce the main scenario; project description ≤ 5 pages (problem, users, features, architecture/logic, individual contributions, tests, limitations, sources); 5–7-slide PDF; backup video ≤ 3 min of the submitted version; AI log reviewed. Uploads: wait for "Прикреплено" + filename, then open the file.
  - [ ] 04 Dec 5 12:00–14:00 — in person, all members.
- Version freeze after Dec 5 12:00 (no product, docs, slides or agent work).
- AI log: every prompt (incl. follow-ups) = one entry; ≥ 5 per team; 7 fields (task, member, tool, prompt, output, team decision, verification with input / expected / actual). No passwords, keys, private correspondence.
- Pitch (5 min + 3 min Q&A): user and task → main scenario in the submitted version → change one condition and run a challenge test → open one AI-log entry and explain how the AI answer was checked → each member explains their contribution. Explain the new result using data on screen or the **operation log**.
- Include inputs and comparison results in the project description.
- Scoring: solution addresses the problem 15 · functionality 30 · AI use 25 (tasks 10, checking/correcting 10, justifying 5) · implementation quality 15 · usability 5 · presentation & contributions 10.

## 6. Our documented assumptions (put in the project description)
1. Unloading adds no time (consistent with all expected results).
2. Vehicle limits are validated as numbers; a 9-minute limit is valid input; zero and negative limits are rejected (as for loads and round trips).
3. Fleet ties: the guide accepts any tied plan; we break ties deterministically so runs are reproducible. On a full tie (same urgent count, weight and total trip time) we prefer the plan that gives more sites to vehicle 1 (the lower-numbered vehicle), then the alphabetically first ID lists (vehicle 1's list, then vehicle 2's). Example: one site that fits either vehicle goes to V1; if V1 can take only one of P and Q, V1 gets P and V2 gets Q.
4. "First completed trip from plan C" (experiment run 3) = the first site, in ID order, of vehicle 1's run in the **original (R1) plan C**, or of vehicle 2's run if vehicle 1's is empty. That trip is recorded first, then vehicle 2's time limit drops by 5 min and every mode replans the remaining sites. Reason (Captain's decision, Dec 4): the vehicles leave the depot with the original plan, as in the case's breakdown test (V1 has collected A from the original plan, then V2's limit drops) and as the guide's EdTech experiment says ("the original mode C plan"). Reading the guide's "plan C with that same reduction" as the R2 plan C (already computed with V2's shorter time) changes one run, S2-R3 (trip V1:D instead of V1:C), and gives sequential 4/12 instead of 5/12 — the count calculated independently by Claude in our claude.ai strategy chat. Both readings are shown in `experiment/REPORT.md`; `python -m experiment.run_experiment --r3-plan R2` reruns with the other one.
5. Deferred urgent site explanation shows, in this order: (a) literal — limits exceeded if the site is added to the current plan; (b) urgent-only — limits exceeded by the plan's urgent sites + this site (matches the guide's "A+C exceeds the weight limit"); (c) the best plan containing the site and the criterion it loses on.
6. The UI keeps an operation log (input changes, serviced marks, recalculations with before/after numbers) for the pitch.
7. Exact search size: one vehicle up to 16 sites (2^n subsets), two vehicles up to 12 sites (3^n assignments); larger inputs are rejected with a message. Worst cases measured: 91 ms and ~360 ms.
8. Quantities are exact decimals (no binary float rounding), so a plan that fills a vehicle exactly is recognised as feasible.
