# Co-Pilot Final — Student League Challenges (official EN guide, converted to Markdown)

Co-Pilot Final

Student League Challenges

Choose one of the five tracks and build a working prototype. This guide explains how to submit your work on the website and provides the starting data and test cases for each challenge.

Sign in to your dashboard

Open the hackathon website and select “Войти в кабинет” (Sign in). https://copilot.astanait.edu.kz

Each participant signs in with the username and temporary password provided by the organizers. Set your own password at first sign-in and check your team name. Contact the coordinator if the team is incorrect or you cannot sign in.

The captain submits checkpoints on behalf of the team. All members share a dashboard and record their work in the AI log. If you are competing individually, complete the captain’s steps yourself.

Choose your challenge

| Track | What you will build | Pages |
|---|---|---|
| EdTech | Adaptive Study Planner | 4–7 |
| Smart City | Kazakh Legal RAG for Residents’ Questions | 8–10 |
| GreenTech | Recycling Collection Planner | 11–14 |
| BusinessTech | Stock Reservations for Customer Orders | 15–18 |
| Culture & TravelTech | Cultural Itinerary with Opening Hours | 19–22 |

Submission schedule

| Astana time | Required checkpoint |
|---|---|
| 4 December, by 13:00 | 01   Select a challenge and disclose any pre-existing materials you used. |
| 4 December, by 19:00 | 02   Show your progress, link your repository and identify your interim commit. |
| 5 December, by 12:00 | 03   Submit your final version and project materials. |
| 5 December, 12:00–14:00 | 04   Present your project in person during your assigned slot. |

Working hours. The event starts at 10:30 on 4 December. Participants under 18 must stop work at 19:00, stop any AI agent tasks and return at 09:00 on 5 December. Overnight work is optional for adults and is subject to the arrangements announced by the organizers.

How to submit checkpoints on the website

01   Challenge selection   /   4 December by 13:00

Open “Выбор кейса” (Challenge selection). Enter the track and challenge title from this guide. List any templates, models, libraries and data you used, together with their sources. If you used no pre-existing materials, enter “none”.

02   Interim version   /   4 December by 19:00

Open “Промежуточная версия” (Interim version). Select Git or no-code and list the features that already work. For Git, provide the repository link and the interim commit SHA or tag. For no-code, grant project access and record the version using an export or another agreed method. Check that the judges can open the link.

03   Final submission   /   5 December by 12:00

Open “Финальная сдача” (Final submission). Check your materials against the table. You can reuse the repository link. Identify the exact version you will demonstrate.

| Field or item | What to provide |
|---|---|
| Project and version | Git: repository URL with commit history and final SHA or tag. No-code: project access and an export if supported, or an agreed equivalent. |
| Prototype | Provide setup instructions, demo data and a demo link if available. Explain how the judges can reproduce the main scenario. |
| Project description | Up to 5 pages covering the problem, users, features, architecture or logic, individual contributions, tests, limitations and sources. |
| Presentation and video | A 5–7-slide PDF and a backup video of up to 3 minutes demonstrating the submitted version. |
| AI log | Complete the “Журнал ИИ” (AI log) on the website. Review your entries before final submission (see page 3). |

For the description, slides and video, upload a file or paste a link the judges can access. After uploading, wait for “Прикреплено” (Attached) and the filename to appear, then open the file to check it.

How to confirm a checkpoint submission

“Сохранить общий черновик” (Save shared draft) saves the team’s answers. To submit officially, the captain selects “Сдать чекпоинт” (Submit checkpoint) and checks for “Чекпоинт сдан” (Checkpoint submitted), the timestamp and the sender’s name. Do this separately for 01, 02 and 03. If you make changes before the deadline, submit again. The judges receive the latest fully submitted version.

Report technical problems to the coordinator immediately, before the deadline. Include a screenshot if possible. If the website is unavailable, use the backup channel announced by the organizers.

AI log and in-person presentation

Record each prompt as a separate entry

Each participant opens the AI log in the shared dashboard and adds an entry after every prompt, including follow-up questions. Final submission requires at least five substantive entries per team. A team that sends 12 prompts must record all 12.

Complete all seven fields: task, team member, AI tool, prompt, AI output, team decision and verification. Explain what you accepted, changed or rejected and why. For verification, give the input, expected result and actual result. Select “Сохранить запись” (Save entry) and check that the entry appears in the log.

Sample entry. Task: test cancellation after partial fulfillment. Team member: the person who wrote the prompt. Tool: ChatGPT. Prompt: “We reserved three notebooks and handed one over. How do we test cancellation of the remainder?” AI output: “Return three units to available stock.” Team decision: correct this to release two reserved units. Verification: starting with 5 units, after handover and cancellation there are 4 on hand, 0 reserved and 4 available.

