"""Fits the drying curve again from REAL records. Run by a person, never by the app.
python fit.py strawslot-records.json     (from the Harvest page: Download for the model)
python fit.py --selfcheck                (invented numbers with a known answer, to test this program only)
It fits two things: the middle curve, to see if the idea holds, and the fastest drying, which is the low end of the range in the app.
It needs 30 real pickups with a measured moisture on Day 2 or later, on at least 6 dates. With less it stops.
The newest 30% of the dates are kept for the test. It only prints. A person decides if ready.js gets the new numbers."""
import json, sys
import numpy as np
FLOOR, OLD, FAST, NEED, DATES = 11.0, .1356, .2424, 30, 6          # middle of the assumed 8 to 14%, and the middle curve in assets/dry.js
def rows(records):
    out = []
    for r in records:
        a = r['actual']
        if r.get('v') == 1 and r['kind'] == 'real' and r['source'] == 'confirmed' and not r['before'].get('wetter') and a['collected'] and a['moisture'] is not None and a['day'] > 1:
            out.append((a['date'], a['day'] - 1, float(r['before']['moisture']), float(a['moisture'])))
    return sorted(out)
def curve(k, days, m): return np.where(m > FLOOR, FLOOR + (m - FLOOR) * np.exp(-k * days), m)
def study(records):
    data = rows(records); dates = sorted({d[0] for d in data})
    if len(data) < NEED or len(dates) < DATES: raise SystemExit(f'Not enough real records: {len(data)} usable pickups on {len(dates)} dates. {NEED} pickups on {DATES} dates are needed. Nothing was fitted.')
    cut = dates[int(.7 * len(dates))]; part = lambda f: [np.array([d[i] for d in data if f(d[0])], float) for i in (1, 2, 3)]
    (d1, m1, y1), (d2, m2, y2) = part(lambda s: s < cut), part(lambda s: s >= cut); ks = np.linspace(0, .6, 601)
    k = float(ks[np.argmin([np.mean((curve(v, d1, m1) - y1) ** 2) for v in ks])]); err = lambda p: float(np.mean(np.abs(p - y2)))
    low = lambda v, d, m: np.where(m > 8, 8 + (m - 8) * np.exp(-v * d), m); share = lambda v, d, m, y: float(np.mean(y >= low(v, d, m)))
    fast = float(next((v for v in ks if share(v, d1, m1, y1) >= .95), ks[-1]))      # slowest curve that 95% of the pickups stay above
    return dict(fast=fast, inside=share(fast, d2, m2, y2), inside_old=share(FAST, d2, m2, y2), k=k, trained=len(y1), tested=len(y2), from_=cut, new=err(curve(k, d2, m2)), old=err(curve(OLD, d2, m2)), same=err(m2))
def selfcheck():
    rng = np.random.default_rng(3); made = lambda n, kind='real': [dict(v=1, kind=kind, source='confirmed', before=dict(moisture=float(m)), actual=dict(collected=True, date=f'2000-01-{1 + i % 20:02d}', day=int(d), moisture=float(curve(.3, d - 1, m) + rng.normal(0, .5)))) for i, (m, d) in enumerate(zip(rng.uniform(15, 35, n), rng.integers(2, 5, n)))]
    r = study(made(200)); assert abs(r['k'] - .3) < .03 and r['new'] < r['old'] < r['same'] and r['inside'] > .8, r
    for few in (made(29), made(200, 'practice')):
        try: study(few)
        except SystemExit as e: assert 'Not enough' in str(e)
        else: raise AssertionError('it must refuse')
    print('selfcheck passed: a known curve is found again, and few or practice records are refused')
if __name__ == '__main__':
    if sys.argv[1:] == ['--selfcheck']: selfcheck()
    elif len(sys.argv) == 2:
        r = study(json.load(open(sys.argv[1], encoding='utf8'))['records'])
        print(f"Fitted on {r['trained']} pickups before {r['from_']}, tested on {r['tested']} later ones.\nAverage error in points of moisture: new curve {r['new']:.2f}, present curve {r['old']:.2f}, no drying at all {r['same']:.2f}")
        print(f"New rate k = {r['k']:.3f} a day, now {OLD}." if r['new'] < min(r['old'], r['same']) else 'The new curve is not better on the later pickups. Keep the present one.')
        print(f"Low end of the range (curve.fast): new {r['fast']:.3f}, now {FAST}. Later pickups above it: new {r['inside']:.0%}, now {r['inside_old']:.0%}. It should be near 95%.")
    else: print(__doc__)
