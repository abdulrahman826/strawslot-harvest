# StrawSlot: decisions

Every important choice, why it was made, and what was turned down. Newest sections are at the bottom.

## Purpose

**The user** runs straw collection for a farm cooperative. **The question** they have each harvest: "If I can pay for one more truck trip, which day should I book, and how much is it worth?" The first screen must answer that question before anything else.

All farm, price and plan numbers are synthetic, and the app says so on screen. Only the Fires page, added later, uses real records. It never claims real savings, field trials or measured emissions.

## Product

| # | Decision | Why | Turned down |
|---|---|---|---|
| P1 | Build a new app in this folder. Leave the submitted StrawSlot untouched. | The submission is final. Its code and links must keep working as they were. | Editing the submitted repository |
| P2 | Keep the submitted default case and results: 43 t and ₹61,612 now, 51 t and ₹73,019 with a truck on Day 4. | The deck and video quote them. | A new default case |
| P3 | Three views: **Plan**, **Fields**, **Money**. Later joined by **Harvest** and **Fires** (see below). | One question per view keeps it uncluttered. | One long page with everything |
| P4 | The day board replaces the old map legend, dispatch table and route list. | The old page showed the same trips three times. | Keeping all three |
| P5 | When several days are equally good, say so. | The old app silently showed the first one. | Picking a winner that isn't one |
| P6 | Every field left behind gets a reason. | "Why not my field?" is the first question a farmer will ask. | "Held" with no reason |
| P7 | Show when the advice fails, not only when it holds. In the default case it fails if straw is 5 points wetter, or if Day 4 is rained out. | Honest, and useful to someone deciding. | Showing only good tests |
| P8 | A field can be left out of the plan. | A farmer pulling out is a common change. | Adding more than 12 fields, because the rendered scene has 12 plots |

## Planning engine

| # | Decision | Why | Turned down |
|---|---|---|---|
| E1 | Exact dynamic programming over days and used fields. | Gives the true best plan at this size, with no "good enough" gap to explain. | Greedy rules, AI predictions, an external solver |
| E2 | No server. The engine is one file with no dependencies, run in a background Web Worker. | Works offline at a venue, cannot go down, and never freezes the page. The example takes about 15 ms. The heaviest case took about 0.7 s on the build laptop. | Node or Python server, database, login |
| E3 | If the Worker cannot start, run the same code on the page. | Some locked-down browsers block Workers. | Failing |
| E4 | One `validate()` guards forms, imported files and saved data. It copies known values only. | One gate is easier to trust. Bad files are refused with a reason, and hidden content cannot get through. | Separate checks per screen |
| E5 | Every plan is replayed against the dates, trucks and hub limits before it is shown. Being the *best* plan is proved separately, by brute-force tests. | A wrong plan should show an error, never a wrong answer. | Trusting the solver |
| E6 | Whole tonnes, one full load per field, 10 t per truck, four days, two hubs. | Same model as the submission. | Split loads, multi-stop routes |
| E7 | Gains under ₹0.50 count as no gain. | Avoids advice based on rounding. | Exact zero |
| E8 | "Worth up to ₹11,407" is rounded down, and is the most to pay **on top of** the normal trip cost, which is already deducted. | Otherwise a user could pay twice. | Calling it profit |

## Interface

| # | Decision | Why | Turned down |
|---|---|---|---|
| U1 | Plain HTML, CSS and JavaScript with no build step. | Opens by double-click, nothing to install or break on demo day. | React, chart and icon packages |
| U2 | Keep the leaf logo, deep green and Manrope type. | Judges should recognise the product from the video. | New brand |
| U3 | Straw gold is used only for the extra truck. | One colour means one thing. | Decorative gold |
| U4 | Hubs always show a name as well as a colour. | Works for colour-blind users and in print. | Colour only |
| U5 | One theme: a deep green band at the top of every page, light cards below. Print stays white. (Changed 1 January 2027, before it was all light.) | The farm picture stands out on the dark band, and tables stay easy to read on light cards. | A dark mode switch |
| U6 | Trucks move only when the user presses play. With reduced motion on, playback steps through still pictures. | Motion should explain something. | Looping decoration |
| U7 | Edits save in this browser, and one step can be undone. | A refresh during a demo must not lose work. | Save buttons, accounts |
| U8 | Bright lime is for the main button and the open page only. Gold still means the extra truck. | One clear next step on every page. | Several button colours |
| U9 | Below 960 pixels the page names move to a second row, and the header no longer stays on top. | The new header was wider than small tablet screens. | Hiding pages behind a menu |