Use an approved AI tool for at least one substantive development task, such as designing logic or an interface, fixing code or testing. Integrating AI into the prototype itself is optional. Use educational data and exclude passwords, access keys and private correspondence.

04   In-person presentation   /   5 December, 12:00–14:00

Check the presentation schedule for your team’s slot. All team members attend in person. You have up to 5 minutes to present and demonstrate, followed by up to 3 minutes for questions. The technical secretary records attendance at checkpoint 04.

Introduce your user and their task. Demonstrate the main scenario in the submitted version, then change one condition and run a test from your challenge. Open one AI log entry and explain how you checked the AI’s answer. Each participant must be able to explain their contribution.

Scoring breakdown (100 points)

| Criterion | Points |
|---|---|
| How well the solution addresses the problem | 15 |
| Functionality | 30 |
| Use of AI: defining tasks / checking and correcting outputs / justifying decisions | 25 (10 + 10 + 5) |
| Implementation quality | 15 |
| Usability | 5 |
| Presentation and individual contributions | 10 |

All five tracks share one Student League ranking. The comparative experiment counts toward the overall project score. You may present in Kazakh, Russian or English.


## EdTech   /   Student League

Adaptive Study Planner

After a practice test, students know their overall score but may be unsure which topics to review in the time available. Teachers need to see how a mistake in a prerequisite topic affects access to the next one.

Task. Build a learning service that diagnoses gaps, plans lessons around topic prerequisites and updates the plan after reassessment.

Starting data

Use a programming module with a separate diagnostic score for each topic. A score of 70% or higher means the topic is mastered. The times below include the lesson and a short reassessment.

| Topic ID and name | Prerequisite | Duration | Initial score |
|---|---|---|---|
| A · Variables | — | 10 min | 80% |
| B · Conditionals | A | 15 min | 40% |
| C · Loops | B | 20 min | 50% |
| D · Arrays | A | 10 min | 60% |

Use the table as your starting dataset. Store data separately from the logic so the judges can change inputs and rerun the scenario. You may add your own sample records while keeping the original example.

Required features

Diagnosis. Create a short exercise for each topic with a verifiable answer and an explanation. Allow the starting profile in the table to be loaded for the demo. Distinguish a missing score from 0%. Offer a diagnostic exercise for an unassessed topic.

Lesson selection. Recommend only unmastered topics whose prerequisites the student has mastered. Among those that fit the time budget, choose the lowest-scoring topic. Break ties by shorter duration, then by ID. Show which topics are locked and why.

Reassessment. After a lesson, accept a new answer, explain the result and update the profile. Deduct the lesson duration regardless of the outcome. For the short demo exercises, award 100% for a correct answer and 0% for an incorrect one.

Learning history. Preserve state across screens. Show which topics the student has mastered, time spent and what changed after the answer. If no lesson is eligible, explain why.

Implementation requirements

Choose a suitable format: web app, mobile prototype, bot or low-code solution. Calculate results from the supplied inputs. If an input is invalid, identify the field to correct and keep the last valid result. You can complete the challenge without external services or a paid subscription.


## EdTech   /   Prototype testing

Planning for a selected goal

Add a Goal mode. The learner selects a topic and the service finds the shortest path to mastery in study minutes, given the current profile. Assume future answers are correct when forecasting. Include only unmastered prerequisites and the goal itself. Count shared prerequisites once. Recalculate after each actual answer. If time is insufficient, show the shortfall in minutes.

Test runs

| Judges’ actions | Expected result |
|---|---|
| Load the starting profile with a 35-minute budget. | B is the first lesson. C is locked because B is not yet mastered. |
| Answer B correctly. | 20 minutes remain. C unlocks and is recommended before D because its starting score is lower. |
| Reset the profile. Set a 25-minute budget and answer B incorrectly. | 10 minutes remain. C is locked and there is too little time to retry B. D is recommended next. |
| In the starting profile, select goal C and a 35-minute budget. Start a separate attempt with 30 minutes. | With 35 minutes, B → C takes exactly 35 minutes. With 30 minutes, the shortfall is 5. After an incorrect answer on B with the original 35-minute budget, 20 minutes remain. B → C still takes 35 minutes, so the shortfall rises to 15. |

Comparative experiment

Compare your recommendations with a fixed A → B → C → D sequence that skips mastered topics. For two profiles, show how many recommendations are feasible given current knowledge and time. Create the second profile yourself and explain at least one difference.

What to demonstrate

Start a fresh attempt during the presentation and show how two different answers to the same exercise lead to different next lessons.

Include the inputs and comparison results in the project description. At the presentation, open the submitted version, change one condition and explain the new result using data on screen or in the operation log.


## EdTech   /   Required challenge

How should study time be divided among several goals?

