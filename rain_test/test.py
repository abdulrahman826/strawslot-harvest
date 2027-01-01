"""Can a small model beat the calendar at predicting rain days? Train 2001-2016, choose on 2017-2020, then test once on 2021-2025.
A rain day has 2.5 mm or more. Season: 1 October to 30 November. Writes the chosen numbers to ../assets/rain.js."""
import json, os
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
here = os.path.dirname(os.path.abspath(__file__))
d = pd.read_csv(os.path.join(here, 'rain.csv'), dtype={'date': str}).sort_values(['town', 'date'])
d['when'] = pd.to_datetime(d.date); d['year'] = d.when.dt.year
d['season'] = (d.when - pd.to_datetime(d.year.astype(str) + '-10-01')).dt.days / 30  # months since 1 October
d['wet'] = (d.rain_mm >= 2.5).astype(int); g = d.groupby(['town', 'year'])
for c in ['pressure', 'humidity', 'temp']: d['d_' + c] = d[c] - g[c].shift(1)
for n in range(1, 5): d[f'next{n}'] = g.wet.shift(-n)
d = d.dropna(); d = d[(d.season >= 0) & (d.season < 61 / 30)]
parts = {'train': d[d.year <= 2016], 'choose': d[d.year.between(2017, 2020)], 'test': d[d.year >= 2021]}
fitdata = d[d.year <= 2020]
CAL, CHAIN = ['season'], ['season', 'wet']
WEATHER = CHAIN + ['humidity', 'pressure', 'temp', 'd_pressure', 'd_humidity', 'd_temp']
lr = lambda: make_pipeline(StandardScaler(), LogisticRegression())
gb = lambda: HistGradientBoostingClassifier(max_depth=3, learning_rate=.05, max_iter=80, min_samples_leaf=60, random_state=0)
def chain(data):
    """One model for tomorrow given today, rolled forward for days 2 to 4."""
    m = LogisticRegression().fit(data[CHAIN], data.next1)
    def p(rows, n):
        q = rows.wet.to_numpy(float)
        for k in range(n):
            s = rows.season.to_numpy() + k / 30
            dry, wet = (m.predict_proba(pd.DataFrame({'season': s, 'wet': v}))[:, 1] for v in (0, 1)); q = q * wet + (1 - q) * dry
        return q
    return m, p
def direct(make, cols):
    def build(data):
        ms = {n: make().fit(data[cols], data[f'next{n}']) for n in range(1, 5)}
        return ms, lambda rows, n: ms[n].predict_proba(rows[cols])[:, 1]
    return build
MODELS = {'Calendar only': direct(lr, CAL), 'Rain chain': chain, 'Weather, logistic': direct(lr, WEATHER), 'Weather, trees': direct(gb, WEATHER)}
brier = lambda p, y: float(np.mean((p - y) ** 2))
def table(train, rows, title):
    print(f'\n{title}: {len(rows)} town-days, {rows.wet.mean():.1%} rain days\nmodel                  ' + ''.join(f'  day {n}: skill  AUC ' for n in range(1, 5)) + ' all days')
    preds = {}
    for name, build in MODELS.items():
        _, p = build(train); preds[name] = [p(rows, n) for n in range(1, 5)]
        base = preds['Calendar only']; ys = [rows[f'next{n}'].to_numpy() for n in range(1, 5)]
        sk = [1 - brier(a, y) / brier(b, y) for a, b, y in zip(preds[name], base, ys)]
        tot = 1 - sum(map(brier, preds[name], ys)) / sum(map(brier, base, ys))
        print(f'{name:22s} ' + ''.join(f'  {s:12.1%} {roc_auc_score(y, a):5.2f} ' for s, a, y in zip(sk, preds[name], ys)) + f' {tot:6.1%}')
    return preds
table(parts['train'], parts['choose'], 'CHOOSE 2017-2020')
t = parts['test']; preds = table(fitdata, t, 'TEST 2021-2025 (refitted on 2001-2020)')
# Uncertainty: resample whole weeks, because neighbouring days and towns are not independent.
block = (t.year * 100 + (t.season * 30 // 7)).to_numpy(); ids = np.unique(block); rng = np.random.default_rng(0)
where = {b: np.flatnonzero(block == b) for b in ids}; y1 = t.next1.to_numpy()
boot = {m: [] for m in MODELS}
for _ in range(1000):
    i = np.concatenate([where[b] for b in rng.choice(ids, len(ids))]); b0 = brier(preds['Calendar only'][0][i], y1[i])
    for m in MODELS: boot[m].append(1 - brier(preds[m][0][i], y1[i]) / b0)
print('\nDay 1 skill on the test years, 95% range from resampling weeks')
for m in list(MODELS)[1:]: print(f'  {m:20s} {np.percentile(boot[m], 2.5):6.1%} to {np.percentile(boot[m], 97.5):6.1%}')
print('\nDoes the chain say what it means? Day 1, test years'); p1 = preds['Rain chain'][0]
for lo, hi in [(0, .02), (.02, .04), (.04, .1), (.1, 1)]:
    k = (p1 >= lo) & (p1 < hi)
    if k.sum(): print(f'  said {lo:.0%} to {hi:.0%}: average said {p1[k].mean():.1%}, happened {y1[k].mean():.1%}, {k.sum()} town-days')
m, _ = chain(fitdata)
out = {'base': round(float(m.intercept_[0]), 4), 'season': round(float(m.coef_[0][0]), 4), 'wet': round(float(m.coef_[0][1]), 4)}
open(os.path.join(here, '..', 'assets', 'rain.js'), 'w', newline='\n').write('/* Made by rain_test/test.py from NASA POWER data, 2001 to 2020. Do not edit. */\nglobalThis.RAIN = ' + json.dumps(out) + ';\n')
print('\nsaved', out)