## 3D scene (Blender)

| # | Decision | Why | Turned down |
|---|---|---|---|
| B1 | Everything is modelled by one Blender script. No downloaded models or textures. | Fully original, and can be rebuilt from code with the commands in the README. | Asset libraries, AI images |
| B2 | Render to still images, not live 3D in the page. | Path-traced light looks real and runs on any laptop. | three.js, which would look simpler and need a good GPU |
| B3 | Flat-projection (orthographic) camera. | Objects stay the same size everywhere, so one set of truck pictures fits the whole map exactly. | Perspective camera |
| B4 | Truck rendered at many headings, loaded and empty. A second render without bales is shown inside each collected field. | Bales can disappear when collected and the truck can drive in both directions. | Moving dots |
| B5 | Blender exports the road and field positions to the page. | Labels and trucks line up exactly with the picture. | Placing labels by hand |
| B6 | The map is marked "not to scale". | The distances in the data cannot all fit on one flat map. | Pretending it is geographic |
| B7 | The same farm is also rendered from low angles in evening light, for the top of Fields and Money. | More realism without new models. The numbers stay on the calm, dark side. | Stock photos |
| B8 | Small renders of bales, a truck, sun, cloud and rain sit next to the matching words and numbers. | Quicker to read at a glance. The text always says it too. | Icons alone |
| B9 | The hub names sit on the roofs, and parked trucks and tractors stand off the roads. | Nothing drawn on the picture can be mistaken for a planned trip. | Trucks parked on the routes |

## Changes after review

A second agent reviews every stage and only reads, never edits.

**Engine review.** 2,000 extra random cases matched its own exhaustive search, so the solver was left alone. Fixed:

- Two explanations for left-behind fields could be false (days with no trucks at all, and hubs that would lose money).
- When two days tied, the rain test said the advice held even if the booked day was rained out. Now every tied day must survive.
- `off` and `benchmark` values that are not true/false are refused instead of ignored.
- Loads that exactly break even are kept, not dropped by rounding.
- Tests now cover the advice and explanations. Before this, 11 of 20 deliberate breakages went unnoticed.

**Dashboard review.** No blocker, 21 points, all fixed. The ones that mattered:

- Undo after leaving the benchmark could lose the user's own plan. Undo now always returns to that plan.
- A refused file could cancel an edit still being worked out. Files are now checked before anything else happens, and the message names the field or day at fault.
- A day with no gain still listed changes, because an equally good plan can be shuffled. Such days now keep the current plan.
- "Truck not needed" became "Truck not used": sometimes straw is left because the hub is full.
- Playback no longer takes keyboard focus, and the faded Undo button can no longer be pressed.
- Printed pages keep their colours and the "made-up numbers" notice.
- Borders and focus rings are darker, so they are easier to see.

**Final check.** The reviewer re-ran every fix and looked at desktop, phone, playback and print. Its verdict was to ship after one picture fix: the bale shadows were cut off at the edge. The camera was moved back and both pictures were rendered again.

## Colours tested

The first hub colours (green and terracotta) looked nearly identical under red-green colour blindness (difference 3.6, where 8 is the target). Green `#168257` and purple `#7a45a8` score 14.7 or better. Hubs also differ by marker shape.

## Not done, on purpose

- Nothing was published. The submitted site, repository and entry are unchanged.
- No real farm data, live map, accounts or phone app.

## Fire prediction test (29 December 2026)

Tested on five unseen years of NASA data before building anything. Fire areas can be predicted, but a graph neural network adds only 0.3 to 1.8 points over a one-line rule. The satellite also misses many late-afternoon fires since about 2022. **Decision:** use the simple rule as a supporting signal and do not make the GNN the headline. It is now the Fires page. Details: `fire_test/RESULTS.md`.

## Harvest page (30 December 2026)

Answers the farmer's own question: "Will my field be clear in time to sow wheat?"

