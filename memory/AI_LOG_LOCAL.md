# AI log — local copy (every entry also saved on the site "AI log")
Format per entry: # · time (Astana) · Challenge · Contributor · AI tool · Prompt · AI output · Team decision · Verification, errors and fixes

## 1 · Dec 4 ~11:50 · GreenTech — Recycling Collection Planner · Captain · Claude (claude.ai)
- Prompt: Compare the official EN task guide with the RU guide and the other organizer files; list anything missing or different.
- AI output: Both guides have identical structure (253 paragraphs, 14 tables) and identical numbers; differences only in number formatting/terminology. Listed rules found only in the Regulation/memo (freeze at 12:00, pre-existing disclosure, tie-breaks, prizes).
- Team decision: Accepted; we continue with the EN guide as the single reference.
- Verification: Spot-checked section headers and expected-result tables (e.g. GreenTech 50 kg/35 min → A+B) in both files; matched.

## 2 · Dec 4 ~12:00 · GreenTech — Recycling Collection Planner · Captain · Claude (claude.ai)
- Prompt: Explain all five Student League cases in simple language with examples and compare difficulty/risk for a 2-person team.
- AI output: Plain-language summaries + examples for EdTech, Smart City, GreenTech, BusinessTech, Culture & TravelTech; ranking with GreenTech as lowest risk; Smart City flagged very high risk (local ≤9B LLM RAG).
- Team decision: Modified — we asked whether harder tracks earn more points; after checking the regulation (same criteria, one ranking) we chose GreenTech.
- Verification: Checked GreenTech example (50 kg/35 min → A+B, 2 urgent, 50 kg, 35 min) against the guide's judges' table; matched.

## 3 · Dec 4 ~12:30 · GreenTech — Recycling Collection Planner · Captain · Claude (claude.ai)
- Prompt: Draft the CP01 form text (Track, Challenge, Pre-existing materials) including the fleet constraints required at 01.
- AI output: Draft text with track, challenge title, libraries, data source and fleet constraints.
- Team decision: Modified — changed libraries line to "planned (final list in the project brief)" to allow changes during development.
- Verification: Compared challenge title and fleet constraints (V1 30 kg/20 min, V2 45 kg/35 min; breakdown V2 → 25 min) with the guide; matched.

## 4 · Dec 4 ~14:00 · GreenTech — Recycling Collection Planner · Captain · Claude Code
- Prompt: Unzip farad-cc.zip so CLAUDE.md, docs/, memory/ and .claude/ end up in the repo root, make .claude/hooks/restore-state.sh executable, delete the zip, commit and push.
- AI output: Cloned the repo, extracted the archive (flattening its farad-cc/ top folder), set the hook to mode 100755 in git, removed the zip, committed 55521f8 and pushed to main.
- Team decision: Accepted after review.
- Verification: Read every file before committing and scanned for keys/tokens/passwords (none found); `git ls-files -s` shows 100755 for the hook; push fd4410d..55521f8 succeeded. Found a risk: core.autocrlf=true could check the .sh out with CRLF and break bash.

## 5 · Dec 4 ~14:30 · GreenTech — Recycling Collection Planner · Captain · Claude Code
- Prompt: "evet" — agreed to add a .gitattributes so .sh files stay LF.
- AI output: Added .gitattributes (`* text=auto`, `*.sh text eol=lf`) and renormalized the index.
- Team decision: Accepted.
- Verification: `git ls-files --eol` shows the hook as i/lf w/lf with attr eol=lf. Also noticed the hook prints UTC instead of Astana time (Git Bash on Windows has no tz database for TZ=Asia/Almaty) — not yet fixed.

## 6 · Dec 4 ~14:31 · GreenTech — Recycling Collection Planner · Captain · Claude Code
- Prompt: "evet düzelt" — fix the hook printing UTC instead of Astana time.
- AI output: Changed the hook's date call from TZ=Asia/Almaty to the fixed POSIX offset TZ=UTC-5 (= UTC+5, Astana), which needs no tz database.
- Team decision: Accepted.
- Verification: Before: hook printed 09:06 while the clock showed 14:30 (+0500). After: running the hook prints 14:31, matching the system clock; script still LF and mode 100755.

