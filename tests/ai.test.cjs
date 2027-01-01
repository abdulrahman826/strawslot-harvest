// The AI layer, tested with a scripted stand-in for the model. No internet and no key needed. Run: node tests/ai.test.cjs
const assert = require('node:assert/strict'), http = require('node:http'), E = require('../engine.js'); require('../assets/rain.js');
const P = require('../predict.js')(E, RAIN), { createTools, TOOLS } = require('../ai/tools.js'), { advise, faults, unbacked, LIMIT } = require('../ai/agent.js'), provider = require('../ai/provider.js'), { createServer } = require('../server.js');
const c = E.seed(), base = { scenario: c, week: null, weather: P.DEFAULT, page: 'plan', shown: 4, example: true }, near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} vs ${b}`);
const call = (name, args = {}) => ({ name, args }), good = (over = {}) => call('give_recommendation', { headline: 'Book one extra truck on Day 4', choice: 'option_4', because: [{ text: 'It is worth up to ₹11,407.', tool: 'compare_truck_scenarios' }], risks: [], assumptions: [], unsure: [], ...over });
// Plays fixed turns. A turn is a list of calls, or a function of the messages so far.
function script(turns) { let n = 0; const seen = []; const ask = async (messages, tools) => { seen.push({ messages: structuredClone(messages), tools: tools.map(t => t.name) }); const t = turns[Math.min(n++, turns.length - 1)], calls = (typeof t === 'function' ? t(messages) : t).map((v, i) => ({ id: `c${n}-${i}`, ...v })); return { message: { role: 'assistant', content: null }, calls }; }; return { ask, seen }; }
const run = (turns, ctx = base, engine = E) => { const s = script(turns); return advise({ ask: s.ask, E: engine, P, ctx }).then(r => ({ ...r, seen: s.seen })); };
const last = seen => JSON.parse(seen.at(-1).messages.at(-1).content);
const rainWeek = { ...E.startWeek(4, E.run(c)[4].plan), problems: [{ type: 'rain', day: 3 }] }, harvest = { ...base, page: 'harvest', week: rainWeek, shown: 0 };

(async () => {
  // ---- predictions ----
  { const o = P.compare(c, null, E.run(c), P.DEFAULT); assert(o[4].gain < 11407.2 && o[4].gain > 10500); near(o[0].gain, 0);
    const sunny = P.compare(c, null, E.run(c), { ...P.DEFAULT, own: [0, 0, 0, 0] }); near(sunny[4].expected, 73019, 1e-6); near(sunny[4].gain, 11407.2, 1e-6); assert.equal(sunny[4].collected.J, 1);
    near(P.compare(c, null, E.run(c), { ...P.DEFAULT, own: [100, 100, 100, 100] })[4].expected, 0);
    // A forecast of rain on one day alone equals the engine's own new plan for that day.
    const w = { ...E.startWeek(4, E.run(c)[4].plan), now: 1, problems: [] }, hit = P.outlook(c, w, { ...P.DEFAULT, own: [0, 0, 100, 0] });
    let v = E.finishDay(E.finishDay(w)); v = { ...v, problems: [{ type: 'rain', day: 3 }] }; near(hit.expected, E.replan(c, v).results[0].margin, 1e-6);
    // Chances follow the two-state chain, worked out here in another way.
    const p = (d, wet) => P.chance(P.DEFAULT, d, wet); let q = p(1, false); near(o[0].rain[0], q); for (let d = 2; d <= 4; d++) { q = q * p(d, true) + (1 - q) * p(d, false); near(o[0].rain[d - 1], q); }
    for (const junk of [null, {}, { date: '12-01', wet: false, own: [null, null, null, null] }, { date: '10-25', wet: 1, own: [null, null, null, null] }, { date: '10-25', wet: false, own: [101, 0, 0, 0] }, { date: '11-31', wet: false, own: [0, 0, 0, 0] }, { date: '10-25', wet: false, own: [NaN, 0, 0, 0] }]) assert.equal(P.weather(junk), null); }

  // ---- tools give the engine's results ----
  { const k = createTools(E, P, base), o = k.call('compare_truck_scenarios', {}).options; assert.deepEqual(o.map(v => v.gain_rs), [0, 0, 0, 0, 11407]); assert.equal(o[4].money_left_rs, 73019); assert(o.every(v => v.passed_separate_check));
    const m = k.call('calculate_incremental_margin', { from: 'option_0', to: 'option_4' }); assert.equal(m.money_left_rs, 11407); assert.equal(m.sales_rs - m.collection_cost_rs - m.transport_cost_rs - m.processing_cost_rs, 11407);
    assert.equal(k.call('run_optimisation', { moisture_points: 4 }).extra_truck_worth_up_to_rs, 0); assert.equal(k.call('run_optimisation', { moisture_points: 3 }).extra_truck_worth_up_to_rs, 8237);
    const s = k.call('simulate_disruption', { type: 'rain', day: 3, option: 'option_4' }); assert.deepEqual(s.trips_hit.map(v => v.field), ['I', 'K']); assert.deepEqual(s.new_plans.at(-1).hit_fields_saved, ['I']);
    const before = JSON.stringify(c); for (const t of TOOLS) for (const args of [{}, { option: 'option_4' }, { option: 'option_0', field: 'A' }, { from: 'option_0', to: 'option_1' }, { type: 'hub', day: 2, hub: 'Compost', option: 'option_0' }, { leave_out_field: 'D', price_percent: -20 }]) k.call(t.name, args);
    assert.equal(JSON.stringify(c), before, 'tools only read'); }

  // 1. Normal planning with AI.
  { const r = await run([[call('get_current_farm_state')], [call('compare_truck_scenarios')], [good()]]); assert.equal(r.answer.choice, 'option_4'); assert.deepEqual(r.plan, E.run(c)[4].plan); assert.equal(r.steps.length, 2); }
  // 3. Wrong tool arguments reach the model as errors, and nothing runs.
  for (const bad of [call('simulate_disruption', { type: 'flood', day: 3, option: 'option_0' }), call('simulate_disruption', { type: 'rain', day: 9, option: 'option_0' }), call('simulate_disruption', { type: 'hub', day: 2, option: 'option_0' }), call('get_field_risk', { field: 'Z', option: 'option_0' }), call('approve_plan', {}), call('compare_truck_scenarios', { day: 1 }), call('run_optimisation', { price_percent: '5' }), call('constructor', {}), call('get_field_risk', null), call('run_optimisation', JSON.parse('{"__proto__":1}'))]) {
    const s = script([[bad], m => { assert(JSON.parse(m.at(-1).content).error, JSON.stringify(bad)); return [call('compare_truck_scenarios')]; }, [good()]]); const r = await advise({ ask: s.ask, E, P, ctx: base }); assert.equal(r.steps.length, 1); }
  // Invented numbers, sources and plans are refused, with the reason. The model may repair the answer.
  const refuse = async (over, words) => { const s = script([[call('compare_truck_scenarios')], [good(over)], m => { const v = JSON.parse(m.at(-1).content); assert(v.rejected.join().includes(words), v.rejected.join()); return [good()]; }]); assert.equal((await advise({ ask: s.ask, E, P, ctx: base })).repairs, 1); };
  await refuse({ because: [{ text: 'It is worth ₹14,999.', tool: 'compare_truck_scenarios' }] }, '14,999'); await refuse({ headline: 'Earn ₹12 lakh more' }, '12 lakh'); await refuse({ because: [{ text: 'Rain is likely.', tool: 'evaluate_weather_impact' }] }, 'did not get a result');
  await refuse({ risks: ['We guarantee it.'] }, 'guarantee'); await refuse({ risks: ['option_4 may fail'] }, 'option names'); await refuse({ because: [] }, 'because'); await refuse({ choice: 'option_9' }, 'choice'); await refuse({ headline: 'x'.repeat(200) }, 'too long'); await refuse({ secret: 1 }, 'not known');
  await assert.rejects(run([[call('compare_truck_scenarios')], [good({ headline: 'Worth ₹99,999' })]]), /did not match/);
  await assert.rejects(run([[call('get_current_farm_state')], [good({ because: [{ text: 'It is best.', tool: 'get_current_farm_state' }] })]]), /did not match/, 'an option nobody looked at');
  { const r = await run([[call('compare_truck_scenarios'), good()], [good()]]); assert.equal(r.repairs, 0); } // an answer sent together with an analysis has to wait
  // Found in review: other ways to write a wrong amount, an answer that contradicts itself, what-ifs told as facts, reworded claims.
  { const kit = createTools(E, P, base), used = new Map(), use = (n, a = {}) => used.set(n, [...(used.get(n) || []), kit.call(n, a)]); use('get_current_farm_state'); use('compare_truck_scenarios'); use('simulate_disruption', { type: 'rain', day: 4, option: 'option_4' }); use('run_optimisation', { price_percent: 87.3 }); use('run_optimisation', { price_percent: -20 });
    const ok = (over, yes) => { const f = faults(good(over).args, kit, used); assert.equal(!f.length, yes, `${JSON.stringify(over)} -> ${f.join()}`); };
    for (const headline of ['Book one extra truck on Day 1', 'Do not book any truck', 'Earn fourteen thousand nine hundred rupees', 'Worth ₹१४,९९९', 'Worth ₹4L', 'Worth ₹4 cr', 'Worth ₹1e4', 'Worth ₹11K', 'The truck doubles your money', 'The extra truck is worth ₹73,019', 'The extra truck is worth ₹5,053', 'Rain is 87.3% likely', 'This cuts pollution', 'This stops fires', 'You avoid burning', 'This lowers emissions']) ok({ headline }, false);
    ok({ choice: 'none', headline: 'Book one extra truck on Day 1' }, false); ok({ choice: 'option_1', headline: 'Book one extra truck on Day 1' }, false); ok({ because: [{ text: 'The truck is worth ₹5,053.', tool: 'run_optimisation' }] }, false);
    for (const headline of ['The trucks on Day 3 cannot run. Add one on Day 4.', 'Field K loses its truck on Day 3. Book one more on Day 4.', 'An extra truck on Day 1 adds nothing, so choose Day 4', 'Do not book more than one extra truck, and use it on Day 4']) ok({ headline }, true);
    for (const headline of ['Day 1 is the best day to add a truck', 'Skip the extra truck on Day 4', 'Keep the trucks you have', 'There is no need to book a truck on Day 4']) ok({ headline }, false);
    ok({ choice: 'option_0', headline: 'Keep the trucks you have. An extra truck would add ₹11,407.' }, true); ok({ choice: 'option_0', headline: 'Get one more truck on Day 4' }, false);
    for (const s of ['When you book it, the gain is ₹5,053.', 'This will cut smoke, no question.', 'This means cleaner air.', 'You are sure to earn ₹11,407.']) ok({ risks: [s] }, false);
    ok({ because: [{ text: 'Rain on Day 4 stops two trips.', tool: 'simulate_disruption' }] }, true); ok({ because: [{ text: 'The extra 8 t come from Field K.', tool: 'compare_truck_scenarios' }] }, true);
    for (const s of ['Double-check the moisture of Fields G and J.', 'With prices 20% lower, the truck is worth ₹5,053.', 'It is unknown whether collecting straw would reduce burning.']) ok({ risks: [s] }, true);
    for (const s of ['After rain on Day 4, K loses its truck.', 'On Day 4 K has no truck.', 'This gain is not guaranteed.', 'Nobody can guarantee a dry day.', 'This does not show that collecting straw prevents burning.', 'These are not real savings.', 'Days 1,2 and 4 have trucks.', 'All 12 fields were checked.', 'If prices fall 20%, the truck is worth ₹5,053.']) ok({ risks: [s] }, true);
    ok({ choice: 'option_0', headline: 'Do not book a truck on Day 4' }, true); ok({ because: [{ text: 'If prices fall 20%, it is worth up to ₹5,053.', tool: 'run_optimisation' }] }, true); }
  // During a harvest: only plans that the page offers too, and true reasons for finished and late fields.
  { const k = createTools(E, P, harvest); assert.deepEqual(k.results.map(Boolean), [true, false, false, false, true]);
    let w = E.finishDay(E.startWeek(4, E.run(c)[4].plan)); w = E.finishDay(w); const r = createTools(E, P, { ...harvest, week: w }); assert.match(r.call('explain_plan_decision', { field: 'F', option: 'option_0' }).planned, /collected on Day 1/); assert.match(r.call('explain_plan_decision', { field: 'L', option: 'option_0' }).planned, /has passed/); assert.equal(r.call('evaluate_weather_impact', { option: 'option_0' }).chance_of_rain_pct[0].pct, null);
    const shut = createTools(E, P, { ...harvest, week: { ...E.startWeek(4, E.run(c)[4].plan), problems: [{ type: 'hub', day: 4, hub: 'X' }] } }); assert(shut.call('explain_plan_decision', { field: 'D', option: 'option_0' }).hubs[0].refused_because); }
  assert.deepEqual(unbacked('₹11,407 and 2.6% and 97%', [11407, 2.64, 97.4]), []); assert.deepEqual(unbacked('₹11,408', [11407]), ['11,408']);
  { const q = { ...base, question: 'Is it worth ₹9,500?' }; await run([[call('compare_truck_scenarios')], [good({ headline: 'Yes, ₹9,500 for a truck on Day 4 is below its worth' })]], q); }
  // It stops: a model that never answers, or only talks.
  { const s = script([[call('get_current_farm_state')]]); await assert.rejects(advise({ ask: s.ask, E, P, ctx: base }), /in time/); assert.equal(s.seen.length, LIMIT.rounds); assert.deepEqual(s.seen.at(-1).tools, ['give_recommendation']); }
  await assert.rejects(run([[]]), /in time/);
  // 5. Rain on Day 3 during the harvest, and 6. the extra truck compared.
  { const r = await run([[call('get_current_farm_state')], [call('compare_truck_scenarios')], m => { const o = JSON.parse(m.at(-1).content).options; assert.deepEqual(o.find(v => v.option === 'option_4').affected_fields_still_collected, ['I']); assert.deepEqual(o.find(v => v.option === 'option_4').affected_fields_lost, ['K']); assert(!o.some(v => v.option === 'option_3')); return [good({ because: [{ text: 'Field I still gets a truck. Field K does not.', tool: 'compare_truck_scenarios' }] })]; }], harvest);
    assert.equal(r.mode, 'problem_waiting'); assert.deepEqual(r.plan, E.replan(c, rainWeek).results[4].plan);
    await assert.rejects(run([[call('compare_truck_scenarios')], [good({ choice: 'option_3' })]], harvest), /did not match/, 'no truck runs on the rainy day'); }
  // 7. Trips made up by the model are checked and can never be recommended.
  { const k = createTools(E, P, base), v = k.call('validate_collection_plan', { trips: [{ day: 1, field: 'A', hub: 'Compost' }, { day: 1, field: 'F', hub: 'Briquettes' }] }); assert.equal(v.legal, false); assert(v.broken_rules.length >= 3); assert.equal(k.checked.size, 0);
    assert.equal(k.call('validate_collection_plan', { trips: [{ day: 4, field: 'D', hub: 'Briquettes' }] }).legal, true); assert.equal(k.checked.size, 0); }
  // 8. When the separate checker says no, the plan cannot be recommended, whatever the model says.
  { const strict = { ...E, check: () => false }; const k = createTools(strict, P, base); assert(k.call('compare_truck_scenarios', {}).options.every(o => !o.passed_separate_check));
    await assert.rejects(run([[call('compare_truck_scenarios')], [good()]], base, strict), /did not match/); }

  // ---- the model service ----
  const env = (u, k = 'test-key', m = 'm') => provider.settings({ AI_BASE_URL: u, AI_API_KEY: k, AI_MODEL: m });
  assert.equal(env(''), null); assert.equal(env('http://example.com/v1'), null, 'no key over plain http'); assert.equal(env('https://example.com/v1', ''), null); assert(env('https://example.com/v1/')); assert(env('http://localhost:11434/v1', ''));
  const listen = s => new Promise(d => s.listen(0, '127.0.0.1', () => d(s.address().port)));
  { let n = 0, seen; const fake = http.createServer(async (q, r) => { const parts = []; for await (const p of q) parts.push(p); seen = { auth: q.headers.authorization, body: JSON.parse(Buffer.concat(parts)) };
      if (++n === 1) { r.writeHead(429, { 'retry-after': '0.05' }); return r.end('{}'); } if (n === 4) { r.writeHead(401); return r.end('{}'); }
      r.end(JSON.stringify({ choices: [{ message: { role: 'assistant', tool_calls: [{ id: 'a', extra_content: { keep: 1 }, function: { name: 'x', arguments: n === 2 ? '{"a":1}' : '{broken' } }] } }] })); });
    const cfg = { url: `http://127.0.0.1:${await listen(fake)}/v1`, model: 'm', key: 'test-key' }, a = await provider.ask(cfg, [], TOOLS); assert.deepEqual(a.calls[0].args, { a: 1 }); assert.equal(a.message.tool_calls[0].extra_content.keep, 1); assert.equal(seen.auth, 'Bearer test-key'); assert.equal(seen.body.tools.length, TOOLS.length);
    assert.equal((await provider.ask(cfg, [], [])).calls[0].args, null); await assert.rejects(provider.ask(cfg, [], []), e => /refused the key/.test(e.message) && !/test-key/.test(e.message)); fake.close(); fake.closeAllConnections(); }

  // ---- the server ----
  const open = async opts => { const s = createServer(opts), port = await listen(s), home = `http://127.0.0.1:${port}`; return { s, home, post: (b, h = {}) => fetch(home + '/api/ai', { method: 'POST', headers: { origin: home, 'content-type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) }), end: () => { s.close(); s.closeAllConnections(); } }; };
  const send = { scenario: c, week: null, weather: P.DEFAULT, page: 'plan', shown: 4 }, quiet = console.error; console.error = () => {};
  { // 2. No AI set up: the app is served, and the AI address says so.
    const w = await open({ cfg: null }); assert.deepEqual(await (await fetch(w.home + '/api/ai')).json(), { ready: false, model: null, local: false }); assert.equal((await w.post(send)).status, 503); assert.match(await (await fetch(w.home)).text(), /StrawSlot/);
    for (const hidden of ['.env', '.env.example', 'server.js', 'ai/agent.js', 'ai/provider.js', 'tests/ai.test.cjs', '.git/config', 'assets/../.env', 'assets/%2e%2e/.env', '..%2f.env', 'assets']) assert.equal((await fetch(`${w.home}/${hidden}`)).status, 404, hidden); w.end(); }
  { const s = script([[call('compare_truck_scenarios')], [good()]]), cfg = { model: 'scripted', key: 'very-secret', url: 'https://x' }, w = await open({ cfg, ask: s.ask });
    const res = await w.post(send), raw = await res.text(), lines = raw.trim().split('\n').map(JSON.parse); assert.equal(lines[0].step.tool, 'compare_truck_scenarios'); assert.equal(lines.at(-1).done.answer.choice, 'option_4'); assert(!raw.includes('very-secret') && !(await (await fetch(w.home + '/api/ai')).text()).includes('very-secret'));
    // 4. Bad or incomplete input never reaches the model.
    const asked = s.seen.length, wrong = structuredClone(c); wrong.lots[0].moisture = 'wet'; const half = structuredClone(c); half.lots.pop();
    for (const b of [{}, 'nope', { ...send, scenario: wrong }, { ...send, scenario: half }, { ...send, scenario: { ...c, benchmark: true } }, { ...send, page: 'x' }, { ...send, shown: 7 }, { ...send, week: { now: 1 } }, { ...send, weather: {} }, { ...send, field: 'AB' }, { ...send, field: 'Q' }, { ...send, question: 'x'.repeat(301) }]) assert.equal((await w.post(b)).status, 400, JSON.stringify(b).slice(0, 60));
    assert.equal(await new Promise(d => http.get({ host: '127.0.0.1', port: new URL(w.home).port, path: '//' }, r => { r.resume(); d(r.statusCode); })), 400);
    assert.equal((await w.post('x'.repeat(200000))).status, 413); assert.equal((await w.post(send, { origin: 'https://evil.example' })).status, 403); assert.equal((await w.post(send, { 'content-type': 'text/plain' })).status, 403);
    assert.equal(await new Promise(d => http.get(w.home, { headers: { host: 'evil.example' } }, r => { r.resume(); d(r.statusCode); })), 403); assert.equal(s.seen.length, asked); w.end(); }
  { // The service fails, is slow, or is asked too often: a clear line, never an invented answer.
    const cfg = { model: 'x' }, tell = async w => JSON.parse((await (await w.post(send)).text()).trim().split('\n').at(-1)).error;
    let w = await open({ cfg, ask: async () => { throw new TypeError('fetch failed'); } }); assert.match(await tell(w), /cannot be reached/); w.end();
    w = await open({ cfg, timeout: 60, ask: (m, t, signal) => new Promise((d, f) => signal.addEventListener('abort', () => f(signal.reason))) }); assert.match(await tell(w), /too long/); w.end();
    w = await open({ cfg, perMinute: 1, ask: async () => { throw new Error('no'); } }); await tell(w); assert.equal((await w.post(send)).status, 429); w.end(); }
  console.error = quiet; console.log(`all AI checks passed: ${TOOLS.length} tools, no real model used`);
})().catch(e => { console.log(e); process.exit(1); });
