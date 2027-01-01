# StrawSlot

A cooperative has leftover straw in 12 fields, a few trucks and four days. If it can pay for **one more truck trip, which day should it book, and how much is that worth?**

StrawSlot plans the straw collection exactly, checks every plan a second time, and plans again when rain, a breakdown or a closed hub spoils the week. A rule-based agent studies the situation, runs the analyses it needs, and recommends a next step with its reasons. A person decides.

**It uses no language model, no AI service, no key and no internet.** The same numbers always give the same answer.

## Run it

Double-click `index.html`. Nothing to install. Keep the folder together.

If you prefer an address, run `node server.js` and open http://localhost:8123. Any recent version of Node works, and no packages are needed. This small server only hands out the files. Set `PORT` for another port.

**Offline.** All files are in this folder, so the app works with the network switched off. Two links need internet, and only when you press them: "Open in WhatsApp" and the source of the Punjab plot data.

## What it does

- **Plan:** the best plan, the value of one more truck on each day, the agent's assessment, and the chance of rain.
- **Scenario Explorer**, lower on the Plan page: 14 cases, eight with one change and six with several problems at once, and **Build your own combination**. Each shows what changed, both schedules, trucks, hub space, money, the separate check, and how the agent reached its advice. Your own plan is not touched.
- **Goals**, above it: the plan for most money beside the plans for most farmers, safest deadlines, fewest km, and a balance. You see what each choice costs.
- **Experiment results**, below it: what was tested, on which data, and what each test does not show.
- **Harvest:** run the days, report one or more problems, compare new plans, then approve or reject. Nothing changes before you approve. After a pickup, record what really happened and compare it with the promise.
- **How StrawSlot works**, a link at the top of the Plan page: the problem, the users, the method, the kinds of data and a possible business model, on one screen.
- **Fields** and **Money:** who is at risk and why, if the straw should be dry enough, where each number comes from, and where the money comes from.
- **Fires:** a replay of real satellite records, with counts by season, ten days and nearest town. Kept apart from the plan.
- **Ask agent:** questions about this plan, such as "Why was Field J assigned to Day 4?" or "What happens if rain affects Day 3?". Fixed rules read the question. If it is unclear, the app asks back. It cannot chat about anything else.

## How the agent works

It goes round a loop: look at the situation, choose the first analysis that is still needed, run it, and read the result. It stops when no question is open, or at a limit of 12 analyses. Then it ranks the planner's own plans in a fixed order: it breaks no rule, it saves the most farmers who were promised a truck, an extra truck must really earn something, then money, straw and distance. A plan that fails the separate check is never recommended. Every answer shows the steps, the evidence and the plans that were not chosen.

The agent never makes a plan itself. The exact dynamic program in `engine.js` does.

## A three-minute demo

1. **The plan.** The first screen gives the answer for the example: one extra truck on **Day 4**, worth up to **₹11,407**. Choose **Your trucks now**, then **Extra truck, Day 4**: 43 t becomes 51 t.
2. **Trade-offs.** Look at "What matters most?" on the Plan page. Each goal shows money, farmers, spare days and km. The plan for money stays until you choose another.
3. **Several problems.** In the **Scenario Explorer**, choose **Five problems at once**. See the changed numbers, the old and the new schedule, the separate check, who can still be saved, and how the agent reached its advice. Or press **Build your own combination**.
4. **No way out.** Choose the case in which no plan works. The app says so.
5. **Your decision.** Open **Harvest**, press **Report a problem**, and tick rain on Day 3 and a breakdown on Day 2. Compare the plans, read the messages in English, Hindi or Punjabi, then approve or cancel. Nothing changes before you approve.
6. **Is the straw dry enough?** Open **Fields**. It shows a range, a result and the next measurement. The tags show which numbers are demonstration values.
7. **What really happened.** Back on **Harvest**, press **Record a pickup**. Fields with demonstration, typed or unchecked numbers give practice records. Only fields marked as weighed and measured give real ones.
8. **Fires.** Real satellite records: when, where, and how well a simple rule points to the next three days.

## What is inside

