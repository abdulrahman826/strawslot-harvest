/* Goals, risks, the choice of the next analysis, and the ranking of plans. Pure functions of what the agent has seen so far.
   The planner in engine.js finds the plans. This file only decides what to look at next and which of the planner's own plans to put forward. */
function agentPolicy() {
  'use strict';
  const GOALS = {
    see: 'Know the situation', old_plan: 'Check if the earlier plan still works', promise: 'Protect farmers who were promised a truck', choose: 'Find the best plan that breaks no rule',
    deadline: 'Find farmers who would miss their clear-by day', money: 'Book an extra truck only if it earns more than it costs', doubt: 'Test what could go wrong', answer: 'Answer the question from the plan'
  };
  const opt = i => `option_${i}`, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // What a tool returned, or undefined. Errors do not count as evidence.
  const got = (s, tool, args) => s.steps.find(v => v.tool === tool && !v.result.error && (!args || same(v.args, args)))?.result;

  /* The order of the decision, hardest first:
     1. breaks no rule (separate check)   2. finished trips stay (the engine keeps them)   3. most affected farmers keep a pickup
     4. an extra truck must be useful: it saves a farmer, or it earns more, also on average when rain is counted
     5. money left after costs   6. straw   7. fewer km   8. no extra truck. 5 to 7 are the planner's own order. */
  function rank(s) {
    const all = got(s, 'compare_truck_scenarios')?.options || [], lost = o => o.affected_fields_lost?.length || 0, base = all[0];
    return all.map(o => {
      const i = +o.option.slice(-1), failed = !o.passed_separate_check || got(s, 'validate_collection_plan', { option: o.option })?.legal === false, saves = i ? lost(base) - lost(o) : 0;
      const no = failed ? 'It breaks a rule, so it can never be recommended.' : !i || saves > 0 ? null : saves < 0 ? 'It saves fewer of the affected farmers.' : !o.useful || o.gain_rs < 1 ? 'The extra truck earns nothing more.' : o.average_gain_if_it_may_rain_rs < 1 ? 'Counting the chance of rain, the extra truck earns nothing on average.' : null;
      return { i, option: o.option, no, failed, lost: lost(o), saves, o };
    }).sort((a, b) => !!a.no - !!b.no || a.lost - b.lost || b.o.money_left_rs - a.o.money_left_rs || b.o.straw_t - a.o.straw_t || a.o.driving_km_both_ways - b.o.driving_km_both_ways || a.i - b.i);
  }
  const chosen = s => { const r = rank(s); return r[0] && !r[0].no ? r[0] : null; };

  // Every analysis that the evidence so far calls for, in order. The agent runs the first one that it has not run yet.
  function wanted(s) {
    const list = [], need = (goal, tool, args, why) => { list.push({ goal, tool, args, why }); return got(s, tool, args); }, { intent, ctx } = s, q = s.question, shown = opt(ctx.shown);
    if (intent === 'fires') { need('answer', 'get_fire_history', {}, 'The question is about fires, and the fire study is the only source for that.'); return list; }
    const now = need('see', 'get_current_farm_state', {}, 'Nothing can be decided before the situation is known.'); if (!now) return list;
    const before = now.situation === 'before_harvest', waiting = now.situation === 'problem_waiting', left = [1, 2, 3, 4].filter(d => d >= now.today);
    const plan = (o, goal = 'answer') => need(goal, 'analyse_collection_plan', { option: o }, goal === 'deadline' ? 'Who has no truck in this plan, and where is it weak?' : 'The answer depends on the trips in this plan.');
    const check = (o, goal) => need(goal, 'validate_collection_plan', { option: o }, 'No plan is put forward before the separate checker has replayed it.');
    const compare = goal => need(goal, 'compare_truck_scenarios', {}, waiting ? 'A promised trip cannot run. All new plans have to be compared.' : 'The planner has one best plan for each truck choice. They have to be compared.');
    const test = (goal, type, day, o, why, hub) => need(goal, 'simulate_disruption', { type, day, ...(hub ? { hub } : {}), option: o }, why), other = (goal, args, why) => need(goal, 'run_optimisation', args, why);

    if (intent === 'next_step' || intent === 'compare_trucks') {
      const full = intent === 'next_step';
      if (full && before && ctx.before?.length) need('old_plan', 'validate_collection_plan', { trips: ctx.before }, 'The numbers have changed since the earlier plan was made.');
      if (now.situation === 'harvest_running') { check(opt(0), 'choose'); const a = plan(opt(0), 'deadline'); if (a?.trips.length) { need('doubt', 'evaluate_weather_impact', { option: opt(0) }, 'Rain is the main thing that can stop the trips that are left.'); test('doubt', 'rain', a.trips[0].day, opt(0), 'This is the next day with pickups.'); } return list; }
      if (!compare(waiting ? 'promise' : 'choose')) return list;
      if (waiting && now.problems.length > 1) need('promise', 'separate_problems', {}, 'Several problems came together. Which one hurts most?');
      const best = chosen(s); if (!best) return list;
      if (!check(best.option, 'choose')) return list; // if this fails, the ranking changes and the next best plan is checked
      if (best.i) need('money', 'calculate_incremental_margin', { from: opt(0), to: best.option }, 'Where does the gain come from, and what does it cost?');
      const a = plan(best.option, 'deadline'); if (!full || !a) return list;
      if (waiting && best.o.affected_fields_lost.length) need('promise', 'find_trucks_needed', {}, 'One more truck does not save everybody. Would more trucks?');
      if (waiting) for (const f of best.o.affected_fields_lost.slice(0, now.problems.length > 1 ? 1 : 2)) need('deadline', 'explain_plan_decision', { field: f, option: best.option }, `Field ${f} was promised a truck and would lose it. The reason has to be known.`);
      if (a.trips.length) need('doubt', 'evaluate_weather_impact', { option: best.option }, 'The money assumes dry days.');
      const worst = best.i || [...a.trips].sort((x, y) => a.trips.filter(t => t.day === y.day).length - a.trips.filter(t => t.day === x.day).length || x.day - y.day)[0]?.day;
      if (worst) test('doubt', 'rain', worst, best.option, best.i ? 'The gain depends on this one day.' : 'This is the busiest day.');
      if (before) { other('doubt', { moisture_points: 5 }, 'Wetter straw is refused by Briquettes, so moisture matters most.'); need('choose', 'compare_goals', { option: best.option }, 'This plan puts money first. Would another goal serve farmers better?'); }
      if (before || now.problems?.some(p => p.type === 'wet')) need('doubt', 'check_field_readiness', { option: best.option }, 'A hub refuses straw that is too wet. Which reading matters most?');
    }
    if (intent === 'explain_plan' || intent === 'validate') { check(shown, 'choose'); const a = plan(shown); if (a?.trips.length && intent === 'explain_plan') need('doubt', 'evaluate_weather_impact', { option: shown }, 'The money assumes dry days.'); }
    if (intent === 'why_field' || intent === 'why_hub') {
      const f = q.fields[0], w = need('answer', 'explain_plan_decision', { field: f, option: shown }, `What would each hub pay or refuse for Field ${f}?`); if (!w) return list;
      if (w.why_no_truck && before) compare('answer'); else if (w.planned?.day && intent === 'why_field') { if (before && q.days.length && !q.days.includes(w.planned.day)) compare('answer'); need('doubt', 'get_field_risk', { field: f, option: shown }, 'How safe is this pickup?'); }
    }
    const type = { what_if_rain: 'rain', what_if_truck: 'truck', what_if_hub: 'hub' }[intent];
    if (type) for (const d of q.days.length ? q.days : left) test('doubt', type, d, shown, q.days.length ? 'This is the problem in the question.' : 'No day was named, so each day left is tested alone.', type === 'hub' ? { X: 'Briquettes', Y: 'Compost' }[q.hubs[0]] : undefined);
    if (intent === 'fields_at_risk') {
      const a = plan(shown, 'deadline'); if (!a) return list; const weak = code => a.weak_points.find(w => w.code === code)?.fields || [];
      for (const f of [...new Set([...weak('last_day'), ...weak('near_moisture_limit')])].slice(0, 6)) need('doubt', 'get_field_risk', { field: f, option: shown }, weak('last_day').includes(f) ? `Field ${f} goes on its last possible day.` : `Field ${f} is close to a moisture limit.`);
    }
    if (intent === 'urgent_deadlines') plan(shown, 'deadline');
    if (intent === 'margin') { plan(shown); if (before) { if (ctx.shown) need('money', 'calculate_incremental_margin', { from: opt(0), to: shown }, 'How much of this comes from the extra truck?'); else compare('money'); } }
    if (intent === 'weather') { need('answer', 'evaluate_weather_impact', { option: shown }, 'This holds the chance of rain for each day.'); if (before) compare('money'); }
    if (intent === 'goals') need('choose', 'compare_goals', { option: shown }, 'The question is about what matters most, not only about money.');
    if (intent === 'moisture') { need('answer', 'check_field_readiness', { option: shown }, 'This compares each field with the limit of its hub.'); plan(shown); if (before) other('doubt', { moisture_points: 5 }, 'What would wetter straw do to the plan?'); }
    if (intent === 'what_if_numbers' && before) { other('answer', {}, 'The starting point to compare with.'); other('answer', q.change, 'This is the change in the question.'); }
    if (intent === 'sensitivity') {
      if (!before) return list; if (!compare('money')) return list; const best = chosen(s); if (!best?.i) return list;
      other('doubt', { moisture_points: 5 }, 'Wetter straw may be refused.'); other('doubt', { price_percent: -15 }, 'Prices may fall.'); other('doubt', { transport_percent: 20 }, 'Transport may cost more.'); test('doubt', 'rain', best.i, best.option, 'The gain depends on this one day.');
    }
    return list;
  }

  // Facts come from the numbers entered, reports from the coordinator, predictions from the rain model. They are never mixed.
  function risks(s, fieldList) {
    const now = got(s, 'get_current_farm_state'), list = [], add = (level, basis, text) => list.push({ level, basis, text }); if (!now) return list;
    for (const p of now.problems || []) add('high', 'reported', `${p.text}, as reported by the coordinator.`);
    const hit = (now.trips_that_can_no_longer_run || []).map(t => t.field); if (hit.length) add('high', 'fact', `${fieldList(hit)} cannot be collected as promised.`);
    if (now.costs_source === 'unverified') add('high', 'unverified', 'Nobody has confirmed the trucks, hubs, prices and costs.');
    if (now.number_sources.unverified.length) add('high', 'unverified', `Nobody has confirmed the numbers of ${fieldList(now.number_sources.unverified)}.`);
    const old = s.steps.find(v => v.args.trips)?.result; if (old && !old.legal) add('high', 'fact', 'The earlier plan breaks a rule with these numbers.');
    const a = s.steps.filter(v => v.tool === 'analyse_collection_plan' && !v.result.error).at(-1)?.result;
    if (a) {
      const none = a.fields_without_a_truck.filter(f => !/^(Already collected|Left out)/.test(f.why)); if (none.length) add('high', 'fact', `${fieldList(none.map(f => f.field))} ${none.length > 1 ? 'have' : 'has'} no truck in this plan.`);
      for (const w of a.weak_points) { if (w.code === 'last_day') add('medium', 'fact', `${fieldList(w.fields)} ${w.fields.length > 1 ? 'go' : 'goes'} on the last possible day.`); if (w.code === 'near_moisture_limit') add('medium', 'fact', `${fieldList(w.fields)} ${w.fields.length > 1 ? 'are' : 'is'} within 3 points of a moisture limit.`); if (w.code === 'no_spare_truck') add('low', 'fact', `No truck is spare on ${w.days.map(d => `Day ${d}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`); }
    }
    const r = got(s, 'evaluate_weather_impact')?.chance_of_rain_pct.filter(v => v.source !== 'reported by the user' && v.pct !== null).sort((x, y) => y.pct - x.pct)[0]; if (r) add(r.pct >= 30 ? 'high' : r.pct >= 10 ? 'medium' : 'low', 'prediction', `The highest predicted chance of rain is ${r.pct}%, on Day ${r.day}. This is not a fact.`);
    return list;
  }
  return { GOALS, rank, chosen, wanted, risks, got };
}
globalThis.agentPolicy = agentPolicy;
if (typeof module !== 'undefined') module.exports = agentPolicy;
