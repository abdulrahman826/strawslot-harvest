# Rules, written before the tests were run (2 January 2027)

What was already known then: the straw tables had been copied by hand, so their values had been seen, and the damp-day scores for 2021 to 2025 were known. No model had been tried on the straw, and the weather of 2026 and of 1981 to 2000 had not been downloaded.

## A. Straw moisture (`pipeline.py`)
1. Only values measured on real straw count. Averages, experiment levels and values read off a chart are kept apart and never used to train.
2. One field sampling is one observation. Three samples from the same field at the same time are averaged, not counted as three.
3. Target: moisture of the loose straw, % wet basis.
4. Inputs: only what is known when the app is used: humidity, temperature, hour, and whether the straw is spread or in rows.
5. Compared: (a) the average of the training fields, (b) a laboratory curve from humidity to moisture, not fitted on these fields, (c) a line on humidity, (d) a ridge model on all four inputs.
6. Test: leave out one whole date at a time. Choosing between (c) and (d) happens inside the training dates only. Also: train on 1972, test on 1973.
7. The app may get a model only if ALL hold: 30 or more samplings on 10 or more dates; at least 2 places; rice straw in Punjab or Haryana among the held-out data; the error is smaller than every baseline, and the 95% range of that gain (whole dates resampled) is above zero.
8. A risk class (over 15%) is tested only if there are at least 10 samplings on each side of the limit.

## B. Damp-day model (`../dry_test/audit.py`)
1. The model in `assets/dry.js` is frozen. Nothing is refitted for the main answer.
2. Main test: October and November 2026, five towns. These days were never downloaded before.
3. Second test: 1981 to 2000, also never used. It is older, so it says less about today.
4. Measure: Brier skill against "the coming day is like today", fitted on 2001 to 2020, with a 95% range from resampled weeks.
5. Everything that looks into why Day 1 is weak is a diagnosis, not a new score.