Task

A learner has several goals of different value. Add a mode where the learner sets each goal’s weight and a total time budget. Find a feasible set of topics that maximizes the total weight of mastered goals. Break ties by shorter duration. Show the lesson order, time spent on shared prerequisites and which goal was left out.

Test profile

Start with the original profile. Add topic E (Search), with a score of 0%, a duration of 15 minutes and prerequisites B and D. Give goal C a weight of 6 and E a weight of 9. Mastering a prerequisite earns no points on its own. Assume future answers are correct when forecasting.

How to test

With 35 minutes, the optimal path is B → C, worth 6. With 40 minutes, take B and D in either order, then E, worth 9. With 60 minutes, both goals are achievable for a total of 15. Show why B is counted only once.

An incorrect answer during a lesson

Start with B and a 40-minute budget, then answer incorrectly. You have 25 minutes left, too little to complete either goal. Show the minimum extra time needed to reach at least one goal and explain it using the path to that goal. For this profile the answer is 10 minutes.

Checkpoint submissions and presentation

At 01, list the goals and weights. At 02, link a version that calculates a plan for one budget. At 03, attach a table for all three budgets and the result after an incorrect answer. During the presentation, the judges will change one goal’s weight and check the recalculation.


## EdTech   /   Comparative experiment

Which goals can the learner reach in the time remaining?

This is one experiment for the whole challenge. Include the comparisons from the preceding pages in the same report. You may implement modes A and B in a separate script without a user interface.

Three planning methods

A: select eligible lessons in ID order. B: among reachable goals, choose the highest ratio of goal weight to minutes of outstanding lessons. Recalculate costs after each goal. Break ties by lower ID. C: find the optimal set of goals under the challenge rules. Respect prerequisites and the budget in all modes.

Test dataset

Prepare four profiles of 6–10 topics, each with at least two goals. Cover a shared prerequisite, two independent goals, a goal reached exactly at the time limit and a case with no reachable goal. Run each profile three times: with the original budget, with 5 minutes less and after an incorrect answer in the first lesson of the original mode C plan. For the third run, give every mode the same updated profile and remaining time.

Reference results and evaluation

Use a separate verification script to enumerate topic subsets and check all prerequisites and the budget. For each plan, report the total goal weight achieved, time in minutes and difference from the reference weight. For each mode, count how many of the 12 runs match the reference for both weight and time. Show a case where choosing a locally attractive goal reduces the total weight achieved.

What to attach at checkpoint 03

Save inputs, separate reference results, outputs for all three modes and rerun instructions in the repository or export. Use one result row per scenario and mode, giving expected and actual outcomes, metrics and runtime. During the presentation, open one row and repeat the calculation after the judges change an input.


## Smart City   /   Student League

Kazakh Legal RAG for Residents’ Questions

A resident asks a question in Kazakh about Kazakhstan’s legislation. A useful answer lets the resident open the relevant article, check its status and read the passage that supports the conclusion.

Task. Build a Kazakh-language reference system using the corpus supplied by project partner Big Data and Blockchain Technologies. Implement retrieval, answers with verifiable citations and an experiment showing how a retrieval change affects quality.

Starting data

Use the partner’s dataset on Hugging Face. Record the corpus and question-set versions in the README. The corpus contains 12,277 articles from 41 legal acts, including 9 acts no longer in force. When splitting articles into passages, preserve the original doc_id, status and dates from the metadata.

| Resource | Use in the prototype |
|---|---|
| data/corpus.jsonl | Article text and metadata. Use this corpus as the sole retrieval source. |
| data/dev_questions.jsonl | 61 original questions and their noisy variants. Use reference answers for evaluation after generation. |
| kit/ | Prediction format, eval_rag.py and materials for a reproducible comparison. |

Partner dataset on Hugging Face: https://huggingface.co/datasets/bigdata-blockchain-center/itfest2026-kazakh-legal-rag

Required features

A. Control without retrieval. Give the main model only the original question in Kazakh and record its answer. Store an empty list in retrieved. Record the model, version and generation parameters.

B. Baseline RAG. Index the articles. Retrieve passages using the original question and pass them with the question to the same model. Display the answer in Kazakh, the doc_id and the supporting article text. Distinguish retrieved articles from those actually cited.

C. Modified retrieval. Choose a hypothesis, such as whether normalizing a query typed without Kazakh-specific letters improves article retrieval. Change query processing or ranking. Give the main model the original question and keep the corpus and generation settings fixed. Explain your choice.

Insufficient evidence. If the passages do not support an answer, say so in Kazakh and record abstain=true. For questions about whether a provision applies, consider its status and effective date. Let users open each passage through a link on its ID.

Implementation requirements

