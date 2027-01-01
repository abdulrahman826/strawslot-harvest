"""Two parts, kept apart.
1. A TRAINED model: how likely is a damp day, when straw dries badly? Real weather (../rain_test/rain.csv, NASA POWER), five Punjab towns, 2001-2025.
   Train 2001-2016, choose on 2017-2020, then test on 2021-2025.
   Honest note: on 2017-2020 the trees scored a little better than the logistic model. The logistic model was kept after seeing the test table too, so its test score is probably a bit too good. Towns are also left out one by one.
   The air in this record gets damper over the years (average humidity 22% in 2001, 56% in 2021). A calendar learned from old years is then a weak opponent.
   So the fair comparison is "the coming day is like today" (Was today damp). Skill below is measured against that.
   Damp day = average humidity of 60% or more, or 2.5 mm of rain or more. The 60% is our own working definition, not a measured straw limit.
2. A PROTOTYPE, not a trained model: a drying curve fitted to three published averages from one field. It has never been tested on other fields.
Writes ../assets/dry.js."""
import json, os; os.environ.setdefault('LOKY_MAX_CPU_COUNT', '2')
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
here = os.path.dirname(os.path.abspath(__file__)); HUMID, RAIN, N = 60, 2.5, range(1, 5)
d = pd.read_csv(os.path.join(here, '../rain_test/rain.csv'), dtype={'date': str}).sort_values(['town', 'date'])
d['when'] = pd.to_datetime(d.date); d['year'] = d.when.dt.year
d['season'] = (d.when - pd.to_datetime(d.year.astype(str) + '-10-01')).dt.days / 30   # months since 1 October
d['wet'] = (d.rain_mm >= RAIN).astype(int); d['damp'] = ((d.humidity >= HUMID) | (d.wet == 1)).astype(int); d['h'] = d.humidity / 100
g = d.groupby(['town', 'year'])
for n in N: d[f'next{n}'] = g.damp.shift(-n)
d = d.dropna(); d = d[(d.season >= 0) & (d.season < 61 / 30)]
lr, gb = lambda: LogisticRegression(max_iter=1000), lambda: HistGradientBoostingClassifier(max_depth=3, learning_rate=.05, max_iter=80, min_samples_leaf=60, random_state=0)
# Columns use only what is known on the evening before Day 1.
MODELS = {'Calendar only': (lr, ['season']), 'Was today damp': (lr, ['season', 'damp']), 'Without humidity': (lr, ['season', 'wet']), 'With humidity today': (lr, ['season', 'wet', 'h']), 'Trees, same inputs': (gb, ['season', 'wet', 'h'])}
def fit(name, rows): make, cols = MODELS[name]; return {n: make().fit(rows[cols], rows[f'next{n}']) for n in N}
def guess(name, m, rows): return {n: m[n].predict_proba(rows[MODELS[name][1]])[:, 1] for n in N}
brier = lambda p, y: float(np.mean((p - y) ** 2)); Y = lambda rows, n: rows[f'next{n}'].to_numpy()
BASE = 'Was today damp'
def table(train, rows, title):
    print(f'\n{title}: {len(rows)} town-days, {rows.damp.mean():.1%} damp\nmodel                 ' + ''.join(f'  day {n}: skill  AUC' for n in N)); out = {}
    for name in MODELS:
        out[name] = guess(name, fit(name, train), rows)
    for name in MODELS: print(f'{name:21s} ' + ''.join(f'  {1 - brier(out[name][n], Y(rows, n)) / brier(out[BASE][n], Y(rows, n)):12.1%} {roc_auc_score(Y(rows, n), out[name][n]):4.2f}' for n in N))
    return out
