// Run: node tests/engine.test.cjs
const E = require('../engine.js'), assert = require('node:assert/strict');
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, `${m}: ${a} vs ${b}`);
const copy = structuredClone;

// 1. Submitted numbers still hold.
const base = E.run(E.seed());
assert.deepEqual(base.map(r => r.tonnes), [43, 43, 43, 43, 51]);
near(base[0].margin, 61611.8, 'base margin'); near(base[4].margin, 73019, 'day 4 margin');
assert.deepEqual(base.map(r => r.km), [87, 87, 87, 87, 85]);
const seedAdvice = E.analyse(E.seed()).advice;
assert.deepEqual(seedAdvice.best, [4]); near(seedAdvice.gain, 11407.2, 'gain');

// 2. 150 published benchmark optima (independent Python solver).
const cases = require('./schedules.json').cases;
let bench = 0, random = 0, tight = 0; const other = {}, hard = {};
for (let i = 1; i <= 30; i++) {
  const { inputs: [lots, slots, caps], exact, baselines } = cases[i], c = E.seed();
  c.benchmark = true; Object.assign(c, { slots, caps });
  c.lots = lots.map(([t, a, b, buyers, x, y], j) => ({ id: E.IDS[j], crop: 'Rice', off: false, gross: t + 3, soil: 3, fodder: 0, a, b, buyers, x, y, moisture: 10 }));
  assert(E.validate(c).ok);
  E.run(c).forEach((r, d) => { assert(E.check(c, r, d)); assert.equal(r.tonnes, exact[d].tonnes); assert.equal(r.km, exact[d].km); bench++; });
  const [near1, dead, heavy] = E.rulesOfThumb(c);
  assert.deepEqual([near1.tonnes, dead.tonnes, heavy.tonnes], [baselines.nearest.tonnes, baselines.deadline.tonnes, baselines.heavy.tonnes]);
}