| # | Decision | Why | Turned down |
|---|---|---|---|
| H1 | The existing "last day" of each field became **Clear by day**. | It is the deadline a farmer cares about, and no new input is needed. All old results stay the same. | A second set of dates |
| H2 | A farmer with no truck is warned on Day 1, not after the deadline. | There is still time to clear the field another way. | Showing misses at the end |
| H3 | Finished trips never change. A new plan covers only the days left. | They have already happened. | Planning the week again from the start |
| H4 | Order for a new plan: farmers whose trip can still run keep a pickup, though the day or hub may move. Then as many of the affected farmers as possible. Then money. | A promise comes before a better-paying field that was never promised. | The plan worth the most money, which can drop them |
| H5 | An unchanged trip counts as ₹500 extra in the search. This is **an assumption**. The money shown never includes it. | Small gains should not move people around. | Moving anybody for one rupee |
| H6 | Three problems can be reported: rain, one truck down, a hub closed. Each covers one day. | These are the common ones, and they can be combined. | Live weather or vehicle tracking |
| H7 | Three helpers, **Watcher**, **Planner** and **Messenger**, notice the problem, find the plan and write the messages. A person approves. | Clear roles, and nobody is told anything by mistake. | Acting without approval |
| H8 | Watcher, Planner and Messenger follow fixed rules. The page says so and does not call them AI. The rule-based agent beside them is described under D1. | It is true, it works offline, and every step can be checked. | A language model that plans or writes messages, which could invent a date |
| H9 | Messages in English, Hindi and Punjabi, with Copy and WhatsApp buttons. No phone numbers are stored. | Farmers already use WhatsApp, and the user picks the person and presses send. | Automatic sending |
| H10 | No money figure for sowing late. | No source was checked well enough to state one. | A guessed loss |
| H11 | Colour, marker shape and text all show the status. Cleared fields become young wheat, rendered in Blender. | Colour alone fails some users. | Colour only |
| H12 | A started harvest is saved and replayed against every rule when it is loaded. Editing the numbers starts it again, and Undo restores both. | An old week must never run on new numbers. | Keeping a week that no longer fits |

The Hindi and Punjabi wording has **not** been checked by a native speaker. The app asks for that before sending.

**Review.** The reviewer tried 4,000 random harvests and 2,244 offers in the page. No illegal plan or wrong money. It found ten points, all fixed. The ones that mattered:

- When a truck broke down, the truck still running could go to someone who had no promise. Rule H4 now covers this, and the tests check it.
- An old Undo could act on a newer state and wipe a saved harvest. Old Undo messages now disappear.
- After approving, the message panel covered Undo. It now appears when the panel closes.
- The page was too wide between 641 and 845 pixels.

## Fires page (30 December 2026)

| # | Decision | Why | Turned down |
|---|---|---|---|
| F1 | Replay 2021 with the simple rule. The settings were chosen on 2020. | 2021 has far more detected fires than later years, and the rule had not seen it. | Showing only the best year. 2021 is the weakest for the rule. |
| F2 | Show the hits and misses of every evening, and all five tested years. | A judge can check the claim. | One headline number |
| F3 | Keep it apart from the example plan. | The farms are made up and have no place on a real map. | Mixing real and made-up data |
| F4 | It points to areas about 10 km wide, never to farmers. | It supports planning, not blame. | Naming likely burners |

## First AI layer, with a language model (1 January 2027, replaced the same day)

A9, A10, A11 and A13 still hold. The rest was replaced by the rule-based agent below. It is kept here as a record.

