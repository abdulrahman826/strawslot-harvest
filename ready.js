/* Is a field dry enough to collect? Two sources, never mixed up:
   damp days: a small model trained on real Punjab weather (dry_test/). It needs today's humidity, and without it there is no answer.
   straw moisture on a later day: a PROTOTYPE curve from three published averages of one field. It gives a range, never one number, and it was never tested on other fields.
   Nothing here changes a plan. The planner always uses the moisture that was entered. */
function createReady(E, P, DRY) {
  'use strict';
  const { curve } = DRY, [LOW, HIGH] = curve.floor, one = n => Math.round(10 * n) / 10;
  // Chance that Days 1 to 4 are damp, or null when nobody entered the humidity.
  function damp(w) {
    if (w.humidity === null || w.humidity === undefined) return null;
    const season = (P.since(w.date) - 1) / 30;
    return DRY.humid.map(([base, s, wet, h]) => 1 / (1 + Math.exp(-(base + s * season + wet * (w.wet ? 1 : 0) + h * w.humidity / 100))));
  }
  // Moisture after some days without rain. low: every day dries fast. high: every day is damp, and dry straw takes some moisture back.
  const range = (m, days) => (days <= 0 ? [m, m] : [Math.min(m, LOW + (m - LOW) * Math.exp(-curve.fast * days)), m >= HIGH ? m : HIGH + (m - HIGH) * Math.exp(-curve.fast * days)]).map(one);
  /* One verdict for each field. plan: the trips ahead. now: today. rain: chance of rain for Days 1 to 4.
     ready: clearly under the limit. measure: close to the limit, or rain may come first. wait: too wet now, may dry in time.
     wet: would not dry in time even on the fast curve. unknown: nobody can vouch for the number. out: not in question. */
  function fields(c, plan, now, rain) {
    return c.lots.map(l => {
      const leg = plan.find(p => p[1] === l.id), hubs = E.HUBS.filter(j => l.buyers.includes(j) && !(l.crop === 'Maize' && j === 'X') && E.km(l, j) <= c.radius), base = { field: l.id, moisture: l.moisture, source: l.source };
      if (l.off || E.tonnes(l) <= 0 || !hubs.length || l.b < now) return { ...base, verdict: 'out' };
      if (leg) {
        const limit = c.sites[leg[2]].maxMoisture, wetFirst = 1 - E.DAYS.filter(d => d >= now && d < leg[0]).reduce((a, d) => a * (1 - rain[d - 1]), 1), more = { ...base, hub: leg[2], day: leg[0], limit, range: range(l.moisture, leg[0] - now), rainFirst: wetFirst };
        return { ...more, verdict: l.source === 'unverified' ? 'unknown' : limit - l.moisture < 3 || wetFirst >= .1 ? 'measure' : 'ready' };
      }
      const over = hubs.filter(j => l.moisture > c.sites[j].maxMoisture); if (!over.length) return { ...base, verdict: 'out' }; // moisture is not what keeps this field from a truck
      const first = over.map(j => ({ j, d: E.DAYS.find(d => d >= Math.max(l.a, now) && d <= l.b && range(l.moisture, d - now)[0] <= c.sites[j].maxMoisture && E.intake(c, d, j) >= E.tonnes(l)) })).filter(v => v.d).sort((a, b) => a.d - b.d)[0];
      const j = first?.j || over[0], limit = c.sites[j].maxMoisture;
      return { ...base, hub: j, limit, day: first?.d || null, range: range(l.moisture, (first?.d || l.b) - now), verdict: l.source === 'unverified' ? 'unknown' : first ? 'wait' : 'wet' };
    });
  }
  // What a good reading would be worth: the planner plans again as if the field were just dry enough from that day on.
  function worth(c, v, extra = 0) {
    const x = JSON.parse(JSON.stringify(c)), l = x.lots.find(q => q.id === v.field); l.moisture = v.limit; l.a = Math.max(l.a, v.day);
    return E.solve(x, extra).margin - E.solve(c, extra).margin;
  }
  return { damp, range, fields, worth };
}
globalThis.createReady = createReady;
if (typeof module !== 'undefined') module.exports = createReady;
