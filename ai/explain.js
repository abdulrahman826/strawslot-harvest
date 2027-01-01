/* Turns tool results into sentences. Every number is taken from a result. Nothing here calculates a plan or adds a fact. */
function agentExplain(policy) {
  'use strict';
  const num = n => Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 1 }), rs = n => `${n < 0 ? '−' : ''}₹${num(n)}`, and = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const F = ids => `Field${ids.length > 1 ? 's' : ''} ${and(ids)}`, D = ds => `Day${ds.length > 1 ? 's' : ''} ${and(ds.map(String))}`, s_ = (n, one, many) => (n.length > 1 ? many : one), low = t => t[0].toLowerCase() + t.slice(1), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const event = w => (w.type === 'rain' ? `rain on Day ${w.day}` : w.type === 'truck' ? `a truck breakdown on Day ${w.day}` : `${w.hub} closed on Day ${w.day}`), clause = w => (w.type === 'rain' ? `it rains on Day ${w.day}` : w.type === 'truck' ? `a truck breaks down on Day ${w.day}` : `${w.hub} is closed on Day ${w.day}`), cap = t => t[0].toUpperCase() + t.slice(1), strip = t => t.replace(/\.$/, '');
  const truck = i => (i ? `an extra truck on Day ${i}` : 'the trucks you have'), change = a => (a.leave_out_field ? `Field ${a.leave_out_field} is left out` : a.moisture_points !== undefined ? `all straw is ${num(a.moisture_points)} points ${a.moisture_points < 0 ? 'drier' : 'wetter'} than entered` : a.price_percent !== undefined ? `prices ${a.price_percent < 0 ? 'fall' : 'rise'} ${num(a.price_percent)}%` : a.transport_percent !== undefined ? `transport costs ${a.transport_percent < 0 ? 'fall' : 'rise'} ${num(a.transport_percent)}%` : 'nothing changes');

  const perDay = ds => and([...new Set(ds)].map(d => { const n = ds.filter(x => x === d).length; return `Day ${d}${n > 1 ? ` (${n} trucks)` : ''}`; }));
  const GOAL = { money: 'most money', farmers: 'most farmers', deadline: 'safest deadlines', km: 'fewest km', balance: 'balance' };
  // One line for each finished step: what the agent learned.
  function learned({ tool, args, result: r }) {
    if (r.error) return `Not possible: ${r.error}`;
    switch (tool) {
      case 'get_current_farm_state': return `${{ before_harvest: 'This looks at all four days, from before the harvest.', problem_waiting: 'A problem is waiting for a decision.', harvest_running: 'The harvest is running and no problem is waiting.' }[r.situation]} Trucks on Days 1 to 4: ${r.days.map(d => d.trucks).join(', ')}.${r.trips_that_can_no_longer_run?.length ? ` ${F(r.trips_that_can_no_longer_run.map(t => t.field))} cannot be collected as promised.` : ''}`;
      case 'compare_truck_scenarios': return `${many(r.options.length, 'plan')} compared. ${r.options.map(o => `${cap(truck(+o.option.slice(-1)))}: ${o.straw_t} t, ${rs(o.money_left_rs)}`).join('. ')}.`;
      case 'validate_collection_plan': return r.legal ? (args.trips ? 'The earlier plan still follows every rule.' : 'The separate checker found no broken rule.') : `The check failed. ${(r.broken_rules || []).join(' ')}`;
      case 'analyse_collection_plan': return `${many(r.trips.length, 'trip')} ahead. ${r.fields_without_a_truck.length ? `No truck: ${F(r.fields_without_a_truck.map(f => f.field))}.` : 'Every field has a truck.'}`;
      case 'calculate_incremental_margin': return `Sales ${rs(r.sales_rs)}, collection ${rs(r.collection_cost_rs)}, transport ${rs(r.transport_cost_rs)}, processing ${rs(r.processing_cost_rs)}. Left: ${rs(r.money_left_rs)}.`;
      case 'evaluate_weather_impact': return `Chance of rain: ${r.chance_of_rain_pct.filter(v => v.pct !== null).map(v => `Day ${v.day} ${v.pct}%${v.source === 'reported by the user' ? ' (reported)' : ''}`).join(', ')}. Average money left: ${rs(r.money_left_rs.average)}.`;
      case 'simulate_disruption': return !r.trips_hit.length ? `${cap(event(r.what_if))} would stop no trip.` : `${cap(event(r.what_if))} would stop ${F(r.trips_hit.map(t => t.field))}. ${r.new_plans.map(p => `With ${p.extra_truck === 'none' ? 'the trucks there are' : `one more truck on ${p.extra_truck}`}, ${p.hit_fields_saved.length ? `${F(p.hit_fields_saved)} can still go` : 'none of them can go later'}`).join('. ')}.`;
      case 'run_optimisation': return `If ${change(args)}: ${r.plan_before_harvest.straw_t} t, ${rs(r.plan_before_harvest.money_left_rs)}. ${r.best_days_for_an_extra_truck.length ? `An extra truck pays on ${D(r.best_days_for_an_extra_truck)}, up to ${rs(r.extra_truck_worth_up_to_rs)}.` : 'No extra truck pays.'}`;
      case 'get_field_risk': return `Field ${r.field}: ${low(String(r.planned))}${r.spare_days !== null ? `, ${many(r.spare_days, 'spare day')}` : ''}, about ${r.chance_it_is_collected_pct}% likely to be collected if only rain can stop it.`;
      case 'explain_plan_decision': return typeof r.planned === 'object' ? `Field ${r.field} goes on Day ${r.planned.day} to ${r.planned.hub}.` : r.why_no_truck ? `Field ${r.field} has no truck. ${r.why_no_truck}` : `Field ${r.field}: ${r.planned}`;
      case 'separate_problems': return `Together the problems cost ${rs(r.together_cost_rs)}. ${r.problems.map(p => `${p.problem}: ${rs(p.alone_costs_rs)} alone`).join('. ')}.`;
      case 'find_trucks_needed': return `${r.extra_trucks_needed ? `${cap(many(r.extra_trucks_needed, 'extra truck'))} on ${perDay(r.on_days)} would also keep ${F(r.then_collected)}.` : 'More trucks, up to three, would not keep more of the affected farmers.'}${r.still_lost.length ? ` Still lost: ${F(r.still_lost)}.` : ''}${r.no_truck_can_save.length ? ` No truck can save ${F(r.no_truck_can_save)}.` : ''}`;
      case 'compare_goals': return r.goals.map(g => `${cap(GOAL[g.goal])}: ${many(g.farmers, 'farmer')}, ${rs(g.money_left_rs)}, ${g.km_both_ways} km`).join('. ') + '.';
      case 'check_field_readiness': { const by = k => r.fields.filter(f => f.verdict === k).map(f => f.field), say = [['ready', 'Dry enough'], ['measure', 'Measure before loading'], ['wait', 'Too wet now, may dry in time'], ['wet', 'Unlikely to dry in time'], ['unknown', 'No number to rely on']].filter(([k]) => by(k).length).map(([k, t]) => `${t}: ${F(by(k))}`); return `${say.length ? say.join('. ') : 'No field is held back by moisture'}. ${r.damp_day_chance_pct ? `Chance of a damp day: ${r.damp_day_chance_pct.map(v => `Day ${v.day} ${v.pct}%`).join(', ')}. Do not rely on this chance: in the 2026 season it did worse than "tomorrow is like today".` : r.missing}`; }
      case 'get_fire_history': return 'Results of the fire study were read. They have no link to the example fields.';
      default: return 'Done.';
    }
  }

  function answer(s) {
    const { got, chosen, rank } = policy, points = [], risks = [], actions = [], say = (tool, text) => points.push({ tool, text }), warn = (basis, text) => risks.push({ basis, text }), q = s.question, shown = s.ctx.shown, all = t => s.steps.filter(v => v.tool === t && !v.result.error);
    const now = got(s, 'get_current_farm_state'), sims = all('simulate_disruption').map(v => v.result), sets = all('run_optimisation'), done = (headline, more = {}) => ({ headline, points, risks, actions, choice: null, ...more });
    const less = n => (n < 0 ? `${rs(-n)} more` : `${rs(n)} less`), paysNow = (v, i) => `${v.best_days_for_an_extra_truck.includes(i) ? `an extra truck on Day ${i} still pays` : `an extra truck pays on ${D(v.best_days_for_an_extra_truck)}`}, up to ${rs(v.extra_truck_worth_up_to_rs)}`;
    const weather = o => { const w = got(s, 'evaluate_weather_impact', { option: `option_${o}` }); if (w) warn('prediction', `Counting the chance of rain, this plan leaves about ${rs(w.money_left_rs.average)} on average, not ${rs(w.money_left_rs.if_all_goes_to_plan)}.`); };
    const noTruck = a => a.fields_without_a_truck.filter(f => !/^(Already collected|Left out|Its last possible day|It must be clear by)/.test(f.why)).map(f => f.field);
    const plan = o => got(s, 'analyse_collection_plan', { option: `option_${o}` });
    const simText = r => { const hit = r.trips_hit.map(t => t.field); return !hit.length ? `If ${clause(r.what_if)}, no trip is affected.` : `If ${clause(r.what_if)}, ${F(hit)} cannot go as planned. ${r.new_plans.map(p => `With ${p.extra_truck === 'none' ? 'the same trucks' : `one more truck on ${p.extra_truck}`}, ${p.hit_fields_saved.length ? `${F(p.hit_fields_saved)} can still be collected` : 'none of them can be collected'} and ${rs(p.money_left_rs)} is left`).join('. ')}.`; };

    const goalText = r => { const [m, f] = r.goals, k = r.goals.find(g => g.goal === 'km'), x = r.one_more_truck_for_farmers;
      if (f.farmers > m.farmers) say('compare_goals', `The plan for the most farmers serves ${f.farmers} instead of ${m.farmers} and leaves ${rs(f.less_money_rs)} less.`);
      if (x) say('compare_goals', `One more truck on Day ${x.day} would let you serve ${x.farmers} farmers instead of ${f.farmers}. That leaves ${less(x.less_money_rs)} than the plan for money.`);
      if (k.less_km > 0) say('compare_goals', `The plan with the fewest km moves as much straw, drives ${k.less_km} km less and leaves ${rs(k.less_money_rs)} less.`); };
    const readyText = r => { const best = r.fields.filter(f => f.a_good_reading_is_worth_rs >= 1).sort((a, b) => b.a_good_reading_is_worth_rs - a.a_good_reading_is_worth_rs)[0], un = r.fields.filter(f => f.verdict === 'unknown').map(f => f.field);
      if (un.length) { warn('unverified', `Nobody has confirmed the numbers of ${F(un)}, so the plan for ${s_(un, 'it', 'them')} is not certain.`); actions.push(`Measure ${F(un)} before you promise a truck.`); }
      if (best) { actions.push(`Measure Field ${best.field} on Day ${best.on_day}. If it reads ${best.limit_pct}% or less, enter the new number: the plan could then earn up to ${rs(best.a_good_reading_is_worth_rs)} more.`); warn('prediction', `Field ${best.field} may be between ${best.prototype_range_pct[0]}% and ${best.prototype_range_pct[1]}% moist by Day ${best.on_day} if no rain falls. This range comes from a prototype that was never tested on other fields.`); } };
    if (s.intent === 'fires') {
      const r = got(s, 'get_fire_history'), v = r.share_of_detected_fires_inside_the_chosen_tenth_of_squares_pct;
      say('get_fire_history', `A simple rule chose one tenth of the map squares. They held ${Math.min(...v.map(x => x.rule))}% to ${Math.max(...v.map(x => x.rule))}% of the detected fires in the years ${v[0].year} to ${v.at(-1).year}. Choosing at random finds about ${r.random_choice_pct}%.`); r.limits.forEach(t => warn('fact', t));
      return done('The fire map can point to areas. It cannot tell you where to send trucks for these fields.');
    }
    if (s.intent === 'why_field' || s.intent === 'why_hub') {
      const f = q.fields[0], w = got(s, 'explain_plan_decision', { field: f, option: `option_${shown}` }); if (!w) return null;
      const wrongDay = q.days.length && typeof w.planned === 'object' && !q.days.includes(w.planned.day) ? ` It is not on ${D(q.days)} in the plan on screen.` : '';
      for (const h of w.hubs || []) say('explain_plan_decision', h.refused_because ? `${h.hub} is ${h.km} km away and cannot take it: ${h.refused_because.map(low).join(', ')}.` : `${h.hub} is ${h.km} km away. The trip would leave ${rs(h.money_left_rs)} after costs.`);
      if (typeof w.planned === 'object') {
        const p = w.planned, l = now.fields.find(x => x.field === f), b = w.best_plan_without_this_field; say('get_current_farm_state', `It is ready on Day ${l.ready_day} and must be clear by Day ${l.clear_by_day}.`);
        if (b) say('explain_plan_decision', `Without Field ${f}, the best plan would leave ${rs(b.less_than_with_it_rs)} less.`);
        const c = wrongDay && got(s, 'compare_truck_scenarios')?.options.find(v => v.changes.some(x => x.startsWith(`Field ${f}:`) && q.days.some(d => x.includes(`-> Day ${d} `)))); if (c) say('compare_truck_scenarios', `With ${truck(+c.option.slice(-1))} it goes another way: ${c.changes.find(x => x.startsWith(`Field ${f}:`)).replace(' -> ', ', then ').replace(/^Field .: /, '')}.`);
        say('explain_plan_decision', 'The planner compares all fields together. A field can get a different day or hub so that another field also fits.'); const r = got(s, 'get_field_risk'); if (r) warn('prediction', `About ${r.chance_it_is_collected_pct}% likely to be collected, if only rain can stop it. It has ${many(r.spare_days, 'spare day')}.`);
        return done(s.intent === 'why_hub' ? `Field ${f} goes to ${p.hub}: ${w.hubs.filter(h => !h.refused_because).length > 1 ? 'both hubs could take it, and this fits the best whole plan' : 'it is the only hub that can take it'}` : `Field ${f} goes on Day ${p.day} to ${p.hub} because that fits the best whole plan.${wrongDay}`);
      }
      if (!w.why_no_truck) return done(`Field ${f}: ${low(strip(String(w.planned)))}.`);
      say('explain_plan_decision', w.why_no_truck); const c = got(s, 'compare_truck_scenarios'), other = c?.options.filter(o => +o.option.slice(-1) !== shown && o.changes.some(x => x.startsWith(`Field ${f}: no truck ->`))) || [];
      if (other.length && !shown) say('compare_truck_scenarios', `It would get a pickup with ${truck(+other[0].option.slice(-1))}.`);
      actions.push(`Tell the farmer of Field ${f} early, so the field can be cleared another way.`); return done(`Field ${f} has no truck in this plan.`);
    }
    if (/^what_if_(rain|truck|hub)$/.test(s.intent)) {
      if (!sims.length) return done('This problem cannot happen on that day.', { points: [{ tool: 'simulate_disruption', text: s.steps.at(-1)?.result.error || 'The day is past.' }] });
      sims.forEach(r => say('simulate_disruption', simText(r))); const hit = sims.filter(r => r.trips_hit.length), worst = [...hit].sort((a, b) => b.new_plans[0].less_than_before_rs - a.new_plans[0].less_than_before_rs)[0];
      if (worst) { const p = worst.new_plans[0]; say('simulate_disruption', `Without another truck, ${event(worst.what_if)} leaves ${less(p.less_than_before_rs)} than the plan on screen.`); actions.push('If this really happens, report it on the Harvest page. Nothing changes until you approve a new plan.'); }
      if (s.steps.some(v => v.tool === 'simulate_disruption' && v.result.error)) warn('fact', `Not tested: ${s.steps.filter(v => v.tool === 'simulate_disruption' && v.result.error).map(v => `Day ${v.args.day}`).join(', ')}. No truck runs then, the day is past, or this was already reported.`);
      return done(!worst ? `${sims.length > 1 ? 'None of these problems' : cap(event(sims[0].what_if))} would stop a trip.` : sims.length > 1 ? `${cap(event(worst.what_if))} would cost the most. Each day was tested alone.` : `${cap(event(worst.what_if))} would stop ${F(worst.trips_hit.map(t => t.field))}.`);
    }
    if (s.intent === 'what_if_numbers') {
      if (now.situation !== 'before_harvest') return done('The harvest has started, so changed numbers cannot be tested.', { points: [{ tool: 'get_current_farm_state', text: 'This test plans all four days from the start. It would not fit the days that are left.' }] });
      const [a, b] = sets.map(v => v.result); if (!b) return done('That change cannot be tested.', { points: [{ tool: 'run_optimisation', text: s.steps.at(-1).result.error || 'No result.' }] });
      say('run_optimisation', `If ${change(q.change)}, the plan with your trucks moves ${b.plan_before_harvest.straw_t} t and leaves ${rs(b.plan_before_harvest.money_left_rs)}. Now it is ${a.plan_before_harvest.straw_t} t and ${rs(a.plan_before_harvest.money_left_rs)}.`);
      say('run_optimisation', b.best_days_for_an_extra_truck.length ? `An extra truck would then pay on ${D(b.best_days_for_an_extra_truck)}, up to ${rs(b.extra_truck_worth_up_to_rs)}. Now it is up to ${rs(a.extra_truck_worth_up_to_rs)}.` : 'No extra truck would pay then.');
      return done(b.best_days_for_an_extra_truck.length ? `If ${change(q.change)}, an extra truck on ${D(b.best_days_for_an_extra_truck)} ${b.best_days_for_an_extra_truck.every(d => a.best_days_for_an_extra_truck.includes(d)) ? 'still pays' : 'pays. Now it does not'}.` : `If ${change(q.change)}, no extra truck pays.`);
    }
    if (s.intent === 'sensitivity') {
      const best = chosen(s); if (!best?.i) return done(now.situation === 'before_harvest' ? 'No extra truck pays with the numbers as they are.' : 'The harvest has started, so this cannot be tested.');
      for (const v of sets) say('run_optimisation', v.result.best_days_for_an_extra_truck.length ? `If ${change(v.args)}, ${paysNow(v.result, best.i)}.` : `If ${change(v.args)}, no extra truck pays.`); if (sims[0]) say('simulate_disruption', simText(sims[0]));
      const bad = sets.filter(v => !v.result.best_days_for_an_extra_truck.length); return done(bad.length ? `The extra truck stops paying if ${bad.map(v => change(v.args)).join(' or ')}.` : 'The extra truck still pays in every change that was tested.');
    }
    if (s.intent === 'weather') {
      const w = got(s, 'evaluate_weather_impact'); w.chance_of_rain_pct.forEach(v => say('evaluate_weather_impact', v.pct === null ? `Day ${v.day}: ${v.source}.` : v.source === 'reported by the user' ? `Day ${v.day}: rain was reported.` : `Day ${v.day}: about ${v.pct}%, from ${v.source === 'rain model' ? 'the rain model' : 'the forecast you entered'}.`)); weather(shown);
      const o = got(s, 'compare_truck_scenarios')?.options.filter(x => +x.option.slice(-1) && x.useful) || []; o.forEach(x => say('compare_truck_scenarios', `${cap(truck(+x.option.slice(-1)))} is worth about ${rs(x.average_gain_if_it_may_rain_rs)} on average when rain is counted, not ${rs(x.gain_rs)}.`));
      warn('fact', 'The rain model helps for the next day only. After that it is close to the usual chance for the date. After a wet day it says too little. A local forecast is better.'); const open = w.chance_of_rain_pct.filter(v => v.pct !== null), asked = open.find(v => q.days.includes(v.day)), top = [...open].sort((a, b) => b.pct - a.pct)[0]; return done(asked && asked.source !== 'reported by the user' ? `The chance of rain on Day ${asked.day} is about ${asked.pct}%.` : `${top.source === 'reported by the user' ? `Rain was reported for Day ${top.day}.` : `The highest chance of rain is about ${top.pct}%, on Day ${top.day}.`}`);
    }
    if (s.intent === 'goals') {
      if (now.situation !== 'before_harvest') return done('Farmers were already promised a truck, so keeping those promises comes first.', { points: [{ tool: 'get_current_farm_state', text: 'Other goals can be compared before the harvest starts.' }] });
      const r = got(s, 'compare_goals'), other = r.goals.filter(g => !g.same_as_money_plan); r.goals.forEach(g => say('compare_goals', `${cap(GOAL[g.goal])}: ${many(g.farmers, 'farmer')}, ${g.straw_t} t, ${rs(g.money_left_rs)} left, ${g.km_both_ways} km.${g.goal !== 'money' && g.same_as_money_plan ? ' The same plan as for money.' : ''}`)); goalText(r);
      warn('fact', 'What matters most is your decision. The planner only shows the price of each goal.'); return done(other.length ? `${other.length > 1 ? 'Some goals lead' : 'One goal leads'} to another plan: ${and(other.map(g => GOAL[g.goal]))}` : 'Every goal that was compared leads to the same plan');
    }
    if (s.intent === 'urgent_deadlines') {
      const a = plan(shown), open = now.fields.filter(f => f.straw_to_spare_t > 0 && !f.left_out_by_user && !(now.finished_trips || []).some(t => t.field === f.field) && f.clear_by_day >= now.today), first = Math.min(...open.map(f => f.clear_by_day)), none = noTruck(a);
      for (const d of [...new Set(open.map(f => f.clear_by_day))].sort()) { const ids = open.filter(f => f.clear_by_day === d).map(f => f.field); say('get_current_farm_state', `Clear by Day ${d}: ${F(ids)}.${ids.some(f => none.includes(f)) ? ` No truck: ${and(ids.filter(f => none.includes(f)))}.` : ''}`); }
      if (none.length) actions.push(`Tell ${F(none)} early that no truck is planned.`); const ids = open.filter(f => f.clear_by_day === first).map(f => f.field); return done(ids.length ? `${F(ids)} must be clear first, by Day ${first}.` : 'No field has a deadline ahead.');
    }
    if (s.intent === 'fields_at_risk') {
      const a = plan(shown), none = noTruck(a), last = a.weak_points.find(w => w.code === 'last_day')?.fields || [], near = a.weak_points.find(w => w.code === 'near_moisture_limit')?.fields || [];
      for (const f of a.fields_without_a_truck.filter(x => none.includes(x.field))) say('analyse_collection_plan', `Field ${f.field} has no truck. ${f.why}`);
      if (last.length) say('analyse_collection_plan', `${F(last)} ${s_(last, 'goes', 'go')} on the last possible day. A delay means no pickup.`); if (near.length) say('analyse_collection_plan', `${F(near)} ${s_(near, 'is', 'are')} within 3 points of a moisture limit. Measure again before loading.`);
      const r = all('get_field_risk').map(v => v.result).sort((x, y) => x.chance_it_is_collected_pct - y.chance_it_is_collected_pct)[0]; if (r) warn('prediction', `Of the planned pickups tested, Field ${r.field} is the least certain: about ${r.chance_it_is_collected_pct}%, if only rain can stop it.`);
      if (none.length) actions.push(`Warn ${F(none)} today.`); if (near.length) actions.push(`Measure the moisture of ${F(near)} again.`); return done(none.length ? `${F(none)} ${s_(none, 'is', 'are')} most at risk: no truck comes.` : last.length ? `${F(last)} ${s_(last, 'is', 'are')} most at risk: no spare day.` : 'No field stands out as at risk in this plan.');
    }
    if (s.intent === 'margin') {
      const a = plan(shown); say('analyse_collection_plan', `Sales ${rs(a.sales_rs)}, minus collection ${rs(a.collection_cost_rs)}, transport ${rs(a.transport_cost_rs)} and processing ${rs(a.processing_cost_rs)}.`);
      const m = got(s, 'calculate_incremental_margin'), c = got(s, 'compare_truck_scenarios'); if (m) say('calculate_incremental_margin', `${rs(m.money_left_rs)} of it comes from the extra truck on Day ${shown}, before the price of booking it.`);
      if (c) { const o = c.options.filter(x => +x.option.slice(-1) && x.useful); say('compare_truck_scenarios', o.length ? o.map(x => `${cap(truck(+x.option.slice(-1)))} would add up to ${rs(x.gain_rs)}.`).join(' ') : 'An extra truck would add nothing on any day.'); }
      warn('fact', 'Fixed costs, tax and the price of booking an extra truck are not included.'); return done(`${rs(a.money_left_rs)} is left after costs with ${truck(shown)}.`);
    }
    if (s.intent === 'moisture') {
      const near = plan(shown).weak_points.find(w => w.code === 'near_moisture_limit')?.fields || [], lim = now.moisture_limits_pct, wet = now.fields.filter(f => f.straw_to_spare_t > 0 && f.moisture_pct > lim.Briquettes);
      say('get_current_farm_state', `Briquettes takes straw up to ${lim.Briquettes}% moisture, Compost up to ${lim.Compost}%.`); if (wet.length) say('get_current_farm_state', `Too wet for Briquettes: ${wet.map(f => `Field ${f.field} (${f.moisture_pct}%)`).join(', ')}.`);
      const r = got(s, 'check_field_readiness'); if (r) { say('check_field_readiness', learned({ tool: 'check_field_readiness', result: r })); readyText(r); }
      if (sets[0]) say('run_optimisation', learned(sets[0])); if (near.length) actions.push(`Measure ${F(near)} again before loading.`); return done(near.length ? `Measure ${F(near)} again. ${s_(near, 'It is', 'They are')} close to the limit of the hub.` : 'No planned field is close to a moisture limit.');
    }
    if (s.intent === 'explain_plan' || s.intent === 'validate') {
      const a = plan(shown), ok = got(s, 'validate_collection_plan', { option: `option_${shown}` }), none = noTruck(a), by = {}; for (const t of a.trips) (by[t.day] ||= []).push(`Field ${t.field} to ${t.hub}`);
      say('validate_collection_plan', ok.legal ? `The separate checker replayed the plan against every rule: ${ok.rules}. It found no mistake.` : 'The separate checker found a broken rule. Do not use this plan.');
      if (s.intent === 'explain_plan') { Object.entries(by).forEach(([d, v]) => say('analyse_collection_plan', `Day ${d}: ${and(v)}.`)); say('analyse_collection_plan', 'The planner searched all possible combinations. It puts money left after costs first, then straw, then fewer kilometres. In a running harvest, promised farmers come before money.'); }
      if (none.length) { warn('fact', `No truck for ${F(none)}.`); actions.push(`Warn ${F(none)} early.`); } weather(shown); return done(ok.legal ? `The plan with ${truck(shown)} passes the check: ${a.straw_t} t, ${rs(a.money_left_rs)} left after costs.` : 'This plan fails the check.', { choice: ok.legal ? shown : null });
    }

    // next_step and compare_trucks: put one of the planner's plans forward.
    if (now.situation === 'harvest_running') {
      if (s.intent === 'compare_trucks') return done('The harvest is running and no problem is waiting, so an extra truck is not being planned.');
      const a = plan(0), none = noTruck(a), ok = got(s, 'validate_collection_plan', { option: 'option_0' }); if (!ok?.legal) return null; say('validate_collection_plan', 'The promised plan still passes the separate check.'); if (a.trips.length) say('analyse_collection_plan', `Next: ${a.trips.filter(t => t.day === a.trips[0].day).map(t => `Field ${t.field} to ${t.hub}`).join(', ')} on Day ${a.trips[0].day}.`);
      if (none.length) actions.push(`Warn ${F(none)} today. No truck is planned.`); weather(0); if (sims[0]) warn('what-if', simText(sims[0])); return done(a.trips.length ? 'Carry on with the promised plan' : 'No more pickups are planned', { choice: 0 });
    }
    const best = chosen(s), c = got(s, 'compare_truck_scenarios'); if (!best || !c) return null; const i = best.i, o = best.o, others = rank(s).filter(v => v.i && v.i !== i), idle = others.filter(v => /earns nothing more/.test(v.no || '')).map(v => v.i).sort();
    const old = s.steps.find(v => v.args.trips)?.result; if (old && !old.legal) say('validate_collection_plan', `The earlier plan no longer works. ${old.broken_rules.join(' ')}`);
    // Farmers who had a truck before the numbers changed are named first. Leaving them out is the coordinator's decision.
    if (s.ctx.before) {
      const groups = new Map(); for (const f of s.ctx.before.map(t => t.field).filter(f => noTruck(plan(i)).includes(f))) {
        const line = v => v.changes.find(x => x.startsWith(`Field ${f}:`)), now0 = !!line(o), keeps = v => (line(v) ? !line(v).endsWith('no truck') : now0), alt = c.options.filter(v => v.passed_separate_check && keeps(v)).sort((a, b) => b.money_left_rs - a.money_left_rs)[0];
        groups.set(alt, [...(groups.get(alt) || []), f]);
      }
      for (const [alt, ids] of groups) actions.push(alt ? `Decide about ${F(ids)} first. ${s_(ids, 'It had a truck in the earlier plan and has', 'They had a truck in the earlier plan and have')} none here. ${cap(truck(+alt.option.slice(-1)))} would keep ${s_(ids, 'it', 'them')} and leave ${less(o.money_left_rs - alt.money_left_rs)}. Before farmers are promised a truck, the planner puts money first.` : `Tell ${F(ids)} early. ${s_(ids, 'It', 'They')} had a truck in the earlier plan, and none of the plans compared here keeps ${s_(ids, 'it', 'them')}.`);
    }
    const waiting = now.situation === 'problem_waiting', saved = o.affected_fields_still_collected || [], lost = o.affected_fields_lost || [];
    if (waiting) { const b = c.options[0]; if (saved.length) say('compare_truck_scenarios', `${F(saved)} ${s_(saved, 'keeps a pickup', 'keep a pickup')}.`); if (i && best.saves > 0) say('compare_truck_scenarios', `With the trucks you have, ${b.affected_fields_lost.length ? `${F(b.affected_fields_lost)} would lose ${s_(b.affected_fields_lost, 'its', 'their')} pickup` : 'nobody would lose a pickup'}.`);
      if (o.straw_t) say('compare_truck_scenarios', `This plan moves ${o.straw_t} t and leaves ${rs(o.money_left_rs)} after costs.`); for (const f of lost) { const w = got(s, 'explain_plan_decision', { field: f, option: best.option }); if (w?.why_no_truck) say('explain_plan_decision', `Field ${f} is not saved in this plan. ${w.why_no_truck}`); }
      const apart = got(s, 'separate_problems'), top = apart && [...apart.problems].sort((a, b) => b.if_solved_gains_rs - a.if_solved_gains_rs)[0], need = got(s, 'find_trucks_needed');
      if (apart) { say('separate_problems', `Together the ${apart.problems.length} problems cost ${rs(apart.together_cost_rs)} with the trucks you have. One by one they would add up to ${rs(apart.added_up_alone_rs)}.`);
        if (top.if_solved_gains_rs >= 1) say('separate_problems', `The one to solve first: ${low(top.problem)}. Without it, the same trucks would leave ${rs(top.if_solved_gains_rs)} more${top.if_solved_also_collected.length ? ` and also collect ${F(top.if_solved_also_collected)}` : ''}.`); }
      if (need) { const extra = need.then_collected.filter(f => lost.includes(f)); if (extra.length) say('find_trucks_needed', `${cap(many(need.extra_trucks_needed, 'extra truck'))} on ${perDay(need.on_days)} would also save ${F(extra)}. Only one extra truck at a time can be approved here.`); if (need.no_truck_can_save.length) say('find_trucks_needed', `No truck can save ${F(need.no_truck_can_save)} under these conditions.`); }
      const hope = lost.filter(f => !need?.no_truck_can_save.includes(f)); if (hope.length) warn('fact', `The planner saves as many promised farmers as it can, and then keeps the most money. Another plan might save ${F(hope)} by taking the pickup from another farmer. It is not shown here.`); }
    // What the truck is worth: never more than its average when rain is counted. Days that leave the same money are named together.
    const tied = i ? [best, ...others.filter(v => !v.no && v.lost === best.lost && Math.abs(v.o.money_left_rs - o.money_left_rs) <= 1)].sort((a, b) => a.i - b.i) : [], worth = Math.max(0, Math.min(...tied.flatMap(v => [v.o.gain_rs, v.o.average_gain_if_it_may_rain_rs]))), days = tied.map(v => `Day ${v.i}`).join(' or ');
    if (i) {
      const m = got(s, 'calculate_incremental_margin'); say('compare_truck_scenarios', o.gain_rs >= 0 ? `The extra truck moves ${o.extra_straw_t} t more and adds ${rs(o.gain_rs)} if it stays dry, and about ${rs(o.average_gain_if_it_may_rain_rs)} on average with the chance of rain.${best.saves > 0 ? '' : ` So pay no more than ${rs(worth)} on top of the normal trip cost.`}` : `The extra truck costs ${rs(-o.gain_rs)} more than it earns. It is put forward because it saves a promised pickup.`);
      if (m) say('calculate_incremental_margin', `${[['Sales', m.sales_rs], ['collection costs', m.collection_cost_rs], ['transport costs', m.transport_cost_rs], ['processing costs', m.processing_cost_rs]].map(([w, n]) => `${w} ${n < 0 ? 'fall' : 'rise'} by ${rs(Math.abs(n))}`).join(', ')}.`); if (!waiting && o.changes.length) say('compare_truck_scenarios', `What changes: ${o.changes.map(x => x.replace(' -> ', ', now ')).join('. ')}.`);
      if (idle.length) say('compare_truck_scenarios', `An extra truck on ${D(idle)} would earn nothing more.`); const wetBest = others.filter(v => !v.no && v.lost === best.lost && v.o.average_gain_if_it_may_rain_rs > o.average_gain_if_it_may_rain_rs + 100).sort((a, b) => b.o.average_gain_if_it_may_rain_rs - a.o.average_gain_if_it_may_rain_rs)[0]; if (wetBest) say('compare_truck_scenarios', `Day ${wetBest.i} earns less if it stays dry, but more on average with the chance of rain: about ${rs(wetBest.o.average_gain_if_it_may_rain_rs)}. Compare both days before you book.`); warn('fact', 'The price of booking the truck is not known here.'); actions.push(`Ask the price of one extra truck on ${days}. Book it only if it is below ${rs(worth)} on top of the normal trip cost${worth === 0 || (waiting && best.saves > 0) ? ', or if saving the pickup is worth more to you' : ''}.`);
    } else { const rainy = others.find(v => /chance of rain/.test(v.no || '')); if (idle.length) say('compare_truck_scenarios', `An extra truck on ${D(idle)} would earn nothing more.`); if (rainy) say('compare_truck_scenarios', `${cap(truck(rainy.i))} would add ${rs(rainy.o.gain_rs)} if it stays dry, but ${rs(rainy.o.average_gain_if_it_may_rain_rs)} on average with the chance of rain.`); if (!waiting) say('compare_truck_scenarios', `The plan moves ${o.straw_t} t and leaves ${rs(o.money_left_rs)} after costs.`); }
    const a = plan(i); if (a) { const none = noTruck(a).filter(f => !lost.includes(f) && !s.ctx.before?.some(t => t.field === f)); if (lost.length) actions.push(`Tell ${F(lost)} today that the truck cannot come.`); if (none.length) actions.push(`Warn ${F(none)} early. No truck is planned.`); weather(i); }
    const g = got(s, 'compare_goals'), dry = got(s, 'check_field_readiness'); if (g) goalText(g); if (dry) readyText(dry);
    if (sims[0]) warn('what-if', simText(sims[0])); const wetter = sets[0]; if (wetter) warn('what-if', wetter.result.best_days_for_an_extra_truck.length ? `If ${change(wetter.args)}, ${paysNow(wetter.result, i)}.` : `If ${change(wetter.args)}, no extra truck pays.`);
    const headline = waiting && !plan(i)?.trips.length ? `No plan can work under these conditions. Tell ${F(lost)} today` : waiting ? (i ? best.saves > 0 ? `Add one truck on Day ${i} to save ${F(saved.filter(f => c.options[0].affected_fields_lost.includes(f)))}` : `Add one truck on Day ${i}. It earns more than it costs to run` : !lost.length ? 'Use the trucks you have. Every affected farmer keeps a pickup' : saved.length ? `Use the trucks you have. They save ${F(saved)}, but not ${F(lost)}` : `None of the plans compared saves ${F(lost)}. Use the trucks you have and tell the ${s_(lost, 'farmer', 'farmers')} today`)
      : i ? `Book one extra truck on ${days} if it costs less than ${rs(worth)} extra` : 'Keep the trucks you have. No extra truck is worth booking';
    return done(headline, { choice: i });
  }
  return { learned, answer, fieldList: F, cap };
}
globalThis.agentExplain = agentExplain;
if (typeof module !== 'undefined') module.exports = agentExplain;
