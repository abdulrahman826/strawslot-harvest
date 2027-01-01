/* Fires: the simple prediction rule replayed on real NASA records from 2021, over the rendered region. */
'use strict';
let fireDay = 47, fireTruth = false, fireArt = null;
const CITY = [['Amritsar', 31.634, 74.872], ['Firozpur', 30.925, 74.613], ['Ludhiana', 30.901, 75.857], ['Bathinda', 30.211, 74.945], ['Patiala', 30.34, 76.387]];
const spot = (row, col) => [REGION.x0 + col * REGION.dx, REGION.y0 - row * REGION.dy];
const fireCount = (d, i) => parseInt(d.next.slice(i * 2, i * 2 + 2), 36);

// Plain counts of past detections (assets/pattern.js). One colour, darker for more.
const shade = (v, top) => { const k = Math.sqrt(v / top); return `<i style="background:color-mix(in srgb, #9a2f0a ${Math.round(4 + 88 * k)}%, #fff);color:${k > .62 ? '#fff' : '#17251d'}">${num(v)}</i>`; };
function patternHTML() {
  const g = PATTERN, all = g.grid.map(E.sum), top = Math.max(...g.grid.flat()), five = g.recent.map(E.sum), best = five.indexOf(Math.max(...five)), peak = g.grid.map(r => r.indexOf(Math.max(...r))), total = E.sum(five), last = g.years.at(-1), count = peak.filter(k => k === best).length;
  const towns = g.towns.map((n, i) => [n, E.sum(g.area.slice(-5).map(r => r[i])) / 5, g.recent.map(r => r[i])]).sort((a, b) => b[1] - a[1]);
  return `<section class="card heat wide"><h2>When fires were detected ${tag('past')}</h2><p>In the last five seasons, ${num(100 * five[best] / total)}% of all detections came in ${g.periods[best].replace(/(\d+) to (\d+) (\w+)/, 'the days from $1 to $2 $3')}. It was the busiest period in ${count} of ${g.years.length} seasons.</p>
    ${table([['Season'], ...g.periods.map(p => [p, 1]), ['All', 1]], g.years.map((y, i) => [y, ...g.grid[i].map(v => shade(v, top)), num(all[i])]))}
    <p class="muted">Detections by one satellite, not numbers of fires. Since about 2022 many farmers burn in the late afternoon, after it has passed. So lower counts do not prove that less was burned.</p></section>
    <section class="card wide"><h2>Where fires were detected ${tag('past')}</h2>${table([['Nearest town'], ['Detections a season', 1], ['Share', 1], ['Busiest days']], towns.map(([n, v, r]) => [n, num(v), `${num(500 * v / total)}%`, g.periods[r.indexOf(Math.max(...r))]]))}<p class="muted">Average of ${last - 4} to ${last}. Each detection counts for the nearest of five towns. Some of this land is outside Punjab. The fire test counts slightly different days and squares, so its totals differ a little. It says nothing about a single farm.</p></section>`;
}
function areaSummary(d) {
  const near = FIRE.squares.map(([row, col]) => { const lat = FIRE.lat + (row + .5) * FIRE.step, lon = FIRE.lon + (col + .5) * FIRE.step; return CITY.map(([n, a, b]) => [n, (lat - a) ** 2 + ((lon - b) * .857) ** 2]).sort((a, b) => a[1] - b[1])[0][0]; });
  const by = Object.fromEntries(CITY.map(([n]) => [n, [0, 0, 0]])); FIRE.squares.forEach((_, i) => { const v = by[near[i]], on = d.risk.charCodeAt(i) > 64, n = fireCount(d, i); v[0] += on; v[1] += n; if (on) v[2] += n; });
  return table([['Nearest town'], ['Chosen squares', 1], ...(fireTruth ? [['Fires that followed', 1], ['Of these in chosen squares', 1]] : [])], Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).map(([n, v]) => [n, v[0], ...(fireTruth ? [num(v[1]), num(v[2])] : [])]));
}
function drawFires() {
  const el = $('#view-fires');
  if (!el.firstChild) {
    el.innerHTML = `<div class="top"><div class="stage"><figure class="scene region"><img src="assets/region.webp" width="1600" height="1400" alt="Map of Punjab and nearby areas made of small farmland squares"><canvas aria-hidden="true"></canvas>${CITY.map(([n, lat, lon]) => { const [x, y] = spot((lat - FIRE.lat) / FIRE.step - .5, (lon - FIRE.lon) / FIRE.step - .5); return `<span class="city" style="left:${x * 100}%;top:${y * 100}%">${n}</span>`; }).join('')}</figure>
      <div class="player"><label class="slide" for="fire-day"><span id="fire-date"></span><input type="range" id="fire-day" min="0" max="${FIRE.days.length - 1}" value="${fireDay}"></label><label class="check"><input type="checkbox" id="fire-truth"> Show the fires that followed</label></div>
      <p class="muted">Brighter glow means higher risk. A dark outline marks the ${FIRE.visit} chosen squares. Bigger blue dots mean more detected fires.</p></div>
      <div class="advice"><h1>Where straw may burn next</h1><p>These are real NASA satellite records from 2021. Each evening, a simple rule picks ${FIRE.visit} of ${FIRE.squares.length} squares, about 10 km wide, for the next three days.</p>
      <p class="result" id="fire-result" aria-live="polite"></p><h2>Chosen squares on this evening ${tag('prediction')}</h2><div id="fire-area"></div><div id="fire-ai"></div><h2>Tested on years it had not seen</h2>
      ${table([['Year'], ['Random', 1], ['Simple rule', 1], ['Graph network', 1]], [[2021, 9.7, 30.1, 31.6], [2022, 9.9, 35.3, 37.1], [2023, 9.9, 35.9, 37.1], [2024, 9.8, 34.5, 34.8], [2025, 10.3, 31.6, 33]].map(([y, ...v]) => [y, ...v.map(n => `${n.toFixed(1)}%`)]))}
      <p class="muted">Share of detected fires inside the chosen squares. The graph neural network adds little, so StrawSlot uses the simple rule: recent fires here, and fires here on these dates in the last two years.</p></div></div>
      <div class="cards pattern">${patternHTML()}</div>
      <div class="cards three"><section class="card"><h2>How to use it</h2><p>A cooperative could send its first trucks to the outlined squares. It points to areas, never to a farmer.</p></section>
      <section class="card"><h2>What it misses</h2><p>Since about 2022 many farmers burn in the late afternoon, after this satellite has passed. Cloud and smoke can hide fires too. The counts are fires that were seen, not all fires.</p></section>
      <section class="card"><h2>What it does not prove</h2><p>A square is about 10 km wide, so it cannot show a single field. Nobody has tested whether a collection plan would have stopped a fire.</p></section></div>
      <section class="card facts"><h2>Real records, separate from the plan</h2><p>${REAL_NOTE}</p><details><summary>The data and how it was tested</summary>${evidenceTable('fires')}</details></section>`;
    $('#fire-day').oninput = e => { fireDay = +e.target.value; paintFires(); };
    $('#fire-truth').onchange = e => { fireTruth = e.target.checked; paintFires(); };
    fireArt = new Image(); fireArt.onload = paintFires; fireArt.src = 'assets/burning.webp';
    new ResizeObserver(paintFires).observe(el.querySelector('canvas'));
  }
  $('#fire-ai').innerHTML = c.benchmark ? '' : adviser({ shown: extra, label: 'What does this mean for my plan?', auto: false });
  paintFires();
}
function paintFires() {
  const cv = $('#view-fires canvas'), box = cv.getBoundingClientRect(); if (!box.width) return;
  const k = Math.min(2, devicePixelRatio || 1), W = cv.width = Math.round(box.width * k), H = cv.height = Math.round(box.height * k), g = cv.getContext('2d');
  const d = FIRE.days[fireDay], sw = REGION.dx * W, sh = REGION.dy * H; let inside = 0, all = 0;
  FIRE.squares.forEach(([row, col], i) => {
    const [x, y] = spot(row, col), left = x * W - sw / 2, top = y * H - sh / 2, ch = d.risk.charCodeAt(i), chosen = ch > 64, level = chosen ? ch - 65 : ch - 48, n = fireCount(d, i);
    all += n; if (chosen) inside += n;
    if (level && fireArt.complete && fireArt.naturalWidth) { g.globalAlpha = (level / 9) ** 1.6; g.drawImage(fireArt, left / W * fireArt.naturalWidth, top / H * fireArt.naturalHeight, REGION.dx * fireArt.naturalWidth, REGION.dy * fireArt.naturalHeight, left, top, sw, sh); g.globalAlpha = 1; }
    if (chosen) { g.strokeStyle = '#17251d'; g.lineWidth = 1.6 * k; g.strokeRect(left + k, top + k, sw - 2 * k, sh - 2 * k); }
  });
  if (fireTruth) FIRE.squares.forEach(([row, col], i) => {
    const n = fireCount(d, i); if (!n) return; const [x, y] = spot(row, col);
    g.beginPath(); g.arc(x * W, y * H, Math.min(.46 * sw, (1.3 + .75 * Math.sqrt(n)) * k), 0, 7); g.fillStyle = '#1559b8'; g.fill(); g.lineWidth = k; g.strokeStyle = '#fff'; g.stroke();
  });
  const date = new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('#fire-date').textContent = `Evening of ${date}`; $('#fire-day').setAttribute('aria-valuetext', date);
  $('#fire-area').innerHTML = areaSummary(d);
  $('#fire-result').innerHTML = all ? `<b>${num(100 * inside / all)}%</b> of the next three days' fires were inside the chosen squares: ${num(inside)} of ${num(all)}.` : 'The satellite found no fires in the next three days.';
}