Both the main and auxiliary LLMs must run locally, have open weights and contain at most 9 billion parameters each. Use open, local embedding models and rerankers. Check the licenses. Keep the main model weights and corpus contents fixed. External cloud LLMs are prohibited during answer generation. Pin versions and fix parameters for reproducibility.


## Smart City   /   Prototype testing

Testing robustness on query pairs

Pair each original question with its noisy variant only at evaluation time. For modes B and C, calculate the proportion of pairs in which at least one reference article appears in the top five results for both variants. Show the numerator and denominator. Show a pair where the reference article’s rank changed. If ranks stayed the same, demonstrate this with the results.

Test runs

| Judges’ actions | Expected result |
|---|---|
| The judges select a question from the development set. | Display the answer, article ID and passage. The judge can open the source and identify the sentence supporting the answer. |
| The judges enter its noisy variant. | Both variants are processed automatically. Show the results for B and C and any change in the reference article’s rank, including cases with no improvement. |
| Ask, for example, for a fictional visitor’s booking number. | The system reports insufficient information and does not invent a number or citation. |
| Verify the metric itself on two sample pairs. The ranks of the sole reference article for the original and noisy queries are (2, 5) for the first pair and (1, 6) for the second. | Both ranks are in the top five for the first pair, but only one is for the second. One of two pairs is robust, giving 50%. Then apply the same calculation to actual predictions from B and C. |

Comparative experiment

Run A, B and C on the same publicly available questions. Pass only the user-visible question as input. Exclude level, gold_articles and reference_answer. Save JSONL for each mode with id, answer, citations, retrieved and abstain. For an adaptive approach, add llm_calls and latency_s. Compare outputs with eval_rag.py using Recall@5, MRR@10, Citation F1, Token-F1 and abstentions. Retrieval metrics have no meaningful interpretation for mode A. Analyze original and noisy questions separately.

What to demonstrate

Attach three prediction files, a metrics table and the command python run.py --questions questions.jsonl --out predictions.jsonl for the final mode. Show one successful example and one limitation. The organizers will agree on the final evaluation sample and available hardware with the partner before release.

Include the inputs and comparison results in the project description. At the presentation, open the submitted version, change one condition and explain the new result using data on screen or in the operation log.


## Smart City   /   Required challenge

Do the retrieved articles provide enough evidence?

Implement a two-source answer in mode C. A resident asks one question in Kazakh with two related parts. The first requires article X and the second a different article Y. The interface must show which part of the answer each passage supports and identify any unsupported conclusion.

Prepare two test questions

Choose two different pairs of articles from the partner corpus. Write a natural question in Kazakh for each pair. For example, one part could ask who may perform an action and the other what condition they must meet. Write the questions so that neither selected passage alone provides a complete answer.

Judges’ reference. For each question, record two expected claims, each with its doc_id and an exact quotation. Check that both provisions apply to the situation. Store references separately from the input file. During the run, give the model the question and retrieved passages only. Withhold reference IDs and answers.

Perform four runs

Two full-context runs. Search the entire corpus for both questions. Show the top five results and then the answer in Kazakh. Link each claim to a clickable article and an exact quotation. Two citations for the same claim leave the second part unanswered.

Two runs with incomplete evidence. Reuse the same retrieval results for each question, but before generation remove all passages supporting the second part. Retain evidence for the first part and at least one topically related passage that provides insufficient evidence. This tests generation with incomplete context while keeping the index and model weights fixed.

Expected behavior. Answer the supported part with a quotation. For the second part, state in Kazakh exactly what information is missing. Mark the answer as partial in a separate report for this test. Do not substitute a similar article or fill the gap from model memory.

What the judges will check

Include all four results in the repository. For each, give the question ID, test mode, IDs passed to the generator, the two claims or a missing-evidence marker, quotations and response time. For full context, count supported claims out of four. For reduced context, count correct partial answers out of two. Report actual results and discuss one discrepancy or limitation.

At checkpoint 01, identify the corpus and retrieval task. At 02, link the repository and show retrieval results for one question. At 03, attach the reference answers, four test results and mode comparison report.

During the presentation, the judges choose one of the two questions and specify which evidence to remove. Show both answers side by side, open the remaining article and explain why it supports only part of the conclusion. Keep the standard predictions.jsonl format for eval_rag.py.


## GreenTech   /   Student League

Recycling Collection Planner

A campus coordinator needs to empty the highest-priority recycling containers in a single collection run. The vehicle has weight and time limits. Collecting in table order could leave an overflowing container until tomorrow.

Task. Build a dispatcher dashboard that takes container readings, produces a feasible collection plan and explains why each site was chosen.

Starting data

Model one collection run starting at the depot. Each site has a fixed round-trip time from the depot. Add the times for the selected sites and unload once at the end of the run. Each load must be collected in full. A site is urgent when its container is at least 85% full.

