# StrawSlot: final readiness report

2 January 2027

## 1. Overall status

**Ready to demonstrate as a working prototype. Not validated on real farms.** All automated tests and browser checks listed below passed on the final code. The planner, its checker, the agent's rules and the prediction models were not changed in this pass.

## 2. Components audited

| Component | Status | What the evidence covers |
|---|---|---|
| Collection and logistics optimiser | Working | Synthetic cases, compared with exact answers |
| Separate plan check | Working | Accepts the planner's plans, refuses damaged ones |
| Rule-based decision agent | Working | 15 read-only tools, fixed rules, human approval |
| Scenario Explorer and re-planning | Working | 14 cases and own combinations, all simulated |
| Historical fire analysis | Working | Real NASA FIRMS records. Does not feed the plan |
| Rain chance | Working, small value | 13.7% better than the calendar for the next day, hardly better after that (2021 to 2025) |
| Chance of a damp day | **Experimental, not reliable** | Worse than "tomorrow is like today" on all four days in its 2026 test. The app says so. It changes no plan or advice |
| Drying range | **Experimental** | Prototype from three published averages of one field. It changes no plan |
| Straw moisture model | **Does not exist** | Awaiting real field data, see `moisture_test/REPORT.md` |
| Field measurement form and checks | Working | Tested with valid and invalid entries. No own field data yet |

**The agent was checked for four things.** It uses only its read-only tools, and a test confirms that the input stays unchanged. It reads each result before the next step, and a plan that fails the separate check is never recommended. It shows its reasons and its steps. Nothing changes before a person approves. It is not a language model and it does not learn.

## 3. Problems found and fixed

| Problem | Fix |
|---|---|
| The measurement form had no sample number, so a second sample with the same reading was lost | Column added. The same sample number twice is refused |
| A decimal comma (`15,5`) moved all later numbers by one column without a warning | Such rows are refused with a clear message |
| A date in the future was accepted | Refused |
| A moisture of -100% on dry basis stopped the program | Refused like other impossible values |
| The moisture report said 64 stubble readings | Corrected to 67, as in the data |
| The button "Ask AI" could be read as a language model | Now "Ask agent" |
| 150 benchmark answers were called "the published best", although they come from our own separate solver | Now "reference answers" |
| The first screen did not say what problem is solved, for whom, and how | One line and the link "How StrawSlot works", which opens a short introduction |
| "Made-up" appeared again and again | Short labels: Demonstration, Simulation, synthetic inputs |
| The guides described older versions | New team guide. An update page in the two longer guides |

## 4. Tests and actual results

| Test | Result |
|---|---|
| `node tests/engine.test.cjs` | Passed: 150 reference plans, 400 random harvests and 200 tight ones equal to a full search |
| `node tests/week.test.cjs` | Passed: 1,445 new plans after one report and 1,880 with up to six problems, all equal to a full search |
| `node tests/agent.test.cjs` | Passed: 27 of 27 parts |
| `node tests/evidence.cjs` | Passed: the results on the Plan page were written again from test output |
| `python moisture_test/pipeline.py --selfcheck` | Passed |
| `python dry_test/fit.py --selfcheck` | Passed |
| Published straw and weather results run again | Identical to the stored output |
| Extra: plan check | 150 of 150 planner plans accepted, 866 of 866 damaged plans refused |
| Extra: humidity | 720 agent runs, no change in choice, actions or ranking |
| Extra: invalid measurements | 29 of 29 kinds refused |
| Chrome, opened as a file with the network off | 32 of 32 checks passed, no outside address used |
| Chrome, earlier fixes | All passed |
| Chrome, five pages at 1440, 768 and 375 pixels | No page errors, no sideways scrolling, no missing pictures |
| Chrome, random use, desktop and phone width | Two runs of 45 seconds, no errors |

The "extra" and Chrome checks were run with helper scripts that are not in this folder.

## 5. Remaining limitations

- Farms, loads, prices, trucks and scenarios are synthetic. StrawSlot was never used on a real farm. It does not claim real savings, lower emissions or fewer fires.
- The plan check shares some basic formulas with the planner. The full-search tests use their own.
- 12 fields, 4 days, 2 buyers, one field per trip and 10 t at most. No storage, loading time, traffic or mixed loads.
- No live weather or truck tracking. A person reports problems.
- The agent understands fixed question types, in English.
- The Hindi and Punjabi messages need a check by a native speaker.
- Tested in Chrome only, not in Firefox, Safari or on a real phone.
- The damp-day test covers one season. The rain model was not tested on 2026.
- The business model is a proposal. There are no customers and no revenue.

## 6. Technical architecture

Everything runs in the browser from plain HTML, CSS and JavaScript. There is no account, no database, no build step and no outside service. `server.js` is optional and only hands out the files.

1. **Input.** `engine.js` checks all numbers and refuses bad ones.
2. **Plan.** An exact dynamic program goes day by day. Its state is the day and the set of fields already collected, stored as one number. It keeps the best result for each state. It solves the harvest with the present trucks, and again with one more truck on each day. A Web Worker does this in the background.
3. **Check.** Every plan is replayed against the rules: dates, trucks, hub space, agreements, moisture and distance.
4. **Predictions.** `predict.js` adds the chance of rain and plans again for each of the 16 rain stories. `ready.js` holds the two experimental readiness parts.
5. **Agent.** `ai/agent.js` repeats a loop: observe, choose an analysis, run it, read the result. `ai/policy.js` holds the fixed rules, `ai/tools.js` the read-only tools, `ai/explain.js` the sentences. It ranks the planner's plans and never makes its own.
6. **Person.** Approves or rejects. Messages are prepared and never sent by the app.
7. **Fires.** `fires.js` replays stored NASA records, apart from the plan.

Python was used beforehand for the weather, fire and moisture studies.

The historical fire-analysis module uses real satellite observations. The farm logistics optimiser currently uses synthetic demonstration inputs. Fire-analysis results do not validate the logistics optimiser on real farms.

## 7. Demonstration for judges, about four minutes

Before: open `index.html` in Chrome, then **Files**, **Start again from the example**.

1. **Problem (30 s).** Plan page. "A cooperative has straw on 12 fields, six truck trips and four days. Which day deserves one more truck?"
2. **Answer (40 s).** Day 4, worth up to ₹11,407 in this demonstration. Switch between **Your trucks now** (43 t) and **Extra truck, Day 4** (51 t). Field J moves to Day 4, which frees a place for Field K.
3. **Agent (30 s).** Open **How the agent worked it out**. "Fixed rules, no language model. It tests the plan before it gives advice."
4. **Several problems (40 s).** Scenario Explorer, **Five problems at once**. Show what changed, who is saved and who is not.
5. **Human decision (50 s).** Harvest, **Report a problem**, rain on Day 3. Fields I and K lose their trip. Choose **Add one more truck on Day 4**: Field I is saved. Show a message in Hindi or Punjabi, then approve.
6. **Fires (20 s).** "Real NASA records. They show where and when straw was burned. They do not feed the plan."
7. **Honesty (30 s).** Plan page, **Experiment results**. Show one exact result and **Below baseline**. "We tested this prediction on a new season. It was not good enough, so no plan uses it. Next comes a pilot with real farms."

If a judge asks about revenue: "Our proposal, not tested: free for single cooperatives, paid setup and support for straw collectors and processing plants."