print('Average humidity and share of damp days by year:', '  '.join(f'{y} {v.humidity:.0f}% {v.damp:.0%}' for y, v in d.groupby('year')[['humidity', 'damp']].mean().iterrows()))
old, choose, test, upto = d[d.year <= 2016], d[d.year.between(2017, 2020)], d[d.year >= 2021], d[d.year <= 2020]
table(old, choose, 'CHOOSE 2017-2020'); best = table(upto, test, 'TEST 2021-2025 (refitted on 2001-2020)'); USE = 'With humidity today'
# Whole weeks are resampled, because neighbouring days and towns share their weather.
block = (test.year * 100 + (test.season * 30 // 7)).to_numpy(); ids = np.unique(block); where = {b: np.flatnonzero(block == b) for b in ids}; rng = np.random.default_rng(0)
print(f'\n95% range of skill on the test years ({len(ids)} weeks resampled)'); span = {}
for name in ['Calendar only', 'Without humidity', USE, 'Trees, same inputs']:
    span[name] = []
    for n in N:
        y, s = Y(test, n), []
        for _ in range(1000): i = np.concatenate([where[b] for b in rng.choice(ids, len(ids))]); s.append(1 - brier(best[name][n][i], y[i]) / brier(best[BASE][n][i], y[i]))
        span[name].append([round(float(100 * v), 1) for v in np.percentile(s, [2.5, 97.5])])
    print(f'{name:21s}', span[name])
print('\nOne town left out: trained on the other four, 2001-2020, tested on this town, 2021-2025. Skill of', USE); towns = {}
for t in sorted(d.town.unique()):
    tr, te = upto[upto.town != t], test[test.town == t]; a, b = guess(USE, fit(USE, tr), te), guess(BASE, fit(BASE, tr), te)
    towns[t] = [round(100 * float(1 - brier(a[n], Y(te, n)) / brier(b[n], Y(te, n))), 1) for n in N]; print(f'{t:10s}', towns[t])
pool = np.concatenate([best[USE][n] for n in N]), np.concatenate([Y(test, n) for n in N]); low, high = pool[0] < .1, pool[0] >= .4
said = [round(float(100 * v), 1) for v in (pool[0][high].mean(), pool[1][high].mean(), pool[0][low].mean(), pool[1][low].mean())]; print('\nAll four days together, 40% or more: said, came true', said[:2], ' under 10%:', said[2:])
print('\nDo the chances come true? Test years.'); calib = {}
for n in N:
    p, y = best[USE][n], Y(test, n); calib[n] = [(round(float(100 * p[k].mean()), 1), round(float(100 * y[k].mean()), 1), int(k.sum())) for lo, hi in [(0, .05), (.05, .1), (.1, .2), (.2, .4), (.4, 1.01)] if (k := (p >= lo) & (p < hi)).sum()]
    print(f'day {n}: said, came true, town-days', calib[n])

# ---------- part 2: the drying curve ----------
# Mean and spread of rice straw moisture (% wet basis) on the day of harvest and 5 and 10 days later, 0.30 ha, 2021-22: doi 10.1038/s41598-024-67481-0
DAYS, MEAN, SD = np.array([0, 5, 10]), np.array([35, 24, 17.]), np.array([3.4, 2.2, 2.6]); rng = np.random.default_rng(1); ks = []
for _ in range(20000):
    m, floor = rng.normal(MEAN, SD), rng.uniform(8, 14)          # floor: moisture that straw in the open does not go below. An assumption.
    if (m > floor + 1).all(): ks.append(-np.polyfit(DAYS, np.log(m - floor), 1)[0])
slow, mid, fast = np.percentile(ks, [5, 50, 95]); print(f'\nDrying curve: {len(ks)} of 20000 draws used. Share of the gap closed each dry day: {1 - np.exp(-mid):.1%} (from {1 - np.exp(-slow):.1%} to {1 - np.exp(-fast):.1%})')

m = {USE: fit(USE, upto)}   # the app gets exactly the model that was tested: 2001-2020
coef = lambda v: [[round(float(x), 4) for x in [v[n].intercept_[0], *v[n].coef_[0]]] for n in N]
skill = [round(100 * (1 - brier(best[USE][n], Y(test, n)) / brier(best[BASE][n], Y(test, n))), 1) for n in N]
data = dict(humid=coef(m[USE]), skill=skill, span=span[USE],
    towns=towns, said=said, tested=len(test), trained=len(upto), damp=HUMID, curve=dict(slow=round(float(slow), 4), mid=round(float(mid), 4), fast=round(float(fast), 4), floor=[8, 14]))
open(os.path.join(here, '../assets/dry.js'), 'w', newline='\n').write('// Written by dry_test/test.py. humid: [base, season, rain today, humidity today] for Days 1 to 4. curve: a prototype from three published averages.\nglobalThis.DRY=' + json.dumps(data, separators=(',', ':')) + ';\n')
