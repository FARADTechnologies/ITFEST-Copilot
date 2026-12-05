# AI-log entries saved on the competition site on Dec 5

Entries #1–#15 were saved on Dec 4. Entries #16–#25 below were saved on Dec 5 between 09:17 and 09:21 Astana time, in number order; after a reload the site showed "Total entries: 25" with each of #16–#25 once. On the site the prompt field starts with "#N · date ·" (", logged late" for #19–#25, which come from the claude.ai strategy chat), and the contributor is the member's name on the site ("Kənan Paşazadə" for #16, the Captain's name for the others). The site has no edit or delete for saved entries.

#26 (the Dec 5 morning fixes) is at the end of this file and in `memory/AI_LOG_LOCAL.md`; it is not on the site yet.

---

## #16 · Dec 4 ~18:14–18:50 · Kənan · dashboard v2

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Kənan Paşazadə
```

**AI tool**
```text
Claude Code
```

**Prompt sent to the AI**
```text
"This prompt is from Kənan." Stage: dashboard v2. Build a React UI using the mockup from our claude.ai strategy chat (Claude) as a reference for information hierarchy (answer first, depot map, details on demand), not as a pixel spec. Act as a senior product designer: first a short UX plan (who the user is, the 3 questions in order, what each screen shows first / on demand), then build something better than the mockup. Principles: a first-time viewer gets the answer in 3 seconds, nothing from the current UI is lost, one hero per page (the depot map), calm and professional. Safety: new folder frontend-react/, keep the plain UI working; check Node first. Stack: Vite + React + TS + Tailwind + shadcn/ui (copied in) + sonner + NumberFlow + lucide-react + bundled Inter; own theme (8 px radius, neutral greys, one emerald accent, red only urgent/errors, amber warnings, no gradients/emoji, tabular numbers). Build to frontend/dist (committed); FastAPI serves it at / and the plain UI at /classic; python run.py stays the one command; use the existing API, no planning changes. Must-haves: simple/detailed toggle (persisted); One vehicle (presets J1–J4/45-35/equal with the guide check, editable inputs, headline answer or "No trip fits" + reason, animated urgent/load/time, waiting sites with Why?, SVG depot map with spoke length = round trip, rings, node size = load, red ring = urgent, states, stop order, hover sync, smooth redraw, caption; run progress with Mark collected/Undo/blocked banner; details and log on demand; invalid input keeps the last result); Two vehicles (headline per vehicle, totals, one map with V1 emerald and V2 blue #2563EB in another line style, progress per vehicle, unserved reasons, compare with sequential highlighting the deciding site); Compare; Case checks (every expected result incl. experiment C 12/12, A 7/12, B 5/12, expected vs actual from the API, ✓/✗, Load, count badge); backend fix: a new row reusing a collected site's ID is a field error (+ test); toasts; prefers-reduced-motion. Subagents allowed (one owner per file), commit after each part (author Kənan), verify J1–J4, fleet shift and breakdown in both views, screenshot every tab in both views, two polish passes, test that / serves the build and /classic the plain UI; hard stop 21:30.
```

**AI output**
```text
UX plan (frontend-react/UX_PLAN.md). User: the campus depot dispatcher at shift start and whenever something changes; second audience the jury. Questions in order: (1) Where does the truck go? (a sentence: "Send the truck to A, then B."); (2) Does it fit and what is left behind? (urgent collected, load vs capacity, time vs limit, one line per waiting site); (3) Why, and what if? (the planner's explanation lines on demand, formulas, route table, inputs). First vs on demand per screen: One vehicle = headline + 3 numbers + waiting lines + map / Why?, run progress, calculation details, log; Two vehicles = one headline per vehicle + totals + not served + one map / progress per vehicle, sequential comparison, per-vehicle bars; Compare = verdict + 3 deltas / baseline trace; Case checks = "12 of 12 match" / expected vs actual + Load. Built: frontend-react/ (theme, API client, scenarios with the guide's expectations ported from v1, store with persisted inputs, log and detailed-view choice, depot map with tweened redraw, all four tabs, toasts with Undo), served at / from the committed frontend/dist (bundle under /static so it does not clash with v1's /assets), v1 at /classic and as fallback. The Compare and Case checks tabs were delegated to a subagent (own files only); the checks call the API with the guide's data and recompute the experiment's 12 runs live. Backend: a site row that reuses the ID of a collected site → 422 on sites[i].id for replanning and the fleet. README: v2, rebuild command, Sources with licenses. Commits by Kənan: 9fb40fa (backend fix), b45ce11 (React source), d3e502f (serving + build + tests + README), 6618f08 (polish 1), 0889d80 (polish 2).
```

**Team decision**
```text
Accepted after review, with deviations stated: waiting reasons are worded from the planner's structured fields ("not enough room left", "does not fit even on its own (20 > 0 kg)") instead of the mockup's "the truck is full", which is false when room is left but not enough; the variable build of Inter (@fontsource-variable/inter, same typeface, one file for all weights) instead of @fontsource/inter; the shadcn CLI wrote imports from an unrelated npm package "cn" and added next-themes, both removed and the imports pointed to src/lib/utils; unused shadcn components removed. The build is committed in frontend/dist and served by FastAPI because the judges run the app with Python only, with v1 kept at /classic as a fallback; the answer comes first because in v1 a first-time viewer had to read a table to find it.
```

**Verification, errors and fixes**
```text
`python -m pytest` → 113 passed (new: / serves the React build and every bundle file answers 200, / falls back to the plain UI without a build, /classic serves v1; collected-ID clash → 422 on sites[3].id for /api/replan and /api/fleet/plan, by-ID serviced still 200). Browser, built app on the Python server, scripted through both views: J1 A+B, J2 A+D, J3 "No trip fits.", J4 step by step (B next → D next → "No new trips: the truck is over its weight limit." with excess 5 kg), fleet test shift (V1 A; V2 B+C), breakdown by the step button and by the preset (V2 C+D, 2 urgent, 65 kg) — every one "Matches the case guide". Case checks: 12 of 12, experiment C 12/12, A 7/12, B 5/12; its Load button opens the breakdown in Two vehicles. Fill 120 → red cell, "Showing last valid result (18:35) — fix: Site C (row 2) fill %"; a new row "A" after A was collected → red ID field with the API message; time 35 → 30 → toast "Plan updated: A+B → A+D" and a log row; Why? shows the three labelled lines; 375 px: no horizontal scroll, answer before inputs. Errors found and fixed: (1) a 5-minute site was drawn on top of the depot; (2) at 1150 px the map fell below the answer; (3) in detailed view the inputs table overflowed (Material column), the rail now widens; (4) choosing the preset that is already selected did nothing, so an edited J1 could not be restored; a Reload button now appears when inputs differ from the preset; (5) "too heavy for this truck on its own" was wrong after a collection (the limit is what is left), now the numbers are shown; (6) the detailed map's time-limit ring had an unexplained label over a site, now short with a legend entry.
```

---

## #17 · Dec 4 ~23:20 – Dec 5 00:32 · Captain · dashboard, scope decision

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude Code
```

**Prompt sent to the AI**
```text
Stage: dashboard, scope decision. First prompt (Dec 4, ~23:20): "eleven labs icin proxy muhiti kur ve railway ile baglasdir": set up a proxy for ElevenLabs text-to-speech that hides the API key, and host it on Railway. Follow-up (Dec 5, 00:20, after the Captain said that request had been sent to this project by mistake): "Yes, revert aa65266 with git revert (keep history): ElevenLabs is not on the organizers' list of allowed AI tools and we do not need the Railway deploy. Then keep a "Read aloud" button that uses ONLY the browser's built-in speech synthesis (no server endpoint, no external service, works offline); hide it if the browser has no voice. Rebuild frontend/dist, run all tests, check judges' run 1 in the browser pane, commit and push."
```

**AI output**
```text
First prompt: POST /api/speech, which ran the planner on the shift it received and sent only the planner's own sentence to ElevenLabs (key in a server environment variable, clips cached, rate limited per client, browser voice as fallback), 7 tests, Dockerfile and railway.json. Commit aa65266, pushed. Nothing was deployed and no Railway project was created.
Follow-up: `git revert` of aa65266 as its own commit c734bdd (backend/speech.py, the endpoint, its tests, Dockerfile, railway.json, the README section and the bundle removed; history kept).
Then commit c9fa4f4: `frontend-react/src/lib/speech.ts` builds the sentence from the plan already on screen (one vehicle, replanning, blocked run, two vehicles), and `SpeakButton.tsx` speaks it with `window.speechSynthesis`. Only installed voices are used (localService), English first. The button is hidden when there is no such voice, stops reading when the plan changes, and is disabled while inputs are invalid. README paragraph added, frontend/dist rebuilt. Both commits pushed.
```

**Team decision**
```text
Rejected the ElevenLabs proxy and the Railway deploy. ElevenLabs is not on the organizers' list of allowed AI tools, the rules say no paid service may be required, and the judges run the app on localhost, so a hosted deploy adds nothing. Reverted with `git revert` rather than a history rewrite, so the repository shows the decision. Kept spoken instructions in a form that needs no key, no server code and no network: the browser's own voice.
```

**Verification, errors and fixes**
```text
`python -m pytest`: 113 passed after the revert (the 7 speech tests left with the proxy) and again after the voice change. `npm run build` (tsc -b + vite) passed.
Restarted server: GET /api/speech → 404, and the page loads the new bundle.
Browser pane, judges' run 1 (J1, 50 kg / 35 min): A+B, 2 of 3 urgent, 50/50 kg, 35/35 min, "Matches the case guide".
J1 Why? on C: weight 75 > 50 kg (+25) and time 50 > 35 min (+15), so both limits are exceeded.
Read aloud on J1 spoke "Send the truck to A, then B. 2 urgent sites, 50 kilograms, 35 minutes." with "Microsoft David - English (United States)" (an installed voice). The button showed Stop while speaking and Read aloud after the end event (~8 s).
J4, applying its three steps: "A is collected. Next, send the truck to B. ..." → "... Next, send the truck to D. Run total: 1 urgent site, 40 kilograms, 25 minutes." → "A is collected. New trips are blocked: the truck is over its weight limit by 5 kilograms." Still "Matches the case guide".
Two vehicles test shift: "V1 goes to A. V2 goes to B, then C. In total 3 urgent sites and 75 kilograms."
With getVoices() returning no voices, the button disappeared; it came back when voices returned.
Error found and fixed: the first check after the revert ran against the server started before it, which still had /api/speech. It was restarted before the endpoint and the bundle were checked.
```

---

## #18 · Dec 5 ~00:40–~01:15 · Captain · final materials (overnight)

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude Code
```

**Prompt sent to the AI**
```text
Stage: final materials (overnight, autonomous). Work in order, commit and push after each part, never submit a checkpoint, AI log local only: (1) check every number and claim in the project brief draft from our claude.ai strategy chat (Claude) against the repository, fix mismatches, real dashboard screenshots, contributions as TODO, ≤ 5 A4 pages, PDF; (2) 6 slides 16:9 in the dashboard's look, PDF; (3) Presenter mode in the React dashboard (Present button / key P; →/Space/PageDown next, ← back, Esc exit; 11 steps that perform the real actions through the UI state and API, spotlight + caption 'step n / N'); (4) Compare KPI cards labelled as planner − baseline differences and a readable operation-log table; (5) a 5-minute two-speaker pitch script with 10 judge questions; (6) a Turkish team walkthrough; (7) this AI log work: add this prompt, append the strategy-chat entries A–G, complete the 'Team decision' reasons, label setup entries, list entries still to save on the site; (8) rerun all tests and the judges' runs in the browser, push, no final tag, morning checklist in STATE.md.
```

**AI output**
```text
(1) Brief: every claim of the strategy chat's draft (Claude, claude.ai) was checked against code, tests, experiment outputs and git history by a separate review agent with evidence; 9 mismatches corrected (S3 story only true for R1/R2 as worded, 'sequential worse than ID order' only by optimal runs, the mutation checks actually run, the full fleet tie-break incl. 'more sites on V2', how the dashboard names an invalid field, 'Why?' has three parts only for urgent sites, 'no extra unloading time' is our assumption, missing sources, results-table header). Placeholders replaced by real screenshots taken by driving the dashboard in headless Chrome (only toasts hidden); contributions left as TODO; docs/tools/build_docs.py rebuilds screenshots and PDF; docs/PROJECT_BRIEF.pdf = 5 A4 pages, 11 pt body. Commit 27c3731. (2) Slides: docs/slides/index.html, 6 slides 1920x1080 in the dashboard's look (white, greys, one emerald accent, Inter, text >= 24 px), real screenshots with callouts, repository QR code; docs/FARAD_slides.pdf (6 pages). Commit 871f20d. (3) Presenter mode: 'Present' button and key P; 11 steps that call the normal store actions (and so the API), an SVG spotlight on the step's regions, a caption with 'Step n / 11' computed from the live result; right arrow/Space/PageDown next, left arrow/PageUp back (restores the previous step's inputs), Esc exit; toasts off during the tour. Commit a61f2c0. (4) Compare cards now show the planner's value, the baseline's value and the API's difference ('+1 urgent vs baseline' / 'same as baseline'); the operation log has three columns (when, change, result before -> after). Commit 0410ded. (5) docs/PITCH_SCRIPT.md: 5-minute script for both speakers following the presenter steps, setup checklist, fallbacks, 10 judge questions. Commit e51dd5f. (6) docs/TEAM_WALKTHROUGH_TR.md in Turkish for the team. Commit e805606 (on Dec 5 moved out of the public repository, as it is team-only). (7) AI log: this entry; strategy-chat entries A-G appended as #19-#25; Team decision reasons added where STATE.md, REPORT.md, REQUIREMENTS.md or commit messages state them (#1, #2, #4-#11, #13-#16, #19, #20, #22, #23, #25); #4-#7 labelled setup; docs/AI_LOG_TO_SAVE.md lists #16-#25 ready to paste. (8) Final: screenshots retaken on the final UI and both PDFs re-exported (brief 5 pages, slides 6), brief rows added for Read aloud and Presenter mode, STATE.md morning checklist and overnight report.
```

**Team decision**
```text
Accepted as instructed for an unattended overnight run: each part committed and pushed separately, no checkpoint submitted, no final tag, AI log kept local because the site's log is closed until 09:00. Contributions stay TODO because each member must write his own. Entries A-G are numbered #19-#25 after this entry, as the Captain specified, so the numbers do not follow the clock.
```

**Verification, errors and fixes**
```text
Brief: the review agent's evidence: pytest 113 passed; worst cases measured 87-91 ms (16 sites, one vehicle) and 363-418 ms (12 sites, two vehicles); experiment rerun A 7/12, B 5/12, C 12/12 and with --r3-plan R2 B 4/12; results.csv S3 rows show V2 A+B+E in R1/R2 and B+D+E in R3. Page count read from the PDF: 5. Presenter mode in the browser pane at 1440x900: captions read 'A+B ... 2 of 3 urgent, 50 of 50 kg, 35 of 35 min', 'Adding C to A+B would exceed weight 75 > 50 kg and time 50 > 35 min', 'New plan A+D: 1 urgent, 40 kg, 25 min', 're-planned within 20 kg and 15 min', 'Weight 30 > 25 kg (+5 kg)', 'V1 A, V2 B+C: 3 urgent sites, 75 kg', 'V1 A, V2 C+D; shift total 2 urgent, 65 kg', '1 urgent site fewer and 15 kg less; it never collects G', '12 of 12'. Back from step 7 restored the limits to 50/30; Esc removed the overlay; P typed in a field did not start the tour. Compare at 45/35: '+1 urgent, +5 kg, +10 min vs baseline'; at the equal shift 'same as baseline' on all three cards. Log table 946 px wide with no horizontal scroll. Errors found and fixed: the first PDF had 6 pages (screenshots cropped to the relevant regions, spacing tightened); a nowrap rule for one table shrank the whole PDF (limited to short cells); a regex replacement lost its backslashes to shell escaping and wrote control characters into build_docs.py (rewritten); slide 1's repository URL broke mid-word and a callout covered the map's own label (moved); the presenter spotlight slid under the header when the header wrapped on a narrow window (header height now measured); one caption started in lower case. Final checks (part 8): python -m pytest 113 passed; frontend/dist rebuilt (unchanged hash); in the browser pane J1 A+B, J2 A+D, J3 'No trip fits' (every site alone exceeds 9 min), J4 step by step B -> D -> 'No new trips: the truck is over its weight limit' with excess 5 kg, two-vehicle test shift V1 A / V2 B+C, breakdown V2 C+D — each shows 'Matches the case guide'; brief PDF 5 pages, slides PDF 6 pages after re-export.
```

---

## #19 · Dec 4 ~14:20 · Captain · recovering the plan after setup

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: recovering the plan after setup. Review today's whole conversation and the repository, tell us exactly where we are, what is missing and what to send to Claude Code next, step by step.
```

**AI output**
```text
Status from the repo (3 commits, no code yet, CP01 submitted 12:53), the risks (AI log at 0 entries on the site; stale template advice in an earlier prompt), and a re-ordered plan: tests + single-vehicle planner merged into one prompt, the two-vehicle part BEFORE the UI because CP02 requires the two-vehicle link.
```

**Team decision**
```text
Accepted the re-ordering, because checkpoint 02 requires a link to the interim two-vehicle calculation. Rejected the claim that the repo was private — we had already made it public.
```

**Verification, errors and fixes**
```text
The AI first said the repo "may be private"; we checked GitHub and it was public — it then confirmed through the git proxy and corrected itself. The plan was checked against the guide's CP02 requirement ("link the interim two-vehicle calculation").
```

---

## #20 · Dec 4 ~15:01 · Captain · requirements checklist

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: requirements checklist. Write out every GreenTech requirement and our open assumptions so we do not forget anything; decide whether to brainstorm first or let Claude Code keep coding.
```

**AI output**
```text
docs/REQUIREMENTS.md (checklist by layer: base, prototype testing, two-vehicle challenge, experiment, general rules) with six documented assumptions (unloading time 0, limit validation, fleet tie-break, R3 trip definition, two-view deferred explanation, operation log). Recommendation: keep Claude Code coding the well-defined fleet part while we design the UI and experiment in parallel.
```

**Team decision**
```text
Accepted, so no requirement is forgotten and our answers to the guide's open points are written down for the project description; the file was committed and Claude Code ticks it.
```

**Verification, errors and fixes**
```text
The re-uploaded English guide was compared word by word with docs/CASE_GUIDE_EN.md (identical content, only table line breaks differ); every expected number in the checklist was checked against the guide.
```

---

## #21 · Dec 4 ~16:30 · Captain · designing the comparative experiment

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: designing the comparative experiment. Design the four experiment shifts (5–8 sites each) so they cover a weight constraint, a time constraint, a vehicle filled exactly to capacity and a site no vehicle can serve, and include a shift where sequential planning loses.
```

**AI output**
```text
Shifts S1 weight-bound, S2 time-bound, S3 exact fill, S4 unservable (B 55 kg, G 45 min), verified with a brute-force script Claude wrote in the same chat; expected results C 12/12, A 7/12, B 4/12, with per-shift R1 plans.
```

**Team decision**
```text
Modified. We gave the shifts and expected numbers to Claude Code as an independent cross-check and asked it to report disagreements instead of adjusting silently. Its reference gave B 5/12; the difference came from the R3 definition (the strategy chat took the trip from the R2 plan C, Claude Code from the original R1 plan C). We chose R1 because the vehicles leave the depot with the original plan, as in the guide's breakdown test and the EdTech experiment's "original mode C plan".
```

**Verification, errors and fixes**
```text
All R1 plans of S1–S4 matched between the two independent calculations; rerunning with `--r3-plan R2` reproduces the strategy chat's 4/12 exactly (S2-R3 trip V1:D instead of V1:C).
```

---

## #22 · Dec 4 ~17:20 · Captain · UI review and redesign

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: UI review and redesign. The first dashboard works but feels too complex; review it and propose a clearer UI, possibly with a map.
```

**AI output**
```text
Review (correct and clean, but every explanation was open at once and the answer was hidden among cards); proposal "answer first": a headline sentence, three numbers, one line per waiting site with "Why?", details on demand, a "Case checks" view; a schematic depot map (spoke length = round-trip time, circle size = load, red ring = urgent) instead of an invented geographic map, because the case model has no coordinates. Delivered as a design mockup.
```

**Team decision**
```text
Accepted the hierarchy and the schematic map; rejected a fake campus map as misleading. Kept v1 reachable so nothing is lost. Reasons: in v1 a first-time viewer had to read a table to find the answer, and the case model has no coordinates for a real map.
```

**Verification, errors and fixes**
```text
Checked that the map uses only data in the model (round-trip minutes, load, fill) and that every v1 feature has a place in the new layout (Detailed view restores full density).
```

---

## #23 · Dec 4 ~17:55 · Captain · UI technology decision

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: UI technology decision. Should we use component libraries (shadcn/ui, Sonner, NumberFlow…) as in a video we watched, or stay with plain HTML/JS?
```

**AI output**
```text
First advised against React (build step, judges' setup). After our objection that we demo on our own laptop, it revised: React is fine if the build is committed (judges need only Python), built in a separate folder with the plain UI kept at /classic as a fallback and a hard stop at 21:30.
```

**Team decision**
```text
Modified — we pushed back on the first answer because we demo on our own laptop; accepted the revised plan, since a committed build keeps the judges' setup Python-only. Kənan sent the React prompt (entry #16).
```

**Verification, errors and fixes**
```text
Built UI served at /, plain UI at /classic; 113 tests green; judges' runs J1–J4, fleet test shift and breakdown clicked through in both views (entry #16).
```

---

## #24 · Dec 4 ~17:50 · Captain · project brief draft

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: project brief draft. While the UI is being built, draft the ≤5-page project description from the repository (experiment report, README, AI log).
```

**AI output**
```text
docs/PROJECT_BRIEF.md draft (problem, users, features, architecture, results table, experiment, testing, AI workflow, contributions, limitations, sources), ~1,900 words, with placeholders for screenshots, final SHA and contributions.
```

**Team decision**
```text
Accepted as a draft; contributions written by each member themselves; screenshots and final numbers added by Claude Code.
```

**Verification, errors and fixes**
```text
Every number in the brief (judges' runs, experiment 12/7/5, 113 tests, caps 16/12 sites) checked against the repository files.
```

---

## #25 · Dec 5 ~00:20 · Captain · last features before the freeze

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude (claude.ai)
```

**Prompt sent to the AI**
```text
Stage: last features before the freeze. Should we add a voice-command AI feature like in our earlier hackathons, and how can we present a dense dashboard step by step (e.g. a phone remote that highlights each part)?
```

**AI output**
```text
Advised against voice commands (no scoring criterion rewards in-app AI, browser speech recognition needs the internet in the hall, high demo risk). Proposed a keyboard/clicker-driven "Presenter mode": each step performs the real action through the normal UI and API, spotlights the relevant panel and shows a caption; the same tour records the backup video. Phone remote rejected (Wi-Fi dependency).
```

**Team decision**
```text
Accepted, for the reasons given: no scoring criterion rewards in-app AI, browser speech recognition needs the internet in the hall, a phone remote depends on Wi-Fi, and the same presenter tour can record the backup video. We also removed an ElevenLabs text-to-speech proxy and Railway deploy that had been added (commit aa65266) because ElevenLabs is not on the organizers' list of allowed AI tools and the deploy was not needed; kept "Read aloud" with the browser's built-in voice only.
```

**Verification, errors and fixes**
```text
Checked commit aa65266 for secrets before reverting (only an empty ELEVENLABS_API_KEY= in .env.example, no key committed); after the revert the judges' runs and all tests were rerun (see the Claude Code entry for the revert, #17).
```

---

## #26 · Dec 5 ~08:12–09:25 · Captain · final materials, morning fixes (not yet saved)

**Challenge**
```text
GreenTech — Recycling Collection Planner
```

**Contributor**
```text
Captain
```

**AI tool**
```text
Claude Code
```

**Prompt sent to the AI**
```text
Stage: final materials, morning fixes before CP03. In order, commit and push after each, no checkpoint, no tag: (1) wherever the repository presented our claude.ai strategy chat as a person (a human-adviser title), say instead that it was an AI tool, Claude (claude.ai), our strategy chat, keeping every fact; regenerate experiment/REPORT.md; rename the test; (2) put both members' exact contribution texts into brief §8, slide 6 and the pitch closing; (3) move docs/TEAM_WALKTHROUGH_TR.md to ..\FARAD_private\ and delete the untracked docs/AI_LOG_CHAT_ENTRIES.md, remove links; (4) rebuild both PDFs (brief ≤ 5 pages), run all tests, rebuild frontend/dist only if a frontend file changed; (5) at or after 09:00, save AI-log #16–#25 on the site without duplicates, #22 as the Captain's, check whether entries can be edited or deleted, confirm 15 → 25 after a reload.
```

**AI output**
```text
(1) c80c9ec: README, experiment/run_experiment.py → REPORT.md (regenerated; only that sentence and runtimes changed, results.csv identical except runtime_ms), brief, slide 6, pitch script, REQUIREMENTS §6.4, AI_LOG_TO_SAVE, AI_LOG_LOCAL, STATE, tests/test_experiment.py (test renamed to test_r3_from_the_r2_plan_c_gives_the_strategy_chat_count_for_b). (2) 8264096: texts unchanged in all three places; slide 6's "Who did what" column widened (1.85fr) so the full text fits; pitch closing moved to 4:20–5:00 (the two texts take ~35 s spoken), the opening slide gave up 10 s; question 10 answered with the same texts. (3) 935926a: walkthrough copied to ..\FARAD_private\ (byte-identical), removed from the repository; chat-notes file deleted; STATE and AI-log #18 say where the walkthrough went. (4) 09a8f62: brief 5 A4 pages, slides 6 pages; no frontend change, so no rebuild. (5) Site: #16–#25 saved 09:17–09:21 in number order; prompt field starts "#N · date ·" as in #13–#15 (", logged late" for #19–#25); contributor "Kənan Paşazadə" for #16, the Captain's site name for the rest (#22 included).
```

**Team decision**
```text
Accepted as instructed. The human-adviser title was misleading: the source of the B 4/12 calculation, the mockup and the brief draft was an AI tool, and the AI log must show which tool did what. The walkthrough is for the team, not the judges.
```

**Verification, errors and fixes**
```text
A case-insensitive `grep -rniI` for that title over the repository (excluding .git, node_modules, .venv): no match; the rebuilt PDFs' text (pypdf) has neither that title nor "TODO". `python -m pytest` → 113 passed (also with --cache-clear). Slide 6 measured in Chrome: "Who did what" ends at y = 939 px, footer starts at 1007 px; first try with the old 1fr/1fr grid overflowed to 1073 px, so the column was widened instead of cutting the text. Site: before saving, the list showed 15 entries, newest Dec 4 17:41 (= #15), so none of #16–#25 was there. Each entry was filled, then SHA-256 of all seven fields compared with the file before "Save entry" was clicked; all matched; saved field lengths equal the file's. After a reload: "Total entries: 25", #16–#25 each once, no duplicates. The site has no edit or delete control on saved entries (each is a read-only block; only "Add entry"). Site entries #14 and #15 (saved Dec 4) still use the old title and cannot be corrected there; this entry records the correction. Five earlier commit messages still use the old title; history was not rewritten.
```
