# Pitch script — 5 minutes, two speakers

Team FARAD · GreenTech · Recycling Collection Planner. The live part runs in the dashboard's
**Presenter mode** (button *Present* or key `P`; → / Space / PageDown = next step, ← = back,
Esc = exit). Every step performs the real action through the dashboard and the planner API, so
the numbers below are what the screen will show; if a number differs, say what the screen says.

**Roles (Captain about 4 min, Kənan about 1 min):** Kənan opens the live demo on his dashboard (steps 1–3:
the answer, the numbers, the map) and says his contribution. The Captain does everything else: problem,
steps 4–11 (Why?, live limit change, replanning, two vehicles, breakdown, joint vs sequential, case checks),
experiment, AI-log entry, his contribution and the close. Kənan hands the clicker over after step 3. Slides: `docs/FARAD_slides.pdf` (6 slides).

## Before the pitch (2 minutes, at the laptop)

1. `python run.py` → the dashboard opens at http://127.0.0.1:8000. Check the green dot "Planner online". Backup if the laptop fails: the same `main` version runs online at https://farad-collection-planner.onrender.com (free Render service: open it a minute early, the first load after idle is slow).
2. Press **Reset to starting data** (clears what the browser remembered), then F11 for full screen.
3. Slides open in a second window (PDF, full screen). Clicker: test → and ← once.
4. A terminal with `python -m pytest -k control_run -v` typed but not run (only if the jury asks).
5. AI log open in a third tab: the site's dashboard → AI log → entries #14 and #15
   (or `memory/AI_LOG_LOCAL.md` in the repository).

## Script

| Time | Who | Screen | What to say |
|---|---|---|---|
| 0:00–0:10 | Captain | Slide 1 | "We are Team FARAD. Our case is GreenTech: the Recycling Collection Planner. One question: where should the truck go?" |
| 0:10–0:40 | Captain | Slide 2 | "Our user is the campus depot dispatcher. One truck, one run from the depot, a weight limit and a time limit. A container at 85 % or more is urgent. At 45 kg and 35 minutes, collecting in table order gives A and D: one urgent site. Our planner gives B and C: two urgent sites, from the same data." |
| 0:40–0:55 | Kənan | Dashboard, press `P` → **step 1** | "This is the submitted version, running on this laptop. Judges' run 1: 50 kg, 35 minutes. The answer comes first, as one sentence: send the truck to A, then B." |
| 0:55–1:10 | Kənan | **Step 2** – the three numbers | "Two of three urgent sites, 50 of 50 kg, 35 of 35 minutes. Each bar is split per site: A is 30 kg from row A, B is 20 kg from row B — 30 plus 20 is 50." |
| 1:10–1:20 | Kənan | **Step 3** – depot map | "The map is schematic: line length is the round trip, a red ring means urgent." |
| 1:20–1:35 | Captain | **Step 4** – *Why?* on C | "Why does C, an urgent site, wait? Adding C would need 75 kg and 50 minutes — both limits. The planner names the limit, exactly as the case guide expects." |
| 1:35–1:50 | Captain | **Step 5** – time limit 30 | "Now I change one limit live: time 30 minutes. The plan becomes A and D: one urgent, 40 kg, 25 minutes — A's 15 plus D's 10 minutes." |
| 1:50–2:05 | Captain | **Step 6** – A collected | "During the run the truck has collected A. Its 30 kg and 15 minutes stay in the run; the rest is re-planned within 20 kg and 15 minutes." |
| 2:05–2:20 | Captain | **Step 7** – weight limit 25 | "And if the weight limit drops to 25 kg, below what is already on board: 5 kg over, new trips are blocked. That is judges' run 4." |
| 2:20–2:35 | Captain | **Step 8** – two vehicles | "The required challenge: two vehicles planned together. V1 takes A, V2 takes B and C: three urgent sites, 75 kg. Every site goes to exactly one vehicle." |
| 2:35–2:50 | Captain | **Step 9** – breakdown | "The breakdown: V1 has collected A, V2's time drops to 25 minutes. A stays in V1's history, V2 is re-planned to C and D: two urgent sites, 65 kg." |
| 2:50–3:05 | Captain | **Step 10** – joint vs sequential | "Why plan them together? In our own example, planning V2 first and then V1 serves one urgent site fewer: G is never collected." |
| 3:05–3:35 | Captain | Slide 5 | "The comparative experiment: 4 shifts, 3 runs each, checked by a separate reference script that does not import our planner. Joint planning is optimal 12 of 12, ID order 7, V2-first 5, with zero limit violations and zero duplicates. In shift S3 V2 alone takes A, B and E, so C — 30 kg — is never collected: 70 instead of 90 kg." |
| 3:35–3:50 | Captain | **Step 11** – Case checks | "This tab sends every expected result of the case guide to the API again, right now: 12 of 12 match. Behind it are 113 automated tests, written before the planner code." |
| 3:50–4:20 | Captain | AI log entry #14 / #15 | "One AI-log entry: an independent calculation by Claude in our claude.ai strategy chat said 4 of 12 for mode B, our reference said 5. We did not adjust the number. We traced the difference to one undefined point — which plan C the R3 trip comes from — chose the original plan, as in the case's breakdown test, and both readings are reproducible with a flag." |
| 4:20–5:00 | Both | Slide 6 | Captain (about 20 s), Dadaşzadə Həsən: "Chose the GreenTech track after checking the rules; planned the stages and wrote the Claude Code prompts for the planner, the two-vehicle part and the experiment; made the key decisions — how a waiting site is explained, the fleet tie-break, the R3 definition — and checked AI output against the case guide; submitted the checkpoints." Kənan (about 15 s), Paşazadə Kənan: "Owned the dashboard: wrote the prompts for dashboard v1 and the React v2, reviewed the UX plan and every screen, and tested the judges' runs in the UI; reviewed the slides and the pitch script." Close (Captain): "Exact, explained, checked. Thank you." Esc leaves the dashboard ready for questions. |

