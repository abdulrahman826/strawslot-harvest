"""Writes assets/fire.js: the simple rule replayed on 2021, a year it had not seen. Run from the folder that holds keep/.
python export.py <app folder>"""
import json, sys
import numpy as np, pandas as pd
from pathlib import Path
app = Path(sys.argv[1]); sys.argv = ['rule.py', '2021']
src = (Path(__file__).parent / 'rule.py').read_text(encoding='utf8')
exec(src[:src.index('R={}')])                                     # same data, same squares, same scoring as the test
a, h = .25, .5                                                    # chosen on 2020, see RESULTS.md
risk = (B['last7'] + 1) ** a * (B['history'] + 1) ** h
R = risk[yr == 2021]; T = Y[yr == 2021].astype(int); D = np.arange(10, ND - H)
noise = 1e-9 * np.random.default_rng(0).random(R.shape); top = np.argsort(-(R + noise), 1)[:, :K]
level = np.clip(np.floor(9.999 * (R - 1) / (R.max() - 1)), 0, 9).astype(int)
b36 = lambda v: np.base_repr(v, 36).lower().zfill(2)
days = []
for t, d in enumerate(D):
    chosen = set(top[t].tolist())
    days.append(dict(date=str((pd.Timestamp(2021, *D0) + pd.Timedelta(days=int(d))).date()),
        risk=''.join(chr(65 + v) if i in chosen else str(v) for i, v in enumerate(level[t])), next=''.join(b36(v) for v in T[t])))
busy = T.sum(1) >= 20; hit = np.take_along_axis(T, top, 1).sum(1)
share = hit[busy].sum() / T[busy].sum()
data = dict(squares=keep.tolist(), rows=NY, cols=NX, lat=LAT, lon=LON, step=S, visit=K, share=round(float(share), 4), scored=int(busy.sum()), days=days)
(app / 'assets/fire.js').write_text('// Written by fire_test/export.py from NASA FIRMS VIIRS S-NPP fire detections\nglobalThis.FIRE=' + json.dumps(data, separators=(',', ':')) + ';\n')
print('share', round(share, 4), 'days', len(days), 'visit', K, 'squares', n, 'rows', keep.min(0), keep.max(0), 'max count', T.max())
