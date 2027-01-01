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
- **Scenario Explorer**, lower on the Plan page: eight cases (normal, rain, breakdown, closed hub, less space, extra truck, urgent farmers, wet straw). Each shows what changed, both schedules, trucks, hub space, money, the separate check, and how the agent reached its advice. Your own plan is not touched.
- **Experiment results**, below it: what was tested, on which data, and what each test does not show.
- **Harvest:** run the days, report a problem, compare new plans, then approve or reject. Nothing changes before you approve.
- **Fields** and **Money:** who is at risk and why, and where the money comes from.
- **Fires:** a replay of real satellite records, kept apart from the plan.
- **Ask AI:** questions about this plan, such as "Why was Field J assigned to Day 4?" or "What happens if rain affects Day 3?". Fixed rules read the question. If it is unclear, the app asks back. It cannot chat about anything else.

## How the agent works

It goes round a loop: look at the situation, choose the first analysis that is still needed, run it, and read the result. It stops when no question is open, or at a limit of 12 analyses. Then it ranks the planner's own plans in a fixed order: it breaks no rule, it saves the most farmers who were promised a truck, an extra truck must really earn something, then money, straw and distance. A plan that fails the separate check is never recommended. Every answer shows the steps, the evidence and the plans that were not chosen.

The agent never makes a plan itself. The exact dynamic program in `engine.js` does.

## A three-minute demo

1. The first screen gives the answer: one extra truck on **Day 4**, worth up to **₹11,407**.
2. Choose **Your trucks now**, then **Extra truck, Day 4**. Straw collected goes from 43 t to 51 t. "What changes" shows why it works: Field J moves to Day 4, which frees a trip for Field K on Day 3.
3. Press **Play the harvest**.
4. Choose a field under "Left in the field" to see why it stays there.
5. Open **Harvest** and press **Report a problem**. Choose rain on Day 3. Fields I and K lose their pickup. Choose **Add one more truck on Day 4** to win Field I back. The helpers have messages ready in English, Hindi and Punjabi. Approve it, then press **Run Day 1**. Cleared fields turn into young wheat.
6. Open **Fires**, move the date, and tick **Show the fires that followed**.
7. Open **Money** to see when the advice fails: if straw is 5 points wetter, or if Day 4 is rained out. Below it, see what an extra truck is worth on average when it may rain.
8. Back on **Plan**, scroll to the **Scenario Explorer** and choose **Wet straw**. The agent now advises against an extra truck. Open "How the agent worked it out".
9. Press **Ask AI** and type a question of your own.

## What is inside

| File | Job |
|---|---|
| `engine.js` | Checks inputs, finds the best plan, explains it. No screen code. |
| `predict.js`, `rain_test/` | Chance of rain per day and what it does to a plan, with the test behind it |
| `ai/agent.js` | The agent: observe, decide, act, evaluate, repeat or stop |
| `ai/policy.js` | Goals, risks, which analysis comes next, and how plans are ranked |
| `ai/tools.js` | 11 read-only analyses that call the planner and the rain model |
| `ai/intents.js` | Reads questions: fields, days, hubs, amounts and the kind of question |
| `ai/explain.js` | Turns results into sentences |
| `ai/scenarios.js`, `explore.js` | The eight cases, and the page part that shows them |
| `ai.js` | Shows predictions and advice on the existing pages |
| `server.js` | Optional. Hands out the files on this computer |
| `app.js` | The Plan, Fields and Money pages, forms and files |
| `week.js` | The Harvest page: early warnings, re-planning, messages |
| `fires.js` | The Fires page: real NASA records from 2021 |
| `map.js` | Routes and moving trucks on the rendered farm |
| `style.css`, `index.html` | Look and page frame |
| `assets/` | Renders, truck and field positions, font, logo |
| `blender/scene.py` | Builds and renders the 3D farm and the region map from code |
| `fire_test/` | The fire prediction test, its results and the export for the Fires page |
| `tests/` | Tests, and `evidence.cjs`, which writes the Experiment results from real test runs |
| `decision.md` | Every choice and why |
| `StrawSlot_Deterministic_AI_Technical_Guide.pdf` | The full guide: how everything works, tests, limits, questions and answers |
| `StrawSlot_Team_Guide.pdf`, `StrawSlot_Technical_Learning_Guide.pdf` | Older guides. Good for the planner and the fire study, but they do not cover the agent or the Scenario Explorer. |

## Check it

```
node tests/engine.test.cjs
node tests/week.test.cjs
node tests/agent.test.cjs
node tests/evidence.cjs
```

1. The planner: 150 published benchmark answers, 400 random harvests against a brute-force solver, explanations, bad input and speed.
2. The harvest: 1,445 new plans against a brute-force search, and 255 weeks in which a problem broke a promised trip.
3. The agent: rain model, analyses, decisions, limits, questions, approval, all eight scenarios, and the file server. Any attempt to use the network fails this test.
4. Runs the first two again and writes the numbers of the Experiment results. It stops if a number is missing.

## What is real and what is made up

| Part | Data |
|---|---|
| Farms, prices, trucks, hubs, all eight scenarios | Made up |
| Planner tests | Made-up cases, compared with exact answers |
| Rain model | NASA POWER daily weather for five towns, 2001 to 2025. Real dates and places, but values from a corrected weather model, not rain gauges |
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

The farms, prices and plans are made up. Two things come from real records: the Fires page (NASA FIRMS, VIIRS S-NPP), which does not feed the plan, and the rain chances (NASA POWER). The rain chances help a little for the next day and hardly at all after that, see `rain_test/RESULTS.md`. The agent knows a fixed set of question types, in English only, and it tests one problem at a time. It is built from rules, so it does not learn. The satellite misses many late-afternoon fires. The Hindi and Punjabi messages still need a check by a native speaker. StrawSlot has not been tried on a real farm, and it does not claim real savings or emission cuts. It handles 12 fields, 4 days and 2 hubs, with one load of up to 10 t per trip. It leaves out storage, loading time, traffic and mixed loads.

The Manrope font is used under the SIL Open Font License (`assets/Manrope-license.txt`).