// 3. 400 random money cases against brute force that shares no solver code.
const codes = new Set(); let state = 9; const rand = n => (state = state * 16807 % 2147483647) % n;
// Then 200 tight ones, in which one big load competes with two small ones, so that the goals really pull apart.
for (let k = 0; k < 600; k++) {
  const c = E.seed(), extra = k % 5, close = k >= 400;
  c.lots.forEach((l, i) => {
    const t = 1 + rand(10), fodder = rand(3); let gross = t + fodder + 1;
    while (gross - Math.ceil(gross / 5) - fodder < t) gross++;
    const a = 1 + rand(4);
    Object.assign(l, { gross, soil: 0, fodder, a, b: a + rand(5 - a), buyers: ['X', 'Y', 'XY'][rand(3)], x: rand(45), y: rand(45), moisture: rand(40), crop: rand(3) ? 'Rice' : 'Maize', off: i > 5 || !rand(9) });
  });
  Object.assign(c, { rate: rand(90), fee: rand(1500), radius: 10 + rand(35), slots: E.DAYS.map(() => rand(3)), caps: E.DAYS.map(() => [rand(22), rand(22)]) });
  for (const j of 'XY') Object.assign(c.sites[j], { price: 2000 + rand(5000), demand: rand(22) });
  if (close) {
    Object.assign(c, { rate: 20 + rand(40), fee: 1500 + rand(2500), radius: 45, slots: E.DAYS.map(() => 1 + rand(3)), caps: E.DAYS.map(() => [8 + rand(4), 8 + rand(4)]) });
    c.lots.forEach((l, i) => { const t = i % 3 ? 3 + rand(4) : 8 + rand(3); Object.assign(l, { soil: 0, fodder: 0, gross: Math.floor(t / .8), moisture: rand(15), crop: 'Rice', a: 1 + rand(2), buyers: ['X', 'Y', 'XY'][rand(3)], off: i > 5 }); l.b = l.a + rand(2); });
  }
  const v = E.validate(c); assert(v.ok, JSON.stringify(v.errors));
  const left = c.slots.slice(); if (extra) left[extra - 1]++;
  const room = c.caps.map(([x, y]) => ({ X: Math.min(x, c.sites.X.demand), Y: Math.min(y, c.sites.Y.demand) }));
  let max = 0, top = {}, short = {}; const worth = (close ? [5000, 10000, 20000, 40000] : [0, 2000, 5000, 20000])[k % 4];
  const beat = (a, b) => { if (!b) return true; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return a[i] > b[i]; return false; };
  // n farmers, spare: pickups before the last day, moved tonnes, far: km one way, bad: a trip that loses money is in it.
  (function go(i, value, n, spare, moved, far, bad) {
    if (i === 12) {
      max = Math.max(max, value); if (bad) return;
      for (const [id, v] of [['farmers', [n, value]], ['deadline', [n, spare, value]], ['balance', [value + worth * n]]]) if (beat(v, top[id])) top[id] = v;
      if (beat([-far, value], short[moved])) short[moved] = [-far, value]; return;
    }
    go(i + 1, value, n, spare, moved, far, bad);
    const l = c.lots[i]; if (l.off) return;
    const t = l.gross - l.fodder - Math.ceil(l.gross / 5);
    for (const j of l.buyers) {
      const s = c.sites[j], dist = j === 'X' ? l.x : l.y;
      if (l.moisture > s.maxMoisture || dist > c.radius || (l.crop === 'Maize' && j === 'X')) continue;
      for (let d = l.a - 1; d < l.b; d++) {
        if (!left[d] || room[d][j] < t) continue;
        left[d]--; room[d][j] -= t;
        const earn = t * ((100 - l.moisture) * s.yield * s.price / 100 - s.processing - c.collection) - 2 * c.rate * dist - c.fee;
        go(i + 1, value + earn, n + 1, spare + (d + 1 < l.b), moved + t, far + dist, bad || earn < -1e-6);
        left[d]++; room[d][j] += t;
      }
    }
  })(0, 0, 0, 0, 0, 0, false);
  const r = E.solve(c, extra);
  near(r.margin, max, 'brute force ' + k); assert(E.check(c, r, extra)); close ? tight++ : random++;
  near(E.run(c)[extra].margin, r.margin, 'run equals solve');
  // The other goals, against the same brute force.
  const g = Object.fromEntries(E.goals(c, extra, worth).map(v => [v.id, v])), km = Object.entries(short).filter(([m]) => +m >= r.tonnes).reduce((a, [, v]) => (beat(v, a) ? v : a), null), eq = (a, b, m) => a.forEach((v, i) => near(v, b[i], `${m} ${k}`));
  for (const v of Object.values(g)) { assert(v.checked && E.check(c, v, extra)); assert.equal(v.farmers, v.plan.length); }
  assert.deepEqual(g.money.plan, r.plan); eq([g.farmers.farmers, g.farmers.margin], top.farmers, 'farmers'); eq([g.deadline.farmers, g.deadline.spare, g.deadline.margin], top.deadline, 'deadline'); eq([g.balance.margin + worth * g.balance.farmers], top.balance, 'balance'); assert(g.km.tonnes >= r.tonnes); eq([-g.km.km, g.km.margin], km, 'km');
  for (const id of ['farmers', 'deadline', 'km', 'balance']) if (String(g[id].plan) !== String(r.plan)) (close ? hard : other)[id] = ((close ? hard : other)[id] || 0) + 1;
  // An extra truck can never hurt, and no simple rule can beat the exact plan.
  const a = E.analyse(c); a.results.forEach(q => assert(q.margin >= a.results[0].margin - 1e-6));
  a.rules.forEach(q => { assert(q.margin <= a.results[0].margin + 1e-6); assert(E.check(c, E.score(c, q.plan))); });
  // Every held field gets a reason, and mass always balances.
  a.results.forEach((q, d) => c.lots.filter(l => !q.plan.some(p => p[1] === l.id)).forEach(l => {
    const { code } = E.whyHeld(c, q, d, l), days = E.DAYS.filter(n => n >= l.a && n <= l.b);
    const free = n => c.slots[n - 1] + (d === n) - q.plan.filter(p => p[0] === n).length;
    const space = (n, j) => E.intake(c, n, j) - E.sum(q.plan.filter(p => p[0] === n && p[2] === j).map(p => E.tonnes(c.lots.find(v => v.id === p[1]))));
    const ok = E.HUBS.filter(j => !E.blocks(c, l, j).length), pays = ok.filter(j => E.score(c, [[l.a, l.id, j]]).margin > 1e-6);
    codes.add(code);
    if (code === 'blocked') assert(!ok.length);
    else if (code === 'loss') assert(ok.length && !pays.length);
    else if (code === 'none') assert(days.every(n => c.slots[n - 1] + (d === n) === 0));
    else if (code === 'trucks') assert(days.every(n => free(n) === 0) && days.some(n => c.slots[n - 1] + (d === n)));
    else assert(days.some(n => free(n) > 0) && days.every(n => free(n) === 0 || pays.every(j => space(n, j) < E.tonnes(l))));
  }));
}

assert.deepEqual([...codes].sort(), ['blocked', 'intake', 'loss', 'none', 'trucks']);

// 4. The checker rejects broken plans.
const s = E.seed(), bad = p => assert.equal(E.check(s, E.score(s, p)), false);
bad([[1, 'F', 'X'], [1, 'E', 'Y']]); bad([[4, 'F', 'X']]); bad([[4, 'E', 'X']]); bad([[2, 'E', 'Y'], [3, 'E', 'Y']]);
assert.equal(E.check(s, { ...base[0], margin: 1 }), false);

