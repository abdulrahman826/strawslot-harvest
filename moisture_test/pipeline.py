"""Real straw moisture: check the file, describe it, test a model on it. Rules: PROTOCOL.md, part A.
python pipeline.py                 the published measurements in this folder
python pipeline.py my_fields.csv   your own measurements, one row per sample, columns as in field_form.csv
python pipeline.py --selfcheck     tests this program with invented numbers; they prove nothing about straw
It only prints. It never writes a model into the app: a person decides, and only if every rule is met."""
import csv, os, sys
from collections import Counter, defaultdict
from datetime import date
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); at = lambda n: os.path.join(here, n)
STAGES = {'standing', 'loose', 'spread', 'rows', 'raked', 'bale', 'stored'}; REGIONS = {'Punjab', 'Haryana'}; LIMIT = 15
NUMBERS = {'hour': (0, 24), 'humidity': (0, 100), 'temp_c': (-5, 55), 'rain_3d_mm': (0, 500), 'days_since_harvest': (0, 365)}
read = lambda p: list(csv.DictReader(open(p, encoding='utf-8-sig', newline='')))
def check(rows):
    """Returns clean samples and the reasons why others were refused. Everything becomes % wet basis."""
    good, bad, seen = [], [], set()
    for i, r in enumerate(rows, 2):
        extra = None in r; r = {k: (v or '').strip() for k, v in r.items() if k}; why = None
        try:
            m = float(r['moisture']); day = date.fromisoformat(r['date'])
            if extra: why = 'too many cells: write 15.5, not 15,5'   # a comma would move all later numbers by one column
            elif not 0 < m < float('inf'): why = f'moisture {m:.1f}% is not possible'
            elif day > date.today(): why = 'the date is in the future'
            elif r['basis'] not in ('wet', 'dry'): why = 'basis must be wet or dry'
            elif r['stage'] not in STAGES: why = 'unknown stage'
            elif not r['field'] or not r['place'] or not r['method'] or not r['source']: why = 'field, place, method or source is missing'
            if not why and r['basis'] == 'dry': m = 100 * m / (100 + m)          # dry basis to wet basis
            if not why and not 1 <= m <= 90: why = f'moisture {m:.1f}% is not possible'
            x = {k: float(r[k]) if r.get(k) else None for k in NUMBERS}
            if not why: why = next((f'{k} is out of range' for k, (lo, hi) in NUMBERS.items() if x[k] is not None and not lo <= x[k] <= hi), None)
            key = tuple(r.get(k) for k in ('field', 'date', 'hour', 'stage', 'sample'))
            if not why and key in seen: why = 'this sample is already in the file: give each sample of a field its own number'
            if not why: seen.add(key)   # a refused row does not block its corrected copy
        except (ValueError, KeyError) as e: why = f'cannot be read: {e}'
        if why: bad.append((i, why))
        else: good.append({**r, **x, 'moisture': m})
    return good, bad
def samplings(good):   # rule 2: one field at one time is one observation
    g = defaultdict(list)
    for r in good: g[r['field'], r['date'], r['hour'], r['stage']].append(r)
    return [{**v[0], 'moisture': float(np.mean([r['moisture'] for r in v])), 'n': len(v)} for v in g.values()]
def describe(title, v):
    v = np.array(v, float); print(f'{title:44s} n={len(v):3d}  mean {v.mean():5.1f}  median {np.median(v):5.1f}  SD {v.std(ddof=1) if len(v) > 1 else float("nan"):4.1f}  min {v.min():5.1f}  max {v.max():5.1f}')
LAB = sorted((float(r['humidity']), float(r['moisture'])) for r in read(at('lab_curve.csv')) if r['run'] == 'drying')
lab = lambda x: np.interp([r['humidity'] for r in x], *zip(*LAB))
WIDE = [lambda r: r['humidity'], lambda r: r['temp_c'], lambda r: r['hour'], lambda r: float(r['stage'] != 'spread')]
def ridge(tr, te, cols, penalty):
    a, b = (np.array([[f(r) for f in cols] for r in x], float) for x in (tr, te)); y = np.array([r['moisture'] for r in tr]); mu, sd = a.mean(0), a.std(0) + 1e-9; a, b = (a - mu) / sd, (b - mu) / sd
    return y.mean() + b @ np.linalg.solve(a.T @ a + penalty * np.eye(len(cols)), a.T @ (y - y.mean()))