| # | Decision | Why | Turned down |
|---|---|---|---|
| A1 | The language model chooses analyses, compares options and explains. The exact planner still makes every plan. | A model can miscount trucks. The planner cannot, and its plans are checked. | A model that writes schedules |
| A2 | The adviser sits inside Plan, Harvest, Fields, Money and Fires. One small Ask panel is the only free text. | Advice belongs next to the decision. | A chatbot or an AI tab |
| A3 | Eleven read-only tools. Nothing can approve, save or send. | The worst a wrong call can do is waste time. | A tool that applies a plan |
| A4 | The model can recommend only an option number that exists, that a tool has shown in this session, and that passes the separate check. The page then shows **its own** plan for that number. | A wrong answer cannot put a wrong plan on screen. | Trusting the plan in the model's text |
| A5 | Every number in the answer must be in a tool result. Two repairs are allowed, then no advice is shown. | Invented figures are the main danger. Meaning is not checked, so the page says the wording can be wrong. | Showing unchecked text |
| A6 | A small Node server with no packages holds the key and runs the agent. It listens on this computer only, and serves only listed files. | A key in browser code can be copied by anyone. | Calling the model from the page |
| A7 | Any service with an OpenAI-style address. Only `ai/provider.js` knows about it. | No lock-in, and a local model works. | One vendor's package |
| A8 | Without a model the planner works as before, also by double-click. Failures are shown as failures. | A demo must survive bad internet, and text from a template must not pass as AI. | Canned advice as a fallback |
| A9 | Rain is predicted from the date and whether it rained the day before. A local forecast replaces it when entered. | Tested on 2021 to 2025: 13.7% better than the calendar for the next day, about 1% after that. A weather model scored better (16.4%), but needs readings that a coordinator does not have. | Claiming a good four-day forecast |
| A10 | The value under rain is found by following all wet and dry stories and planning again after each rain day. | It matches what a coordinator would do, and uses the same exact planner. | Multiplying the gain by a dry-day chance |
| A11 | No learning from the 12 example fields. | They are made up. A model trained on them would only learn our own inventions. | A "field readiness" score with an invented accuracy |
| A12 | The Plan page and a reported problem ask the adviser by themselves, once per situation. Other pages wait for a click. | Useful at the two decision points, without spending calls everywhere. | Asking after every click |
| A13 | One rule, `offered()` in `engine.js`, decides which new plans exist for the page, the tools and the adviser. | The review found that the adviser could select an extra truck that brought ₹0 and that the page did not list. | Two lists that must be kept equal by hand |
| A14 | The answer checks read figures, option, sources, headline and fixed phrases. Figures from a what-if need "if" in the sentence. Denials such as "not guaranteed" are allowed. | The review found wrong answers that passed and honest ones that were refused. | A second model as judge, which could be wrong too |
| A15 | The page says: "Its figures were checked. Its wording can still be wrong." | A true number can stand in a false sentence, and code cannot see that. | Saying that the numbers match, which promises too much |
| A16 | A question is stopped when its situation changes. | Old questions blocked new ones for up to 90 seconds. | Letting them finish |

**Never shown:** a run with a real model.

## Rule-based agent, Scenario Explorer and evidence (1 January 2027)

| # | Decision | Why | Turned down |
|---|---|---|---|
| D1 | No language model. Rules choose the analyses, rank the plans and write the sentences. | It works offline, needs no key, gives the same answer every time, and each step can be tested. | Keeping the model as an option. Two ways to advise are harder to trust than one. |
| D2 | The planner stays the only source of plans. The agent ranks the planner's own plans in a fixed order and adds no score of its own. | A second score could disagree with the exact one. | A weighted "AI score" |
| D3 | Each round, the policy lists the analyses that the evidence calls for. The agent runs the first one it has not run. | The next step depends on the last result, but there is no hidden memory, and nothing can run twice. | A fixed script for every question |
| D4 | Limits: 14 rounds and 12 analyses. If a limit is reached, nothing is recommended. | Half an analysis must not look like advice. | Showing the best plan so far |
| D5 | An extra truck is recommended only if it saves a promised farmer, or earns more both on dry days and on average with rain. | The value must survive the weather. The price of the booking is not known, so the app gives the most it is worth. | Inventing a booking price |
| D6 | A question must match one kind clearly. Otherwise the agent asks back or says what it can answer. | A confident wrong answer is worse than a question. | Guessing |
| D7 | Orders such as "approve the plan" are refused with a reason. | Only buttons change things, and only a person presses them. | Actions by text |
| D8 | After an edit, farmers who lose the truck they had are named first, with the cost of keeping them. | Before the harvest the planner puts money first. That choice belongs to a person. | Hiding it in the totals |
| D9 | The eight scenarios run the real planner, checker and agent each time, on copies of the example. The list of changed inputs is read from the data. | Nothing can be out of date or hand-made, and the saved plan is safe. | Stored results |
| D10 | Scenarios use the default date for rain chances. | The same case must look the same on every day. | The user's own weather settings |
| D11 | The numbers under Experiment results are written by `tests/evidence.cjs` from test output and records. | A number that no test produced cannot appear. | Typing them in |
| D12 | 255 and 1,445 are shown apart: weeks with harm, and new plans compared. | They count different things. | One big number |
| D13 | The Punjab plot data from CIMMYT is named only as a possible next test. We read its public description, not the data. | The files have terms of use, and nothing was tested with them. | Calling it validation |
| D14 | The server only hands out files, and it is optional. | Nothing secret is left to protect. | Removing it. Some browsers and tools want an address. |
| D15 | The price limit for an extra truck is the lower of its gain in a dry week and its average gain with rain. | An independent review found a limit of ₹11,407 on a day with 90% chance of rain, where the average was about ₹405. | Showing only the dry value |
| D16 | Every detail found in a question must be used by the answer. Otherwise the agent asks back. | The same review found details such as "two trucks" dropped in silence. | Answering the nearest question |
| D17 | Approval accepts only a plan that the planner offers at that moment. | A plan can be legal and still worse than the offer, or out of date. | Checking the rules only |
| D18 | While a harvest runs, Plan, Fields and Money say that they show the plan from before it, and changed-number questions are refused. | Old numbers must not look like today's. | Mixing both |

