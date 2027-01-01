/* The agent: observe, decide, act, evaluate, and repeat or stop. Fixed rules, no language model, no network, no clock and no chance,
   so the same situation always gives the same steps and the same answer. It only reads. approve() checks a plan for the page after a person said yes. */
if (typeof module !== 'undefined') ['tools', 'intents', 'policy', 'explain'].forEach(f => require(`./${f}.js`));
function createAgent(E, P, R) {
  'use strict';
  const LIMIT = { cycles: 14, calls: 12 }, T = agentTools(E, P, R), Q = agentIntents(), policy = agentPolicy(), X = agentExplain(policy), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const PAGE = { plan: 'next_step', harvest: 'next_step', fields: 'fields_at_risk', money: 'margin', fires: 'fires' };
  const bad = why => ({ kind: 'error', headline: 'The agent did not start.', why });

  // Nothing is analysed before the situation itself is checked.
  function checked(ctx) {
    const v = E.validate(ctx?.scenario); if (!v.ok) return [null, 'The numbers of this scenario have a mistake in them.']; if (v.scenario.benchmark) return [null, 'The benchmark has no harvest to advise on.'];
    const week = ctx.week ?? null, weather = P.weather(ctx.weather); if (week && !E.validWeek(v.scenario, week)) return [null, 'The saved harvest does not fit the numbers.']; if (week && week.now > 4) return [null, 'The harvest is over.'];
    if (!weather) return [null, 'The weather settings have a mistake in them.']; if (!Object.hasOwn(PAGE, ctx.page)) return [null, 'Unknown page.']; if (!Number.isInteger(ctx.shown) || ctx.shown < 0 || ctx.shown > 4) return [null, 'Unknown plan.'];
    if (ctx.field !== undefined && !/^[A-L]$/.test(ctx.field)) return [null, 'Unknown field.'];
    return [{ scenario: v.scenario, week, weather, page: ctx.page, shown: ctx.shown, before: ctx.before?.map(([d, id, j]) => ({ day: d, field: id, hub: T.HUB[j] })), example: same(v.scenario, E.seed()) }, null];
  }

  /* ctx: { scenario, week, weather, page, shown, field?, question?, intent?, before? }. before: trips of an earlier plan.
     test: lets the tests change the tools or the limits. Returns an answer with the full record of the work. */
  function run(ctx, test = {}) {
    const [clean, why] = checked(ctx); if (!clean) return bad(why);
    let question = { kind: 'intent', intent: ctx.intent || (ctx.field ? 'why_field' : PAGE[ctx.page]), fields: ctx.field ? [ctx.field] : [], days: [], hubs: [], found: ctx.field ? [`Field ${ctx.field}`] : [] };
    if (ctx.question !== undefined) { question = Q.parse(ctx.question, clean.week?.now || 1); if (question.kind !== 'intent') return question; if (question.intent === 'help') return { kind: 'unsupported', why: 'I answer questions about this plan. For example:', options: Q.SUPPORTED.map(id => { const t = Q.ASK[id]({ fields: [], days: [3], hubs: [] }); return { label: t, question: t }; }), found: [] }; }
    const kit = (test.tools || T.createTools)(clean), limit = { ...LIMIT, ...test.limit }; if (!kit.results[clean.shown]) clean.shown = 0;
    const s = { ctx: clean, question, intent: question.intent, steps: [] }, key = v => v.tool + JSON.stringify(v.args), run = new Set(); let stop = '', cycle = 0, complete = false;
    for (;;) {
      const next = policy.wanted(s).find(v => !run.has(key(v)));                                     // decide: the first analysis that is needed and not done yet
      if (!next) { stop = 'Every goal was looked at, and no open question is left.'; complete = true; break; }
      if (cycle >= limit.cycles || run.size >= limit.calls) { stop = `The limit of ${cycle >= limit.cycles ? `${limit.cycles} rounds` : `${limit.calls} analyses`} was reached.`; break; }
      cycle++; run.add(key(next));
      let result; try { result = kit.call(next.tool, next.args); } catch (e) { result = { error: e.message }; } // act
      const step = { cycle, ...next, label: T.TOOLS.find(t => t.name === next.tool)?.label || next.tool, result }; step.learned = X.learned(step); s.steps.push(step); // evaluate: the next round decides with this result
    }
    let a = null; try { a = X.answer(s); } catch (e) { if (complete) throw e; } // with half of the evidence some answers cannot be written
    const open = policy.wanted(s).filter(v => !run.has(key(v))).map(v => v.goal), goals = [...new Set([...s.steps.map(v => v.goal), ...open])].map(g => ({ goal: policy.GOALS[g], state: open.includes(g) ? 'open' : s.steps.some(v => v.goal === g && !v.result.error) ? 'done' : 'not possible' }));
    const trace = { observed: s.steps[0] ? s.steps[0].learned : '', doubts: policy.got(s, 'get_current_farm_state')?.doubtful_inputs || [], goals, risks: policy.risks(s, X.fieldList), steps: s.steps, stop, cycles: cycle };
    // Last gate: a plan is named only if it exists, passes the separate check, and the work was finished.
    const i = a?.choice ?? null, passed = i !== null && kit.results[i] && kit.legal(i) && policy.got(s, 'validate_collection_plan', { option: `option_${i}` })?.legal === true;
    const alternatives = ['next_step', 'compare_trucks'].includes(s.intent) ? policy.rank(s).map(v => ({ option: v.i, straw_t: v.o.straw_t, money_left_rs: v.o.money_left_rs, gain_rs: v.o.gain_rs, lost: v.o.affected_fields_lost || [], chosen: !!passed && v.i === i, why: v.no || (v.i === i ? 'Chosen: the best of the plans that pass every test.' : v.lost > (policy.chosen(s)?.lost ?? 0) ? 'It saves fewer of the affected farmers.' : Math.abs(v.o.money_left_rs - (policy.chosen(s)?.o.money_left_rs ?? 0)) <= 1 ? 'Equally good for money.' : 'It leaves less money after costs.') })) : [];
    if (!complete || !a || (i !== null && !passed)) return { kind: 'answer', intent: s.intent, found: question.found, headline: !complete ? 'The analysis was not finished, so nothing is recommended.' : 'No plan passed every check, so nothing is recommended.', points: [], risks: [], actions: [], choice: null, plan: null, approval: { needed: false, why: 'There is nothing to approve.' }, alternatives: alternatives.map(v => ({ ...v, chosen: false })), trace, mode: kit.mode };
    const changes = i !== null && ['next_step', 'compare_trucks'].includes(s.intent) && (i > 0 || kit.mode === 'problem_waiting');
    return { kind: 'answer', intent: s.intent, found: question.found, ...a, plan: i === null ? null : kit.results[i].plan, approval: { needed: changes, why: changes ? 'This would change trucks or farmers\' pickups. Nothing happens until you approve it.' : 'This changes nothing, so there is nothing to approve.' }, alternatives, trace, mode: kit.mode };
  }

  // Called by the page after the coordinator pressed Approve. Returns the new harvest record, or throws. It saves nothing itself.
  function approve({ scenario: c, week, plan, truck }) {
    const next = { ...week, plan, trucks: truck ? [...week.trucks, truck] : week.trucks };
    if (!E.validWeek(c, week)) throw new Error('The harvest record has a mistake in it.');
    if (!E.validWeek(c, next) || E.broken(c, next).length) throw new Error('This plan breaks a rule, so it was not approved.');
    const off = E.broken(c, week), o = off.length ? E.replan(c, week) : null, i = truck || 0; // and only one of the planner's own offers
    if (!o || !E.offered(o, off, i) || !same(o.results[i].plan.slice(week.done.length), plan)) throw new Error('This plan is not one of the checked offers, so it was not approved.');
    return next;
  }
  return { run, approve, parse: Q.parse, TOOLS: T.TOOLS, LIMIT };
}
globalThis.createAgent = createAgent;
if (typeof module !== 'undefined') module.exports = createAgent;
