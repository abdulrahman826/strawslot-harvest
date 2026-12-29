// Harvest week: every new plan is compared with a separate brute-force search. Run: node tests/week.test.cjs
const assert = require('node:assert/strict'), E = require('../engine.js');
let seed = 77; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-4, `${m}: ${a} vs ${b}`);
const at = (plan, id) => plan.find(p => p[1] === id), copy = v => JSON.parse(JSON.stringify(v));
let replans = 0, hurt = 0, moved = 0;

for (let k = 0; k < 500; k++) {
  const c = E.seed(), live = new Set(); while (live.size < 5) live.add(rnd(12));
  c.lots.forEach((l, i) => {
    l.off = !live.has(i); l.a = 1 + rnd(4); l.b = l.a + rnd(5 - l.a); l.moisture = 8 + rnd(20); l.x = 3 + rnd(35); l.y = 3 + rnd(35);
    l.buyers = ['X', 'Y', 'XY', 'XY'][rnd(4)];
  });
  c.slots = c.slots.map(() => rnd(3)); c.caps = c.caps.map(() => [rnd(20), rnd(20)]);
  assert(E.validate(c).ok);
  const extra = rnd(5); let w = E.startWeek(extra, E.solve(c, extra).plan);
  assert(E.validWeek(c, w));
  for (let step = rnd(4); step > 0; step--) w = E.finishDay(w);
  assert(E.validWeek(c, w)); if (w.now > 4) continue;
  for (let n = 1 + rnd(3); n > 0; n--) {
    const day = w.now + rnd(5 - w.now), type = ['rain', 'truck', 'hub'][rnd(3)];
    const p = type === 'hub' ? { type, day, hub: 'XY'[rnd(2)] } : { type, day };
    if (E.canReport(c, w, p)) w = { ...w, problems: [...w.problems, p] };
  }
  // What each day still allows, worked out here without the engine's own helper.
  const count = (type, d, hub) => w.problems.filter(p => p.type === type && p.day === d && p.hub === hub).length;
  const trucks = d => (d < w.now || count('rain', d) ? 0 : Math.max(0, c.slots[d - 1] + w.trucks.filter(n => n === d).length - count('truck', d)));
  const room = (d, j) => (count('hub', d, j) ? 0 : Math.min(c.caps[d - 1][j === 'X' ? 0 : 1], c.sites[j].demand));
  const lot = id => c.lots.find(l => l.id === id);
  const fits = (plan, extraDay) => E.DAYS.every(d => {
    const legs = plan.filter(p => p[0] === d); if (legs.length > trucks(d) + (d === extraDay)) return false;
    return E.HUBS.every(j => E.sum(legs.filter(p => p[2] === j).map(p => E.tonnes(lot(p[1])))) <= room(d, j));
  });
  const off = E.broken(c, w), firm = w.plan.filter(p => !off.includes(p));
  assert(fits(firm, 0), 'unaffected trips can still run'); assert.equal(off.length === 0, fits(w.plan, 0), 'a problem is noticed exactly when it matters');
  if (off.length) hurt++;
  const r = E.replan(c, w), rained = d => count('rain', d) > 0;
  E.DAYS.forEach(d => assert.equal(r.results[d] === null, d < w.now || rained(d)));
  r.results.forEach((q, extraDay) => {
    if (!q) return; replans++;
    const ahead = q.plan.slice(w.done.length); assert.deepEqual(q.plan.slice(0, w.done.length), w.done);
    assert(ahead.every(p => p[0] >= w.now && !rained(p[0]) && !at(w.done, p[1]) && !E.blocks(c, lot(p[1]), p[2]).length)); assert(fits(ahead, extraDay));
    assert(firm.every(p => at(ahead, p[1])), 'no unaffected farmer loses the pickup'); moved += firm.filter(p => String(at(ahead, p[1])) !== String(p)).length;
    // Brute force: most promised farmers served first, then the best money plus 500 for every trip left exactly as promised.
    const value = plan => E.score(c, plan).margin + 2e7 * plan.filter(p => at(off, p[1])).length + 500 * plan.filter(p => w.plan.some(q => String(q) === String(p))).length;
    const ids = [...live].map(i => E.IDS[i]).filter(id => !at(w.done, id)); let best = -1e18;
    (function go(i, plan) {
      if (!fits(plan, extraDay)) return;
      if (i === ids.length) { if (firm.every(p => at(plan, p[1]))) best = Math.max(best, value(plan)); return; }
      const l = lot(ids[i]); go(i + 1, plan);
      for (let d = Math.max(l.a, w.now); d <= l.b; d++) for (const j of E.HUBS) {
        if (rained(d) || E.blocks(c, l, j).length || E.score(c, [[d, l.id, j]]).margin < -1e-6) continue;
        go(i + 1, [...plan, [d, l.id, j]]);
      }
    })(0, []);
    near(value(ahead), best, 'brute force ' + k);
    near(r.gains[extraDay], q.margin - r.results[0].margin, 'gain');
    const next = { ...w, trucks: extraDay ? [...w.trucks, extraDay] : w.trucks, plan: ahead };
    assert(E.validWeek(c, next)); assert.equal(E.broken(c, next).length, 0, 'an approved plan is not broken');
    // Everybody stands somewhere, and only one place.
    c.lots.forEach(l => {
      const s = E.standing(c, next, ahead, l), leg = at(ahead, l.id);
      if (at(w.done, l.id)) assert.equal(s.code, 'cleared'); else if (l.off) assert.equal(s.code, 'out');
      else if (leg) { assert.equal(s.code, leg[0] === l.b ? 'tight' : 'safe'); assert(s.spare >= 0); } else assert.equal(s.code, l.b < w.now ? 'missed' : 'none');
    });
  });
}
assert(hurt > 100 && moved > 0);