## Several problems at once, goals, readiness, records and fire patterns (2 January 2027)

**Plan for this stage**

- Keep: plain HTML, CSS and JavaScript, the worker, the exact planner, the separate checker, the rule-based agent, all pages, offline use, no packages.
- Change: `engine.js` (more kinds of problems, other goals, origin of numbers), `week.js` (several problems in one report), the agent's tools and policy, `explore.js`, `fires.js`, tests.
- New: `ready.js`, `records.js`, `dry_test/`, `fire_test/pattern.py`.
- Data: NASA POWER weather and NASA FIRMS detections, both already in the project. Nothing new was downloaded.
- Links: Python trains and counts, and writes small files into `assets/`. The app only reads them. No Python runs with the app.
- Tests: brute force for every combination and every goal, wrong input, no-plan cases, a browser, and an outside review.
- Risks: no real straw moisture data, no login, rules that get complicated. The answers are below.

| # | Decision | Why | Turned down |
|---|---|---|---|
| E1 | Problems change the numbers that the planner uses. Then the normal exact search runs. | One planner, one checker. A combination needs no code of its own. | A table of ready-made effects |
| E2 | Seven kinds of problems, in any combination: rain, breakdown, closed hub, less space, wetter straw, earlier deadline, no long trips. | Each maps to a limit that the planner already has. | Free text |
| E3 | If no trip is possible, the app says so in the headline. | An empty plan with a friendly text hides the truth. | Showing the least bad plan that breaks a rule |
| E4 | To see what would save every affected farmer, the agent tries up to three extra trucks, then names the farmers that no truck can save. | A coordinator can act on that answer. | An open-ended search |
| E5 | Money stays the goal of the plan. Four other goals are shown beside it: most farmers, safest deadlines, fewest km, balance. | The brief forbids changing the goal in silence. People choose, and see the price of the choice. | One hidden score |
| E6 | Every goal is solved exactly, in a fixed order of importance. Balance counts each served farmer as a sum that the coordinator sets, ₹5,000 to begin with. | The sum is a judgement, so it is on the screen. | Weights in the code |
| E7 | CO2 is shown only as kilometres times one factor. It is not a goal of its own. | With one factor, fewest km and least CO2 are the same plan. | A second goal that says the same |
| E8 | The damp-day model is trained on real weather. The label "damp" is our own: average humidity of 60% or more, or 2.5 mm of rain. | There is no open record of when straw lay too wet in Punjab. | Invented moisture records |
| E9 | The model is compared with "like today", not with the calendar. | The weather record gets damper over the years. Against the calendar the gain would look like 59%, for the wrong reason. | The bigger number |
| E10 | Without humidity, no damp-day prediction. | Without it the model was much worse than "like today". | A weak guess |
| E11 | The drying curve is called a prototype. It comes from three published averages and gives a range. | One field, another soil, no raw data. | Calling it trained |
| E12 | Readiness never changes the plan. It says: ready, measure, wait, or unlikely in time. | A prototype must not move trucks. The next step is a measurement. | Feeding it to the planner |
| E13 | Each field carries the origin of its numbers: demo, entered, confirmed, or unverified. An edited demo field becomes "entered". Trucks, hubs, prices and costs carry one label together. | A plan is only as good as its numbers, and people must see which are real. | One note for the whole page |
| E14 | A record of a real pickup is "real" only if somebody marked the field's numbers as weighed and measured. All others are practice records, counted apart. | Made-up fields must never become evidence. | One list with a filter |
| E15 | Records are compared with the trips that were promised first, not with the last new plan. | Otherwise every re-plan would hide a broken promise. | The latest plan |
| E16 | The app does not learn on its own. A person runs `dry_test/fit.py` on a saved file. It needs 30 real pickups on 6 dates, and keeps the newest dates for the test. | A model that changes itself without a test cannot be trusted. | Silent updates |
| E17 | The coordinator confirms a record with a tick box. The page says that there is no login. | There is no server and no account, so this is only their word. | Pretending to check identity |
| E18 | Fire patterns are plain counts by ten days, season and nearest town. | They answer "when" and "where" without another model. | A new map module |
| E19 | The page says that fewer detections do not prove less burning. | Since about 2022 much burning happens after the satellite has passed. | A falling curve without the warning |
| E20 | No graph network, language model or camera was added for show. | None of them solves a problem here better than what exists. | Buzzwords |