| Site | Material | Fill level | Load | Round trip |
|---|---|---|---|---|
| A · Building 1 | Paper | 90% | 30 kg | 15 min |
| B · Cafeteria | Plastic | 95% | 20 kg | 20 min |
| C · Residence hall | Glass | 88% | 25 kg | 15 min |
| D · Building 2 | Paper | 60% | 10 kg | 10 min |

Use the table as your starting dataset. Store data separately from the logic so the judges can change inputs and rerun the scenario. You may add your own sample records while keeping the original example.

Required features

Shift inputs. Load or enter the sites and vehicle limits. Allow readings to be edited before calculation. Reject duplicate IDs, fill levels outside 0–100%, and nonpositive weights or round-trip times.

Collection planning. First maximize the number of urgent sites, then the weight collected. Break ties by shorter total duration, then choose the alphabetically first list of site IDs. Include each container at most once.

Dispatcher view. Show selected sites, total weight and duration, remaining capacity and time, and deferred sites. For each deferred urgent site, identify the limit that prevents adding it to the current plan.

Recalculation. Recalculate the entire plan when a reading or limit changes. If no trip is feasible, display an empty plan and explain why. Display the starting conditions alongside the result.

Implementation requirements

Choose a suitable format: web app, mobile prototype, bot or low-code solution. Calculate results from the supplied inputs. If an input is invalid, identify the field to correct and keep the last valid result. You can complete the challenge without external services or a paid subscription.


## GreenTech   /   Prototype testing

Replanning a collection run in progress

Let the dispatcher mark a site as serviced. When limits change, preserve the time already spent and load already collected. Optimize only the remaining sites within the remaining limits. If a new limit is below actual usage, show the excess and block additional trips.

Test runs

| Judges’ actions | Expected result |
|---|---|
| Set limits of 50 kg and 35 minutes. | A+B: two urgent sites, 50 kg and 35 minutes. Adding C would exceed both limits. |
| Keep the 50 kg limit and reduce the time to 30 minutes. | A+D: one urgent site, 40 kg and 25 minutes. A+C exceeds the weight limit. |
| Set a 9-minute time limit. | No trips are feasible. Totals are zero and the previous plan is cleared. |
| Start with A+B at 50 kg and 35 minutes. Mark A complete, then reduce the time limit to 30 minutes. Next, lower the weight limit to 25 kg. | After A, 20 kg and 15 minutes remain. D fits. The full run A+D totals 40 kg and 25 minutes. At the new 25 kg limit, the 30 kg already loaded exceeds capacity by 5 kg. No new sites are added. |

Comparative experiment

Compare your planner with selection in A, B, C, D order. The baseline takes the next site if both remaining limits allow it. Add a test with limits of 45 kg and 35 minutes. Baseline A+D serves one urgent site. The improved plan B+C serves two. Also show a shift where both methods perform equally well.

What to demonstrate

Change a limit during the presentation and trace every number in the final plan to its source row.

Include the inputs and comparison results in the project description. At the presentation, open the submitted version, change one condition and explain the new result using data on screen or in the operation log.


## GreenTech   /   Required challenge

How should two vehicles share urgent sites?

Task

The dispatcher sends out two vehicles simultaneously. Each has its own weight and time limits. Plan both runs jointly. One vehicle must collect each selected site’s entire load. Across the fleet, maximize urgent sites first, then weight collected, then minimize total trip time. Any plan tied on all three criteria is acceptable.

Test shift

Use sites A–D from the case. Vehicle 1 has limits of 30 kg and 20 minutes. Vehicle 2 has limits of 45 kg and 35 minutes. Vehicle 1 takes A, and vehicle 2 takes B and C. Together they serve three urgent sites and collect 75 kg. Show load and time separately for each vehicle.

Breakdown after departure

Record vehicle 1’s completed trip to A. Reduce vehicle 2’s time limit to 25 minutes. Vehicle 1 is already full. Vehicle 2’s optimal remaining plan serves C and D, collecting 35 kg in 25 minutes. The shift serves two urgent sites and collects 65 kg overall. Keep the completed trip in the history.

How to test

Compare the joint plan with sequential allocation. Vehicle 2 chooses its best run first, then vehicle 1 receives the remaining sites. Design a shift where this order serves fewer urgent sites or collects less weight. Include the inputs, both plans and the calculated difference.

Checkpoint submissions and presentation

At 01, state the fleet constraints. At 02, link the interim two-vehicle calculation. At 03, attach the initial shift, the shift after the breakdown and your own example. During the presentation, the judges change one limit and check that both runs remain feasible.


## GreenTech   /   Comparative experiment

When does planning the two runs separately leave an urgent site unserved?