**If time runs short:** skip step 3 (map) and shorten slide 5 to the 12 / 7 / 5 line. **If the
planner is offline** (red dot): `python run.py` in a terminal, reload, press `P` again — the tour
starts from step 1. **If a step looks wrong:** ← goes back one step and restores its inputs.

## Ten likely questions — short, honest answers

1. **Why exact search and not a heuristic?** The case ranks plans strictly (urgent sites, then weight, then time, then alphabetical IDs) and the judges check exact results. Trying every combination guarantees the optimum and the tie-break; a greedy rule already loses at 45 kg / 35 min (A+D instead of B+C).
2. **Does it scale?** One vehicle tries 2^n combinations, two vehicles 3^n assignments. We cap inputs at 16 and 12 sites; the worst cases take about 90 ms and 360 ms on our laptop. A bigger campus would need an integer-programming solver or branch-and-bound with bounds — not built, stated as a limitation.
3. **Why two dashboards?** The first (plain HTML/JS) came first and is correct but dense. The React version leads with the answer and keeps every number in *Detailed view*. The plain one stays at `/classic` as a fallback; both call the same API, and the React build is committed so you only need Python to run it.
4. **How do you break ties?** One vehicle: the case's rule, alphabetically first site list. Two vehicles: the case accepts any tied plan, so we chose a fixed rule — more sites on V1, then on V2, then V1's IDs, then V2's — after we saw the alphabetical rule leave V1 idle while V2 took a site either could serve.
5. **What is your R3 definition?** The R3 run records the first completed trip of the original mode C plan (first site, in ID order, of V1's run), then cuts V2's time by 5 minutes — because the vehicles leave the depot with the original plan, as in the case's breakdown test. Taking it from the R2 plan instead gives B 4/12 (the number from Claude in our claude.ai strategy chat); `--r3-plan R2` reproduces it.
6. **What did the AI get wrong?** Examples from our log: a report sentence claimed all modes agree in the breakdown when the data said otherwise — replaced by lines computed from the data; the S3 explanation gave the wrong reason for R3 — rewritten from the results; the UI library's installer imported from an unrelated npm package; a waiting reason ("too heavy on its own") was false after a collection; a licence was stated wrongly (Lucide is ISC). We also removed a text-to-speech proxy because that service is not on the allowed list.
7. **How did you verify the results?** Tests first from the case guide (red, then green); 113 tests; the planners agree with separate brute-force searches on 400 + 300 random shifts; deliberately broken fleet code makes the tests fail; the experiment is measured by an independent reference script; and the *Case checks* tab reruns every expected result live.
8. **What are the limitations?** A star model around the depot (no travel between sites, no road map — the map is schematic), exactly two vehicles, one unload per run, no time windows, the site caps above, and the dashboard's state is kept per browser.
9. **What would you do next?** Routing between sites when real coordinates exist, a solver for larger campuses, fill levels read from sensors instead of typed, and a driver view on the phone (the instruction can already be read aloud by the browser).
10. **Who did what?** Each member answers for himself, with the same text as on slide 6 and in the brief §8.
    - **Captain (Dadaşzadə Həsən):** Chose the GreenTech track after checking the rules; planned the stages and wrote the Claude Code prompts for the planner, the two-vehicle part and the experiment; made the key decisions — how a waiting site is explained, the fleet tie-break, the R3 definition — and checked AI output against the case guide; submitted the checkpoints.
    - **Kənan (Paşazadə Kənan):** Owned the dashboard: wrote the prompts for dashboard v1 and the React v2, reviewed the UX plan and every screen, and tested the judges' runs in the UI; reviewed the slides and the pitch script.