// 5. Input checking: junk never crashes and never passes.
for (const junk of [null, undefined, 1, 'x', [], {}, { lots: null }, { lots: [null] }, { slots: {}, caps: 5 }]) assert.equal(E.validate(junk).ok, false);
for (const off of ['true', 1, null]) { const c = E.seed(); c.lots[0].off = off; assert.equal(E.validate(c).ok, false); }
assert.equal(E.validate({ ...E.seed(), benchmark: 'true' }).ok, false);
assert.equal(E.validate({ hello: 1 }).errors[0].path, 'slots');
{ const old = E.seed(); old.lots.forEach(l => delete l.off); assert(E.validate(old).ok); }
const broken = (f, path) => { const c = E.seed(); f(c); const v = E.validate(c); assert(v.errors.some(e => e.path === path), path + ' ' + JSON.stringify(v.errors)); };
broken(c => { c.rate = NaN; }, 'rate'); broken(c => { c.rate = '35'; }, 'rate'); broken(c => { c.slots[0] = 1.5; }, 'slots.0');
broken(c => { c.lots[2].crop = '<img src=x>'; }, 'lots.2.crop'); broken(c => { c.lots[2].a = 4; }, 'lots.2.b');
broken(c => { c.lots[0].gross = 40; }, 'lots.0.gross'); broken(c => { c.lots[0].fodder = 90; }, 'lots.0.gross');
broken(c => { c.lots.pop(); }, 'lots'); broken(c => { c.lots.reverse(); }, 'lots.0.id'); broken(c => { c.sites.X.yield = 1.2; }, 'sites.X.yield');
assert.deepEqual(E.validate({ ...E.seed(), extra: '<script>' }).scenario, E.seed());
assert.deepEqual(E.validate(JSON.parse(JSON.stringify(E.seed()))).scenario, E.seed());

// 6. Edge cases: nothing to move, no trucks, losses.
const none = E.seed(); none.lots.forEach(l => { l.off = true; });
assert.deepEqual(E.analyse(none).advice.best, []); assert.equal(E.analyse(none).results[4].tonnes, 0);
const poor = E.seed(); poor.sites.X.price = poor.sites.Y.price = 0;
assert.equal(E.analyse(poor).results[0].plan.length, 0);
const idle = E.seed(); idle.slots = [0, 0, 0, 0]; assert.equal(E.analyse(idle).results[0].tonnes, 0); assert(E.analyse(idle).advice.best.length);

// 7. Advice, stress tests and explanations.
const full = E.analyse(E.seed());
assert.deepEqual(full.whatIfs.map(w => [w.best.join(), w.holds]), [['', false], ['4', true], ['4', true], ['4', true], ['4', true], ['4', true], ['', false]]);
assert.equal(full.whatIfs[0].tonnes, 30);
for (const d of [1, 2, 3]) assert.deepEqual(E.changes(E.seed(), full.results[0], full.results[d]), []);
near(full.results[0].co2, 139.2, 'co2');
assert.deepEqual(E.changes(E.seed(), full.results[0], full.results[4]), [{ id: 'J', from: [3, 'J', 'Y'], to: [4, 'J', 'X'] }, { id: 'K', from: null, to: [3, 'K', 'Y'] }]);
const seedLots = E.seed().lots, text = (id, j) => E.blocks(E.seed(), seedLots.find(l => l.id === id), j).join();
assert.equal(text('E', 'X'), 'Takes rice straw only,Too wet (21%, limit 15%)');
assert.equal(text('K', 'X'), 'No agreement,Takes rice straw only,Too wet (22%, limit 15%)');
const small = E.seed(); small.sites.X.demand = 3; assert.equal(E.blocks(small, small.lots[0], 'X').join(), 'Load is more than the hub can take on these days');
const tie = E.seed(); tie.lots.forEach((l, i) => { l.off = i > 0; }); Object.assign(tie.lots[0], { a: 1, b: 2 }); tie.slots = [0, 0, 0, 0]; tie.caps[1] = [9, 17];
const tied = E.analyse(tie); assert.deepEqual(tied.advice.best, [1, 2]); assert.deepEqual(tied.whatIfs.slice(3, 5).map(w => w.holds), [false, false]);
assert.deepEqual(E.advise(tie, [0, .62, .22, 0, 0].map(margin => ({ margin }))).best, [1]);
const even = E.seed(); even.lots.forEach((l, i) => { l.off = i > 0; }); Object.assign(even, { rate: 0, fee: 0, collection: 0 }); Object.assign(even.lots[0], { moisture: 0 }); Object.assign(even.sites.X, { yield: .7, price: 700, processing: 490 });
assert.equal(E.solve(even).tonnes, 9);

// 8. Worst-case speed.
const wide = E.seed(); wide.slots = [3, 3, 3, 3]; wide.caps = wide.caps.map(() => [100, 100]);
wide.sites.X.demand = wide.sites.Y.demand = 100; wide.sites.X.maxMoisture = 99;
wide.lots.forEach(l => Object.assign(l, { a: 1, b: 4, buyers: 'XY', crop: 'Rice' }));
const t0 = performance.now(); E.analyse(wide); const ms = performance.now() - t0;
console.log('other goals matched brute force in every random case; plans that differed from the money plan:', JSON.stringify(other));
assert(['farmers', 'deadline', 'km', 'balance'].every(k => hard[k] >= 5), JSON.stringify(hard)); console.log(`tight cases: ${tight}; plans that differed from the money plan: ${JSON.stringify(hard)}`);
console.log(`all engine checks passed: ${bench} benchmark plans, ${random} random cases; worst case ${Math.round(ms)} ms`);
