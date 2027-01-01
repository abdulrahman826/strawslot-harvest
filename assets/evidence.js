// Written by tests/evidence.cjs from test output and records. Do not edit by hand.
globalThis.EVIDENCE = {
 "date": "2 January 2027",
 "items": [
  {
   "id": "benchmark",
   "title": "Benchmark plans equal the reference answers",
   "label": "Simulation",
   "big": "150 of 150",
   "files": "tests/schedules.json, tests/engine.test.cjs",
   "result": "All 150 plans have the same tonnes and kilometres as the reference plans of a separate solver.",
   "facts": [
    [
     "Where the cases come from",
     "Our own fixed benchmark file, made with a random generator."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "30 harvests, each with the trucks there are and with one more truck on each of four days: 150 plans."
    ],
    [
     "How it was tested",
     "The planner solves each case. The checker replays each plan."
    ],
    [
     "Compared with",
     "Best answers from a separate solver written in Python, stored in the file."
    ],
    [
     "Measured",
     "Tonnes collected, then kilometres, exactly equal."
    ],
    [
     "Result",
     "150 of 150 are equal."
    ],
    [
     "Limits",
     "Counts tonnes only. Money, moisture and crop rules are off here. Each case has 12 fields and 4 days."
    ],
    [
     "This shows",
     "The planner finds the best plan for these cases."
    ],
    [
     "This does not show",
     "That the cases look like real farms, or that a plan works in practice."
    ]
   ]
  },
  {
   "id": "random",
   "title": "Random harvests equal a full search",
   "label": "Simulation",
   "big": "400 of 400",
   "files": "tests/engine.test.cjs",
   "result": "In all 400 cases the planner found the same best money as trying every possibility.",
   "facts": [
    [
     "Where the cases come from",
     "Made by a fixed random generator inside the test."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "400 harvests with random dates, loads, moisture, prices, trucks and space."
    ],
    [
     "How it was tested",
     "A second program tries every possible plan. It shares no solver code with the planner."
    ],
    [
     "Compared with",
     "Brute force: the true best for each case."
    ],
    [
     "Measured",
     "Money left after costs, to within rounding."
    ],
    [
     "Result",
     "400 of 400 are equal."
    ],
    [
     "Limits",
     "At most 6 fields take part in each case, because trying every possibility gets too slow."
    ],
    [
     "This shows",
     "The planner is exact for money, with all rules switched on."
    ],
    [
     "This does not show",
     "That prices, yields or costs are right for a real cooperative."
    ]
   ]
  },
  {
   "id": "problems",
   "title": "Problems that broke a promised trip",
   "label": "Simulation",
   "big": "255",
   "files": "tests/week.test.cjs",
   "result": "255 of 500 random harvest weeks had a problem that stopped at least one promised trip. Each was noticed, and no unaffected farmer lost a pickup.",
   "facts": [
    [
     "Where the cases come from",
     "Made by a fixed random generator inside the test."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "500 random weeks with rain, breakdowns or closed hubs. In 255 of them a promised trip could no longer run."
    ],
    [
     "How it was tested",
     "After each report the app lists the trips that can no longer run. The test works out the same thing in its own way."
    ],
    [
     "Compared with",
     "The test's own day-by-day count of trucks and hub space."
    ],
    [
     "Measured",
     "Is a broken week noticed exactly when it is broken, and do unaffected farmers keep a pickup?"
    ],
    [
     "Result",
     "Right in all weeks that were tested, including the 255 harmful ones."
    ],
    [
     "Limits",
     "5 fields take part in each week. A problem covers a whole day. This counts weeks, not plans."
    ],
    [
     "This shows",
     "Harm is noticed, and promises to unaffected farmers are kept."
    ],
    [
     "This does not show",
     "How often such problems happen on real farms."
    ]
   ]
  },
  {
   "id": "replans",
   "title": "New plans equal a full search",
   "label": "Simulation",
   "big": "1,445 of 1,445",
   "files": "tests/week.test.cjs",
   "result": "All 1,445 new plans were as good as the best plan that a full search found.",
   "facts": [
    [
     "Where the cases come from",
     "The same random weeks as the problem test. This counts something else: every new plan that was offered."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "1,445 new plans: up to five for each week, one for each choice of an extra truck. Weeks without harm are included."
    ],
    [
     "How it was tested",
     "A second program tries every plan for the days that are left."
    ],
    [
     "Compared with",
     "Brute force under the same order: affected farmers first, then money, with ₹500 added for each trip that stays as promised."
    ],
    [
     "Measured",
     "The value of the plan under that order."
    ],
    [
     "Result",
     "1,445 of 1,445 are equal."
    ],
    [
     "Limits",
     "Several plans come from one week, so they are not independent cases."
    ],
    [
     "This shows",
     "Re-planning is exact, and puts affected farmers before money."
    ],
    [
     "This does not show",
     "That farmers or drivers would accept the new plan."
    ]
   ]
  },
  {
   "id": "combined",
   "title": "Several problems at once",
   "label": "Simulation",
   "big": "1,880 of 1,880",
   "files": "tests/week.test.cjs",
   "result": "With up to 6 problems at once, all 1,880 new plans were as good as the best plan that a full search found.",
   "facts": [
    [
     "Where the cases come from",
     "Made by a fixed random generator inside the test."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "1,880 new plans. In 301 random harvests the combination stopped a promised trip."
    ],
    [
     "How it was tested",
     "7 kinds of problems: rain, breakdowns, closed hubs, little space, wetter straw, earlier deadlines and long trips that cannot run. A second program tries every plan that is left."
    ],
    [
     "Compared with",
     "Brute force with its own formulas for money and limits."
    ],
    [
     "Measured",
     "The value of the plan, and the list of broken trips."
    ],
    [
     "Result",
     "1,880 of 1,880 are equal."
    ],
    [
     "Limits",
     "5 fields take part in each harvest. Several plans come from one harvest, so they are not independent cases."
    ],
    [
     "This shows",
     "Re-planning stays exact when problems come together."
    ],
    [
     "This does not show",
     "How often such combinations happen, or that the numbers fit a real farm."
    ]
   ]
  },
  {
   "id": "goals",
   "title": "Other goals equal a full search",
   "label": "Simulation",
   "big": "2,400 of 2,400",
   "files": "tests/engine.test.cjs",
   "result": "For four other goals on 600 random harvests, every plan was the best one for its goal.",
   "facts": [
    [
     "Where the cases come from",
     "The 400 random harvests of the money test, and 200 tighter ones in which big and small loads compete."
    ],
    [
     "Synthetic or real",
     "Synthetic."
    ],
    [
     "Number of cases",
     "600 harvests, four goals each: most farmers, safest deadlines, fewest km, balance."
    ],
    [
     "How it was tested",
     "A second program tries every possible plan and keeps the best for each goal."
    ],
    [
     "Compared with",
     "Brute force."
    ],
    [
     "Measured",
     "Farmers, spare days, kilometres and money, in the order of the goal."
    ],
    [
     "Result",
     "All are equal. Plans that differ from the plan for money, first set: most farmers 0, safest deadlines 56, fewest km 12, balance 0. Tighter set: most farmers 6, safest deadlines 61, fewest km 19, balance 5."
    ],
    [
     "Limits",
     "Where a goal gives the same plan as money, the case says little about that goal. That is so for most of the first set. At most 6 fields take part in each."
    ],
    [
     "This shows",
     "The other goals are solved exactly, under the same rules."
    ],
    [
     "This does not show",
     "Which goal is right. That is a decision for people."
    ]
   ]
  },
  {
   "id": "damp",
   "real": true,
   "title": "Damp days: worse than \"like today\" in 2026",
   "label": "Weather records",
   "big": "Below baseline",
   "files": "dry_test/audit_results.txt, dry_test/audit.py, dry_test/raw_results.txt",
   "result": "In October and November 2026, days that were never used before, the model was worse than \"tomorrow is like today\" on all four days.",
   "facts": [
    [
     "Where the cases come from",
     "NASA POWER daily weather for five towns in Punjab. The 2026 season was downloaded only after the rules of the test were written down."
    ],
    [
     "Synthetic or real",
     "Real dates and places, from a weather model corrected with observations. No straw was measured."
    ],
    [
     "Number of cases",
     "Trained on 6,100 town-days of 2001 to 2020. Newest test: 305 town-days of 2026, on 61 dates."
    ],
    [
     "How it was tested",
     "The model in the app was frozen. Nothing was fitted again."
    ],
    [
     "Compared with",
     "The coming day is like today."
    ],
    [
     "Measured",
     "Brier skill: how much smaller the average squared error is. Below zero is worse."
    ],
    [
     "Result",
     "2026: Day 1 -12.1%, Day 2 -19.6%, Day 3 -5.8%, Day 4 -8.1%. On 2021 to 2025 it had been -0.3%, 8.7%, 8.5%, 9.2%, but those years also helped to choose the model. On 1981 to 2000, older years that were never used, it was 14.4%, 8.4%, 6%, 6.9%."
    ],
    [
     "Limits",
     "One season is a small test: its weather comes in about nine weeks, and no day in November was damp. Only for Days 2 and 3 is the whole 95% range below zero. A damp day means average humidity of 60% or more, or 2.5 mm of rain. That limit is our own."
    ],
    [
     "This shows",
     "A model can look good on the years that helped to choose it, and fail on the next one."
    ],
    [
     "This does not show",
     "How wet straw is in a field. StrawSlot has no trained model of straw moisture."
    ]
   ]
  },
  {
   "id": "straw",
   "real": true,
   "title": "Real straw measurements: too few for a model",
   "label": "Field records",
   "big": "No model",
   "files": "moisture_test/REPORT.md, moisture_test/raw_results.txt",
   "result": "The best open table we found holds 28 usable samplings from California. No model was surely better than the plain average, so the app has none.",
   "facts": [
    [
     "Where the cases come from",
     "A report of the University of California, Davis, for the California Air Resources Board (ARB 1-101-1): rice fields in March 1972 and spring 1973."
    ],
    [
     "Synthetic or real",
     "Real straw, weighed and dried. Copied by hand from a printed table."
    ],
    [
     "Number of cases",
     "28 samplings of loose straw on 10 dates, all from one region. From Haryana only five samples of one field were found, and from Punjab none."
    ],
    [
     "How it was tested",
     "Every date was left out once. The choice between models used the other dates only."
    ],
    [
     "Compared with",
     "The average of the other fields, and a laboratory curve."
    ],
    [
     "Measured",
     "Average error in points of moisture."
    ],
    [
     "Result",
     "Average: 3.07 points. Model: 2.93 points. The gain may be anywhere from -1.24 to 1.42."
    ],
    [
     "Limits",
     "Old spring straw in California, on days that were dry enough to burn. It does not stand for fresh straw in Punjab."
    ],
    [
     "This shows",
     "That measured straw from Punjab and Haryana is the missing piece."
    ],
    [
     "This does not show",
     "That moisture cannot be predicted. With enough real measurements it may be."
    ]
   ]
  },
  {
   "id": "rain",
   "real": true,
   "title": "Better than the calendar for the next day",
   "label": "Weather records",
   "big": "13.7%",
   "files": "rain_test/raw_results.txt, rain_test/RESULTS.md",
   "result": "For the next day the rain model was 13.7% better than the calendar. For later days it was hardly better.",
   "facts": [
    [
     "Where the cases come from",
     "NASA POWER daily weather for five towns in Punjab, 2001 to 2025."
    ],
    [
     "Synthetic or real",
     "Real dates and places. The rain values come from a weather model corrected with observations (MERRA-2), not from rain gauges."
    ],
    [
     "Number of cases",
     "10,250 rows. Tested on 1,525 town-days in October and November of 2021 to 2025. 5.8% were rain days."
    ],
    [
     "How it was tested",
     "Trained on 2001 to 2020 only, then tested on the five later years."
    ],
    [
     "Compared with",
     "The usual chance of rain for that date."
    ],
    [
     "Measured",
     "Brier skill: how much smaller the average squared error is."
    ],
    [
     "Result",
     "Day 1: 13.7% (95% range 5.2% to 19.7%). Day 2: 1.4%. Day 3: 0.8%. Day 4: 1.1%. All days: 4.4%."
    ],
    [
     "Limits",
     "It says too little when rain is likely: where it said 22.0% on average, rain came on 44.3% of 88 town-days. A model with humidity and pressure scored better (16.4%) but needs instruments. The towns share weather, so the days are not independent."
    ],
    [
     "This shows",
     "A small gain over the calendar for the next day."
    ],
    [
     "This does not show",
     "That it is 13.7% accurate, that it beats a local forecast, or how wet a field will be."
    ]
   ]
  },
  {
   "id": "fires",
   "real": true,
   "title": "Of detected fires, in a tenth of the area",
   "label": "Satellite records",
   "big": "30.1 to 35.9%",
   "files": "fire_test/raw_results.txt, fire_test/RESULTS.md, assets/fire.js",
   "result": "A simple rule chose one tenth of the squares. They held 30.1% to 35.9% of the fires detected in the next three days. Random choice: about 10%.",
   "facts": [
    [
     "Source",
     "NASA FIRMS, active fire detections by the VIIRS instrument on the Suomi NPP satellite. Vegetation fires only."
    ],
    [
     "Synthetic or real",
     "Real satellite observations."
    ],
    [
     "Dates",
     "Study: seasons 2012 to 2025, September to early December. The map on the Fires page replays 75 evenings, 15 September 2021 to 28 November 2021."
    ],
    [
     "Area",
     "Punjab and nearby areas, 29.5° to 32.6° north and 73.8° to 77.0° east."
    ],
    [
     "Detections used",
     "2021: 86,210, 2022: 50,182, 2023: 33,459, 2024: 10,866, 2025: 5,318. Together 1,86,035 in the five test seasons. The table on the Fires page covers slightly different days and all squares, so its counts differ a little."
    ],
    [
     "Grouped in space",
     "Squares of 0.1 degree, about 10 km wide. 588 squares on the map, 59 chosen each evening."
    ],
    [
     "Grouped in time",
     "Counted per day. Each evening looks at the next three days."
    ],
    [
     "How it was tested",
     "Each season was predicted from earlier data only. The settings were chosen on the season before."
    ],
    [
     "Result by season",
     "2021: 30.1% (random 9.7%), 2022: 35.3% (random 9.9%), 2023: 35.9% (random 9.9%), 2024: 34.5% (random 9.8%), 2025: 31.6% (random 10.3%)."
    ],
    [
     "Limits",
     "The satellite passes at fixed times and misses short fires and most late-afternoon burning. Cloud and smoke hide fires. Fewer detections do not prove fewer fires. A 10 km square cannot show a single field."
    ],
    [
     "This shows",
     "Recent and earlier fires help to point to areas where more fires will be detected."
    ],
    [
     "This does not show",
     "That any collection plan prevented burning. StrawSlot has not been shown to prevent a fire."
    ]
   ]
  },
  {
   "id": "next",
   "real": true,
   "title": "Punjab plot records: a possible next test",
   "label": "Not tested yet",
   "big": "Next",
   "files": "none in this app",
   "result": "Nothing has been tested with this data. It is a possible next step, not evidence.",
   "facts": [
    [
     "Source",
     "CIMMYT: \"Plot-level datasets for groundtruthing and satellite detection of tillage operations, Punjab (India)\", released in March 2024. <a href=\"https://hdl.handle.net/11529/10548905\" target=\"_blank\" rel=\"noopener\">hdl.handle.net/11529/10548905</a>"
    ],
    [
     "What we read",
     "Only the public description. The data files were not downloaded, because that means accepting terms of use."
    ],
    [
     "What it holds",
     "Surveys of wheat plots: plot positions, farmer answers and direct observations, made to recognise tillage types and straw burning from space."
    ],
    [
     "Where and when",
     "Punjab. Wheat sowing seasons of 2021 and 2022, with different farmers in each. Plots were not chosen at random."
    ],
    [
     "Sowing and tillage dates",
     "Not confirmed. The public description does not say if each plot has a date."
    ],
    [
     "How it could help",
     "If dates are recorded, they could show how many days farmers really have between rice harvest and wheat sowing."
    ],
    [
     "What would still be needed",
     "Harvest and baling dates, straw moisture over time, space at the hubs, truck trips, and the day each field had to be clear."
    ],
    [
     "This does not show",
     "Anything about StrawSlot's plans. The data is not used in the app, and it was not mixed with other data."
    ]
   ]
  }
 ]
};