| File | Job |
|---|---|
| `engine.js` | Checks inputs, finds the best plan, explains it. No screen code. |
| `predict.js`, `rain_test/` | Chance of rain per day and what it does to a plan, with the test behind it |
| `ai/agent.js` | The agent: observe, decide, act, evaluate, repeat or stop |
| `ai/policy.js` | Goals, risks, which analysis comes next, and how plans are ranked |
| `ready.js`, `dry_test/` | Will the straw be dry enough? The experimental damp-day model (it failed its independent test), the drying prototype, their tests, and `fit.py` for real records |
| `moisture_test/` | Real straw measurements that were found, the program that checks and tests such data, and `REPORT.md`. The result: too little data, so there is no trained moisture model |
| `records.js` | Planned against actual: real and practice records, saved apart |
| `ai/tools.js` | 15 read-only analyses that call the planner and the rain model |
| `ai/intents.js` | Reads questions: fields, days, hubs, amounts and the kind of question |
| `ai/explain.js` | Turns results into sentences |
| `ai/scenarios.js`, `explore.js` | The 14 cases, own combinations and goals, and the page part that shows them |
| `ai.js` | Shows predictions and advice on the existing pages |
| `server.js` | Optional. Hands out the files on this computer |
| `app.js` | The Plan, Fields and Money pages, forms and files |
| `week.js` | The Harvest page: early warnings, re-planning, messages |
| `fires.js` | The Fires page: real NASA records from 2021 |
| `map.js` | Routes and moving trucks on the rendered farm |
| `style.css`, `index.html` | Look and page frame |
| `assets/` | Renders, truck and field positions, font, logo |
| `blender/scene.py` | Builds and renders the 3D farm and the region map from code |
| `fire_test/` | The fire prediction test, its results, and the exports for the Fires page |
| `tests/` | Tests, and `evidence.cjs`, which writes the Experiment results from real test runs |
| `FINAL_READINESS_REPORT.md` | The final check: status, fixes, test results, limits, and the demonstration for judges |
| `decision.md` | Every choice and why |
| `StrawSlot_Deterministic_AI_Technical_Guide.pdf` | The guide to the planner, the agent, the tests and the limits. Read the update at its end first |
| `StrawSlot_Team_Guide.pdf` | The short guide for presenting: what it does, the numbers, the demo, likely questions |
| `StrawSlot_Technical_Learning_Guide.pdf` | A course on the planner and the fire study. It describes an older version; the update at its end says what changed |

## Check it

```
node tests/engine.test.cjs
node tests/week.test.cjs
node tests/agent.test.cjs
node tests/evidence.cjs
python moisture_test/pipeline.py --selfcheck
python dry_test/fit.py --selfcheck
```

1. The planner: 150 stored reference answers from a separate solver, 400 random harvests and 200 tight ones against a brute-force solver for all five goals, explanations, bad input and speed.
2. The harvest: 1,445 new plans against a brute-force search, and 255 weeks in which a problem broke a promised trip. Then 1,880 more plans with up to six problems at once.
3. The agent: rain model, analyses, decisions, limits, questions, approval, all 14 scenarios, goals, readiness, records, and the file server. It also checks that the damp-day chance never changes advice. Any attempt to use the network fails this test.
4. Runs the first two again and writes the numbers of the Experiment results. It stops if a number is missing.
5. The two Python programs test themselves with invented numbers: refusing bad measurements, and refusing a model that real data does not support.

## What the data is

| Part | Data |
|---|---|
| Farms, prices, trucks, hubs, all 14 scenarios | Synthetic demonstration inputs |
| Planner tests | Synthetic cases, compared with exact answers |
| Rain model | NASA POWER daily weather for five towns, 2001 to 2025. Real dates and places, but values from a corrected weather model, not rain gauges |
| Damp-day model | Experimental. The same weather file. "Damp" is our own definition. In 2026 it did worse than "tomorrow is like today" |
| Straw moisture model | None. It waits for real field data, see `moisture_test/REPORT.md` |
| Drying range | Prototype from three published averages of one field outside Punjab. Not tested on other fields |
| Records | Typed in by the coordinator, kept in the browser. None are included |
| Fires page | NASA FIRMS, VIIRS S-NPP satellite detections |

The historical fire-analysis module uses real satellite observations. The farm logistics optimiser currently uses synthetic demonstration inputs. Fire-analysis results do not validate the logistics optimiser on real farms.

## Make the pictures again

Needs Blender 5.3, and Python with Pillow.

```
blender -b --factory-startup -P blender/scene.py -- map out
blender -b --factory-startup -P blender/scene.py -- wheat out
blender -b --factory-startup -P blender/scene.py -- region out
blender -b --factory-startup -P blender/scene.py -- truck out
blender -b --factory-startup -P blender/scene.py -- props out
blender -b --factory-startup -P blender/scene.py -- banner out
blender -b --factory-startup -P blender/scene.py -- weather out
python blender/pack.py out
```

## Limits

The farms and prices are synthetic, and the plans are worked out from them. Two things come from real records: the Fires page (NASA FIRMS, VIIRS S-NPP), which does not feed the plan, and the rain chances (NASA POWER). The rain chances help a little for the next day and hardly at all after that, see `rain_test/RESULTS.md`. The agent knows a fixed set of question types, in English only. A question covers one problem. For several at once, use the Scenario Explorer or the Harvest page. It is built from rules, so it does not learn. The satellite misses many late-afternoon fires. The Hindi and Punjabi messages still need a check by a native speaker. StrawSlot has not been tried on a real farm, and it does not claim real savings or emission cuts. It handles 12 fields, 4 days and 2 hubs, with one load of up to 10 t per trip. It leaves out storage, loading time, traffic and mixed loads.

The Manrope font is used under the SIL Open Font License (`assets/Manrope-license.txt`).
