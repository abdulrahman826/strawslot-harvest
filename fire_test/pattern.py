"""Writes assets/pattern.js: how many fires the satellite detected, by year, by ten days, and by the nearest of five towns. Plain counts, no model.
python pattern.py <folder that holds keep/> <app folder>"""
import json, sys
import numpy as np, pandas as pd
from pathlib import Path
src, app = Path(sys.argv[1]), Path(sys.argv[2])
TOWN = {'Amritsar': (31.634, 74.872), 'Firozpur': (30.925, 74.613), 'Ludhiana': (30.901, 75.857), 'Bathinda': (30.211, 74.945), 'Patiala': (30.34, 76.387)}
START = [(9, 11), (9, 21), (10, 1), (10, 11), (10, 21), (11, 1), (11, 11), (11, 21)]; END = (12, 1); YEARS = list(range(2012, 2026))
grid, area, late = [], [], []
for y in YEARS:
    d = pd.read_csv(src / f'keep/{y}.csv')
    if 'type' in d: d = d[d['type'].fillna(0) == 0]                                       # vegetation fires only
    t = pd.to_datetime(d.acq_date) + pd.to_timedelta(d.acq_time // 100 * 60 + d.acq_time % 100 + 330, unit='m')   # Indian time
    edge = [pd.Timestamp(y, *s) for s in START + [END]]; k = np.searchsorted(edge, t, side='right') - 1; ok = (k >= 0) & (k < len(START))
    lat, lon = d.latitude.to_numpy()[ok], d.longitude.to_numpy()[ok]; k = k[ok]
    near = np.argmin([((lat - a) * 111.2) ** 2 + ((lon - b) * 111.2 * np.cos(np.radians(31))) ** 2 for a, b in TOWN.values()], 0)
    g = np.zeros((len(START), len(TOWN)), int); np.add.at(g, (k, near), 1); assert g.sum() == ok.sum()
    grid.append(g.sum(1).tolist()); area.append(g.sum(0).tolist()); late.append(g)
recent = np.sum(late[-5:], 0)                                                             # 2021 to 2025, ten days by town
out = dict(years=YEARS, periods=['11 to 20 Sep', '21 to 30 Sep', '1 to 10 Oct', '11 to 20 Oct', '21 to 31 Oct', '1 to 10 Nov', '11 to 20 Nov', '21 to 30 Nov'], towns=list(TOWN), grid=grid, area=area, recent=recent.tolist())
(app / 'assets/pattern.js').write_text('// Written by fire_test/pattern.py from NASA FIRMS VIIRS S-NPP fire detections. Counts only.\nglobalThis.PATTERN=' + json.dumps(out, separators=(',', ':')) + ';\n', newline='\n')
print('detections', sum(map(sum, grid)), 'by year', dict(zip(YEARS, map(sum, grid))))
