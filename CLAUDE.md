# CLAUDE.md — Team FARAD · Co-Pilot Hackathon Final · IT FEST ASTANA 2026

## 0. FIRST THING EVERY SESSION / AFTER EVERY COMPACTION
1. Read `memory/STATE.md` (goal, strategy, decisions, progress, next steps). It is the source of truth for "where we are".
2. Re-read this file's HARD RULES (section 2) and check the clock against deadlines (section 3).
3. Then continue the current task from STATE.md "Next steps". Never restart work that STATE.md marks done.

## 1. Who / what
- Team **FARAD**, Student League, 2 members: **Captain** (owns repo, submits checkpoints) and **Kənan**.
- Track: **GreenTech** · Challenge: **Recycling Collection Planner**.
- Full official task + test cases: `docs/CASE_GUIDE_EN.md` (EN guide, verified identical to the RU guide). Extra rules from the regulation/memo: `docs/RULES_EXTRA.md`.
- Repo: https://github.com/FARADTechnologies/ITFEST-Copilot (public).
- High-level strategy is decided by the Captain (sometimes with a separate Claude chat); you do implementation, testing, docs, logging and site automation.

## 2. HARD RULES (disqualification / score risks)
1. **Checkpoints** (site: https://copilot.astanait.edu.kz, dashboard `/final`, Astana time UTC+5). Missing any = disqualification.
2. **Submission policy:** You MAY fill forms and click **"Save team draft"** autonomously. You MUST ask the Captain and get an explicit "yes" before clicking **"Submit checkpoint"**. After submit, verify the page shows "Чекпоинт сдан" + timestamp + sender name, then screenshot/report it.
3. **Freeze:** after **Dec 5 12:00** no code, docs, slides or agent work on the submitted version. Only a launch-problem fix with jury permission, without changing features.
4. **Pre-existing materials:** anything made before 10:30 Dec 4 must be declared at 01 (done). Libraries/data added during the hackathon go into the project brief "Sources". Never present pre-made code as hackathon work.
5. **AI log (25% of score) — see section 5.** One entry per prompt that sets direction, makes a decision, or checks/corrects AI output; skip trivial confirmations and slash commands (organizers, Dec 4).
6. Repo must stay accessible to judges. No passwords, tokens, keys, personal data in repo or logs. Educational data only. No paid services required.
7. **Allowed AI tools:** GitHub Copilot Free, ChatGPT, v0 (Vercel), Google Gemini, Claude (claude.ai), and **Claude Code** (allowed verbally by organizers).
8. Both members must attend the pitch (04). Each must be able to explain their own contribution.

## 3. Deadlines & what each checkpoint needs
| When (Astana) | Checkpoint | Site fields | Case-specific extra |
|---|---|---|---|
| Dec 4 13:00 | **01 Choose a case** | Track · Challenge · Pre-existing materials (or none) | fleet constraints (done) |
| Dec 4 19:00 | **02 Progress submission** | Project format=Git · Repository URL · Commit/tag (`cp2`) · Implemented features | link to interim **two-vehicle** calculation |
| Dec 5 12:00 | **03 Final submission** | Git · Repo URL · Commit/tag (`final`) · Run instructions · Demo data · Demo URL (optional) · Project brief ≤5 pages · PDF 5–7 slides · Backup video ≤3 min | initial shift, post-breakdown shift, own example, full comparative experiment |
| Dec 5 12:00–14:00 | **04 On-site pitch** | — | 5 min pitch + 3 min Q&A, both present |
- Uploads: wait for "Прикреплено" + filename, then open the file to verify.
- Technical problem → dashboard "Technical incident" → "Report to secretary" BEFORE the deadline (+ tell the Captain to message coordinator Kuralay).
- Re-submitting before a deadline is allowed; the latest fully submitted version counts.

## 4. Product spec (GreenTech) — summary; details & tables in docs/CASE_GUIDE_EN.md
**Stack:** Python 3 + FastAPI backend, HTML/JS frontend, runs on localhost (deploy optional). Data in `data/*.json`, separate from logic — judges will edit inputs and rerun. On invalid input: name the field to fix and keep the last valid result.

**Model:** one run from depot; each site has fixed round-trip time; times add; unload once at end; load collected in full or not at all; **urgent = fill ≥ 85%**.

Starting data:
| ID | Name | Material | Fill | Load | Round trip |
|---|---|---|---|---|---|
| A | Building 1 | Paper | 90% | 30 kg | 15 min |
| B | Cafeteria | Plastic | 95% | 20 kg | 20 min |
| C | Residence hall | Glass | 88% | 25 kg | 15 min |
| D | Building 2 | Paper | 60% | 10 kg | 10 min |

**Required features:** (1) Shift inputs + validation (duplicate ID, fill outside 0–100, non-positive load/round trip/limits). (2) Planning: max #urgent → max weight → min duration → alphabetically first ID list; each site once; exact exhaustive search. (3) Dispatcher view: selected, total weight & duration, remaining capacity & time, deferred sites; for each deferred urgent site name the blocking limit(s). (4) Recalculation on any change; empty plan + reason when infeasible; show starting conditions next to result.

**Prototype testing (replanning):** mark a site serviced; keep spent time/load; optimize remaining sites within remaining limits; if new limit < actual usage → show excess, block new trips.

**Judges' control runs → automated pytest, must stay green:**
1. 50 kg / 35 min → A+B: 2 urgent, 50 kg, 35 min; adding C exceeds both limits.
2. 50 kg / 30 min → A+D: 1 urgent, 40 kg, 25 min; A+C exceeds weight.
3. 9 min → no feasible trips; totals 0; previous plan cleared.
4. A+B at 50/35 → mark A complete → time 30 → after A: 20 kg & 15 min remain; D fits; run A+D = 40 kg, 25 min → weight 25 kg → 30 kg loaded exceeds capacity by 5 kg; no new sites.

**Simple comparison:** baseline = A,B,C,D order, take next site if both remaining limits allow. 45 kg/35 min: baseline A+D (1 urgent) vs ours B+C (2 urgent). Plus one shift where both are equal.

**Required challenge — two vehicles:** joint plan, each selected site fully by one vehicle; fleet objective max urgent → max weight → min total trip time (ties: any). Brute force 3^n (skip/V1/V2).
- V1 30 kg/20 min, V2 45 kg/35 min → V1: A; V2: B+C; 3 urgent, 75 kg; show each vehicle's load/time.
- Breakdown: V1 completed A (keep in history); V2 time → 25 → V2 remainder C+D (35 kg, 25 min); shift total 2 urgent, 65 kg.
- Joint vs sequential (V2 best first, then V1 from rest): design a shift where sequential loses; show inputs, both plans, difference.

**Comparative experiment (03):** modes A (ID order → first vehicle with capacity & time), B (V2 first then V1), C (joint). 4 shifts × 5–8 sites (weight-bound, time-bound, vehicle filled exactly, site neither vehicle can serve) × 3 runs (original; V2 time −5; after first completed trip of plan C with same −5) = 12. Separate reference script (enumerate skip/V1/V2). `experiment/results.csv`: scenario, mode, expected, actual, urgent, weight, time, optimal, violations, duplicates, runtime_ms; summary optimal/12, violations, duplicates; discuss one shift where B lost (name the site). README: rerun command.

**Pitch must show:** user & task → main scenario in submitted version → change one limit live, trace every number to its source row → run one case test → open one AI-log entry and explain verification → each member explains contribution.

**Scoring:** Working 30 · AI work 25 (prompting 10, verification & fixes 10, justification 5) · Solving case 15 · Implementation quality 15 · Defense & contribution 10 · Usability 5.

## 5. AI LOG PROTOCOL (do this after every prompt that moves the project)
- **Purpose (organizers' clarification, Dec 4, told to the team in person):** the AI log shows how the project progressed — planning, stages, key decisions and the reasons for them. Log every prompt that sets direction, makes a decision, or checks and corrects AI output (and follow-ups of that kind). **Skip** trivial confirmations ("yes", "continue", "ok") and slash commands; when such a confirmation triggers something with consequences (for example "yes, submit" for a checkpoint), mention it inside the entry of the prompt it answers or of the next logged prompt instead of giving it its own entry. When unsure whether a prompt qualifies, log it.
- Site section "AI log" fields: **Challenge · Contributor · AI tool · Prompt sent to the AI · AI output · Team decision · Verification, errors and fixes**. Then click **"Save entry"** and confirm the entry count increased.
- At the end of each response to a logged prompt: (a) write the entry to `memory/AI_LOG_LOCAL.md` (append, numbered, timestamped, Astana time); (b) if you have browser access to the logged-in dashboard, fill the AI log form and click "Save entry" (this is NOT a checkpoint submission, no confirmation needed); (c) if no browser access, print the 7 fields ready to paste.
- Make the progression readable: say in the prompt or output field which stage the step belongs to (plan, backend, two vehicles, dashboard, experiment, docs, pitch) and in "Team decision" why the team chose this direction over the alternative.
- Content rules: honest and specific. Challenge = "GreenTech — Recycling Collection Planner". Contributor = the person who wrote the prompt (Captain or Kənan; ask if unclear). AI tool = "Claude Code". Prompt = the user's actual prompt (shorten very long ones faithfully). AI output = concise summary of what you produced. Team decision = accepted / modified / rejected + why (ask the human if unknown; default "accepted after review"). Verification = concrete input → expected → actual (e.g. pytest names + results), errors found and fixes.
- If the human says **"don't log this"**: skip if the prompt is unrelated to hackathon work or is a trivial confirmation. If it sets direction, makes a decision or corrects AI output, remind them the log must show those steps and log it anyway unless they confirm it is unrelated.
- Never fabricate verification results. Prefer entries where AI output was checked/corrected — that earns the "verification & fixes" points.

## 6. MEMORY PROTOCOL (survive compaction, avoid drift)
- `memory/STATE.md` = living state. Update it (short, factual) **after every meaningful step**: finished feature, decision, checkpoint submitted, test status, blocker, next 3 steps. Keep under ~150 lines; replace stale lines instead of appending endlessly.
- `memory/AI_LOG_LOCAL.md` = local copy of all AI-log entries (also source for the project brief).
- Before a manual `/compact`, first update STATE.md. Hooks in `.claude/settings.json` re-inject STATE.md on startup/resume/compact.
- If STATE.md and the conversation disagree, trust STATE.md + git history, and ask the Captain.

## 7. Repo layout (target)
```
backend/   main.py (FastAPI), planner.py (1 vehicle), fleet.py (2 vehicles), models.py (validation)
frontend/  index.html (dispatcher dashboard)
data/      sites.json, limits.json, fleet.json
experiment/ run_experiment.py, reference.py, shifts/*.json, results.csv
tests/     test_planner.py, test_fleet.py, test_replan.py, test_validation.py
docs/      CASE_GUIDE_EN.md, RULES_EXTRA.md, PROJECT_BRIEF.md, slides (PDF), video link
memory/    STATE.md, AI_LOG_LOCAL.md
README.md  run instructions, demo data, rerun experiment
```

## 8. Working style
- Small, frequent commits with clear messages. Tag **`cp2`** before 18:45 Dec 4, **`final`** before 11:30 Dec 5.
- Tests first for the judges' control runs; keep them green; run `pytest` before every commit.
- Give full files, not fragments. Explain briefly what changed.
- Warn about deadlines at 12:30, 18:00, 18:45 (Dec 4) and 10:30, 11:30 (Dec 5).
- Ask before: any "Submit checkpoint", force-push, deleting files, rewriting history.
- Processes: never kill processes by name (no `taskkill /IM`, `Stop-Process -Name`, `pkill`, `killall`). Only stop processes you started yourself, by their PID (record the PID when you start them).
- Authorship: by default every commit and AI-log entry is the Captain's (global git identity, Contributor: Captain). When a prompt starts with "This prompt is from Kənan", every commit made for that prompt uses `git commit --author="Kənan Paşazadə <pashazada.kanan.nasimi.2024@asoiu.edu.az>"` (push with the current credentials) and its AI-log entry says Contributor: Kənan.