This is one experiment for the whole challenge. Include the comparisons from the preceding pages in the same report. You may implement modes A and B in a separate script without a user interface.

Three allocation methods

A: process sites in ID order and assign each to the first vehicle with enough capacity and time, checking vehicles in numerical order. B: optimize vehicle 2’s run first, then optimize vehicle 1’s run over the remaining sites. C: optimize both runs jointly under the challenge rules.

Test dataset

Prepare four shifts of 5–8 sites each. Cover weight and time constraints, a vehicle filled exactly to capacity and a site neither vehicle can serve. Run each shift three times: with the original limits, with vehicle 2’s time limit reduced by 5 minutes, and after recording the first completed trip from plan C with that same reduction. Choose shifts where the completed trip can be recorded. Give all modes the same state.

Reference results and evaluation

For small shifts, use a separate script to enumerate three assignments per unserved site: skip it, give it to vehicle 1 or give it to vehicle 2. Compare plans by urgent sites, weight and time, in that order. For each mode, show the number of optimal outcomes out of 12 and the number of limit violations or duplicate assignments. Discuss one shift where separate planning performed worse and identify the site that made the difference.

What to attach at checkpoint 03

Save inputs, separate reference results, outputs for all three modes and rerun instructions in the repository or export. Use one result row per scenario and mode, giving expected and actual outcomes, metrics and runtime. During the presentation, open one row and repeat the calculation after the judges change an input.


## BusinessTech   /   Student League

Stock Reservations for Customer Orders

An online store accepts multiple orders against the same stock. A manager could promise a customer an item already reserved for someone else or forget to release stock after cancellation.

Task. Build a manager workspace for creating multi-item orders, reserving stock, cancelling orders, handing over goods and tracking stock movements.

Starting data

Use a sample warehouse with one price per product. Initial reservations are zero. Available quantity equals stock on hand minus active reservations. Start each test with a clean copy of the warehouse.

| SKU | Product | On hand | Price |
|---|---|---|---|
| N1 | Notebook | 5 units | KZT 1,200 |
| P1 | Pen set | 3 units | KZT 800 |
| F1 | Folder | 2 units | KZT 600 |

Use the table as your starting dataset. Store data separately from the logic so the judges can change inputs and rerun the scenario. You may add your own sample records while keeping the original example.

Required features

Order creation. Let the manager add several products and quantities and view the order total. Combine lines with the same SKU before checking availability. Quantities must be positive integers.

Confirmation. Assign a confirmed order an ID and the status “Reserved”. All lines must be available at the same time. If any line is short, identify the SKU and shortfall and preserve stock and reservations for every line.

Cancellation and fulfillment. On cancellation, release the full reservation. On handover, deduct the quantity from stock on hand and release the corresponding reservation. Apply each transition once. Repeated clicks or page refreshes must not change stock a second time.

Manager view. List orders and show on-hand, reserved and available quantities by SKU. Persist changes across refreshes. Log the order ID, operation and quantity changes for each line.

Implementation requirements

Choose a suitable format: web app, mobile prototype, bot or low-code solution. Calculate results from the supplied inputs. If an input is invalid, identify the field to correct and keep the last valid result. You can complete the challenge without external services or a paid subscription.


## BusinessTech   /   Prototype testing

Partial order fulfillment

Allow part of an active reservation to be handed over. For each line, track quantities ordered, already handed over and still reserved. Reject the entire operation if any requested quantity exceeds that line’s remaining order quantity. Cancellation after partial fulfillment releases only the unfulfilled portion. Repeating an operation with the same ID must not change stock again.

Test runs

| Judges’ actions | Expected result |
|---|---|
| Order X: 3 × N1 and 2 × P1. | Total: KZT 5,200. After confirmation, 2 × N1 and 1 × P1 are available. Stock on hand stays the same. |
| Order Y: 1 × F1 and 2 × P1 while X is active. | P1 is short by one unit. Both units of F1 remain available. |
| Cancel X, confirm Y and attempt to fulfill Y twice. | Cancelling X restores the original available quantities. After fulfilling Y, on-hand stock is N1=5, P1=1, F1=1. All reservations are zero. The second click makes no further deduction. |
| With a clean warehouse, confirm X (3 × N1, 2 × P1). Use operation E1 to hand over 1 × N1 and 1 × P1, repeat E1, then cancel the rest of the order. | After E1, stock on hand is N1=4 and P1=2. X still reserves N1=2 and P1=1. Repeating E1 produces the same quantities. After cancellation, reservations are zero and 4 × N1, 2 × P1 and 2 × F1 are available. The history explains each change. |

Comparative experiment

Compare checking an order against stock on hand alone with checking available stock after reservations. Run the same order sequence in both versions and count units promised beyond availability. Include an attempt to place a two-line order with insufficient stock.

