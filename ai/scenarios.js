/* Eight worked cases for the Scenario Explorer. Each starts from a fresh copy of the built-in example and changes the inputs listed below.
   Results are never written here: the planner, the separate checker and the agent work them out every time. Nothing touches the saved plan. */
function createScenarios(E, P, agent) {
  'use strict';
  const HUB = { X: 'Briquettes', Y: 'Compost' }, lot = (c, id) => c.lots.find(l => l.id === id);
  // change: edits the copy before the harvest starts. report: a problem reported after farmers were promised a truck.
  const LIST = [
    { id: 'normal', name: 'Normal harvest', group: 'Baseline', what: 'The built-in example with nothing changed. The agent checks the plan and explains it.', intent: 'explain_plan' },
    { id: 'rain', name: 'Rain on Day 3', group: 'Problem', what: 'Farmers were promised a truck. Then rain is reported for Day 3, so no truck can run that day.', report: { type: 'rain', day: 3 } },
    { id: 'truck', name: 'Truck breakdown', group: 'Problem', what: 'Farmers were promised a truck. Then one of the two trucks on Day 2 breaks down.', report: { type: 'truck', day: 2 } },
    { id: 'hub', name: 'Briquettes hub closed', group: 'Problem', what: 'Farmers were promised a truck. Then the Briquettes hub closes on Day 4.', report: { type: 'hub', day: 4, hub: 'X' } },
    { id: 'compost', name: 'Compost short of space', group: 'Capacity', what: 'The Compost hub has only half of its daily space on all four days.', change: c => c.caps.forEach(v => { v[1] = Math.floor(v[1] / 2); }) },
    { id: 'invest', name: 'Is one more truck worth it?', group: 'Money', what: 'Nothing changes except that one extra trip can be booked. The agent compares it on each day.', intent: 'compare_trucks' },
    { id: 'deadline', name: 'Urgent farmers', group: 'Deadline', what: 'Three farmers need their fields clear earlier: Field E by Day 1, Fields I and J by Day 3.', change: c => { lot(c, 'E').b = 1; lot(c, 'I').b = lot(c, 'J').b = 3; } },
    { id: 'moisture', name: 'Wet straw', group: 'Moisture', what: 'All straw is 5 points wetter. Briquettes takes straw up to 15% moisture, so it refuses more fields.', change: c => c.lots.forEach(l => { l.moisture += 5; }) }
  ];
  // Every input that differs, read from the two scenarios. So this list cannot leave anything out.
  function inputs(a, b, report) {
    const out = [], put = (what, from, to) => { if (from !== to) out.push({ what, from, to }); };
    a.slots.forEach((v, i) => put(`Trucks on Day ${i + 1}`, `${v}`, `${b.slots[i]}`)); a.caps.forEach((v, i) => v.forEach((n, h) => put(`${h ? 'Compost' : 'Briquettes'} space on Day ${i + 1}`, `${n} t`, `${b.caps[i][h]} t`)));
    for (const k of ['collection', 'fee', 'rate', 'radius']) put(k, `${a[k]}`, `${b[k]}`); for (const j of E.HUBS) for (const k of Object.keys(a.sites[j])) put(`${HUB[j]} ${k}`, `${a.sites[j][k]}`, `${b.sites[j][k]}`);
    a.lots.forEach((l, i) => Object.keys(l).forEach(k => put(`Field ${l.id} ${{ a: 'ready on', b: 'clear by', moisture: 'moisture' }[k] || k}`, k === 'moisture' ? `${l[k]}%` : 'ab'.includes(k) ? `Day ${l[k]}` : `${l[k]}`, k === 'moisture' ? `${b.lots[i][k]}%` : 'ab'.includes(k) ? `Day ${b.lots[i][k]}` : `${b.lots[i][k]}`)));
    if (report) { const d = report.day, h = E.HUBS.indexOf(report.hub), w = E.remaining(a, { ...E.startWeek(0, []), problems: [report] }); if (report.type === 'hub') put(`${HUB[report.hub]} space on Day ${d}`, `${a.caps[d - 1][h]} t`, '0 t, closed'); else put(`Trucks on Day ${d}`, `${a.slots[d - 1]}`, `${w.slots[d - 1]}`); }
    return out;
  }
  // Trips of an earlier plan that the checker refuses with new numbers: first one by one, then day by day for trucks and space.
  function refused(c, plan) {
    const ok = legs => E.check(c, E.score(c, legs)), alone = plan.filter(p => !ok([p])), rest = plan.filter(p => !alone.includes(p));
    return [...alone, ...E.DAYS.flatMap(d => { const legs = rest.filter(p => p[0] === d); return ok(legs) ? [] : legs; })].map(p => p[1]);
  }
  const money = r => ({ tonnes: r.tonnes, trips: r.plan.length, revenue: r.revenue, collection: r.collection, transport: r.transport, processing: r.processing, costs: r.collection + r.transport + r.processing, margin: r.margin, km: 2 * r.km });
  // Who goes where, and how much of the trucks and the space at the hubs is used. x: what is still possible. extra: day of one more truck.
  const board = (c, x, r, extra) => E.DAYS.map(d => { const legs = r.plan.filter(p => p[0] === d), used = j => E.sum(legs.filter(p => p[2] === j).map(p => E.tonnes(lot(c, p[1])))); return { day: d, trucks: x.slots[d - 1] + (extra === d ? 1 : 0), extra: extra === d, trips: legs.map(([, id, j]) => ({ field: id, hub: j, tonnes: E.tonnes(lot(c, id)) })), hubs: E.HUBS.map(j => ({ hub: j, used: used(j), space: E.intake(x, d, j) })) }; });

  function run(id) {
    const s = LIST.find(v => v.id === id); if (!s) throw new Error('There is no such scenario.');
    const seed = E.seed(), base = E.run(seed)[0], raw = E.seed(); s.change?.(raw); const v = E.validate(raw); if (!v.ok) throw new Error(`The scenario has a mistake in it: ${v.errors[0].message}`);
    const c = v.scenario, week = s.report ? { ...E.startWeek(0, base.plan), problems: [s.report] } : null; if (week && !E.canReport(seed, E.startWeek(0, base.plan), s.report)) throw new Error('This problem cannot happen in the example.');
    const answer = agent.run({ scenario: c, week, weather: P.DEFAULT, page: week ? 'harvest' : 'plan', shown: 0, intent: s.intent || 'next_step', ...(s.change ? { before: base.plan } : {}) });
    const all = week ? E.replan(c, week).results : E.run(c), same = all[0], pick = answer.choice ?? 0, next = all[pick], x = week ? E.remaining(c, week) : c;
    const checked = (r, i) => (week ? E.validWeek(c, { ...week, plan: r.plan, trucks: i ? [i] : [] }) && !E.broken(c, { ...week, plan: r.plan, trucks: i ? [i] : [] }).length : E.check(c, r, i));
    const hit = week ? E.broken(c, week).map(p => p[1]) : refused(c, base.plan), at = (r, f) => r.plan.find(p => p[1] === f) || null;
    const moves = E.changes(c, base, next).map(m => ({ field: m.id, from: m.from, to: m.to }));
    return { id, name: s.name, group: s.group, what: s.what, inputs: inputs(seed, c, s.report), hit, old: { works: !hit.length, board: board(seed, seed, base, 0), money: money(base), checked: E.check(seed, base, 0) },
      same: { money: money(same), checked: checked(same, 0) }, next: { extra: pick, board: board(c, x, next, pick), money: money(next), checked: checked(next, pick) }, gain: next.margin - same.margin,
      moves, also: moves.filter(m => m.from && !m.to && !hit.includes(m.field)).map(m => m.field), kept: hit.filter(f => at(next, f)), lost: hit.filter(f => !at(next, f)), answer };
  }
  return { LIST: LIST.map(({ id, name, group, what }) => ({ id, name, group, what })), run };
}
globalThis.createScenarios = createScenarios;
if (typeof module !== 'undefined') module.exports = createScenarios;
