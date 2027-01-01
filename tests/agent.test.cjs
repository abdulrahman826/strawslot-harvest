// Predictions, tools, the agent, the question parser, the eight scenarios and the file server. No internet. Run: node tests/agent.test.cjs
const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
// Any attempt to use the network fails the run. Only the last part, the local file server, gets it back.
const online = http.request, blocked = []; globalThis.fetch = (...a) => { blocked.push(a[0]); throw new Error('no network'); }; http.request = (...a) => { blocked.push(a[0]); throw new Error('no network'); };
const E = require('../engine.js'); require('../assets/rain.js'); const P = require('../predict.js')(E, RAIN), A = require('../ai/agent.js')(E, P), S = require('../ai/scenarios.js')(E, P, A), T = globalThis.agentTools(E, P), Q = globalThis.agentIntents(), { createTools, TOOLS } = T;
const c = E.seed(), base = { scenario: c, week: null, weather: P.DEFAULT, page: 'plan', shown: 4 }, near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`), copy = v => JSON.parse(JSON.stringify(v));
const plans = E.run(c), week = (i, ...problems) => ({ ...E.startWeek(i, plans[i].plan), problems }), harvest = (w, over = {}) => ({ ...base, page: 'harvest', week: w, shown: 0, ...over }), used = r => r.trace.steps.map(v => v.tool), ask = (question, over = {}) => A.run({ ...base, question, ...over });
let count = 0; const part = (name, f) => { f(); count++; console.log('ok', name); };

part('predictions', () => { const o = P.compare(c, null, E.run(c), P.DEFAULT); assert(o[4].gain < 11407.2 && o[4].gain > 10500); near(o[0].gain, 0);
    const sunny = P.compare(c, null, E.run(c), { ...P.DEFAULT, own: [0, 0, 0, 0] }); near(sunny[4].expected, 73019, 1e-6); near(sunny[4].gain, 11407.2, 1e-6); assert.equal(sunny[4].collected.J, 1);
    near(P.compare(c, null, E.run(c), { ...P.DEFAULT, own: [100, 100, 100, 100] })[4].expected, 0);
    // A forecast of rain on one day alone equals the engine's own new plan for that day.
    const w = { ...E.startWeek(4, E.run(c)[4].plan), now: 1, problems: [] }, hit = P.outlook(c, w, { ...P.DEFAULT, own: [0, 0, 100, 0] });
    let v = E.finishDay(E.finishDay(w)); v = { ...v, problems: [{ type: 'rain', day: 3 }] }; near(hit.expected, E.replan(c, v).results[0].margin, 1e-6);
    // Chances follow the two-state chain, worked out here in another way.
    const p = (d, wet) => P.chance(P.DEFAULT, d, wet); let q = p(1, false); near(o[0].rain[0], q); for (let d = 2; d <= 4; d++) { q = q * p(d, true) + (1 - q) * p(d, false); near(o[0].rain[d - 1], q); }
    for (const junk of [null, {}, { date: '12-01', wet: false, own: [null, null, null, null] }, { date: '10-25', wet: 1, own: [null, null, null, null] }, { date: '10-25', wet: false, own: [101, 0, 0, 0] }, { date: '11-31', wet: false, own: [0, 0, 0, 0] }, { date: '10-25', wet: false, own: [NaN, 0, 0, 0] }]) assert.equal(P.weather(junk), null); });

part('tools return the planner\'s results and only read', () => { const k = createTools(base), o = k.call('compare_truck_scenarios', {}).options; assert.deepEqual(o.map(v => v.gain_rs), [0, 0, 0, 0, 11407]); assert.equal(o[4].money_left_rs, 73019); assert(o.every(v => v.passed_separate_check));
    const m = k.call('calculate_incremental_margin', { from: 'option_0', to: 'option_4' }); assert.equal(m.money_left_rs, 11407); assert.equal(m.sales_rs - m.collection_cost_rs - m.transport_cost_rs - m.processing_cost_rs, 11407);
    assert.equal(k.call('run_optimisation', { moisture_points: 4 }).extra_truck_worth_up_to_rs, 0); assert.equal(k.call('run_optimisation', { moisture_points: 3 }).extra_truck_worth_up_to_rs, 8237);
    const s = k.call('simulate_disruption', { type: 'rain', day: 3, option: 'option_4' }); assert.deepEqual(s.trips_hit.map(v => v.field), ['I', 'K']); assert.deepEqual(s.new_plans.at(-1).hit_fields_saved, ['I']);
    const before = JSON.stringify(c); for (const t of TOOLS) for (const args of [{}, { option: 'option_4' }, { option: 'option_0', field: 'A' }, { from: 'option_0', to: 'option_1' }, { type: 'hub', day: 2, hub: 'Compost', option: 'option_0' }, { leave_out_field: 'D', price_percent: -20 }]) k.call(t.name, args);
    assert.equal(JSON.stringify(c), before, 'tools only read'); });

part('normal planning: recommends the useful truck, with a full record', () => {
  const before = JSON.stringify(base), r = A.run(base); assert.equal(r.choice, 4); assert.deepEqual(r.plan, plans[4].plan); assert(r.approval.needed); assert.equal(JSON.stringify(base), before, 'the agent changes nothing it was given');
  assert.deepEqual(r, A.run(base), 'same situation, same answer'); assert.equal(r.trace.goals.filter(g => g.state === 'done').length, r.trace.goals.length); assert(r.trace.risks.length && r.trace.observed && r.trace.stop); assert.equal(r.alternatives.length, 5); assert.equal(r.alternatives.filter(v => v.chosen).length, 1);
  for (const v of r.trace.steps) assert(v.why && v.goal && v.learned && !v.result.error); assert(r.risks.some(v => v.basis === 'prediction') && r.risks.some(v => v.basis === 'what-if')); });
part('no analysis runs twice', () => { for (const x of [base, ...'rain truck hub'.split(' ').map(type => harvest(week(4, { type, day: 2, ...(type === 'hub' ? { hub: 'X' } : {}) })))]) { const k = A.run(x).trace.steps.map(v => v.tool + JSON.stringify(v.args)); assert.equal(new Set(k).size, k.length); } });

part('rain, hub closure and breakdown: saves the most promised farmers first', () => {
  const rain = A.run(harvest(week(4, { type: 'rain', day: 3 }))); assert.match(rain.headline, /Field I/); assert(rain.approval.needed); assert(used(rain).includes('explain_plan_decision'), 'says why Field K is lost');
  // Same order as the decision policy, worked out here from the planner alone: fewest lost, then money, then km.
  let n = 0; for (let d = 1; d <= 4; d++) for (const p of [{ type: 'rain', day: d }, { type: 'truck', day: d }, { type: 'hub', day: d, hub: 'X' }, { type: 'hub', day: d, hub: 'Y' }]) for (const i of [0, 4]) {
    const w = week(i, p), off = E.broken(c, w).map(v => v[1]), r = A.run(harvest(w)); if (!off.length) { assert.equal(r.choice, 0); assert(!r.approval.needed); continue; } n++;
    const o = E.replan(c, w), lost = q => off.filter(f => !q.plan.some(v => v[1] === f)).length, least = Math.min(...o.results.filter(Boolean).map(lost));
    assert.equal(lost(o.results[r.choice]), least, `${JSON.stringify(p)} loses too many`); for (const q of o.results) if (q && lost(q) === least && q.margin > o.results[r.choice].margin + 1) assert.fail('a better plan saves as many');
    const next = A.approve({ scenario: c, week: w, plan: r.plan, truck: r.choice }); assert(E.validWeek(c, next)); assert.equal(E.broken(c, next).length, 0); } assert(n > 15); });

part('an extra truck is refused when it earns nothing', () => {
  const wet = copy(c); wet.lots.forEach(l => { l.moisture += 5; }); const r = A.run({ ...base, scenario: wet, shown: 0 }); assert.equal(r.choice, 0); assert.match(r.headline, /No extra truck/); assert(!r.approval.needed); assert(r.alternatives.slice(1).every(v => /earns nothing/.test(v.why)));
  const soaked = A.run({ ...base, weather: { ...P.DEFAULT, own: [0, 0, 0, 100] } }); assert.equal(soaked.choice, 0, 'certain rain on the day of the truck'); assert.match(soaked.points.map(v => v.text).join(), /if it stays dry/);
  // The gain that is told is the planner's own, rounded down.
  for (const day of [1, 2, 3, 4]) assert.equal(A.run(base).alternatives.find(v => v.option === day).gain_rs, Math.floor(plans[day].margin - plans[0].margin + 1e-6)); });
part('farmers who had a truck before an edit are named', () => { const x = copy(c); x.lots[4].b = 1; const r = A.run({ ...base, scenario: x, shown: 0, before: plans[0].plan }); assert.match(r.actions.join(), /Decide about Field E first/); });

part('a plan that fails the check is never recommended', () => {
  const broken = bad => ctx => { const k = createTools(ctx); return { ...k, legal: i => !bad.includes(i) && k.legal(i), call: (n, a) => { const r = k.call(n, a); return n === 'validate_collection_plan' && bad.includes(+a.option?.slice(-1)) ? { ...r, legal: false } : r; } }; };
  const one = A.run(base, { tools: broken([4]) }); assert.equal(one.choice, 0, 'falls back to the next best plan'); assert.match(one.alternatives.find(v => v.option === 4).why, /breaks a rule/);
  const none = A.run(base, { tools: broken([0, 1, 2, 3, 4]) }); assert.equal(none.choice, null); assert.equal(none.plan, null); assert(!none.approval.needed); assert.match(none.headline, /nothing is recommended/);
  const gate = A.run(base, { tools: ctx => ({ ...createTools(ctx), legal: () => false }) }); assert.equal(gate.choice, null, 'the last gate asks the checker again'); });
part('limits, errors and bad input stop safely', () => {
  for (const limit of [{ calls: 2 }, { calls: 5 }, { cycles: 3 }, { calls: 0 }]) { const r = A.run(base, { limit }); assert.equal(r.choice, null); assert.equal(r.plan, null); assert.match(r.trace.stop, /limit/); assert.match(r.headline, /not finished/); }
  const r = A.run(base, { tools: ctx => { const k = createTools(ctx); return { ...k, call: (n, a) => (n === 'compare_truck_scenarios' ? { error: 'broken tool' } : k.call(n, a)) }; } }); assert.equal(r.choice, null); assert.match(JSON.stringify(r.trace.goals), /not possible/);
  for (const over of [{ scenario: null }, { scenario: {} }, { scenario: { ...c, benchmark: true } }, { week: {} }, { week: { ...E.startWeek(0, plans[0].plan), now: 5 } }, { weather: { date: 'x' } }, { page: 'admin' }, { shown: 9 }, { shown: '0' }, { field: 'Z' }]) assert.equal(A.run({ ...base, ...over }).kind, 'error', JSON.stringify(over)); assert.equal(A.run(undefined).kind, 'error'); });
part('approval: only a plan that fits is accepted, and the record given is not changed', () => {
  const w = week(4, { type: 'rain', day: 3 }), before = JSON.stringify(w), o = E.replan(c, w).results; A.approve({ scenario: c, week: w, plan: o[4].plan, truck: 4 }); assert.equal(JSON.stringify(w), before);
  for (const x of [{ plan: w.plan, truck: 0 }, { plan: o[4].plan, truck: 0 }, { plan: [[1, 'F', 'X'], [1, 'F', 'X']], truck: 0 }, { plan: null, truck: 0 }, { plan: o[0].plan, truck: 7 }]) assert.throws(() => A.approve({ scenario: c, week: w, ...x }), /rule|mistake/); });

part('questions: 11 required ones and other ways to say them', () => {
  const list = { why_field: ['Why was Field J assigned to Day 4?', 'why is field j on day 4', 'Explain Field J', 'When will field K be collected?', 'why was J left behind'], what_if_rain: ['What happens if rain affects Day 3?', 'What if it rains on day 3?', 'rain on the third day', 'suppose there is a storm on Day 3', 'impact of rainfall on day three'],
    compare_trucks: ['Compare an additional truck on each day.', 'Which day is best for another truck?', 'Should I book an extra lorry?', 'Is one more truck worth it?'], fields_at_risk: ['Which fields are at risk?', 'Which farmer is most at risk now?', 'Are any fields in danger?'], margin: ['What is the current collection margin?', 'How much money is left?', 'What is the profit?'],
    why_hub: ['Why was this hub selected for Field D?', 'why was compost chosen for field E'], explain_plan: ['Explain the current plan.', 'Summarise the schedule', 'Show me the plan'], next_step: ['What should the coordinator do next?', 'What should I do now?', 'What do you recommend?'], urgent_deadlines: ['Which fields have urgent collection deadlines?', 'Which deadlines are most urgent?', 'Who is running out of time?'],
    what_if_hub: ['What happens if the Compost hub becomes unavailable on Day 2?', 'What if Briquettes is closed on day 4?'], what_if_truck: ['Which fields are affected by a truck breakdown?', 'What if a truck breakdwon happens on day 2', 'what if the lorry is unavailable tomorrow'], sensitivity: ['What would make the extra truck worthless?'], weather: ['What is the chance of rain tomorrow?', 'Will it rain on Day 3?'], moisture: ['Which fields should I measure again?'], fires: ['Can the fire map tell me where to send trucks?'], validate: ['Is the plan valid?'] };
  let n = 0; for (const [id, qs] of Object.entries(list)) for (const q of qs) { const r = ask(q); assert.equal(r.kind, 'answer', `${q} -> ${r.kind} ${r.why || ''}`); assert.equal(r.intent, id, q); assert(r.headline && r.points.length && r.trace.steps.length, q); n++; } console.log('  ', n, 'questions understood');
  // Every question offered on a button must itself be understood.
  for (const id of Object.keys(Q.ASK)) { const q = Q.ASK[id]({ fields: ['D'], days: [2], hubs: ['Y'] }); if (id !== 'help') assert.equal(ask(q).intent, id, q); } });
part('fields, days, hubs and amounts are found', () => {
  const e = (t, now) => { const o = Q.entities(t, now).out; return [o.fields.join(''), o.days.join(''), o.hubs.join('')].join('|'); };
  for (const [t, want] of [['Field J on Day 4', 'J|4|'], ['fields d, e and f', 'DEF||'], ['Is I a field? Why field I?', 'I||'], ['A truck on day two', '|2|'], ['days 2 to 4', '|234|'], ['Day 1 and Day 3', '|13|'], ['tomorrow', '|2|'], ['briquettes or compost', '||XY'], ['the 3rd day', '|3|'], ['Should I add a truck', '||']]) assert.equal(e(t, 1), want, t);
  assert.deepEqual(Q.entities('tomorrow', 4).out.wrong, ['tomorrow']); assert.equal(Q.parse('What if prices fall 20%?').change.price_percent, -20); assert.equal(Q.parse('What if the straw is 5 points wetter?').change.moisture_points, 5); assert.equal(Q.parse('What if the straw is 3 points drier?').change.moisture_points, -3); assert.equal(Q.parse('What if Field D is left out?').change.leave_out_field, 'D'); });
part('unclear questions get a question back, others a plain refusal', () => {
  const kind = (k, qs) => { for (const q of qs) { const r = ask(q); assert.equal(r.kind, k, `${q} -> ${r.kind} ${r.intent || ''}`); assert(r.why); for (const o of r.options) assert(!['unsupported', 'error'].includes(ask(o.question).kind), o.question); } };
  kind('clarify', ['What happens if a hub becomes unavailable?', 'Why was a particular hub selected?', 'why was it left behind field', 'What if it rains on Day 7', 'why field Z', 'What if prices change?', 'rain on day 3 and truck breaks down on day 4', 'What if it does not rain on Day 3', 'Write a poem about rain on Day 3', 'Why are fields D and E on Day 2?']);
  kind('unsupported', ['who won the cricket world cup', 'hello there', 'tell me a joke', '', '   ', 'ट्रक कब आएगा', 'x'.repeat(301), 'constructor', '<script>alert(1)</script>', 'What is the capital of France?']);
  kind('order', ['approve the plan', 'Book a truck on Day 4', 'please send the messages', 'Delete field D', 'can you accept the new plan']); });
part('no detail of a question is dropped in silence', () => {
  const asks = ['What if collection cost rises 20%?', 'What if costs rise 10%?', 'What if the Compost price falls 30%?', 'What if field J is 5 points wetter?', 'What if the moisture limit is raised by 3 points?', 'What if moisture goes up to 20%?', 'What if two trucks break down on day 2?', 'What if all trucks break down on day 2?', 'What if it rains on day 2 and 3?', 'What if it rains every day?',
    'What if the price rises 20% and it rains on day 3?', 'It rained on day 2. What now?', 'Briquettes hub is full, what now?', 'What if the forecast says 40% rain on day 4?', 'What is the margin of compost?', 'profit on day 2?', 'What if I add two trucks on day 4?', 'What if prices fall 20% and transport costs rise 20%?', 'What should I do about Field J?',
    'What if rain never comes?', 'What if the rain stops?', 'no storm on day 3', 'What if prices do not fall 20%?', 'What if Field A is not left out?', 'Which fields are not at risk?', 'What if it rains on the 5th day?', 'rain on the 7th day', 'What if it rains on Monday?', 'What if it rained yesterday?'];
  for (const q of asks) { const r = ask(q, { shown: 0 }); assert.equal(r.kind, 'clarify', `${q} -> ${r.kind} ${r.intent || ''}: ${r.headline || r.why}`); assert(r.why); for (const o of r.options) assert(['answer', 'clarify'].includes(ask(o.question).kind), o.question); }
  for (const q of ['What if fuel prices rise 50%?', 'the diesel price goes up 50%', 'What if transport costs rise 50%?', 'What if the cost of fuel rises 50%?']) { const r = Q.parse(q); assert.deepEqual(r.change, { transport_percent: 50 }, q); } const dear = copy(c); dear.rate *= 1.5; dear.fee *= 1.5; assert(ask('What if fuel prices rise 50%?', { shown: 0 }).points[0].text.includes(Math.round(E.run(dear)[0].margin).toLocaleString('en-IN')));
  for (const q of ['Which fields have no truck?', 'Which farmers get no truck?']) { const r = ask(q); assert.equal(r.intent, 'fields_at_risk', q); assert.match(r.headline, /A, B, C, H and L/); } assert.equal(ask('What is the risk of rain?').intent, 'weather'); for (const q of ['What if it rains on day3?', 'What if it rains on D3?', 'rain on the 3rd day']) assert.deepEqual(Q.parse(q).days, [3], q); });
part('advice after the review: price limit, equal days, running harvest, honest words, approval', () => {
  // The price limit is never above the average with the chance of rain.
  const wet = A.run({ ...base, weather: { ...P.DEFAULT, own: [null, null, null, 90] } }), avg = Math.round(P.compare(c, null, plans, { ...P.DEFAULT, own: [null, null, null, 90] })[4].gain); assert(avg < 1000); assert(wet.headline.includes(`₹${avg}`), wet.headline); assert(wet.actions.some(t => t.includes(`₹${avg}`)));
  // Two days with the same money are both named.
  const x = copy(c); x.slots = [0, 0, 0, 0]; x.lots.forEach(l => { l.off = l.id !== 'I'; }); const two = A.run({ ...base, scenario: x, shown: 0, weather: { ...P.DEFAULT, own: [0, 0, 0, 0] } }), days = E.advise(x, E.run(x)).best; assert(days.length > 1); assert(two.headline.includes(days.map(d => `Day ${d}`).join(' or ')), two.headline); assert(two.alternatives.filter(v => days.includes(v.option) && !v.chosen).every(v => /Equally good/.test(v.why)));
  // Changed numbers are not tested with the plan from before the harvest.
  const run = E.finishDay(E.finishDay(week(4))); const r = A.run(harvest(run, { question: 'What if prices fall 20%?' })); assert.match(r.headline, /cannot be tested/); assert(!used(r).includes('run_optimisation'));
  const lost = S.run('rain').answer; assert(!/cannot be saved|No plan can save/.test(JSON.stringify(lost))); assert(lost.risks.some(v => /taking the pickup from another farmer/.test(v.text))); assert.deepEqual(S.run('deadline').also, ['D']);
  // The question on the Harvest page is answered for the plan that is selected there.
  const w = week(4, { type: 'rain', day: 3 }), o = E.replan(c, w); assert.match(A.run(harvest(w, { shown: 4, question: 'Why is Field I left behind?' })).headline, /goes on Day 4/); assert.match(A.run(harvest(w, { shown: 0, question: 'Why is Field I left behind?' })).headline, /no truck/);
  for (const bad of [{ plan: [], truck: 0 }, { plan: o.results[0].plan.slice(1), truck: 0 }, { plan: o.results[0].plan, truck: 3 }]) assert.throws(() => A.approve({ scenario: c, week: w, ...bad }), /offers|rule/); });
part('every number in an answer was returned by a tool', () => {
  const words = v => [...JSON.stringify(v).matchAll(/\d+(?:\.\d+)?/g)].map(m => +m[0]), check = r => { if (r.kind !== 'answer') return; const have = new Set(r.trace.steps.flatMap(s => words([s.result, s.args]))), near2 = n => have.has(n) || [1, 2, 3, 4].includes(n) || [...have].some(a => Math.abs(a - n) < .05);
    const counts = new Set(r.trace.steps.flatMap(s => Object.values(s.result)).filter(Array.isArray).map(v => v.length));
    for (const text of [r.headline, ...r.points.map(v => v.text), ...r.risks.map(v => v.text), ...r.actions]) for (const m of text.matchAll(/₹?[\d,]*\d(?:\.\d+)?/g)) { const n = +m[0].replace(/[₹,]/g, ''), money = m[0][0] === '₹'; const diff = () => { const a = r.trace.steps.find(s => s.tool === 'compare_truck_scenarios')?.result.options?.map(o => o.money_left_rs) || []; return a.some(x => a.some(y => Math.abs(x - y - n) < .5)); }; assert(near2(n) || (!money && counts.has(n)) || (money && diff()), `${m[0]} is in no result: ${text}`); } };
  for (const s of S.LIST) check(S.run(s.id).answer); for (const q of Q.SUPPORTED) check(ask(Q.ASK[q]({ fields: ['E'], days: [2], hubs: ['X'] }))); for (const p of ['plan', 'fields', 'money', 'fires']) for (const shown of [0, 4]) check(A.run({ ...base, page: p, shown })); for (let d = 1; d < 5; d++) check(A.run(harvest(week(4, { type: 'rain', day: d })))); });
part('the agent works on random farms', () => {
  let seed = 5; const rnd = n => (seed = seed * 16807 % 2147483647) % n; let n = 0;
  for (let k = 0; k < 60; k++) { const x = E.seed(); x.lots.forEach(l => { l.a = 1 + rnd(4); l.b = l.a + rnd(5 - l.a); l.moisture = 8 + rnd(25); l.buyers = ['X', 'Y', 'XY'][rnd(3)]; l.off = rnd(3) === 0; l.x = 3 + rnd(35); l.y = 3 + rnd(35); }); x.slots = x.slots.map(() => rnd(3)); x.caps = x.caps.map(() => [rnd(20), rnd(20)]); if (!E.validate(x).ok) continue;
    const all = E.run(x), w = { ...E.startWeek(0, all[0].plan), problems: [] }, p = { type: ['rain', 'truck', 'hub'][rnd(3)], day: 1 + rnd(4) }; if (p.type === 'hub') p.hub = 'XY'[rnd(2)]; if (E.canReport(x, w, p)) w.problems.push(p);
    for (const ctx of [{ ...base, scenario: x, shown: 0 }, { ...base, scenario: x, week: w, page: 'harvest', shown: 0 }, { ...base, scenario: x, page: 'fields', shown: 0 }, { ...base, scenario: x, shown: 0, question: 'Explain the plan' }, { ...base, scenario: x, shown: 0, question: 'What if it rains?' }]) { const r = A.run(ctx); assert.equal(r.kind, 'answer', r.why); assert(!/undefined|NaN|null|\[object/.test(r.headline + r.points.map(v => v.text) + r.risks.map(v => v.text) + r.actions + r.trace.steps.map(v => v.learned)), JSON.stringify([r.headline, r.points, r.actions, r.trace.steps.map(v => v.learned)])); assert(r.trace.steps.length <= A.LIMIT.calls); assert(!/limit/.test(r.trace.stop), r.trace.stop); n++; } }
  console.log('  ', n, 'runs on random farms'); });

part('eight scenarios: real planner, checked, repeatable, no side effects', () => {
  assert.equal(S.LIST.length, 8); const seed = JSON.stringify(E.seed()), first = Object.fromEntries(S.LIST.map(v => [v.id, JSON.stringify(S.run(v.id))]));
  for (const id of ['moisture', 'normal', 'rain', 'normal', 'hub', 'compost', 'truck', 'deadline', 'invest', 'rain', 'normal']) assert.equal(JSON.stringify(S.run(id)), first[id], `${id} repeats`); assert.equal(JSON.stringify(E.seed()), seed); assert.throws(() => S.run('nope'), /no such/); assert.throws(() => S.run());
  const one = S.run('rain'); one.old.board[0].trips.length = 0; one.answer.plan.length = 0; assert.equal(JSON.stringify(S.run('rain')), first.rain, 'changing a result does not change the next one');
  let calls = 0; const spy = createScenarios({ ...E, run: (...a) => { calls++; return E.run(...a); }, check: (...a) => { calls += 100; return E.check(...a); } }, P, A); spy.run('invest'); assert(calls > 100 && calls % 100, 'planner and checker are really called');
  for (const { id } of S.LIST) { const r = S.run(id); assert(r.old.checked && r.same.checked && r.next.checked, id); assert.equal(r.answer.kind, 'answer'); assert(r.answer.choice !== null, id);
    for (const m of [r.old.money, r.same.money, r.next.money]) { near(m.revenue - m.costs, m.margin, 1e-6); near(m.collection + m.transport + m.processing, m.costs, 1e-9); } near(r.next.money.margin - r.same.money.margin, r.gain, 1e-9);
    const trips = b => b.flatMap(d => d.trips); near(E.sum(trips(r.next.board).map(v => v.tonnes)), r.next.money.tonnes); assert.equal(trips(r.old.board).length, r.old.money.trips);
    for (const d of r.next.board) { assert(d.trips.length <= d.trucks); for (const h of d.hubs) { assert(h.used <= h.space); near(h.used, E.sum(d.trips.filter(v => v.hub === h.hub).map(v => v.tonnes))); } }
    assert.deepEqual([...r.kept, ...r.lost].sort(), [...r.hit].sort()); for (const f of r.lost) assert(!trips(r.next.board).some(v => v.field === f)); for (const f of r.kept) assert(trips(r.next.board).some(v => v.field === f));
    const at = (b, f) => { const d = b.find(v => v.trips.some(t => t.field === f)); return d ? `${d.day}${d.trips.find(t => t.field === f).hub}` : ''; }; assert.deepEqual(r.moves.map(m => m.field), [...E.IDS].filter(f => at(r.old.board, f) !== at(r.next.board, f))); }
  // Against the planner, with the changes made here by hand.
  const wet = copy(c); wet.lots.forEach(l => { l.moisture += 5; }); near(S.run('moisture').next.money.margin, E.run(wet)[0].margin); near(S.run('invest').gain, plans[4].margin - plans[0].margin); near(S.run('normal').next.money.margin, plans[0].margin);
  near(S.run('rain').same.money.margin, E.replan(c, week(0, { type: 'rain', day: 3 })).results[0].margin); assert.equal(S.run('moisture').inputs.length, 12); assert.equal(S.run('compost').inputs.length, 4); assert.equal(S.run('deadline').inputs.length, 3); assert.equal(S.run('invest').inputs.length, 0); });

part('no network, no language model, no key in the app\'s code', () => {
  assert.equal(blocked.length, 0); const files = ['index.html', ...fs.readdirSync(root).filter(f => f.endsWith('.js')), ...fs.readdirSync(path.join(root, 'ai')).map(f => 'ai/' + f), 'assets/evidence.js'];
  for (const f of files) { const s = fs.readFileSync(path.join(root, f), 'utf8'); assert(!/api[_-]?key|authorization|bearer |openai|ollama|gemini|chat\/completions|loadEnvFile|XMLHttpRequest|WebSocket|sendBeacon|\bfetch\(/i.test(s), f); } });

(async () => {
  http.request = online; const s = require('../server.js').createServer(); await new Promise(d => s.listen(0, '127.0.0.1', d)); const port = s.address().port;
  const get = (p, headers = {}, method = 'GET') => new Promise((d, f) => { http.request({ port, path: p, method, headers: { host: `localhost:${port}`, ...headers } }, r => { let b = ''; r.on('data', v => { b += v; }); r.on('end', () => d({ status: r.statusCode, body: b })); }).on('error', f).end(); });
  const page = await get('/'); assert.equal(page.status, 200); for (const [, f] of page.body.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|svg|webp))"/g)) assert.equal((await get('/' + f)).status, 200, f);
  for (const p of ['/server.js', '/decision.md', '/.git/config', '/tests/agent.test.cjs', '/../server.js', '/%2e%2e/server.js', '/ai/', '/api/ai']) assert.equal((await get(p)).status, 404, p);
  assert.equal((await get('/', { host: 'evil.example' })).status, 403); assert.equal((await get('/', {}, 'POST')).status, 404); s.close(); count++; console.log('ok file server');
  console.log(`all agent checks passed: ${count} parts`);
})().catch(e => { console.error(e); process.exit(1); });
