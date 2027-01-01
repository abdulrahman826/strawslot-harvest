/* Worked cases for the Scenario Explorer. Each ready-made case starts from a fresh copy of the built-in example. A combination that the coordinator builds starts from their own numbers.
   Results are never written here: the planner, the separate checker and the agent work them out every time. Nothing touches the saved plan. */
function createScenarios(E, P, agent) {
  'use strict';
  const HUB = { X: 'Briquettes', Y: 'Compost' }, lot = (c, id) => c.lots.find(l => l.id === id);
  // change: edits the copy before the harvest starts. reports: problems that come after farmers were promised a truck. All of them together are planned for at once.
  const LIST = [
    { id: 'normal', name: 'Normal harvest', group: 'Baseline', what: 'The built-in example with nothing changed. The agent checks the plan and explains it.', intent: 'explain_plan' },
    { id: 'rain', name: 'Rain on Day 3', group: 'Problem', what: 'Farmers were promised a truck. Then rain is reported for Day 3, so no truck can run that day.', reports: [{ type: 'rain', day: 3 }] },
    { id: 'truck', name: 'Truck breakdown', group: 'Problem', what: 'Farmers were promised a truck. Then one of the two trucks on Day 2 breaks down.', reports: [{ type: 'truck', day: 2 }] },
    { id: 'hub', name: 'Briquettes hub closed', group: 'Problem', what: 'Farmers were promised a truck. Then the Briquettes hub closes on Day 4.', reports: [{ type: 'hub', day: 4, hub: 'X' }] },
    { id: 'compost', name: 'Compost short of space', group: 'Capacity', what: 'The Compost hub has only half of its daily space on all four days.', change: c => c.caps.forEach(v => { v[1] = Math.floor(v[1] / 2); }) },
    { id: 'invest', name: 'Is one more truck worth it?', group: 'Money', what: 'Nothing changes except that one extra trip can be booked. The agent compares it on each day.', intent: 'compare_trucks' },
    { id: 'deadline', name: 'Urgent farmers', group: 'Deadline', what: 'Three farmers need their fields clear earlier: Field E by Day 1, Fields I and J by Day 3.', change: c => { lot(c, 'E').b = 1; lot(c, 'I').b = lot(c, 'J').b = 3; } },
    { id: 'moisture', name: 'Wet straw', group: 'Moisture', what: 'All straw is 5 points wetter. Briquettes takes straw up to 15% moisture, so it refuses more fields.', change: c => c.lots.forEach(l => { l.moisture += 5; }) },
    { id: 'rain_truck', name: 'Rain and a breakdown', group: 'Together', what: 'One truck breaks down on Day 2, and rain stops all trucks on Day 3.', reports: [{ type: 'truck', day: 2 }, { type: 'rain', day: 3 }] },
    { id: 'rain_wet_space', name: 'Rain, wet straw, short hub', group: 'Together', what: 'Rain stops Day 3, all straw measures 3 points wetter, and Briquettes has space for only 9 t on Day 4.', reports: [{ type: 'rain', day: 3 }, { type: 'wet', day: 1, points: 3 }, { type: 'space', day: 4, hub: 'X', tonnes: 9 }] },
    { id: 'truck_urgent', name: 'Breakdown and urgent farmers', group: 'Together', what: 'One truck breaks down on Day 2, and two farmers need their fields clear early: Field E by Day 1, Field I by Day 3.', reports: [{ type: 'truck', day: 2 }, { type: 'urgent', day: 1, field: 'E', by: 1 }, { type: 'urgent', day: 1, field: 'I', by: 3 }] },
    { id: 'hub_road', name: 'Hub closed, long roads cut', group: 'Together', what: 'Briquettes closes on Day 4, and no truck can go further than 15 km one way.', reports: [{ type: 'hub', day: 4, hub: 'X' }, { type: 'road', day: 1, km: 15 }] },
    { id: 'five', name: 'Five problems at once', group: 'Together', what: 'A breakdown on Day 2, rain on Day 3, little space at Briquettes on Day 4, wetter straw, and an urgent farmer in Field E.', reports: [{ type: 'truck', day: 2 }, { type: 'rain', day: 3 }, { type: 'space', day: 4, hub: 'X', tonnes: 9 }, { type: 'wet', day: 1, points: 2 }, { type: 'urgent', day: 1, field: 'E', by: 2 }] },
    { id: 'none', name: 'Rain on all four days', group: 'Together', what: 'Rain stops every truck on every day. This shows what the system says when no plan can work.', reports: [1, 2, 3, 4].map(day => ({ type: 'rain', day })) }
  ];
  // Every input that differs, read from the two scenarios. So this list cannot leave anything out.
  function inputs(a, b, week) {
    const out = [], put = (what, from, to) => { if (from !== to) out.push({ what, from, to }); }; if (week) b = E.remaining(a, { ...week, plan: [] }); // what the problems leave over
    a.slots.forEach((v, i) => put(`Trucks on Day ${i + 1}`, `${v}`, `${b.slots[i]}`)); a.caps.forEach((v, i) => v.forEach((n, h) => put(`${h ? 'Compost' : 'Briquettes'} space on Day ${i + 1}`, `${n} t`, `${b.caps[i][h]} t`)));
    for (const k of ['collection', 'fee', 'rate', 'radius']) put({ collection: 'Collection cost per tonne', fee: 'Fixed cost per trip', rate: 'Cost per km', radius: 'Longest one-way trip' }[k], `${a[k]}${k === 'radius' ? ' km' : ''}`, `${b[k]}${k === 'radius' ? ' km' : ''}`); for (const j of E.HUBS) for (const k of Object.keys(a.sites[j])) put(`${HUB[j]} ${k}`, `${a.sites[j][k]}`, `${b.sites[j][k]}`);
    a.lots.forEach((l, i) => Object.keys(l).filter(k => !['source', 'off'].includes(k)).forEach(k => put(`Field ${l.id} ${{ a: 'ready on', b: 'clear by', moisture: 'moisture' }[k] || k}`, k === 'moisture' ? `${l[k]}%` : 'ab'.includes(k) ? `Day ${l[k]}` : `${l[k]}`, k === 'moisture' ? `${b.lots[i][k]}%` : 'ab'.includes(k) ? `Day ${b.lots[i][k]}` : `${b.lots[i][k]}`)));
    return out;
  }
  // Trips of an earlier plan that the checker refuses with new numbers: first one by one, then day by day for trucks and space.
  function refused(c, plan) {
    const ok = legs => E.check(c, E.score(c, legs)), alone = plan.filter(p => !ok([p])), rest = plan.filter(p => !alone.includes(p));
    return [...alone, ...E.DAYS.flatMap(d => { const legs = rest.filter(p => p[0] === d); return ok(legs) ? [] : legs; })].map(p => p[1]);
  }
  const live = c => c.lots.filter(l => E.tonnes(l) > 0).length, last = (c, week, id) => (week ? E.deadline(week, lot(c, id)) : lot(c, id).b);
  // tight: pickups on the last possible day. missed: fields with straw to spare that nobody collects by their day.
  const money = (r, c, week, extra = 0) => ({ tight: r.plan.filter(p => p[0] === last(c, week, p[1])).length, missed: live(c) - r.plan.length, extra: +extra, co2: r.co2, tonnes: r.tonnes, trips: r.plan.length, revenue: r.revenue, collection: r.collection, transport: r.transport, processing: r.processing, costs: r.collection + r.transport + r.processing, margin: r.margin, km: 2 * r.km });
  // Who goes where, and how much of the trucks and the space at the hubs is used. x: what is still possible. extra: day of one more truck.
  const board = (c, x, r, extra) => E.DAYS.map(d => { const legs = r.plan.filter(p => p[0] === d), used = j => E.sum(legs.filter(p => p[2] === j).map(p => E.tonnes(lot(c, p[1])))); return { day: d, trucks: x.slots[d - 1] + (extra === d ? 1 : 0), extra: extra === d, trips: legs.map(([, id, j]) => ({ field: id, hub: j, tonnes: E.tonnes(lot(c, id)) })), hubs: E.HUBS.map(j => ({ hub: j, used: used(j), space: E.intake(x, d, j) })) }; });

  /* pick: the id of a ready-made case, or { reports, scenario, extra, weather } for a combination on the coordinator's own numbers. extra: day of an extra truck in their plan. */
  function run(pick) {
    const own = pick && typeof pick === 'object', s = own ? { id: 'own', name: 'Your combination', group: 'Together', what: '', reports: pick.reports, intent: 'next_step' } : LIST.find(v => v.id === pick); if (!s) throw new Error('There is no such scenario.');
    const from = own ? E.validate(pick.scenario) : { ok: true, scenario: E.seed() }; if (!from.ok || from.scenario.benchmark) throw new Error('These numbers cannot be used here.');
    const seed = from.scenario, booked = own ? pick.extra || 0 : 0; if (booked && !E.DAYS.includes(booked)) throw new Error('Unknown day for the extra truck.');
    const base = E.run(seed)[booked], raw = JSON.parse(JSON.stringify(seed)); s.change?.(raw); const v = E.validate(raw); if (!v.ok) throw new Error(`The scenario has a mistake in it: ${v.errors[0].message}`);
    const c = v.scenario; let week = null;
    if (s.reports) { if (!Array.isArray(s.reports) || !s.reports.length) throw new Error('Choose at least one problem.'); week = E.startWeek(booked, base.plan); for (const p of s.reports) { if (!E.canReport(c, week, p)) throw new Error(`${E.goodProblem(p) ? E.tell(p) : 'One of the problems'} cannot be added here. It changes nothing, or it is already covered by another problem.`); week = { ...week, problems: [...week.problems, p] }; } }
    const off = week ? E.broken(c, week) : [], waiting = !week || off.length, answer = agent.run({ scenario: c, week, weather: own ? pick.weather || P.DEFAULT : P.DEFAULT, page: week ? 'harvest' : 'plan', shown: 0, intent: s.intent || 'next_step', ...(s.change ? { before: base.plan } : {}) }); if (answer.kind !== 'answer') throw new Error(answer.why);
    const all = !week ? E.run(c) : waiting ? E.replan(c, week).results : [E.tally(c, week, week.plan)], same = all[0], i = answer.choice ?? 0, next = all[i], x = week ? E.remaining(c, week) : c;
    const checked = (r, i) => { if (!week) return E.check(c, r, i); const w = { ...week, plan: r.plan, trucks: i ? [...week.trucks, i] : week.trucks }; return E.validWeek(c, w) && !E.broken(c, w).length; };
    const hit = week ? off.map(p => p[1]) : refused(c, base.plan), at = (r, f) => r.plan.find(p => p[1] === f) || null, step = t => answer.trace.steps.find(v => v.tool === t && !v.result.error)?.result || null;
    const moves = E.changes(c, base, next).map(m => ({ field: m.id, from: m.from, to: m.to })), lost = hit.filter(f => !at(next, f));
    return { id: s.id, name: s.name, group: s.group, what: s.what || `${s.reports.map(E.tell).join('. ')}.`, problems: (s.reports || []).map(E.tell), inputs: inputs(seed, c, week), hit, old: { works: !hit.length, extra: booked, board: board(seed, seed, base, booked), money: money(base, seed, null, !!booked), checked: E.check(seed, base, booked) },
      same: { money: money(same, c, week, !!booked), checked: checked(same, 0) }, next: { extra: i, board: board(c, x, next, i), money: money(next, c, week, !!booked + !!i), checked: checked(next, i) }, gain: next.margin - same.margin, works: next.plan.length > 0,
      moves, also: moves.filter(m => m.from && !m.to && !hit.includes(m.field)).map(m => m.field), kept: hit.filter(f => at(next, f)), lost, apart: step('separate_problems'), need: step('find_trucks_needed'), answer };
  }
  return { LIST: LIST.map(({ id, name, group, what }) => ({ id, name, group, what })), run };
}
globalThis.createScenarios = createScenarios;
if (typeof module !== 'undefined') module.exports = createScenarios;
