/* Predictions: the chance of rain on each collection day, and what that does to a plan.
   Pure functions. The rain numbers (RAIN) come from rain_test/. The plans always come from the engine. */
function createPredict(E, RAIN) {
  'use strict';
  const DEFAULT = { date: '10-25', wet: false, own: [null, null, null, null], humidity: null };
  // date: the month and day of Day 1. wet: did it rain on the day before? own: the user's forecast for a day, in percent.
  // humidity: average humidity of the day before Day 1, in percent, or null when nobody knows it.
  function weather(raw) {
    const r = raw && typeof raw === 'object' ? raw : {}, own = Array.isArray(r.own) ? r.own : [];
    if (typeof r.date !== 'string' || !/^(10-(0[1-9]|[12]\d|3[01])|11-(0[1-9]|[12]\d|30))$/.test(r.date) || typeof r.wet !== 'boolean' || own.length !== 4) return null;
    const humidity = r.humidity ?? null; if (humidity !== null && !(Number.isFinite(humidity) && humidity >= 0 && humidity <= 100)) return null;
    return own.every(v => v === null || (Number.isFinite(v) && v >= 0 && v <= 100)) ? { date: r.date, wet: r.wet, own: own.map(v => (v === null ? null : v + 0)), humidity } : null;
  }
  const since = date => { const [m, d] = date.split('-').map(Number); return (m === 10 ? 0 : 31) + d - 1; }; // days since 1 October
  // The model predicts tomorrow from today, so the season counts from the day before.
  const chance = (w, d, wetBefore) => (w.own[d - 1] !== null ? w.own[d - 1] / 100
    : 1 / (1 + Math.exp(-(RAIN.base + RAIN.season * (since(w.date) + d - 2) / 30 + RAIN.wet * (wetBefore ? 1 : 0)))));
  const rained = (v, d) => v.problems.some(p => p.type === 'rain' && p.day === d);
  // Follows every wet or dry story of the days left. After rain the engine plans again with the trucks there are,
  // as the coordinator would. Nobody in the story knows tomorrow's weather.
  function outlook(c, week, w) {
    const out = { rain: E.DAYS.map(() => 0), expected: 0, low: Infinity, high: -Infinity, collected: {}, dryDay: {} };
    E.IDS.split('').forEach(id => { out.collected[id] = out.dryDay[id] = 0; });
    (function go(v, wetBefore, p) {
      if (v.now > 4) {
        const m = E.tally(c, v, v.done).margin;
        out.expected += p * m; out.low = Math.min(out.low, m); out.high = Math.max(out.high, m);
        v.done.forEach(([, id]) => { out.collected[id] += p; });
        c.lots.forEach(l => { if (E.DAYS.some(d => d >= Math.max(l.a, week.now) && d <= E.deadline(v, l) && !rained(v, d))) out.dryDay[l.id] += p; });
        return;
      }
      const d = v.now, known = rained(v, d), q = known ? 1 : chance(w, d, wetBefore);
      for (const [wet, share] of [[true, q], [false, 1 - q]]) {
        if (!share) continue;
        let x = wet && !known ? { ...v, problems: [...v.problems, { type: 'rain', day: d }] } : v;
        if (wet) out.rain[d - 1] += p * share;
        if (E.broken(c, x).length) x = { ...x, plan: E.replan(c, x, []).results[0].plan.slice(x.done.length) };
        go(E.finishDay(x), wet, p * share);
      }
    })(week, week.now > 1 ? rained(week, week.now - 1) : w.wet, 1);
    return out;
  }
  // results: one plan per choice (0 = no extra truck). Returns the average outcome of each, and the gain over choice 0.
  function compare(c, week, results, w) {
    const all = results.map((r, i) => r && outlook(c, week ? { ...week, trucks: i ? [...week.trucks, i] : week.trucks, plan: r.plan.slice(week.done.length) } : E.startWeek(i, r.plan), w));
    return all.map(o => o && { ...o, gain: o.expected - all[0].expected });
  }
  // Facts about a plan that deserve attention. Nothing here is a prediction.
  function watch(c, r, extra) {
    const at = d => r.plan.filter(p => p[0] === d), lot = id => c.lots.find(l => l.id === id), list = [];
    const last = r.plan.filter(p => p[0] === lot(p[1]).b).map(p => p[1]), close = r.plan.filter(p => c.sites[p[2]].maxMoisture - lot(p[1]).moisture < 3).map(p => p[1]);
    const full = E.DAYS.filter(d => at(d).length && at(d).length === c.slots[d - 1] + (extra === d ? 1 : 0)), idle = E.DAYS.filter(d => at(d).length < c.slots[d - 1] + (extra === d ? 1 : 0));
    const tight = E.DAYS.flatMap(d => E.HUBS.filter(j => { const used = E.sum(at(d).filter(p => p[2] === j).map(p => E.tonnes(lot(p[1])))); return used && E.intake(c, d, j) - used < 2; }).map(j => [d, j]));
    if (last.length) list.push({ code: 'last_day', fields: last });
    if (close.length) list.push({ code: 'near_moisture_limit', fields: close });
    if (tight.length) list.push({ code: 'hub_nearly_full', places: tight });
    if (full.length) list.push({ code: 'no_spare_truck', days: full });
    if (idle.length) list.push({ code: 'truck_unused', days: idle });
    return list;
  }
  return { DEFAULT, weather, since, chance, outlook, compare, watch };
}
globalThis.createPredict = createPredict;
if (typeof module !== 'undefined') module.exports = createPredict;