truth = lambda x: np.array([r['moisture'] for r in x]); mae = lambda p, y: float(np.mean(np.abs(p - y)))
mean, line, wide = (lambda tr, te: np.full(len(te), truth(tr).mean())), (lambda tr, te: ridge(tr, te, WIDE[:1], 1e-6)), (lambda tr, te: ridge(tr, te, WIDE, 3.0))
def without(x, key, f):   # every group is predicted by a model that never saw it
    out = np.zeros(len(x))
    for k in {r[key] for r in x}:
        i = [n for n, r in enumerate(x) if r[key] == k]; out[i] = f([r for r in x if r[key] != k], [x[n] for n in i])
    return out
chosen = lambda tr, te: min((line, wide), key=lambda f: mae(without(tr, 'date', f), truth(tr)))(tr, te)   # the choice sees training dates only
MODELS = {'Average of the other fields': mean, 'Laboratory curve, not fitted': lambda tr, te: lab(te), 'Line on humidity': line, 'Ridge, four inputs': wide, 'Chosen inside the training dates': chosen}
def report(p, y): return f'MAE {mae(p, y):4.2f}  RMSE {np.sqrt(np.mean((p - y) ** 2)):4.2f}  R2 {1 - np.sum((p - y) ** 2) / np.sum((y - y.mean()) ** 2):5.2f}'
def test(x):
    """Rules 3 to 8. Returns the reasons why the app may NOT get a model; an empty list means every rule is met."""
    full = [r for r in x if r['stage'] in ('loose', 'spread', 'rows', 'raked') and None not in (r['humidity'], r['temp_c'], r['hour'])]; dates = sorted({r['date'] for r in full}); no = []
    print(f'\nMODEL TEST: {len(full)} samplings of loose straw with humidity, temperature and hour, on {len(dates)} dates, {len({r["place"] for r in full})} place(s)')
    if len(dates) < 4: return [f'{len(full)} usable samplings on {len(dates)} dates: too few to test anything']
    y = truth(full); out = {k: without(full, 'date', f) for k, f in MODELS.items()}; print('Each date left out once')
    for k, p in out.items(): print(f'  {k:34s}', report(p, y))
    rng, best, where = np.random.default_rng(0), out['Chosen inside the training dates'], {d: [i for i, r in enumerate(full) if r['date'] == d] for d in dates}; gains = []
    for b in list(MODELS)[:2]:
        s = []
        for _ in range(2000): i = np.concatenate([where[d] for d in rng.choice(dates, len(dates))]); s.append(mae(out[b][i], y[i]) - mae(best[i], y[i]))
        lo, hi = np.percentile(s, [2.5, 97.5]); gains.append(lo); print(f'  Gain over "{b}": {mae(out[b], y) - mae(best, y):.2f} points, 95% range {lo:.2f} to {hi:.2f}')
    years = sorted({r['date'][:4] for r in full})
    if len(years) > 1:
        tr, te = [r for r in full if r['date'][:4] < years[-1]], [r for r in full if r['date'][:4] == years[-1]]; print(f'Trained before {years[-1]} ({len(tr)}), tested on {years[-1]} ({len(te)})')
        for k, f in MODELS.items(): print(f'  {k:34s}', report(f(tr, te), truth(te)))
    wet = int((y > LIMIT).sum())
    print(f'Risk class over {LIMIT}%: {wet} samplings above, {len(y) - wet} at or below.', 'Enough to test a class later.' if min(wet, len(y) - wet) >= 10 else 'No precision, recall or F1: fewer than 10 on one side.')
    if len(full) < 30 or len(dates) < 10: no.append(f'needs 30 samplings on 10 dates, has {len(full)} on {len(dates)}')
    if len({r['place'] for r in full}) < 2: no.append('needs 2 places, has 1')
    if not any(r['region'] in REGIONS for r in full): no.append('no measured straw from Punjab or Haryana with weather')
    if min(gains) <= 0: no.append('the gain over the simple baselines is not certain')
    return no
def published():
    x = []
    for r in read(at('field_burns.csv')):
        for stage, cols in ((r['lay'], ('s1', 's2', 's3')), ('standing', ('b1', 'b2', 'b3'))):
            vals = [r[c] for c in cols if r[c]] or ([r['printed_avg']] if stage != 'standing' else [])
            x += [dict(field=f"burn {r['id']}", place='California', region='California', date=r['date'], hour=r['hour'], stage=stage, method='air oven' if r['s1'] or r['s2'] else 'other, average only', basis='wet', moisture=v, sample=str(i), humidity=r['humidity'], temp_c=r['temp_c'], source='ARB 1-101-1') for i, v in enumerate(vals)]
    return x
