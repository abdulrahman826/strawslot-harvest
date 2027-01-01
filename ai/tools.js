/* The agent's tools. Every number the agent uses comes from here, and here it comes from the engine or the rain model.
   All tools only read. None can change a plan. */
function agentTools(E, P, R) {
'use strict';
const HUB = { X: 'Briquettes', Y: 'Compost' }, KEY = { Briquettes: 'X', Compost: 'Y' };
const day = (min = 1) => ({ type: 'integer', minimum: min, maximum: 4 }), field = { type: 'string', enum: [...'ABCDEFGHIJKL'] }, hub = { type: 'string', enum: ['Briquettes', 'Compost'] };
const option = { type: 'string', enum: ['option_0', 'option_1', 'option_2', 'option_3', 'option_4'], description: 'option_0 uses the trucks there are. option_N adds one truck on Day N.' };
const tool = (name, label, description, properties = {}, required = []) => ({ name, label, description, parameters: { type: 'object', properties, required, additionalProperties: false } });
const TOOLS = [
  tool('get_current_farm_state', 'Read the fields, trucks and hubs', 'All fields, truck counts, hub space, the running harvest, reported problems, and doubtful or missing inputs.'),
  tool('analyse_collection_plan', 'Studied a plan', 'Trips, money, fields left out with the reason, and weak points of one option.', { option }, ['option']),
  tool('compare_truck_scenarios', 'Compared every truck option', 'Solves all options exactly and checks each one: straw, money left after costs, gain, and the average gain when it may rain.'),
  tool('get_field_risk', 'Checked one field', 'Window, deadline, spare days, moisture against hub limits, chance of a dry day, and chance that it gets collected.', { field, option }, ['field', 'option']),
  tool('evaluate_weather_impact', 'Worked out what rain could do', 'Chance of rain per day, and the average, worst and best money of one option over all wet and dry stories.', { option }, ['option']),
  tool('simulate_disruption', 'Tried out a problem', 'Pretends that something goes wrong, then plans the days left again.', { type: { type: 'string', enum: ['rain', 'truck', 'hub'] }, day: day(), hub, option }, ['type', 'day', 'option']),
  tool('run_optimisation', 'Planned again with other numbers', 'Solves everything again after changing assumptions. Leave out what stays the same.', {
    moisture_points: { type: 'number', minimum: -20, maximum: 20 }, price_percent: { type: 'number', minimum: -90, maximum: 100 }, transport_percent: { type: 'number', minimum: -90, maximum: 200 }, leave_out_field: field }),
  tool('explain_plan_decision', 'Looked up why a field is where it is', 'What each hub would pay or refuse, what the field does in the option, and what the whole plan loses without it.', { field, option }, ['field', 'option']),
  tool('calculate_incremental_margin', 'Split a gain into sales and costs', 'Difference between two options in straw, sales, each cost and money left.', { from: option, to: option }, ['from', 'to']),
  tool('validate_collection_plan', 'Ran the separate checker', 'Replays trips against every rule, without the solver. Give an option, or your own trips.', { option, trips: { type: 'array', maxItems: 20, items: { type: 'object', properties: { day: day(), field, hub }, required: ['day', 'field', 'hub'], additionalProperties: false } } }),
  tool('separate_problems', 'Took the problems apart', 'Plans again with each reported problem alone, and with each one taken away, to see which one hurts most.'),
  tool('find_trucks_needed', 'Counted the trucks needed', 'The fewest extra trucks, up to three, that keep every affected farmer who can still be saved, and who cannot be saved by any truck.'),
  tool('compare_goals', 'Compared other goals', 'Solves the days again for other goals: most farmers, safe deadlines, fewest km, and a balance. All follow the same rules.', { option }, ['option']),
  tool('check_field_readiness', 'Checked which straw is dry enough', 'Moisture against the limits, a range for later days, the chance of damp days, and which reading would be worth most.', { option }, ['option']),
  tool('get_fire_history', 'Read the fire study', 'Tested results of the separate fire study on real satellite records. It has no link to the example fields.')
];

// A small checker for the schema features used above. Returns a list of problems.
function problems(schema, v, path = 'arguments') {
  const bad = m => [`${path}: ${m}`];
  if (schema.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return bad('must be an object');
    return [...(schema.required || []).filter(k => v[k] === undefined).map(k => `${path}.${k}: is required`),
      ...Object.entries(v).flatMap(([k, x]) => (Object.hasOwn(schema.properties, k) ? problems(schema.properties[k], x, `${path}.${k}`) : [`${path}.${k}: is not known`]))];
  }
  if (schema.type === 'array') return !Array.isArray(v) ? bad('must be a list') : v.length > (schema.maxItems ?? 99) || v.length < (schema.minItems ?? 0) ? bad(`must have ${schema.minItems ?? 0} to ${schema.maxItems} items`) : v.flatMap((x, i) => problems(schema.items, x, `${path}[${i}]`));
  if (schema.type === 'string') return typeof v !== 'string' ? bad('must be text') : schema.enum && !schema.enum.includes(v) ? bad(`must be one of ${schema.enum.join(', ')}`) : schema.maxLength && v.length > schema.maxLength ? bad(`is too long, ${schema.maxLength} characters at most`) : schema.minLength && v.trim().length < schema.minLength ? bad('must not be empty') : [];
  if (typeof v !== 'number' || !Number.isFinite(v) || (schema.type === 'integer' && !Number.isInteger(v))) return bad(`must be a${schema.type === 'integer' ? ' whole' : ''} number`);
  return v < schema.minimum || v > schema.maximum ? bad(`must be from ${schema.minimum} to ${schema.maximum}`) : [];
}

/* ctx: { scenario, week (null before the harvest starts), weather, example } - all already checked by agent.js. */
function createTools(ctx) {
  const { scenario: c, week, weather } = ctx, whole = n => Math.round(n) + 0, pct = n => Math.round(1000 * n) / 10, lot = id => c.lots.find(l => l.id === id);
  const broken = week ? E.broken(c, week) : [], mode = !week ? 'before_harvest' : broken.length ? 'problem_waiting' : 'harvest_running';
  const offer = mode === 'problem_waiting' ? E.replan(c, week) : null, x0 = week ? E.remaining(c, week) : c;
  const results = !week ? E.run(c) : offer ? offer.results.map((r, i) => (E.offered(offer, broken, i) ? r : null)) : [E.tally(c, week, [...week.done, ...week.plan]), null, null, null, null];
  const ahead = i => results[i].plan.slice(week ? week.done.length : 0), checked = new Set();
  const asWeek = i => (week ? { ...week, trucks: i ? [...week.trucks, i] : week.trucks, plan: ahead(i) } : E.startWeek(i, results[i].plan));
  const legal = i => (week ? E.validWeek(c, asWeek(i)) && !E.broken(c, asWeek(i)).length : E.check(c, results[i], i));
  const index = name => {
    const i = +name.slice(-1); if (results[i]) return i;
    throw new Error(mode === 'harvest_running' ? 'The harvest is running and no problem is waiting, so only option_0 (the promised plan) exists.' : `An extra truck on Day ${i} cannot run or brings nothing, so it is not offered.`);
  };
  const money = legs => (week ? E.tally(c, week, legs) : E.score(c, legs)).margin; // with the moisture that is known now
  const trip = ([d, id, j]) => ({ day: d, field: id, hub: HUB[j], tonnes: E.tonnes(lot(id)), money_left_rs: whole(money([[d, id, j]])) });
  const sums = r => ({ trips: r.plan.length, straw_t: r.tonnes, money_left_rs: whole(r.margin) });
  const facts = (x, r, extra) => P.watch(x, r, extra).map(w => ({ ...w, ...(w.places ? { places: w.places.map(([d, j]) => ({ day: d, hub: HUB[j] })) } : {}) }));
  // Why a field has no truck, or null when that is for whyHeld to say.
  const gone = l => { const did = week?.done.find(p => p[1] === l.id); return did ? `Already collected on Day ${did[0]}.` : l.off ? 'Left out by the user.' : week && E.deadline(week, l) < week.now ? `Its last possible day, Day ${E.deadline(week, l)}, has passed.` : week && E.deadline(week, l) < l.a ? `It must be clear by Day ${E.deadline(week, l)}, but it is ready on Day ${l.a} only.` : null; };
  let rainy = null; const rain = () => (rainy ||= P.compare(c, week, results, weather));

  const run = {
    get_current_farm_state() {
      const x = week ? E.remaining(c, week) : c, doubts = [];
      if (ctx.example) doubts.push('All farm numbers are the built-in made-up example.');
      if (weather.own.every(v => v === null)) doubts.push('No local forecast was entered. Rain chances come from past Octobers and Novembers only.');
      const near = c.lots.filter(l => E.tonnes(l) && l.buyers.split('').some(j => Math.abs(c.sites[j].maxMoisture - l.moisture) <= 2)).map(l => l.id);
      const from = k => c.lots.filter(l => E.tonnes(l) && l.source === k).map(l => l.id), unsure = from('unverified'); if (unsure.length) doubts.push(`Nobody has confirmed the numbers of fields ${unsure.join(', ')}.`);
      if (near.length) doubts.push(`Moisture is within 2 points of a hub limit for fields ${near.join(', ')}. Measure these again.`);
      return { situation: mode, today: week ? week.now : 1, options_open: results.flatMap((r, i) => (r ? [`option_${i}`] : [])),
        days: E.DAYS.map(d => ({ day: d, trucks: x.slots[d - 1], briquettes_space_t: E.intake(x, d, 'X'), compost_space_t: E.intake(x, d, 'Y') })),
        fields: c.lots.map(l => ({ field: l.id, crop: l.crop, straw_to_spare_t: E.tonnes(l), moisture_pct: l.moisture, ready_day: l.a, clear_by_day: l.b, left_out_by_user: l.off,
          can_go_to: E.HUBS.filter(j => !E.blocks(x, x.lots.find(q => q.id === l.id), j).length).map(j => HUB[j]) })),
        costs_source: c.source, number_sources: Object.fromEntries(E.SOURCES.map(k => [k, from(k)])),
        moisture_limits_pct: { Briquettes: c.sites.X.maxMoisture, Compost: c.sites.Y.maxMoisture },
        ...(week ? { problems: week.problems.map(p => ({ ...p, text: E.tell(p) })), finished_trips: week.done.map(trip), promised_trips: week.plan.map(trip), trips_that_can_no_longer_run: broken.map(trip) } : {}),
        doubtful_inputs: doubts };
    },
    analyse_collection_plan({ option }) {
      const i = index(option), r = results[i], x = week ? E.remaining(c, week) : c, left = { plan: ahead(i) };
      if (legal(i)) checked.add(i);
      return { option, ...sums(r), sales_rs: whole(r.revenue), collection_cost_rs: whole(r.collection), transport_cost_rs: whole(r.transport), processing_cost_rs: whole(r.processing), driving_km_both_ways: whole(2 * r.km), trips: ahead(i).map(trip), fields_without_a_truck: c.lots.filter(l => !r.plan.some(p => p[1] === l.id)).map(l => ({ field: l.id, why: gone(l) || E.whyHeld(x, left, i, x.lots.find(q => q.id === l.id)).text })),
        weak_points: facts(x, { plan: ahead(i) }, i), passed_separate_check: legal(i) };
    },
    compare_truck_scenarios() {
      const o = rain(), lost = broken.map(p => p[1]);
      return { compared_with: 'option_0', options: results.flatMap((r, i) => {
        if (!r) return []; const ok = legal(i); if (ok) checked.add(i);
        const moves = E.changes(c, week ? { plan: week.plan } : results[0], { plan: ahead(i) }).filter(m => !week || m.from || m.to).map(m => `Field ${m.id}: ${m.from ? `Day ${m.from[0]} to ${HUB[m.from[2]]}` : 'no truck'} -> ${m.to ? `Day ${m.to[0]} to ${HUB[m.to[2]]}` : 'no truck'}`);
        return [{ option: `option_${i}`, extra_truck: i ? `Day ${i}` : 'none', ...sums(r), driving_km_both_ways: whole(2 * r.km), extra_straw_t: r.tonnes - results[0].tonnes, useful: !i || (week ? true : r.margin - results[0].margin > .5), gain_rs: Math.floor(r.margin - results[0].margin + 1e-6), average_gain_if_it_may_rain_rs: whole(o[i].gain),
          ...(lost.length ? { affected_fields_still_collected: lost.filter(id => ahead(i).some(p => p[1] === id)), affected_fields_lost: lost.filter(id => !ahead(i).some(p => p[1] === id)) } : {}),
          changes: moves, passed_separate_check: ok }];
      }), ...(week ? { extra_truck_brings_nothing_or_cannot_run_on_days: E.DAYS.filter(d => !results[d]) } : {}), note: 'The gain is the most worth paying for the truck on top of its normal trip cost.' };
    },
    get_field_risk({ field, option }) {
      const i = index(option), l = lot(field), o = rain()[i], leg = ahead(i).find(p => p[1] === field), done = week?.done.find(p => p[1] === field);
      return { field, straw_to_spare_t: E.tonnes(l), ready_day: l.a, clear_by_day: l.b, planned: done ? `Collected on Day ${done[0]}` : leg ? `Day ${leg[0]} to ${HUB[leg[2]]}` : 'No truck', spare_days: leg ? l.b - leg[0] : null,
        moisture_pct: l.moisture, points_below_limit: Object.fromEntries(E.HUBS.map(j => [HUB[j], Math.round(10 * (c.sites[j].maxMoisture - l.moisture)) / 10])),
        chance_of_a_dry_day_in_its_window_pct: pct(o.dryDay[field]), chance_it_is_collected_pct: pct(o.collected[field]), note: 'Chances are predictions. They count rain only, not breakdowns or wet straw.' };
    },
    evaluate_weather_impact({ option }) {
      const i = index(option), o = rain()[i];
      return { option, chance_of_rain_pct: E.DAYS.map((d, k) => ({ day: d, pct: week && d < week.now ? null : pct(o.rain[k]), dry_pct: week && d < week.now ? null : pct(1 - o.rain[k]), source: week && d < week.now ? (week.problems.some(p => p.type === 'rain' && p.day === d) ? 'past, rain was reported' : 'past, no rain was reported') : week?.problems.some(p => p.type === 'rain' && p.day === d) ? 'reported by the user' : weather.own[k] === null ? 'rain model' : 'forecast entered by the user' })),
        money_left_rs: { if_all_goes_to_plan: whole(results[i].margin), average: whole(o.expected), worst_story: whole(o.low), best_story: whole(o.high) }, note: 'After each rain day the exact planner plans again with the same trucks.' };
    },
    simulate_disruption({ type, day: d, hub: h, option }) {
      const i = index(option), p = type === 'hub' ? { type, day: d, hub: KEY[h] } : { type, day: d }, w = asWeek(i);
      if (type === 'hub' && !h) throw new Error('Give the hub that closes.');
      if (!E.canReport(c, w, p)) throw new Error(`This cannot happen on Day ${d}: the day is past, no truck runs, or it is already reported.`);
      const after = { ...w, problems: [...w.problems, p] }, off = E.broken(c, after), before = results[i].margin;
      if (!off.length) return { what_if: { type, day: d, hub: h }, trips_hit: [], effect: 'No trip is affected.' };
      const r = E.replan(c, after);
      return { what_if: { type, day: d, hub: h }, started_from: option, trips_hit: off.map(trip), new_plans: r.results.flatMap((q, k) => (!E.offered(r, off, k) ? [] : [{ extra_truck: k ? `Day ${k}` : 'none', ...sums(q), less_than_before_rs: whole(before - q.margin),
        hit_fields_saved: off.map(v => v[1]).filter(id => q.plan.some(v => v[1] === id)), hit_fields_lost: off.map(v => v[1]).filter(id => !q.plan.some(v => v[1] === id)) }])), passed_separate_check: true, note: 'A what-if, not an option.' };
    },
    run_optimisation(a) {
      const x = structuredClone(c), list = [];
      if (a.moisture_points) { x.lots.forEach(l => { l.moisture = Math.min(99, Math.max(0, l.moisture + a.moisture_points)); }); list.push(`moisture ${a.moisture_points} points`); }
      if (a.price_percent) { E.HUBS.forEach(j => { x.sites[j].price *= 1 + a.price_percent / 100; }); list.push(`prices ${a.price_percent}%`); }
      if (a.transport_percent) { x.rate *= 1 + a.transport_percent / 100; x.fee *= 1 + a.transport_percent / 100; list.push(`transport ${a.transport_percent}%`); }
      if (a.leave_out_field) { lot(a.leave_out_field); x.lots.find(l => l.id === a.leave_out_field).off = true; list.push(`field ${a.leave_out_field} left out`); }
      const rs = E.run(x), adv = E.advise(x, rs), ok = rs.every((r, i) => E.check(x, r, i));
      return { assumed: list.length ? list : ['nothing changed'], plan_before_harvest: sums(rs[0]), best_days_for_an_extra_truck: adv.best, extra_truck_worth_up_to_rs: Math.floor(adv.gain + 1e-6), passed_separate_check: ok, note: 'Plans the whole four days from the start. A what-if, not an option.' };
    },
    explain_plan_decision({ field, option }) {
      const i = index(option), l = lot(field), leg = ahead(i).find(p => p[1] === field), x = structuredClone(x0), q = x.lots.find(v => v.id === field);
      const past = gone(l); if (past) return { field, option, planned: past };
      const why = leg ? null : E.whyHeld(x, { plan: ahead(i) }, i, q).text, out = { field, option, planned: leg ? trip(leg) : 'No truck', why_no_truck: why,
        hubs: E.HUBS.map(j => { const no = E.blocks(x, q, j); return { hub: HUB[j], km: E.km(l, j), ...(no.length ? { refused_because: no } : { money_left_rs: whole(money([[Math.max(l.a, week?.now || 1), field, j]])) }) }; }) };
      if (!week && leg) { q.off = true; const r = E.solve(x, i); out.best_plan_without_this_field = { ...sums(r), less_than_with_it_rs: whole(results[i].margin - r.margin) }; }
      return out;
    },
    calculate_incremental_margin({ from, to }) {
      const a = results[index(from)], b = results[index(to)], d = k => whole(b[k] - a[k]);
      return { from, to, straw_t: b.tonnes - a.tonnes, sales_rs: d('revenue'), collection_cost_rs: d('collection'), transport_cost_rs: d('transport'), processing_cost_rs: d('processing'), money_left_rs: whole(b.margin - a.margin), driving_km_both_ways: whole(2 * (b.km - a.km)), note: 'Sales minus the three costs is the money left. The price of booking the truck is not included.' };
    },
    validate_collection_plan({ option, trips }) {
      if (option) { const i = index(option), ok = legal(i); if (ok) checked.add(i); return { checked: option, legal: ok, rules: 'dates, trucks, hub space, agreements, crop, moisture, distance, one trip per field, totals' }; }
      if (!trips?.length) throw new Error('Give an option or a list of trips.');
      const x = week ? E.remaining(c, week) : c, legs = trips.map(t => [t.day, t.field, KEY[t.hub]]), why = [], seen = new Set();
      for (const [d, id, j] of legs) {
        const l = x.lots.find(v => v.id === id); if (seen.has(id)) why.push(`Field ${id} is used twice.`); seen.add(id);
        if (d < l.a || d > l.b) why.push(`Field ${id} cannot go on Day ${d}.`); E.blocks(x, l, j).forEach(b => why.push(`Field ${id} to ${HUB[j]}: ${b}.`));
      }
      for (const d of E.DAYS) { const on = legs.filter(p => p[0] === d); if (on.length > x.slots[d - 1]) why.push(`Day ${d} has ${x.slots[d - 1]} trucks, not ${on.length}.`);
        for (const j of E.HUBS) { const t = E.sum(on.filter(p => p[2] === j).map(p => E.tonnes(lot(p[1])))); if (t > E.intake(x, d, j)) why.push(`${HUB[j]} takes ${E.intake(x, d, j)} t on Day ${d}, not ${t}.`); } }
      const ok = E.check(x, E.score(x, legs)); return { checked: 'your trips', legal: ok, broken_rules: why, note: 'Trips given by hand can never be recommended. Only options can.' };
    },
    separate_problems() {
      if (mode !== 'problem_waiting' || week.problems.length < 2) throw new Error('There are not two problems to take apart.');
      const solved = problems => { const w = { ...week, problems }; return { off: E.broken(c, w).map(p => p[1]), r: E.replan(c, w, []).results[0] }; }, promised = E.tally(c, { ...week, problems: [] }, [...week.done, ...week.plan]), all = solved(week.problems), has = r => r.plan.map(p => p[1]);
      const list = week.problems.map(p => {
        const alone = solved([p]), without = solved(week.problems.filter(q => q !== p)).r;
        return { problem: E.tell(p), alone_hits: alone.off, alone_costs_rs: whole(promised.margin - alone.r.margin), if_solved_gains_rs: whole(without.margin - all.r.margin), if_solved_also_collected: has(without).filter(f => !has(all.r).includes(f)) };
      });
      return { together_cost_rs: whole(promised.margin - all.r.margin), added_up_alone_rs: E.sum(list.map(v => v.alone_costs_rs)), problems: list, note: 'Same trucks in every test. Compared with the promised plan.' };
    },
    find_trucks_needed() {
      if (mode !== 'problem_waiting') throw new Error('No promised trip is in trouble.');
      const ids = broken.map(p => p[1]), rainy = d => week.problems.some(p => p.type === 'rain' && p.day === d), open = E.DAYS.filter(d => d >= week.now && !rainy(d));
      const can = id => { const l = x0.lots.find(v => v.id === id); return open.filter(d => d >= l.a && d <= l.b && E.HUBS.some(j => !E.blocks(x0, l, j).length && E.intake(x0, d, j) >= E.tonnes(l) && E.score(x0, [[d, id, j]]).margin >= -1e-6)); };
      const hope = ids.filter(id => can(id).length), days = open.filter(d => hope.some(id => can(id).includes(d))), lost = r => hope.filter(id => !r.plan.some(p => p[1] === id)), now = lost(offer.results[0]);
      let best = { days: [], lost: now, r: offer.results[0] };
      for (let size = 1, sets = days.map(d => [d]); best.lost.length && size <= 3; size++, sets = sets.flatMap(s => days.filter(d => d >= s.at(-1)).map(d => [...s, d])))
        for (const s of sets) { const r = E.replan(c, { ...week, trucks: [...week.trucks, ...s] }, []).results[0], q = lost(r); if (q.length < best.lost.length || (q.length === best.lost.length && s.length === best.days.length && r.margin > best.r.margin + 1e-6)) best = { days: s, lost: q, r }; }
      return { affected: ids, lost_with_the_trucks_there_are: ids.filter(id => !offer.results[0].plan.some(p => p[1] === id)), extra_trucks_needed: best.days.length, on_days: best.days, then_collected: hope.filter(id => now.includes(id) && !best.lost.includes(id)), still_lost: best.lost, no_truck_can_save: ids.filter(id => !hope.includes(id)), money_left_rs: whole(best.r.margin), note: 'Up to three extra trucks were tried. The price of booking them is not known.' };
    },
    compare_goals({ option }) {
      if (week) throw new Error('Farmers were already promised a truck, so the goal is to keep those promises.');
      const i = index(option), list = E.goals(c, i), m = list[0], row = g => ({ goal: g.id, farmers: g.farmers, straw_t: g.tonnes, money_left_rs: whole(g.margin), less_money_rs: whole(m.margin - g.margin), km_both_ways: whole(2 * g.km), less_km: whole(2 * (m.km - g.km)), pickups_with_a_spare_day: g.spare, same_as_money_plan: String(g.plan) === String(m.plan), passed_separate_check: g.checked });
      const more = i ? null : E.DAYS.map(d => ({ d, g: E.goals(c, d, 0, ['farmers'])[0] })).sort((a, b) => b.g.farmers - a.g.farmers || b.g.margin - a.g.margin)[0];
      return { option, goals: list.map(row), ...(more && more.g.farmers > list[1].farmers ? { one_more_truck_for_farmers: { day: more.d, farmers: more.g.farmers, less_money_rs: whole(m.margin - more.g.margin) } } : {}), note: 'The normal plan puts money first and is not changed. No goal may use a trip that loses money.' };
    },
    check_field_readiness({ option }) {
      const i = index(option), now = week ? week.now : 1, d = now === 1 ? R.damp(weather) : null, list = R.fields(x0, ahead(i), now, rain()[i].rain).filter(v => v.verdict !== 'out');
      const rows = list.map(v => ({ field: v.field, verdict: v.verdict, hub: HUB[v.hub], limit_pct: v.limit, moisture_pct: v.moisture, number_is: v.source, ...(v.day ? { on_day: v.day } : {}), prototype_range_pct: v.range, ...(v.verdict === 'wait' && !week ? { a_good_reading_is_worth_rs: Math.floor(Math.max(0, R.worth(c, v, i)) + 1e-6) } : {}) }));
      return { fields: rows, damp_day_chance_pct: d && d.map((p, k) => ({ day: k + 1, pct: pct(p) })), ...(d ? {} : { missing: now > 1 ? 'The chance of damp days is worked out before Day 1 only.' : 'Nobody entered the humidity of today, so there is no prediction of damp days.' }), note: 'There is no trained model of straw moisture: it waits for real field data. Ranges come from a prototype curve that was never tested on other fields. The chance of damp days did worse than "tomorrow is like today" in the 2026 season. The plan uses the moisture that was entered.' };
    },
    get_fire_history: () => ({ source: 'NASA FIRMS, VIIRS S-NPP satellite, Punjab and nearby, tested on 2021 to 2025', share_of_detected_fires_inside_the_chosen_tenth_of_squares_pct: [[2021, 30.1], [2022, 35.3], [2023, 35.9], [2024, 34.5], [2025, 31.6]].map(([year, rule]) => ({ year, rule })), random_choice_pct: 10,
      square_size_km: 10, limits: ['The fields in this plan are made up and have no place on the fire map.', 'The satellite misses many late-afternoon fires since about 2022.', 'Nobody has tested whether collecting straw prevented a fire.'] })
  };
  return { mode, results, checked, legal,
    call(name, args) {
      const t = TOOLS.find(v => v.name === name); if (!t) return { error: `There is no tool called ${String(name).slice(0, 40)}.` };
      const bad = problems(t.parameters, args); if (bad.length) return { error: bad.slice(0, 5).join('; ') };
      try { return run[name](args); } catch (e) { return { error: e.message }; }
    } };
}
return { TOOLS, HUB, KEY, createTools, problems };
}
globalThis.agentTools = agentTools;
if (typeof module !== 'undefined') module.exports = agentTools;