// The example: rain on Day 3 stops I and K. D and J keep Day 4.
const c = E.seed(), first = E.startWeek(4, E.analyse(c).results[4].plan), rain = { ...first, problems: [{ type: 'rain', day: 3 }] };
assert.deepEqual(E.broken(c, rain).map(p => p[1]), ['I', 'K']);
const r = E.replan(c, rain); assert.deepEqual(at(r.results[0].plan, 'J'), [4, 'J', 'X']); assert.deepEqual(at(r.results[0].plan, 'D'), [4, 'D', 'X']); assert.equal(at(r.results[0].plan, 'I'), undefined);
console.log('example, rain on Day 3:', r.results.map(q => q && `${q.tonnes} t ₹${Math.round(q.margin)}`).join(' | '), 'extra truck pays most on Day', r.best);

assert(!E.canReport(c, rain, { type: 'truck', day: 3 })); assert(!E.canReport(c, { ...first, now: 2 }, { type: 'rain', day: 1 }));
{ const one = { ...first, problems: [{ type: 'truck', day: 1 }] }; assert(!E.canReport(c, one, { type: 'truck', day: 1 })); assert(E.canReport(c, one, { type: 'hub', day: 1, hub: 'X' })); }
// One truck down on a day with two trips: somebody who was promised that day keeps the truck that still runs.
{ const s = E.seed(); s.caps[1][0] = 13; const w = { ...E.startWeek(4, E.analyse(s).results[4].plan), problems: [{ type: 'truck', day: 2 }] };
  const day2 = w.plan.filter(p => p[0] === 2).map(p => p[1]); assert.equal(day2.length, 2);
  for (const q of E.replan(s, w).results) if (q) assert(day2.some(id => at(q.plan, id)), 'promised farmers come before new ones'); }
{ let w = first; for (let n = 0; n < 20; n++) w = { ...w, trucks: [...w.trucks, 4], problems: [...w.problems, { type: 'truck', day: 4 }] };
  assert(E.validWeek(c, w)); assert(!E.canReport(c, w, { type: 'rain', day: 1 })); }
// Saved weeks: junk and tampering are refused.
for (const junk of [null, 1, 'x', [], {}, { ...first, now: 0 }, { ...first, now: 6 }, { ...first, now: 1.5 }, { ...first, trucks: ['4'] }, { ...first, trucks: [] }, { ...first, plan: [[4, 'F', 'X']] }, { ...first, done: [[1, 'F', 'X']] },
  { ...first, now: 3 }, { ...first, problems: [{ type: 'flood', day: 1 }] }, { ...first, problems: [{ type: 'hub', day: 1, hub: '<b>' }] }, { ...first, problems: [{ type: 'rain', day: 1, hub: 'X' }] }]) assert.equal(E.validWeek(c, junk), false, JSON.stringify(junk));
assert(E.validWeek(c, copy(rain))); assert.equal(E.validWeek({ ...c, benchmark: true }, first), false);
let end = first; while (end.now < 5) end = E.finishDay(end); assert.equal(end.plan.length, 0); assert.equal(end.done.length, 7); assert(E.validWeek(c, end));

const wide = E.seed(); wide.slots = [3, 3, 3, 3]; wide.caps = wide.caps.map(() => [100, 100]); wide.sites.X.demand = wide.sites.Y.demand = 100; wide.sites.X.maxMoisture = 99;
wide.lots.forEach(l => Object.assign(l, { a: 1, b: 4, buyers: 'XY', crop: 'Rice' }));
const big = E.startWeek(0, E.solve(wide).plan), t0 = performance.now(); E.replan(wide, { ...big, problems: [{ type: 'truck', day: 1 }] });
console.log(`all harvest week checks passed: ${replans} new plans, ${hurt} harmful problems; worst case ${Math.round(performance.now() - t0)} ms`);