def main(path=None):
    rows = read(path) if path else published(); good, bad = check(rows); print(f'FILE: {len(rows)} rows, {len(good)} accepted, {len(bad)} refused'); [print('  line', i, why) for i, why in bad]
    if not good: raise SystemExit('Nothing to describe.')
    x = samplings(good); print(f'{len(good)} values from {len(x)} samplings\n\nMOISTURE, % wet basis, one number per sampling')
    for s in sorted({r['stage'] for r in x}): describe(s, [r['moisture'] for r in x if r['stage'] == s])
    loose = [r for r in x if r['stage'] in ('loose', 'spread', 'rows', 'raked')]
    if loose:
        describe('ALL LOOSE STRAW', [r['moisture'] for r in loose])
        for y in sorted({(r['place'], r['date'][:4]) for r in loose}): describe('  ' + ' '.join(y), [r['moisture'] for r in loose if (r['place'], r['date'][:4]) == y])
        print('Missing:', ', '.join(f'{k} {np.mean([r[k] is None for r in loose]):.0%}' for k in NUMBERS)); print('Methods:', dict(Counter(r['method'] for r in loose)))
    if not path:
        raw = read(at('field_burns.csv')); got = [[float(r[c]) for c in ('s1', 's2', 's3') if r[c]] for r in raw]; flat = [v for g in got for v in g]; describe('Single oven samples, loose straw 1972', flat)
        print(f'Single samples missing in 1972: {1 - len(flat) / (3 * sum(r["date"][:4] == "1972" for r in raw)):.0%}. Typical spread between samples of one field: SD {np.sqrt(np.mean([np.var(g, ddof=1) for g in got if len(g) > 1])):.1f} points')
        print('Printed averages that differ from our average by more than 0.15:', [(r['id'], r['printed_avg'], round(float(np.mean(g)), 2)) for r, g in zip(raw, got) if g and abs(float(r['printed_avg']) - np.mean(g)) > .15])
        h = read(at('hisar.csv')); v = [100 * (float(r['wet_g']) - float(r['dry_g'])) / float(r['wet_g']) for r in h]; assert all(abs(a - float(r['printed_pct'])) < .01 for a, r in zip(v, h)); print('\nHARYANA (Hisar), one field, 15 days after harvest. The printed percentages follow from the printed weights.'); describe('Single oven samples', v)
        t = read(at('drying_1973.csv')); print('\nONE DRYING TEST, California, 23 to 25 March 1973, read from a chart (about 1 point of reading error), never used to train'); [print('  ', r['time'], 'spread', r['spread'], ' rows', r['rows']) for r in t]
    no = test(x); print('\nDECISION:', 'NO MODEL FOR THE APP. ' + '; '.join(no) + '.' if no else 'every rule is met. A person may now decide.'); return no
def selfcheck():
    rng = np.random.default_rng(1); made = []
    for i in range(60):
        hum = float(rng.uniform(25, 85)); made.append(dict(field=f'f{i}', place=['Ludhiana', 'Karnal'][i % 2], region=['Punjab', 'Haryana'][i % 2], date=f'2000-11-{1 + i % 15:02d}', hour='12', stage='loose', method='oven', basis='wet', moisture=str(5 + .5 * hum + rng.normal(0, 1)), humidity=str(hum), temp_c='25', source='invented'))
    assert test(samplings(check(made)[0])) == [], 'a clear link must pass'
    noise = [{**r, 'moisture': str(rng.uniform(8, 40))} for r in made]; assert any('not certain' in w for w in test(samplings(check(noise)[0]))), 'noise must fail'
    dry = check([{**made[0], 'basis': 'dry', 'moisture': '25'}])[0][0]; assert abs(dry['moisture'] - 20) < 1e-9
    for wrong in ({'moisture': '95'}, {'moisture': 'x'}, {'moisture': 'nan'}, {'basis': ''}, {'stage': 'wheat'}, {'date': '31-10-2026'}, {'date': '2999-11-01'}, {None: ['x']}, {'basis': 'dry', 'moisture': '-100'}, {'humidity': '140'}, {'source': ''}): assert check([{**made[0], **wrong}])[1], wrong
    assert len(check([made[0], made[0]])[1]) == 1; three = [{**made[0], 'sample': str(k), 'moisture': str(20 + k)} for k in range(3)]; assert [(r['n'], r['moisture']) for r in samplings(check(three)[0])] == [(3, 21.0)], 'three samples of one field are one observation'
    assert len(check([{**made[0], 'sample': k} for k in '12'])[0]) == 2, 'two samples may give the same reading'
    assert {'sample', 'field', 'moisture', 'basis', 'source', *NUMBERS} <= set(next(csv.reader(open(at('field_form.csv'), encoding='utf-8')))), 'the form must hold every column'
    print('\nselfcheck passed')
if __name__ == '__main__':
    if sys.argv[1:] == ['--selfcheck']: selfcheck()
    elif len(sys.argv) > 2: print(__doc__)
    else: main(*sys.argv[1:])
