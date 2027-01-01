"""Independent check of the damp-day model in ../assets/dry.js. The model stays frozen. Rules: ../moisture_test/PROTOCOL.md, part B.
python audit.py --fetch   downloads the unseen days from NASA POWER into unseen.csv
python audit.py           prints the results"""
import csv, json, os, re, sys; os.environ.setdefault('LOKY_MAX_CPU_COUNT', '2')
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
here = os.path.dirname(os.path.abspath(__file__)); at = lambda *p: os.path.join(here, *p); N = range(1, 5)
if '--fetch' in sys.argv:
    sys.path.insert(0, at('../rain_test')); import fetch
    rows = [r for s, e in ((1981, 2000), (2026, 2026)) for t in fetch.TOWNS.items() for r in fetch.get(t, s, e)]
    with open(at('unseen.csv'), 'w', newline='') as f: csv.writer(f).writerows([['town', 'date', 'rain_mm', 'humidity', 'pressure', 'temp'], *rows])
    print(len(rows), 'rows,', sum(-999 in r for r in rows), 'with missing values'); raise SystemExit
def load(name):   # the same steps as in test.py
    d = pd.read_csv(name, dtype={'date': str}).sort_values(['town', 'date']); raw = len(d); d = d[(d.drop(columns=['town', 'date']) != -999).all(axis=1)]
    d['when'] = pd.to_datetime(d.date); d['year'] = d.when.dt.year; d['season'] = (d.when - pd.to_datetime(d.year.astype(str) + '-10-01')).dt.days / 30
    d['wet'] = (d.rain_mm >= 2.5).astype(int); d['damp'] = ((d.humidity >= 60) | (d.wet == 1)).astype(int); d['h'] = d.humidity / 100
    index = d.set_index(['town', 'when']).damp
    for n in N: d[f'next{n}'] = index.reindex(pd.MultiIndex.from_arrays([d.town, d.when + pd.Timedelta(days=n)])).to_numpy()   # by date, so a gap never shifts a label
    return raw, d.dropna()[lambda x: (x.season >= 0) & (x.season < 61 / 30)]
raw, d = load(at('../rain_test/rain.csv')); raw2, new = load(at('unseen.csv'))
DRY = json.loads(re.search(r'DRY=(.*);', open(at('../assets/dry.js'), encoding='utf8').read())[1])
upto, seen = d[d.year <= 2020], d[d.year >= 2021]; COLS = ['season', 'wet', 'h']
frozen = lambda x, n: 1 / (1 + np.exp(-(DRY['humid'][n - 1][0] + x[COLS].to_numpy() @ np.array(DRY['humid'][n - 1][1:]))))
like = {n: LogisticRegression(max_iter=1000).fit(upto[['season', 'damp']], upto[f'next{n}']) for n in N}
base = lambda x, n: like[n].predict_proba(x[['season', 'damp']])[:, 1]
mse = lambda p, y: float(np.mean((p - y) ** 2)); skill = lambda p, b, y: 1 - mse(p, y) / mse(b, y)
print(f'FILE: {raw} rows, {d.town.nunique()} towns. After the season and next-day filters: {len(d)} town-days = {len(upto)} for 2001-2020 + {len(seen)} for 2021-2025. {raw - len(d)} rows are only used to look ahead, or fall outside October and November.')
print('Rows on the same dates in five towns are not independent: average correlation of humidity between towns', round(float(d.pivot(index='when', columns='town', values='humidity').corr().to_numpy()[np.triu_indices(5, 1)].mean()), 2))
def score(x, title):
    print(f'\n{title}: {len(x)} town-days on {x.when.nunique()} dates, {x.damp.mean():.1%} damp, average humidity {x.humidity.mean():.0f}%')
    block = (x.year * 100 + (x.season * 30 // 7)).to_numpy(); ids = np.unique(block); where = {b: np.flatnonzero(block == b) for b in ids}; rng = np.random.default_rng(0)
    for n in N:
        y, p, b, s = x[f'next{n}'].to_numpy(), frozen(x, n), base(x, n), []
        for _ in range(1000): i = np.concatenate([where[k] for k in rng.choice(ids, len(ids))]); s.append(skill(p[i], b[i], y[i]))
        lo, hi = np.percentile(s, [2.5, 97.5]); one = len(set(y)) < 2
        print(f'day {n}: skill {skill(p, b, y):6.1%} (95% range {lo:.1%} to {hi:.1%}, {len(ids)} weeks)  AUC {float("nan") if one else roc_auc_score(y, p):.2f} against {float("nan") if one else roc_auc_score(y, b):.2f}  said {p.mean():.1%}, came true {y.mean():.1%}')
score(new[new.year == 2026], 'MAIN TEST, 2026, never seen before')
y26 = new[new.year == 2026]; part = y26[y26.when <= '2026-11-26']
print('Damp town-days in 2026: October', int(y26[y26.when.dt.month == 10].damp.sum()), 'November', int(y26[y26.when.dt.month == 11].damp.sum()))
print('Looked at afterwards, only dates whose next four days are all in November (December came from another NASA product, GEOS-IT):', ', '.join(f'day {n} {skill(frozen(part, n), base(part, n), part[f"next{n}"].to_numpy()):.1%}' for n in N))
score(new[new.year <= 2000], 'SECOND TEST, 1981-2000, never seen before'); score(seen, 'For comparison, 2021-2025, already seen')
print('\nWHY IS DAY 1 WEAK? A diagnosis on 2021-2025, not a score.')
def parts(p, y):   # Brier score = calibration error - sharpness + uncertainty, in ten groups
    g = np.minimum((p * 10).astype(int), 9); c = [(k.sum(), p[k].mean(), y[k].mean()) for v in range(10) if (k := g == v).any()]
    return sum(m * (a - b) ** 2 for m, a, b in c) / len(y), sum(m * (b - y.mean()) ** 2 for m, _, b in c) / len(y)
logit = lambda p: np.log(p / (1 - p)).reshape(-1, 1)
for n in N:
    y, p, b = seen[f'next{n}'].to_numpy(), frozen(seen, n), base(seen, n); (c1, r1), (c2, r2) = parts(p, y), parts(b, y)
    fix = [LogisticRegression(max_iter=1000).fit(logit(q), y).predict_proba(logit(q))[:, 1] for q in (p, b)]
    print(f'day {n}: calibration error {c1:.4f} against {c2:.4f}; sharpness {r1:.4f} against {r2:.4f}; skill {skill(p, b, y):.1%}, and {skill(*fix, y):.1%} if both were calibrated on these same years')
print('\nYear by year, refitted on all earlier years. Skill against "like today", refitted in the same way:')
for n in N:
    out = []
    for yr in range(2021, 2026):
        tr, te = d[d.year < yr], d[d.year == yr]; y = te[f'next{n}'].to_numpy(); q = [LogisticRegression(max_iter=1000).fit(tr[c], tr[f'next{n}']).predict_proba(te[c])[:, 1] for c in (COLS, ['season', 'damp'])]; out.append(f'{yr} {skill(*q, y):.1%}')
    print(f'day {n}:', '  '.join(out))