What to demonstrate

Trace one item from order creation to handover. The judges should be able to reconstruct the final stock balance from the operation history.

Include the inputs and comparison results in the project description. At the presentation, open the submitted version, change one condition and explain the new result using data on screen or in the operation log.


## BusinessTech   /   Required challenge

What happens when two managers try to reserve the last units?

Task

Open the same warehouse in two independent sessions. Both managers see the same balances and submit orders almost simultaneously. Confirm all order lines in one atomic operation. Assign each request a key that the client reuses on retry.

Controlled concurrency test

Start with a clean warehouse. From session 1, submit order X for 4 × N1 and 1 × P1. From session 2, submit order Y for 3 × N1 and 1 × F1. Release the requests with a common start signal or queue them before processing. Test both orders of execution. Exactly one order succeeds.

Expected balances

If X is confirmed first, available stock is N1=1, P1=2, F1=2. If Y is confirmed first, it is N1=2, P1=3, F1=1. In both cases, on-hand stock stays the same. The rejected order reserves nothing on any line.

Lost confirmation

After a successful write, simulate a lost response and retry with the same key. The client receives the original order ID and stock stays the same. If a different order uses the same key, report a conflict. For each SKU, check the final reserved quantity against the sum of active order reservations.

Checkpoint submissions and presentation

At 01, describe the risk of selling the same stock twice. At 02, link the two-session version. At 03, attach a reproducible test for both execution orders and the retry after a lost response. During the presentation, open the history for one SKU and explain the final balance from its operations.


## BusinessTech   /   Comparative experiment

Can the warehouse handle repeated requests from two sessions?

This is one experiment for the whole challenge. Include the comparisons from the preceding pages in the same report. You may implement modes A and B in a separate script without a user interface.

Three processing modes

Use a test harness to compare A: check stock on hand, B: check available stock and write in a separate step, and C: write the entire order atomically with duplicate-request protection. In B, add a controlled pause after the read so both sessions see the same balance. Use C in the manager workspace.

Test dataset

Prepare four sequences: competing orders for one SKU, a multi-line order whose last line is short, a retry after a lost response, and partial fulfillment followed by cancellation of the remainder. For each, test three schedules: X before Y, Y before X, and both requests waiting for a common start signal. Preserve event order within each session. Reset the warehouse before every run.

Reference results and evaluation

Use a separate checker to replay valid serial orderings of the commands. Mode C must match at least one valid outcome for stock, orders and quantities handed over. For each mode, report correct runs out of 12, the largest stock shortfall and the number of duplicate deductions. Attach a log of one failure showing read and write order. During the presentation, reproduce the same failure in B and show C’s result.

What to attach at checkpoint 03

Save inputs, separate reference results, outputs for all three modes and rerun instructions in the repository or export. Use one result row per scenario and mode, giving expected and actual outcomes, metrics and runtime. During the presentation, open one row and repeat the calculation after the judges change an input.


## Culture & TravelTech   /   Student League

Cultural Itinerary with Opening Hours

A festival visitor wants to visit several cultural venues in an hour and a half. The nearest venue may not have opened yet, and a visit elsewhere could run past closing time.

Task. Build a walking itinerary planner that selects venues by interest, accounts for travel time and shows a feasible schedule from departure to the end of the last visit.

Starting data

Use a fictional district in Kazakhstan. Start at S at 10:00. Walking from S to any venue takes 10 minutes. Walking between any two different venues takes 5 minutes. No return to S is required. Waiting counts toward the time budget. The data are illustrative.

| Venue ID and name | Interests | Opening hours | Visit length |
|---|---|---|---|
| A · Dombra Hall | Music | 10:30–12:00 | 25 min |
| B · Ornament Workshop | Crafts | 10:00–11:00 | 20 min |
| C · Audio Archive | Music | 10:00–10:45 | 15 min |
| D · Photo Gallery | History | 11:00–13:00 | 20 min |

Use the table as your starting dataset. Store data separately from the logic so the judges can change inputs and rerun the scenario. You may add your own sample records while keeping the original example.

Required features

Visitor request. Let the visitor select start time, time budget in minutes and an interest. In the basic scenario, select venues with that interest tag. Provide a venue card with a description, visit length and opening hours.

Route calculation. Each venue may be visited once. The entire visit must fit within opening hours and may end exactly at closing time. Maximize the number of matching venues. Break ties by earliest finish, then by the alphabetical order of the route’s ID sequence.

Schedule. For each stop, show arrival, waiting time, visit start and visit end. Display the total duration and time left before the walk’s deadline. For each unsuitable venue, identify the specific constraint.

Changed conditions. Allow changes to time, interest or venue availability and recalculate the plan. If no route fits, explain why and let the visitor adjust the parameters.

