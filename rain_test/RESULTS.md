# Can a small model predict rain days for the collection week?

**Short answer.** For the next day, somewhat. For days 2 to 4, hardly better than the calendar. The app therefore shows these chances as predictions, asks for a local forecast, and uses the forecast instead when one is entered.

## Setup

- **Data.** NASA POWER daily values (MERRA-2 rain, humidity, pressure, temperature) for Ludhiana, Amritsar, Bathinda, Patiala and Firozpur, 2001 to 2025. 10,250 rows, none missing. MERRA-2 is a weather model corrected with observations. It is **not** a rain gauge.
- **Rain day.** 2.5 mm or more. Season: 1 October to 30 November.
- **Split.** Train 2001–2016, choose the model on 2017–2020, refit on 2001–2020, then test on 2021–2025.
- **Score.** Skill is the drop in Brier score (mean squared error of a probability) against a model that knows only the calendar. 0% means no better than the calendar.

## Results on 2021–2025 (1,525 town-days)

| Model | Day 1 | Day 2 | Day 3 | Day 4 | All days | AUC, day 1 |
|---|---|---|---|---|---|---|
| Calendar only | 0% | 0% | 0% | 0% | 0% | 0.78 |
| **Rain chain** (used in the app) | 13.7% | 1.4% | 0.8% | 1.1% | 4.4% | 0.82 |
| Logistic model with humidity, pressure, temperature | 16.4% | 4.2% | 2.0% | 2.9% | 6.6% | 0.84 |
| Gradient-boosted trees, same inputs | 8.3% | 0.8% | -0.6% | 0.4% | 2.3% | 0.76 |

95% range for day 1, from resampling whole weeks: chain 5.2% to 19.7%, logistic 0.3% to 25.7%, trees -0.1% to 13.4%.

## Why the app uses the chain

The logistic weather model scored better, also on the choosing years (7.7% against 2.7% for day 1). It needs humidity, pressure and temperature readings that a coordinator does not have offline. The chain needs two things a person knows: the date, and whether it rained the day before. This is a choice for practical use, not because the chain predicts best.

## Weak points

- **It says too little when rain is likely.** Where the chain said 10% or more, its average was 22.0%, and rain came on 44.3% of those days (88 town-days). Where it said 2% to 4%, the average was 2.4%, and rain came on 4.3%. The test years were wetter than the training years.
- On the choosing years its day 1 skill was only 2.7%. The result changes a lot from period to period, because rain is rare in this season.
- The five towns often share one weather system, so there are fewer independent days than rows.
- It says nothing about the amount of rain or how long a field stays wet.
- The link from "rain day" to "no truck runs" is an assumption of the planner.

## Repeat it

`python rain_test/fetch.py` downloads the data, then `python rain_test/test.py` prints these tables and writes `assets/rain.js`. Needs pandas and scikit-learn.