## 7 · Dec 4 ~13:50 (logged late; the package files carry a 13:53 timestamp, before entry 4) · GreenTech — Recycling Collection Planner · Captain · Claude (claude.ai)
- Prompt (summary): Prepare an instruction package for Claude Code so it can work on the hackathon on its own: a CLAUDE.md with the hard rules, deadlines, checkpoint submission policy and AI-log protocol; the official EN case guide converted to Markdown; the extra rules from the regulation and memo; a STATE.md memory file; a local AI-log file; and a SessionStart hook that re-injects the state after compaction.
- AI output: farad-cc.zip with CLAUDE.md, docs/CASE_GUIDE_EN.md, docs/RULES_EXTRA.md, memory/STATE.md, memory/AI_LOG_LOCAL.md, .claude/settings.json and .claude/hooks/restore-state.sh.
- Team decision: Accepted; installed into the repo with Claude Code (entry 4). Two defects in the hook were fixed afterwards (entries 5 and 6).
- Verification: Claude Code read every file before committing and found (1) the .sh would be checked out with CRLF under core.autocrlf=true and break bash — fixed with .gitattributes; (2) TZ=Asia/Almaty printed UTC on Git Bash — fixed with TZ=UTC-5. In the 14:39 session the hook fired at startup and printed "14:39 Astana" while `date -u` gave 09:39 UTC (= 14:39 UTC+5): correct. The GreenTech numbers in CLAUDE.md §4 (site table A–D, 4 control runs, 45/35 comparison, fleet 30/20 + 45/35, breakdown to 25 min) were cross-checked against docs/CASE_GUIDE_EN.md and match.

## 8 · Dec 4 ~14:40–14:50 · GreenTech — Recycling Collection Planner · Captain · Claude Code
- Prompt (summary): Check the SessionStart hook prints the right Astana time; log the claude.ai package entry and mark CP01 submitted at 12:53; read CLAUDE.md, STATE.md, the case guide and extra rules and confirm the hard rules. Then work test-first: data/sites.json + data/limits.json, pytest for the 4 judges' control runs, the 45 kg / 35 min baseline-vs-optimal comparison and input validation; run red and commit. Then implement backend/models.py (field-level validation) and backend/planner.py (exact search max urgent → max weight → min duration → first ID list; greedy baseline; replanning with excess/blocking; blocking limit for each deferred urgent site); all green; commit, push, update STATE and the AI log.
- AI output: data files; 5 test files (55 tests); backend/models.py (Decimal quantities, all errors collected with field paths like `sites[2].fill_pct`); backend/planner.py (include/exclude search that prunes only over-limit branches, baseline, compare, mark_serviced, replan); README test instructions. Added a "best plan that includes this site / loses on" explanation per deferred site and an equal-performance shift (50/35) that the guide asks for.
- Team decision: Accepted after review. Chose "blocking limit" = limits broken by (plan's urgent sites + the deferred site), because the guide's run-2 text says "A+C exceeds the weight limit" while A+D+C exceeds both limits; both are shown.
- Verification: Hook: printed 14:39 Astana, `date -u` 09:39 → correct. Red run before code: 4 collection errors (no `backend` module), committed as 8497d47. Green after code: 55 passed. Control runs: 50/35 → A+B, 2 urgent, 50 kg, 35 min, C blocked by weight (75>50) and time (50>35) ✔; 50/30 → A+D, 1 urgent, 40 kg, 25 min, A+C 55>50 kg ✔; 9 min → empty, totals 0, every site's round trip > 9 min ✔; A serviced, time 30 → 20 kg & 15 min left, D added, A+D 40 kg 25 min; weight 25 → 30 kg loaded, excess 5 kg, blocked ✔. 45/35: baseline A+D (1 urgent) vs planner B+C (2 urgent) ✔; 50/35 equal ✔. Planner matched an independent itertools brute force on 400 random shifts (with half-kg loads). Errors found by reading the generated explanation text (not caught by tests): "D is not urgent … but cannot be served", doubled parentheses, and "the weight limit block it" (singular/plural) — fixed with one helper, tests rerun green. Worst case at the 16-site cap with no limits: 91 ms.
