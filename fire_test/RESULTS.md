# Can we predict where straw will burn next?

**Yes, usefully. But a graph neural network (GNN) barely beats a one-line formula.**

## The test

- Data: NASA FIRMS, VIIRS S-NPP fire detections, 2012 to 2025, September to early December.
- Area: Punjab and nearby parts of neighbouring states, in squares of about 10 km (584 to 588 squares).
- Question: each evening, pick 10% of squares. How many of the next 3 days' detected fires fall inside them?
- Each year was predicted using earlier years only.

| Unseen year | Random | Best single rule | Combined rule, no AI | Tree model | Graph network | Perfect foresight |
|---|---|---|---|---|---|---|
| 2021 | 9.7% | 28.2% | 30.1% | 31.0% | 31.6% | 36.4% |
| 2022 | 9.9% | 33.4% | 35.3% | 36.6% | 37.1% | 43.8% |
| 2023 | 9.9% | 33.1% | 35.9% | 36.5% | 37.1% | 47.3% |
| 2024 | 9.8% | 30.3% | 34.5% | 34.6% | 34.8% | 54.5% |
| 2025 | 10.3% | 29.7% | 31.6% | 32.7% | 33.0% | 61.7% |

- Combined rule: (fires here in the last 7 days + 1)^a x (fires here on these dates in the last 2 years + 1)^b. The powers were chosen on the year before each test year.
- The graph network beats that rule by 0.3 to 1.8 points. It beats the tree model by 0.3 to 0.6 points, and in every year that gap could be chance.
- Check on made-up data: the test found a neighbour effect where one was planted (+2.5 points) and none where there was none (0.0).

## Limits

- **The satellite now misses many fires.** Since about 2022, burning has moved to late afternoon, after this satellite passes. Detections used here fell from 86,210 (2021) to 5,318 (2025). That is not proof that burning fell this much. Results for 2022 onward only cover fires the satellite saw.
- Weather was not used. Cloud and smoke can hide fires.
- The graph network is a simple one: neighbour averages over two steps, fed to a small neural network. A larger one might do better; that was not tested.
- It predicts areas, never a farmer or a field.
- It does not show that sending a truck would have stopped a fire.

Sources: [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/country/), [NASA on later burning](https://science.nasa.gov/earth/earth-observatory/new-timing-for-stubble-burning-in-india), [Jethva 2026](https://ntrs.nasa.gov/citations/20260005893)

## Repeat it

Put `viirs-snpp_<year>_India.csv` from NASA FIRMS in `dl/<year>.csv`, make a `keep` folder, then for each year 2012 to 2025 run `python filter.py <year>`. After that: `python test.py 2021` and `python rule.py 2021`. Needs Python with numpy, pandas and scikit-learn.
