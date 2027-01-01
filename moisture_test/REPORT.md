# Real straw moisture data: what exists, and what it can support

2 January 2027. Rules written before the tests: [PROTOCOL.md](PROTOCOL.md). Output of the programs: [raw_results.txt](raw_results.txt) and [../dry_test/audit_results.txt](../dry_test/audit_results.txt).

**Conclusion.** No adequate open dataset was found for predicting straw moisture in Punjab or Haryana. StrawSlot therefore has **no trained moisture model**. This part is waiting for real field data. The program that checks and tests such data is ready. The separate weather model, the chance of a damp day, scored worse than "tomorrow is like today" in its first independent season.

All moisture values are % wet basis: water divided by the weight of the wet straw.

## 1. Datasets that were checked

**Real single measurements (the only ones that count as observations)**

| Source | What it holds | Place and time | Method | Reuse |
|---|---|---|---|---|
| California Air Resources Board, Project 1-101-1, University of California, Davis, 1973. [PDF](https://ww2.arb.ca.gov/sites/default/files/classic/research/apr/past/1-101-1.pdf), PDF pages 45 and 46 | 30 samplings of loose rice straw. 24 from 1972 have 64 single samples. 6 from 1973 are printed as averages only. 29 have humidity and temperature. Also 67 readings of standing stubble | California, 9 dates in March 1972 and 3 dates in spring 1973. Variety not given for these fields | 1972: dried in an oven. 1973: "a different method" | Public report. No licence text found |
| Thesis 2016AE05M, CCS Haryana Agricultural University. [PDF](https://krishikosh.egranth.ac.in/server/api/core/bitstreams/61a2fa36-f0c8-49a6-ae4b-1318509c0331/content), Appendix B-3 | **5** samples with weights before and after drying | Hisar, Haryana. One field, 15 days after harvest. Variety HKR 126, loose straw. Date and weather not given | Dried in an oven | No open licence seen. The same five values appear again in doi 10.56042/jsir.v82i08.3162 and are counted once |

**Published summaries. These are not observations, and none was used for training**

| Source | Value | Kind |
|---|---|---|
| [Forage Research 45(4), 328-334](https://forageresearch.in/wp-content/uploads/2020/03/328-334.pdf) (your first lead). Ludas village, Hisar, **Haryana**, not Punjab. Pusa-44, loose straw | 20.8, 34.4 and 50.2% | Three experiment levels |
| [CEEW 2025](https://www.ceew.in/sites/default/files/ceew-can-india-make-its-biomass-supply-chain-more-effective-for-web.pdf) (your second lead), Figure 8. CC BY-NC 4.0 | Bales: 40, 30, 30, 30, 25, 20 and 15% | Averages reported by seven companies, not measured by the authors |
| [Environmental Research Letters, doi 10.1088/1748-9326/aa751d](https://doi.org/10.1088/1748-9326/aa751d) (your third lead). Hanoi, Vietnam. CC BY 3.0 | None | Moisture was measured with a meter, but no values were published |
| [Forage Research 46(1), 84-87](https://forageresearch.in/wp-content/uploads/2020/07/84-87.pdf). Haryana, PB-1509, 12 to 16 November 2019 | 22 to 28% | Range only |
| [doi 10.1038/s41598-024-67481-0](https://doi.org/10.1038/s41598-024-67481-0). Bhopal, one 0.30 ha field | 35, 24 and 17% after 0, 5 and 10 days | Averages. Raw data from the authors on request |
| [doi 10.1038/s41598-023-32148-9](https://doi.org/10.1038/s41598-023-32148-9) | 22 to 30% | Range only |
| [Thesis, UAS Raichur](https://krishikosh.egranth.ac.in/server/api/core/bitstreams/b1871b61-a037-4206-9c26-080c47cbfba6/content), Karnataka | 12, 16 and 20% | Three set levels |
| doi 10.56093/ijas.v86i6.59001 (round balers) and doi 10.56093/ijas.v91i1.110933 (PAU Ludhiana, bales used as mulch). Read only in part | About 18 to 21%, and 9 to 13% | Ranges |

**Archives searched:** Zenodo, Dryad, Figshare, DataCite (which also lists Harvard Dataverse), OpenAlex, KrishiKosh and the web. Limits of the search: Harvard's own search refused our requests, some Zenodo searches failed, Mendeley Data could not be searched, and a few papers were blocked. So "none found" does not mean "none exists". Theses and project files at PAU, CCS HAU and ICAR are the most likely place.

## 2. Statistics of the real measurements

One number per field sampling, % wet basis.

| Group | Number | Mean | Median | SD | Min | Max |
|---|---|---|---|---|---|---|
| California, loose, spread out | 12 | 8.8 | 8.2 | 3.0 | 5.3 | 15.1 |
| California, loose, in rows | 10 | 12.0 | 12.0 | 4.5 | 6.5 | 22.6 |
| California, loose, raked | 8 | 10.1 | 10.0 | 2.8 | 6.6 | 13.4 |
| **California, all loose straw** | **30** | **10.2** | **10.0** | **3.7** | **5.3** | **22.6** |
| of these, March 1972 | 24 | 10.0 | 8.8 | 4.0 | 5.3 | 22.6 |
| of these, spring 1973 | 6 | 10.8 | 10.0 | 1.7 | 9.0 | 13.0 |
| California, standing stubble | 24 | 29.2 | 29.2 | 9.4 | 15.0 | 48.4 |
| **Haryana, loose, one field, single samples** | **5** | **21.0** | **21.1** | **1.4** | **19.1** | **22.9** |
| **Punjab** | **0** | | | | | |

Bales and stored straw: no raw measurements found.

One more real record, read from a chart (about one point of reading error) and not used to train: in California in March 1973, spread straw went from about 10% at 16:00 to about 49% at 06:00 the next morning, and back to about 10% by 11:00. **A moisture number without the hour it was measured means little.**

## 3. Data quality

- **Units:** all sources used here are wet basis. The five Haryana percentages were calculated again from the printed weights and agree.
- **Missing:** 11% of the single samples of 1972 are missing. Humidity, temperature and hour are missing for 3% of the samplings. Rain before sampling and days since harvest are missing for all of them.
- **Duplicates:** none in the table. The five Haryana values were published twice and are counted once.
- **Copying:** the table was copied by eye from a scan that prints it twice, in two unit systems. Our averages agree with the printed ones within 0.15 points, except for burn 7, where the authors left out one sample of 28.01% and we kept it. One humidity value is hard to read (46 or 48).
- **Different methods:** 1972 and 1973 differ, so a comparison of the years is also a comparison of methods.
- **Stages are kept apart:** standing stubble, loose straw and bales are never mixed. Only loose straw was used for the model test.
- **Selection:** only fields dry enough to burn were sampled, in spring, with old weathered straw. This is not fresh straw in October in Punjab.
- **Samples in one field differ** by a typical SD of 3.8 points. One reading per field is not enough.

## 4. Model evaluation

### Straw moisture

28 samplings on 10 dates could be used. Each date was left out once, and the choice between models used the other dates only.

| Method | MAE | RMSE | R² | Train 1972, test 1973 (only 6): MAE |
|---|---|---|---|---|
| Average of the other fields | 3.07 | 3.92 | -0.15 | 1.24 |
| Laboratory curve, not fitted on these fields | 2.74 | 3.58 | 0.04 | 2.49 |
| Line on humidity | 2.92 | 3.58 | 0.04 | 2.66 |
| Ridge, four inputs | 2.65 | 3.70 | -0.03 | 1.12 |
| **The model chosen inside the training dates** | **2.93** | **3.85** | **-0.11** | **2.66** |

The gain over the plain average is 0.14 points, and may be anywhere from -1.24 to 1.42. Ridge has the lowest MAE in the table, but picking it now would mean choosing with the test. Precision, recall and F1 are not given: only 2 samplings were above 15%.

**Decision: no model.** Four rules fail: 28 samplings instead of 30, one place instead of two, no measured straw from Punjab or Haryana with weather, and no certain gain.

### The existing weather model (chance of a damp day)

This model predicts weather, not straw. Its labels were never mixed with straw measurements.

- **Count:** the file has 10,250 rows: 5 towns, 82 days a year, 20 September to 10 December, 2001 to 2025. No duplicates and no missing values. 6,100 town-days (2001 to 2020) trained it and 1,525 (2021 to 2025) tested it. The other 2,625 rows lie outside October and November and only supply the days that follow.
- **Not independent:** humidity in the five towns moves together (average correlation 0.92). 1,525 town-days are 305 dates.
- **The leak in the choice:** decision trees were better on the years meant for choosing (2017 to 2020). The logistic model was kept after the test years had been seen. So 2021 to 2025 is not an independent test.
- **Independent test:** the model was frozen and tested on days that nobody had downloaded before.

| Brier skill against "like today" (above zero is better) | Day 1 | Day 2 | Day 3 | Day 4 |
|---|---|---|---|---|
| **October and November 2026, 305 town-days** | **-12.1%** | **-19.6%** | **-5.8%** | **-8.1%** |
| 95% range, whole weeks resampled | -52.4 to 3.8 | -41.7 to -10.8 | -26.4 to -2.3 | -28.3 to 2.1 |
| 1981 to 2000, 6,100 town-days | 14.4% | 8.4% | 6.0% | 6.9% |
| 2021 to 2025, already seen | -0.3% | 8.7% | 8.5% | 9.2% |

One season is a small test: nine weeks, and all 59 damp town-days fell in October. Only Days 2 and 3 are clearly below zero. The good result on 1981 to 2000 comes from much drier years (3.8% damp, against 19.3% in 2026). Together: the model does not work reliably under today's conditions.

- **Why Day 1 was weak on 2021 to 2025:** the model separates damp from dry days well (AUC 0.94 against 0.90), but its chances are too low. It said 28.8% on average, and 40.4% came true. It learned from drier years. If both methods had been calibrated on those same years, the Day 1 skill would have been 10.8% instead of -0.3%. That is an explanation made with hindsight, not a score. For Days 2 to 4 it is the other way round: part of their good score was there because "like today" was calibrated even worse.
- **Why the record gets damper** is not known. It may be the weather, irrigation, or the NASA product itself (MERRA-2, a weather model).
- **Source of 2026:** October and November come from MERRA-2, like the older years. The first days of December come from another NASA product, GEOS-IT. Leaving out the dates that look into December changes no score by more than 0.2 points.

## 5. Limits

- The data search was not complete (section 1).
- The rain model of the app was not tested on 2026 here. Only the damp-day model was.
- The laboratory curve was read from a chart. It is for weathered straw at 22 °C.
- 28 samplings on 10 dates cannot show that moisture is impossible to predict. They only show that this table does not prove it.
- "Damp" (average humidity of 60% or more, or 2.5 mm of rain) is our own definition. Nobody has shown that it matches wet straw.
- The drying range in the app is a prototype from three published averages of one field. It has not been tested on other fields.

## 6. What is in the application

| Part | Status |
|---|---|
| Trained model of straw moisture | **Does not exist. Waiting for real field data.** The Fields page says so |
| Program to check, describe and test measurements (`pipeline.py`) | Works. Tested with invented numbers, and run on the real tables above |
| Form for new measurements (`field_form.csv`) | Ready and empty. The records of the Harvest page use another form and are not converted |
| Export of a moisture model to the browser, with its uncertainty | Not built, because there is no model to export |
| Chance of a damp day | Runs, with a clear warning. It changes no plan and no advice, and a test checks that |
| Drying range (prototype) | Runs, marked as a prototype. It leads to "Measure before loading", never to a changed plan |
| Measured moisture | Always decides. No prediction replaces an entered or measured number |

## 7. Recommendations for a pilot with a farmer organisation

The sizes below are our judgement, except where a measured reason is given.

1. **Ask first.** Ask PAU, CCS HAU and ICAR-CIAE for their raw readings. The authors of the Bhopal study offer theirs on request.
2. **Collect:** about 60 fields in at least 6 villages, in both Punjab and Haryana, over at least 15 dates. Visit each field at least twice: after harvest and on the day of collection.
3. **At each visit:** take five samples from different spots, mix nothing, and number them 1 to 5 in the form. Samples in one field differed by about 3.8 points, so an average of five is still uncertain by about 1.7 points.
4. **Write down:** hour, stage (standing, loose, rows, bale), variety, harvest date, rain in the last three days, humidity and temperature on the spot, method. Measure at the same hours, because moisture changes by tens of points within a day.
5. **Check the meter:** dry every tenth sample in an oven.
6. **At the hub:** record the weight, the measured moisture, and whether the load was accepted.
7. **Keep one village and the last dates apart** from the start. Use them once, at the end.
8. Run `python moisture_test/pipeline.py my_fields.csv`. If a rule fails, keep measuring. Until then a moisture meter at the field is the right tool.
