# StrawSlot

A cooperative has leftover straw in 12 fields, a few trucks and four days. If it can pay for **one more truck trip, which day should it book, and how much is that worth?**

## Run it

Double-click `index.html`. Nothing to install, and it works without internet. Keep the folder together.

## A three-minute demo

1. The first screen gives the answer: one extra truck on **Day 4**, worth up to **₹11,407**.
2. Choose **Your trucks now**, then **Extra truck, Day 4**. Straw collected goes from 43 t to 51 t. "What changes" shows why it works: Field J moves to Day 4, which frees a trip for Field K on Day 3.
3. Press **Play the harvest**.
4. Choose a field under "Left in the field" to see why it stays there.
5. Open **Harvest** and press **Report a problem**. Choose rain on Day 3. Fields I and K lose their pickup. Choose **Add one more truck on Day 4** to win Field I back. The helpers have messages ready in English, Hindi and Punjabi. Approve it, then press **Run Day 1**. Cleared fields turn into young wheat.
6. Open **Fires**, move the date, and tick **Show the fires that followed**.
7. Open **Money** to see when the advice fails: if straw is 5 points wetter, or if Day 4 is rained out.

## What is inside

| File | Job |
|---|---|
| `engine.js` | Checks inputs, finds the best plan, explains it. No screen code. |
| `app.js` | The Plan, Fields and Money pages, forms and files |
| `week.js` | The Harvest page: early warnings, re-planning, messages |
| `fires.js` | The Fires page: real NASA records from 2021 |
| `map.js` | Routes and moving trucks on the rendered farm |
| `style.css`, `index.html` | Look and page frame |
| `assets/` | Renders, truck and field positions, font, logo |
| `blender/scene.py` | Builds and renders the 3D farm and the region map from code |
| `fire_test/` | The fire prediction test, its results and the export for the Fires page |
| `decision.md` | Every choice and why |

## Check it

```
node tests/engine.test.cjs
node tests/week.test.cjs
```

This covers the 150 published benchmark answers, 400 random cases against a separate brute-force solver, the explanations, bad input and worst-case speed. The second file compares 1,445 new plans after rain, breakdowns and closed hubs with a separate brute-force search.

## Make the pictures again

Needs Blender 5.3, and Python with Pillow.

```
blender -b --factory-startup -P blender/scene.py -- map out
blender -b --factory-startup -P blender/scene.py -- wheat out
blender -b --factory-startup -P blender/scene.py -- region out
blender -b --factory-startup -P blender/scene.py -- truck out
blender -b --factory-startup -P blender/scene.py -- props out
python blender/pack.py out
```

## Limits

The farms, prices and plans are made up. Only the Fires page uses real records (NASA FIRMS, VIIRS S-NPP), and it does not feed the plan. The satellite misses many late-afternoon fires. The Hindi and Punjabi messages still need a check by a native speaker. StrawSlot has not been tried on a real farm, and it does not claim real savings or emission cuts. It handles 12 fields, 4 days and 2 hubs, with one load of up to 10 t per trip. It leaves out storage, loading time, traffic and mixed loads.

The Manrope font is used under the SIL Open Font License (`assets/Manrope-license.txt`).
