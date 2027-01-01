# Straw readiness: what was trained, what is only a prototype

## 1. Trained: chance of a damp day

- Data: `rain_test/rain.csv`. NASA POWER daily weather (MERRA-2, a weather model corrected with observations), five Punjab towns, 2001 to 2025, October and November.
- Label: a damp day has average humidity of 60% or more, or 2.5 mm of rain or more. The 60% is our own working definition. It is not a measured limit for straw.
- Model: logistic regression for each of Days 1 to 4. Inputs: date, rain today, humidity today.
- Split by time: first trained on 2001 to 2016 and compared on 2017 to 2020, then refitted on 2001 to 2020 and tested on 2021 to 2025. The app uses exactly this tested model. Every town was also left out once.
- Fair opponent: "the coming day is like today". The calendar is a weak opponent here, because the record gets damper over the years (22% average humidity in 2001, 56% in 2021). We do not know if that is the weather or the data product.

| Test 2021 to 2025, 1,525 town-days | Day 1 | Day 2 | Day 3 | Day 4 |
|---|---|---|---|---|
| Logistic with humidity, Brier skill against "like today" | -0.3% | 8.7% | 8.5% | 9.2% |
| 95% range, whole weeks resampled | -8.7 to 6.7% | 4.1 to 13.0% | 5.4 to 11.5% | 6.2 to 11.9% |
| Decision trees, same inputs | 14.1% | 3.9% | 3.4% | 4.2% |
| Without humidity | -126.4% | -56.2% | -40.2% | -32.3% |

| Comparison years 2017 to 2020 | Day 1 | Day 2 | Day 3 | Day 4 |
|---|---|---|---|---|
| Logistic with humidity | 1.3% | 0.5% | 1.6% | 3.9% |
| Decision trees, same inputs | 5.7% | 1.5% | 2.4% | 5.8% |

**The choice was not clean.** On the comparison years the trees were better on all four days. The logistic model was kept because it is four numbers per day, easy to read and to run in the browser, and because it did better on Days 2 to 4 of the test years. So the test years took part in the choice, and its test scores are probably a little too good. Only new years can settle it.

**New years have now settled it: the model is not good enough.** `audit.py` tested the frozen model on October and November 2026, which nobody had used before (rules written first: `../moisture_test/PROTOCOL.md`).

| Brier skill against "like today" | Day 1 | Day 2 | Day 3 | Day 4 |
|---|---|---|---|---|
| 2026, never used, 305 town-days | -12.1% | -19.6% | -5.8% | -8.1% |
| 95% range | -52.4 to 3.8% | -41.7 to -10.8% | -26.4 to -2.3% | -28.3 to 2.1% |
| 1981 to 2000, never used, 6,100 town-days | 14.4% | 8.4% | 6.0% | 6.9% |

The app now says that this chance is not reliable. It never changed a plan. The full account is in `../moisture_test/REPORT.md`, section 4.

Without humidity the model is much worse than "like today", so the app gives no prediction when nobody enters the humidity.

Weakness: high chances come out too low. Days given 40% or more (57.9% on average) were damp 86.8% of the time. Days given under 10% (5.6% on average) were damp 4.5% of the time.

## 2. Prototype, not a trained model: the drying curve

No open dataset of rice straw moisture over time was found for Punjab. The search and the few real measurements that exist are described in `../moisture_test/REPORT.md`.
The curve is fitted to three published averages from one 0.30 ha field outside Punjab (black cotton soil, 2021 to 2022): 35%, 24% and 17% moisture, each about five days apart (doi 10.1038/s41598-024-67481-0). Raw data is available from the authors on request only.
Assumed by us: straw in the open does not dry below 8 to 14%, damp days give no drying, and very dry straw takes some moisture back.
It gives a range. It was never tested on other fields, and it never changes a plan.

## 3. What real data is needed

For each field: crop and harvest date; straw moisture on Day 1 and on the day of collection, measured with a meter; weight at the hub; rain and humidity between the two days; did the hub accept it.
The Harvest page saves records in this form. `fit.py` fits the middle curve and the low end of the range again from 30 or more real pickups on at least 6 dates, tests them on the newest dates, and refuses to run with less.
