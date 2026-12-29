/* Draws routes, collected fields and moving trucks over the rendered farm. */
'use strict';
globalThis.FarmMap = (() => {
  const S = globalThis.SCENE, HUB = { X: '#168257', Y: '#7a45a8' }, TAU = Math.PI * 2;
  const DRIVE = 2300, LOAD = 1000, GAP = 450, REST = 500; // milliseconds for one leg, loading, start gap, end of day
  const canvas = document.querySelector('#scene canvas'), g = canvas.getContext('2d');
  const art = {};
  const ready = Promise.all(['clear', 'wheat', 'loaded', 'empty'].map(async n => {
    const im = new Image(); im.src = `assets/${n}.webp`;
    await im.decode(); art[n] = im;
  })).then(() => true, () => false); // the map still works without the truck pictures
  let w = 0, h = 0, k = 1, last = [[], [], {}, []], frame = 0, timer = 0, stopped = null;

  const unit = () => w / S.width * S.pxPerUnit;                        // canvas pixels per world unit
  const at = ([x, y]) => [w / 2 + x * unit(), h / 2 - y * unit() * S.tilt];
  // Lengths along a route, so trucks keep a steady speed.
  const paths = {};
  function path(id, j) {
    const key = id + j; if (paths[key]) return paths[key];
    const p = S.routes[id][j], len = [0];
    for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return (paths[key] = { p, len, total: len[len.length - 1] });
  }
  function along(r, f) {
    const d = Math.min(1, Math.max(0, f)) * r.total;
    let i = r.len.findIndex(v => v >= d); i = Math.max(1, i);
    const [a, b] = [r.p[i - 1], r.p[i]], t = (d - r.len[i - 1]) / (r.len[i] - r.len[i - 1] || 1);
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dir: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  const ease = t => t * t * (3 - 2 * t);
  // One round trip: hub to field empty, load, turn, field to hub full.
  function truckAt(id, j, ms) {
    const r = path(id, j);
    if (ms < DRIVE) { const q = along(r, 1 - ease(ms / DRIVE)); return { ...q, dir: q.dir + Math.PI, full: false }; }
    ms -= DRIVE;
    if (ms < LOAD) { const q = along(r, 0); return { ...q, dir: q.dir + Math.PI * (1 - ease(Math.max(0, ms / LOAD * 2 - 1))), full: ms > LOAD / 2 }; }
    return { ...along(r, ease(Math.min(1, (ms - LOAD) / DRIVE))), full: true };
  }
  const outline = id => { g.beginPath(); S.plots[id].forEach(([x, y]) => g.lineTo(x * w, y * h)); g.closePath(); };
  function drawPlot(id, im) {
    if (!im) return;
    g.save(); outline(id); g.clip(); g.drawImage(im, 0, 0, w, h); g.restore();
  }
  function drawLine([, id, j], alpha = 1) {
    const o = j === 'X' ? -.42 : .42; // the two hubs run side by side where they share a road
    g.globalAlpha = alpha; g.lineJoin = g.lineCap = 'round';
    for (const [color, width] of [['#fff', 6], [HUB[j], 3.4]]) {
      g.beginPath(); S.routes[id][j].forEach(([x, y]) => g.lineTo(...at([x + o, y + o])));
      g.strokeStyle = color; g.lineWidth = width * k; g.stroke();
    }
    g.globalAlpha = 1;
  }
  function drawTruck(t) {
    const im = art[t.full ? 'loaded' : 'empty']; if (!im) return;
    const n = ((Math.round(t.dir / TAU * S.headings) % S.headings) + S.headings) % S.headings;
    const cell = im.width / S.cols, size = S.cell * unit(), lane = .8;
    const [x, y] = at([t.x - Math.sin(t.dir) * lane, t.y + Math.cos(t.dir) * lane]); // keep left
    g.drawImage(im, n % S.cols * cell, Math.floor(n / S.cols) * cell, cell, cell, x - size / 2 + S.left * unit(), y - size / 2, size, size);
  }
  // look.sown: cleared fields with young wheat. look.tint: colours for fields that need attention.
  function paint(gone, lines, look = {}, trucks = []) {
    last = [gone, lines, look, trucks];
    g.clearRect(0, 0, w, h);
    gone.forEach(id => drawPlot(id, art.clear)); look.sown?.forEach(id => drawPlot(id, art.wheat));
    for (const [id, color] of Object.entries(look.tint || {})) if (!gone.includes(id)) { outline(id); g.globalAlpha = .4; g.fillStyle = color; g.fill(); g.globalAlpha = 1; }
    lines.forEach(l => drawLine(l, trucks.length ? .55 : 1));
    trucks.sort((a, b) => b.y - a.y).forEach(drawTruck);
  }
  function fit() {
    k = Math.min(2, globalThis.devicePixelRatio || 1);
    const box = canvas.getBoundingClientRect(); if (!box.width) return;
    w = canvas.width = Math.round(box.width * k); h = canvas.height = Math.round(box.height * k);
    paint(...last);
  }
  new ResizeObserver(fit).observe(canvas);
  ready.then(fit);

  function show(gone, lines, look) { stop(); paint(gone, lines, look); }
  function stop() {
    cancelAnimationFrame(frame); clearTimeout(timer);
    const done = stopped; stopped = null; if (done) done();
  }
  // Plays the given days. onDay runs when a day begins, onEnd when playback finishes or is stopped.
  function play(plan, days, onDay, onEnd, look) {
    stop();
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const queue = days.filter(d => plan.some(p => p[0] === d));
    let ended = false; const finish = done => { if (!ended) { ended = true; stopped = null; onEnd(done); } };
    stopped = () => finish(false);
    (function next() {
      const d = queue.shift();
      if (d === undefined) return finish(true);
      const before = plan.filter(p => p[0] < d).map(p => p[1]), legs = plan.filter(p => p[0] === d);
      onDay(d);
      if (calm) { paint([...before, ...legs.map(l => l[1])], legs, look); timer = setTimeout(next, 1800); return; }
      const start = performance.now(), length = 2 * DRIVE + LOAD + GAP * (legs.length - 1) + REST;
      (function tick(now) {
        const ms = now - start; if (ms >= length) return next();
        const trucks = legs.map(([, id, j], i) => ({ id, ...truckAt(id, j, Math.max(0, ms - i * GAP)) }));
        paint([...before, ...trucks.filter(t => t.full).map(t => t.id)], legs, look, trucks);
        frame = requestAnimationFrame(tick);
      })(start);
    })();
  }
  return { show, play, stop };
})();