Implementation requirements

Choose a suitable format: web app, mobile prototype, bot or low-code solution. Calculate results from the supplied inputs. If an input is invalid, identify the field to correct and keep the last valid result. You can complete the challenge without external services or a paid subscription.


## Culture & TravelTech   /   Prototype testing

Replanning during the walk

Add a “Visit complete” action. Record the completed portion of the route and actual departure time. Plan the rest of the walk from the current venue using the remaining budget. Account for travel times, venues already visited and the original deadline. If no further visit is possible, explain exactly why.

Test runs

| Judges’ actions | Expected result |
|---|---|
| Start at 10:00, select music and allow 60 minutes. | C: 10:10–10:25. Walk 5 minutes. A: 10:30–10:55. Total: 55 minutes, with 5 minutes to spare. |
| Reduce the budget to 40 minutes. | C only, finishing at 10:25. Visiting A would require waiting until 10:30 and staying until 10:55. |
| Start at 10:35, select music and allow 60 minutes. | A only: 10:45–11:10. By the time the visitor could reach C, a full visit would no longer fit. |
| Start at 10:00 with music and 60 minutes. The visitor has visited C. Set the actual departure to 10:29, then to 10:31 in a separate run. | Leaving C at 10:29 gives arrival at A at 10:34 and a finish at 10:59, with 1 minute to spare. Leaving at 10:31 would end the visit to A at 11:01, one minute over budget. C stays in the history and no further visit is added. |

Comparative experiment

Compare the planner with visiting matching venues in alphabetical order without returning to skipped venues. Using identical inputs, compare the number of visits, minutes spent waiting and finish time. Separately test a visit ending exactly at closing time.

What to demonstrate

Change one venue’s opening hours in the demo data and show which stops were recalculated and why.

Include the inputs and comparison results in the project description. At the presentation, open the submitted version, change one condition and explain the new result using data on screen or in the operation log.


## Culture & TravelTech   /   Required challenge

How can the visitor reach a ticketed session on time?

Task

Add a mandatory ticketed visit and directional travel times between venues. The visitor must arrive by the session start and stay until it ends. Maximize the number of additional venues matching the visitor’s interest before and after the session. Break ties by earliest finish, then by the first route in ID order.

Test walk

Start at 10:00 with 90 minutes and the interest “music”. Venue B hosts a mandatory session from 10:40 to 11:00, replacing a regular visit to B. Walking from S to any venue takes 10 minutes. C to B takes 15 minutes and B to A takes 10. All other walks between different venues take 5 minutes.

How to test

With 95 minutes, the visitor can visit C from 10:10 to 10:25, reach B by 10:40 and finish at A at 11:35. With the original 90 minutes, the optimal route is C → B, ending at 11:00. Show how many additional minutes the full route requires.

A change during the walk

In a separate 95-minute run, the visitor leaves C at 10:26 and can reach B only at 10:41. Show the one-minute delay and retain C in the history. Offer a continuation without the ticketed session only with the visitor’s consent. If they agree, the route to A finishes at 10:56.

Checkpoint submissions and presentation

At 01, describe the ticket constraint. At 02, link the time calculation with directional travel times. At 03, attach schedules for both budgets and for the late arrival. During the presentation, the judges change one travel time and check whether the visitor can reach the session on time.


## Culture & TravelTech   /   Comparative experiment

How can you verify a route when walking and session times change?

This is one experiment for the whole challenge. Include the comparisons from the preceding pages in the same report. You may implement modes A and B in a separate script without a user interface.

Three route selection methods

A: choose additional venues in ID order. B: choose the available venue with the earliest visit finish, breaking ties by ID. In both modes, before the ticketed session, check that the visitor can go directly from each proposed visit to the session in time. If no stop fits, go to the session. C: optimize the whole route under the challenge rules.

Test dataset

Prepare four maps of 5–7 venues each with directional travel times and a mandatory session. Cover waiting for opening time, leaving exactly at closing time, choosing between two venues before the session, and an unreachable session. Run each map three times: with the original data, with one travel time increased by 5 minutes, and with both session start and end moved 5 minutes earlier than in the original map.

Reference results and evaluation

Independently enumerate routes on these small maps and verify every travel, waiting and visit time. For each mode, count correct decisions about whether the session is reachable and optimal schedules among feasible cases. If the session is unreachable because of travel time, give the earliest arrival and the delay. Analyze a case where choosing the next visit with the earliest finish makes the overall walk worse.

What to attach at checkpoint 03

Save inputs, separate reference results, outputs for all three modes and rerun instructions in the repository or export. Use one result row per scenario and mode, giving expected and actual outcomes, metrics and runtime. During the presentation, open one row and repeat the calculation after the judges change an input.