**Changes after the independent review**

| # | Decision | Why |
|---|---|---|
| E21 | Labels do not count when a saved harvest is matched with the farm. | A harvest saved by the older version was deleted on the first visit, and marking a field as confirmed ended the harvest. |
| E22 | A real change of numbers asks first if a harvest is running. | Finished trips and reports must not disappear after one click. |
| E23 | A promised trip that would now lose money counts as affected. | The planner already dropped it, but the farmer was missing from the warning. |
| E24 | "No trip can run with the trucks you have" and "no workable plan is left" are two different texts. | The second one stood beside an offer that did work. |
| E25 | The app uses exactly the damp-day model that was tested. We also write down that the test years took part in choosing it. | The shipped one had been refitted on all years, and decision trees were better on the years meant for choosing. |
| E26 | 200 tight cases were added to the test of the goals. | In the first 400, "most farmers" and "balance" never differed from "most money", so they proved little. |
| E27 | Records are read again before each save. | Two open tabs could overwrite each other. |
| E28 | The table of all goals stays, even when all plans are the same. | For the example with the Day 4 truck they are. The page says so. |
| E29 | The question "Compare an extra truck on each day" also reads the chosen plan. | A random run found that the agent could stop with an error after an edit, or say that no plan works when one did. |

## Real straw data (2 January 2027)

| No. | Decision | Why |
|---|---|---|
| F1 | No trained straw moisture model in the app. The page says it waits for real field data. | From Haryana only five raw readings of one field were found, from Punjab none. The best open table (California, 28 usable samplings) gave no sure gain over a plain average. |
| F2 | The rules for a model were written down before the tests were run. | So that a good-looking number could not change the rules. |
| F3 | Averages, experiment levels and chart readings are never counted as observations or used to train. | Three moisture levels of an experiment are not three thousand fields. |
| F4 | Three samples from one field at one time count as one observation. | They share the same weather and straw. |
| F5 | The damp-day chance stays visible with a clear warning. Nothing was refitted. | It failed on 2026, the first season that had no part in choosing it. Changing it now would use up that test. It never changed a plan or advice. |
| F6 | `pipeline.py` never writes into the app. | A person must decide, after every rule is met. |
| F7 | The form for field measurements has a sample number. Future dates, impossible values and rows shifted by a decimal comma are refused. | Two samples can give the same reading, and `15,5` moved all later numbers by one column. |

## Final pass (2 January 2027)

| No. | Decision | Why |
|---|---|---|
| G1 | "Ask AI" is now "Ask agent". | The agent follows fixed rules. The old label could be read as a language model. |
| G2 | One link, "How StrawSlot works", opens a short introduction. It adds text, not a function. | The first screen gave an answer, but not the problem, the users or the method. |
| G3 | The screen says "demonstration", "simulation" and "synthetic" in place of "made-up". Each fact is said once per place. | Shorter and clearer. The meaning is the same. |
| G4 | The 150 benchmark answers are called "reference answers", not "the published best". | They come from our own separate solver. Nobody else published them. |
| G5 | The damp-day result says "Below baseline", not "Failed". | It says what was measured. The numbers and the warning stay. |
| G6 | No change to the planner, the checker, the ranking or the models. | Every test passed, so there was no reason. |
