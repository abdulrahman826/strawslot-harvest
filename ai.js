/* Predictions and the agent on the existing pages. The agent (ai/agent.js) follows fixed rules and runs in this browser, without a network.
   This file shows what it found. It can select an option on screen. Only a person can approve a plan. */
'use strict';
const P = createPredict(Engine, RAIN), R = createReady(Engine, P, DRY), AG = createAgent(Engine, P, R), SC = createScenarios(Engine, P, AG), WEATHER_KEY = 'strawslot.weather.v1', TAG = { ai: 'Agent', fact: 'Fact', reported: 'Reported', prediction: 'Prediction', 'what-if': 'What if', guess: 'Prediction', sum: 'Calculated', demo: 'Demo', entered: 'Entered', confirmed: 'Confirmed', unverified: 'Unverified', past: 'Past record' };
const tag = k => `<span class="tag ${k}">${TAG[k]}</span>`, pct = n => (n > 0 && n < .005 ? 'under 1%' : n < 1 && n > .995 ? 'over 99%' : `${Math.round(100 * n)}%`);
let weather = P.DEFAULT, rainKey = '', rainData = null;
try { weather = P.weather(JSON.parse(localStorage.getItem(WEATHER_KEY))) || P.DEFAULT; } catch { /* use the default */ }

// ---------- rain: worked out in the background, then the page is drawn again ----------
// Index = option. Option 0 uses the trucks there are. null while it is being worked out.
const points = v => `${num(v, 1)} ${num(v, 1) === '1' ? 'point' : 'points'}`;
function rainNow() {
  const inWeek = view === 'harvest' && week; if (c.benchmark || (inWeek && week.now > 4)) return null;
  const results = !inWeek ? A.results : offer ? offer.results : [E.tally(c, week, [...week.done, ...week.plan])], key = JSON.stringify([c, inWeek && week, weather]);
  if (key === rainKey) return rainData;
  rainKey = key; rainData = null;
  work('rain', c, { week: inWeek || null, results, weather }).then(data => { if (key === rainKey) { rainData = data; if (!playing) render(); } }, e => console.error(e));
  return null;
}
function rainCard(i, results) {
  const all = rainNow(), o = all?.[i], own = weather.own.some(v => v !== null), from = view === 'harvest' && week ? week.now : 1;
  const text = !o ? 'Working out the chances...' : `Counting rain, this plan leaves about <strong>${rs(o.expected)}</strong> on average, not ${rs(results[i].margin)}.${i && all[0] ? ` The extra truck is then worth about <strong>${rs(o.gain)}</strong>, not ${rs(results[i].margin - results[0].margin)}.` : ''}`;
  return `<section class="card rain"><h2>Rain outlook ${tag('guess')}</h2><ol class="chances">${E.DAYS.map(d => `<li class="${o && o.rain[d - 1] >= .3 ? 'wet' : ''}">${o && d >= from ? `<img src="assets/${o.rain[d - 1] >= .5 ? 'rain' : o.rain[d - 1] >= .15 ? 'cloudy' : 'sun'}.webp" width="96" height="96" alt="">` : ''}<span>Day ${d}</span><b>${d < from ? 'Past' : o ? pct(o.rain[d - 1]) : '–'}</b></li>`).join('')}</ol>
    <p>${text}</p><p class="muted">${own ? 'Uses the forecast you entered.' : 'Learned from 20 years of October and November weather in Punjab. It helps for the next day. After that it is close to the usual chance for the date, so a local forecast is better.'}${!own && o?.rain.some((v, k) => v >= .1 && v < 1 && k + 1 >= from) ? ' After a wet day, it rained more often in our test than this model said.' : ''} <button class="link" data-weather>Set the weather</button></p></section>`;
}
function watchList(r, i) {
  const say = { last_day: w => `${fields(w.fields)} ${w.fields.length > 1 ? 'move' : 'moves'} on the last possible day. A delay means no pickup.`, near_moisture_limit: w => `${fields(w.fields)} ${w.fields.length > 1 ? 'are' : 'is'} within 3 points of the hub's moisture limit. Measure again before loading.`,
    hub_nearly_full: w => `Hubs are almost full on ${[...new Set(w.places.map(p => p[0]))].map(d => `Day ${d}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`, no_spare_truck: w => (w.days.length === 4 ? 'Every truck is used on every day, so a breakdown hits a farmer.' : ''), truck_unused: w => `A truck stands idle on ${dayList(w.days).replace(' or ', ' and ')}.` };
  return P.watch(c, r, i).map(w => say[w.code](w)).filter(Boolean).map(s => `<li>${s}</li>`).join('');
}
function openWeather() {
  const now = new Date(), year = now.getMonth() > 10 ? now.getFullYear() + 1 : now.getFullYear();
  open('Set the weather', `<form><div class="grid"><div class="field"><label for="w-date">Date of Day 1</label><input type="date" id="w-date" min="${year}-10-01" max="${year}-11-30" value="${year}-${weather.date}" required></div></div>
    <label class="check"><input type="checkbox" id="w-wet" ${weather.wet ? 'checked' : ''}> It rained on the day before</label>
    <div class="field"><label for="w-humid">Average humidity on the day before, if you know it</label><span class="box"><input id="w-humid" inputmode="decimal" autocomplete="off" value="${weather.humidity ?? ''}"><i>%</i></span></div>
    <h3>Local forecast, if you have one</h3><p class="muted">Chance of rain in percent. Leave a box empty to use the prediction.</p><div class="perday">${E.DAYS.map((d, i) => `<div class="field"><label for="w-${d}">Day ${d}</label><span class="box"><input id="w-${d}" inputmode="decimal" autocomplete="off" value="${weather.own[i] ?? ''}"><i>%</i></span></div>`).join('')}</div>
    <p class="muted">A day counts as rainy from 2.5 mm. The plan assumes that no truck runs on a rainy day.</p>${actions('Use this weather')}</form>`);
  const form = panel.querySelector('form'); form.noValidate = true; form.querySelector('.cancel').onclick = () => panel.close();
  form.onsubmit = e => {
    e.preventDefault(); const own = E.DAYS.map(d => { const s = $(`#w-${d}`).value.trim(); return s === '' ? null : Number(s); });
    const next = P.weather({ date: $('#w-date').value.slice(5), wet: $('#w-wet').checked, own, humidity: $('#w-humid').value.trim() === '' ? null : Number($('#w-humid').value) });
    if (!next) { form.querySelector('.formerror').textContent = own.some(v => v !== null && !(v >= 0 && v <= 100)) ? 'Use a chance from 0 to 100.' : $('#w-humid').value.trim() && !(Number($('#w-humid').value) >= 0 && Number($('#w-humid').value) <= 100) ? 'Humidity goes from 0 to 100.' : 'Choose a date in October or November.'; return; }
    weather = next; try { localStorage.setItem(WEATHER_KEY, JSON.stringify(weather)); } catch { /* keep it for this visit */ }
    panel.close(); render();
  };
}
function fieldOutlook(l) {
  const o = rainNow()?.[view === 'harvest' ? 0 : extra], p = leg(plan(), l.id), n = E.tonnes(l); if (!o || l.off || n <= 0) return '';
  const days = E.DAYS.filter(d => d >= l.a && d <= l.b && E.HUBS.some(j => !E.blocks(c, l, j).length && E.intake(c, d, j) >= n)), dry = days.length > 1 ? days.reduce((a, d) => (o.rain[d - 1] < o.rain[a - 1] - .005 ? d : a)) : 0;
  const wet = E.HUBS.filter(j => l.buyers.includes(j) && !(l.crop === 'Maize' && j === 'X') && l.moisture > c.sites[j].maxMoisture).map(j => `It must dry by ${points(l.moisture - c.sites[j].maxMoisture)} before ${HUB[j]} takes it.`);
  const near = E.HUBS.filter(j => p?.[2] === j && c.sites[j].maxMoisture - l.moisture < 3).map(j => `${c.sites[j].maxMoisture === l.moisture ? 'Exactly at' : `Only ${points(c.sites[j].maxMoisture - l.moisture)} below`} the moisture limit of ${HUB[j]}. Measure it again.`);
  return `<div class="outlook"><h3>Outlook ${tag('guess')}</h3><ul><li>${p ? `About ${pct(o.collected[l.id])} likely to be collected, if only rain can stop it.` : 'No pickup is planned.'} A dry day before the deadline: ${pct(o.dryDay[l.id])}.</li>
    <li>${days.length ? `A hub can take it on ${days.length === 1 ? 'only one day' : `${days.length} days`}: ${days.map(d => `Day ${d}`).join(', ')}.${dry && o.rain[dry - 1] < o.rain[days[0] - 1] - .005 ? ` Day ${dry} is the least likely to be wet.` : ''}` : 'No hub can take it on any day as things are.'}</li>${[...wet, ...near].map(s => `<li>${s}</li>`).join('')}</ul></div>`;
}
// Which straw is dry enough? The verdicts come from ready.js. They never change the plan.
function readyHTML() {
  const o = rainNow()?.[extra], head = `<section class="card ready"><h2>Is the straw dry enough? ${tag('prediction')}</h2>`; if (!o) return `${head}<p class="busyline">Working out the chances...</p></section>`;
  const SAY = { ready: ['yes', 'Should be ready'], measure: ['care', 'Measure before loading'], wait: ['care', 'Too wet now, may dry'], wet: ['no', 'Unlikely to dry in time'], unknown: ['no', 'Not enough information'] }, list = R.fields(c, plan().plan, 1, o.rain).filter(v => v.verdict !== 'out'), d = R.damp(weather);
  const next = v => { if (v.verdict === 'unknown') return 'Nobody has checked this number. Measure the field before you promise a truck.'; if (v.verdict === 'ready') return 'Nothing now. The hub measures at the gate.';
    if (v.verdict === 'wet') return `Ask about another buyer, or another way to clear the field by Day ${lot(v.field).b}.`; if (v.verdict === 'measure') return `Measure on the morning of Day ${v.day}. ${v.limit - v.moisture < 3 ? `It is ${v.limit === v.moisture ? 'exactly at' : `only ${points(v.limit - v.moisture)} under`} the limit.` : `Rain before then is ${pct(v.rainFirst)} likely.`}`;
    const gain = R.worth(c, v, extra); return `Measure on Day ${v.day}. ${gain >= 1 ? `At ${num(v.limit, 1)}% or less, the plan could earn up to ${down(gain)} more.` : 'A dry reading would not change this plan.'}`; };
  const rows = list.map(v => [`<b>Field ${v.field}</b>`, `${num(v.moisture, 1)}% ${tag(v.source)}`, `${HUB[v.hub]}, ${num(v.limit, 1)}%`, v.range[0] === v.range[1] ? 'Day 1' : `${num(v.range[0], 1)} to ${num(v.range[1], 1)}% on Day ${v.day || lot(v.field).b}`, `<span class="${SAY[v.verdict][0]}">${SAY[v.verdict][1]}</span>`, next(v)]);
  const damp = d ? `<p><b>Chance of a damp day</b>, when straw dries badly: ${d.map((p, i) => `Day ${i + 1} ${pct(p)}`).join(', ')}.</p><p class="care"><b>Not reliable yet.</b> In October and November 2026, its newest test, this prediction did worse than "tomorrow is like today" on all four days. Do not rely on it.</p><p class="muted">Learned from NASA weather for five Punjab towns. No straw was measured for it, and it changes no plan. <button class="link" data-weather>Change the weather</button></p>`
    : '<p>There is no prediction of damp days, because nobody entered the humidity. <button class="link" data-weather>Enter it</button></p>';
  return `${head}${rows.length ? table([['Field'], ['Entered moisture'], ['Hub and its limit'], ['Without rain, about'], ['Result'], ['Next step']], rows) : '<p>No field depends on its moisture now.</p>'}${damp}
    <p class="muted"><b>Waiting for real field data.</b> StrawSlot has no trained model of straw moisture, because no open set with enough measured straw from Punjab or Haryana was found. The range is a prototype: a drying curve from three published averages of one field outside Punjab. The plan always uses the moisture that was entered.</p>
    <details><summary>What the labels mean</summary><dl class="facts">${[['confirmed', 'Weighed or measured, and confirmed by the coordinator.'], ['entered', 'Typed in by a person. Nobody confirmed it.'], ['past', 'Something that was recorded in the past, like satellite fire records.'], ['prediction', 'Worked out by a model. It can be wrong.'], ['demo', 'An example value, not from a real farm.'], ['unverified', 'A number without a known origin. Measure it first.']].map(([k, s]) => `<div><dt>${tag(k)}</dt><dd>${s}</dd></div>`).join('')}</dl></details></section>`;
}
function rainMoney() {
  const all = rainNow(); if (!all) return '';
  return `<section class="card wide"><h2>What an extra truck is worth if it may rain ${tag('guess')}</h2>${table([['Extra truck'], ['No rain', 1], ['Average, counting rain', 1], ['Chance of rain that day', 1]], E.DAYS.map(d => [`Day ${d}`, down(Math.max(0, A.advice.gains[d])), rs(all[d].gain), pct(all[d].rain[d - 1])]))}
    <p class="muted">The average follows all 16 wet and dry stories of the week. After a rainy day the planner plans again with the trucks you have. <button class="link" data-weather>Set the weather</button></p></section>`;
}

// ---------- the agent ----------
const asked = new Map(); let askCount = 0; // one entry for each situation that was shown, so nothing is worked out twice
const situation = () => JSON.stringify({ scenario: c, week: view === 'harvest' ? week : null, weather });
function adviser({ field, question, shown = 0, label = 'Ask the agent', auto = true } = {}) {
  if (c.benchmark || (view === 'harvest' && week?.now > 4)) return '';
  const body = { page: view, shown, field, question, scenario: c, week: view === 'harvest' ? week : null, weather, before: view === 'plan' && prior || undefined }, other = week && ['plan', 'fields', 'money'].includes(view), key = JSON.stringify([body, !!other]); // other: these pages plan all four days; the days that are left belong to the Harvest page
  let a = asked.get(key); if (!a) { a = { id: `ai-${++askCount}`, body, at: situation(), state: 'idle', label }; asked.set(key, a); if (asked.size > 60) asked.delete(asked.keys().next().value); }
  if (auto && (!other || question) && a.state === 'idle') askAgent(a);
  return `${other ? '<p class="muted">A harvest is running. This page plans all four days from the start. For the days that are left, use the <a href="#harvest">Harvest page</a>.</p>' : ''}<div class="ai" id="${a.id}" aria-live="polite">${aiHTML(a)}</div>`;
}
const find = id => [...asked.values()].find(a => a.id === id);
function redraw(a) { const el = document.getElementById(a.id), focus = el?.contains(document.activeElement); if (el) { el.innerHTML = aiHTML(a); if (focus) { el.tabIndex = -1; el.focus({ preventScroll: true }); } } }
const options = () => (view === 'harvest' ? (offer ? offer.results : [null]) : A.results);
function askAgent(a) {
  a.state = 'busy'; redraw(a);
  work('agent', a.body).then(r => { if (r.kind === 'error') throw new Error(r.why); a.answer = r; a.state = 'done'; }).catch(e => { a.error = e.message; a.state = 'error'; }).then(() => { redraw(a); if (a.body.question) document.getElementById(a.id)?.scrollIntoView({ block: 'start' }); });
}
const choices = list => (list?.length ? `<div class="ideas">${list.map(o => `<button type="button" data-q="${esc(o.question)}">${esc(o.label)}</button>`).join('')}</div>` : '');
function aiHTML(a) {
  if (a.state === 'idle') return `<button class="btn" data-ask="${a.id}">${a.label}</button>`;
  if (a.state === 'busy') return '<p class="busyline">Working through the plan...</p>';
  if (a.state === 'error') return `<p><b>The agent could not finish.</b> ${esc(a.error)} The plan on this page is not affected.</p><button class="btn" data-ask="${a.id}">Try again</button>`;
  if (a.state === 'rejected') return `<p class="muted">You rejected this advice. Nothing was changed. <button class="link" data-show="${a.id}">Show it again</button></p>`;
  const r = a.answer, understood = a.body.question && r.found?.length ? ` I found: ${esc(r.found.join(', '))}.` : '';
  if (r.kind !== 'answer') return `<p class="headline">${{ clarify: 'I need one more detail', unsupported: 'I cannot answer that', order: 'I cannot do that' }[r.kind]}</p><p>${esc(r.why)}${understood}</p>${choices(r.options)}`;
  // The page trusts its own plan only. If the agent worked with another one, no plan is offered.
  const i = r.choice, plan = i !== null && a.at === situation() && a.body.page === view && JSON.stringify(options()[i]?.plan) === JSON.stringify(r.plan) ? options()[i] : null, chosen = view === 'harvest' ? offer?.pick : extra;
  const pick = plan && ['next_step', 'compare_trucks'].includes(r.intent) ? `<div class="pick"><p><b>${i ? `One more truck on Day ${i}` : 'The trucks you have'}</b>: ${t(plan.tonnes)}, ${rs(plan.margin)} left after costs. <span class="ok">Passed the separate check</span></p><div>${i === chosen ? '<span class="muted">This plan is on screen.</span>' : `<button class="btn" data-take="${a.id}">Select this plan</button>`}<button class="link" data-hide="${a.id}">Reject advice</button></div></div>` : '';
  return `${a.body.question ? `<p class="muted">Understood as: ${esc(KIND[r.intent])}.${understood}</p>` : ''}${answerHTML(r, pick, a.body.question ? 9 : (a.body.page === 'fields' && !a.body.field) || (view === 'harvest' && offer) ? 0 : 3, !!a.body.question)}`;
}
const KIND = { next_step: 'what to do next', compare_trucks: 'compare an extra truck on each day', explain_plan: 'explain the plan', validate: 'check the plan', why_field: 'why a field is where it is', why_hub: 'why a hub was chosen', what_if_rain: 'what if it rains', what_if_truck: 'what if a truck breaks down', what_if_hub: 'what if a hub closes', what_if_numbers: 'what if a number changes', sensitivity: 'what would change the advice', fields_at_risk: 'fields at risk', urgent_deadlines: 'urgent deadlines', margin: 'the money', goals: 'compare other goals', weather: 'chance of rain', moisture: 'moisture', fires: 'the fire study' };
const source = tool => AG.TOOLS.find(v => v.name === tool)?.label || tool, basis = v => `<li>${tag(v.basis)} ${esc(v.text)}</li>`;
// r: an answer of the agent. count: how many reasons show at once. Used here and in the Scenario Explorer.
function answerHTML(r, pick = '', count = 3, sources = false) {
  const say = (p, i, all) => `<li>${esc(p.text)}${sources && all[i + 1]?.tool !== p.tool ? `<small class="from">From: ${esc(source(p.tool))}</small>` : ''}</li>`, more = r.points.slice(count);
  return `<p class="headline">${esc(r.headline)}</p>${pick}<ul class="why">${r.points.slice(0, count).map(say).join('')}</ul>${r.actions.length ? `<h3>What to do</h3><ul class="why todo">${r.actions.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${more.length || r.risks.length ? `<details><summary>More reasons, and what is not certain</summary><ul class="why">${more.map(say).join('')}</ul><ul class="basis">${r.risks.map(basis).join('')}</ul></details>` : ''}${traceHTML(r)}`;
}
function traceHTML({ trace: k, alternatives: alt, approval, headline }) {
  return `<details class="trace"><summary>How the agent worked it out: ${k.cycles} steps</summary>
    <h3>1. What it saw</h3><p>${esc(k.observed)}</p>${k.doubts.length ? `<ul>${k.doubts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h3>2. Goals</h3><ul>${k.goals.map(g => `<li>${esc(g.goal)} <span class="muted">(${g.state})</span></li>`).join('')}</ul>
    <h3>3. Risks it found</h3>${k.risks.length ? `<ul class="basis">${k.risks.map(basis).join('')}</ul>` : '<p>None were looked at for this question.</p>'}
    <h3>4. Each analysis, why it was chosen, and what came back</h3><ol class="steps">${k.steps.map(v => `<li><b>${esc(v.label)}</b><br>${esc(v.why)}<br><span class="back">${esc(v.learned)}</span></li>`).join('')}</ol>
    <h3>5. Plans it compared</h3>${alt.length ? `<ul>${alt.map(v => `<li${v.chosen ? ' class="yes"' : ''}>${v.option ? `Extra truck on Day ${v.option}` : 'The trucks you have'}: ${t(v.straw_t)}, ${rs(v.money_left_rs)}. ${esc(v.why)}</li>`).join('')}</ul>` : '<p>This question needed no comparison of plans.</p>'}
    <h3>6. Result</h3><p>${esc(headline)}.</p><p><b>${approval.needed ? 'Your approval is needed.' : 'No approval is needed.'}</b> ${esc(approval.why)}</p><p class="muted">Why it stopped: ${esc(k.stop)} The agent follows fixed rules. It uses no language model and no internet.</p></details>`;
}
function take(a) {
  const i = a.answer.choice;
  if (a.at !== situation() || a.body.page !== view || !options()[i] || (view === 'harvest' && !E.offered(offer, offer.off, i))) return toast('The numbers have changed since this advice. Ask again.');
  if (panel.open) panel.close();
  if (view === 'harvest') { offer.pick = i; drawWeek(); drawInsight(); toast('Selected. Read it, then approve it or cancel.'); } else { extra = i; day = 0; render(); toast(i ? `Showing the plan with an extra truck on Day ${i}. Nothing is booked.` : 'Showing the plan with your trucks.'); }
}
function openAsk() {
  const ideas = { plan: ['What should the coordinator do next?', 'Why was Field J assigned to Day 4?', 'What happens if rain affects Day 3?', 'Compare an additional truck on each day'], harvest: ['Which farmer is most at risk now?', 'What if a truck breaks down?', 'Which fields have urgent deadlines?'], fields: ['Which fields should I measure again?', 'Why is Field A left behind?', 'Which fields are at risk?'], money: ['What is the current collection margin?', 'What would make the extra truck worthless?', 'What if prices fall 20%?'], fires: ['Can the fire map tell me where to send trucks?'] }[view];
  open('Ask about this plan', `<form class="askform"><label for="q">The agent reads the plan and tests changes with fixed rules. It understands questions about this plan only, and it cannot change anything.</label><textarea id="q" rows="2" maxlength="300"></textarea>${choices(ideas.map(q => ({ label: q, question: q })))}<button class="btn dark">Ask</button></form><div id="reply"></div>`, true);
  const q = $('#q'); q.focus(); q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); panel.querySelector('form').requestSubmit(); } };
  panel.querySelector('form').onsubmit = e => { e.preventDefault(); const question = q.value.trim(); if (!question) return q.focus(); $('#reply').innerHTML = adviser({ question, shown: view !== 'harvest' ? extra : offer ? offer.pick : week ? 0 : extra }); };
}
function drawInsight() {
  $('#ask').disabled = !c || c.benchmark || (view === 'harvest' && week?.now > 4);
  const best = A.advice.best[0] || 0, list = c.benchmark ? '' : watchList(plan(), extra);
  if (view === 'plan') { $('#insight').innerHTML = c.benchmark ? '' : `<section class="card"><h2>Assessment ${tag('ai')}</h2>${adviser({ shown: best })}${list ? `<div class="watch"><h3>Weak points of this plan ${tag('sum')}</h3><ul>${list}</ul></div>` : ''}</section>${rainCard(extra, A.results)}`; drawExplorer(); }
  if (view === 'harvest') {
    const show = !c.benchmark && !(week?.now > 4), i = offer ? offer.pick : week ? 0 : extra, results = week ? (offer ? offer.results : [E.tally(c, week, [...week.done, ...week.plan])]) : A.results;
    drawRecords(); $('#insight-week').innerHTML = !show ? '' : `${offer ? '' : `<section class="card"><h2>Assessment ${tag('ai')}</h2>${adviser({ shown: i })}</section>`}${rainCard(i, results)}`;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, a = find(d.ask || d.take || d.hide || d.show);
  if (d.weather !== undefined) openWeather(); else if (d.q !== undefined && $('#q')) { $('#q').value = d.q; panel.querySelector('form').requestSubmit(); }
  else if (!a) return; else if (d.ask) askAgent(a); else if (d.take) take(a); else { a.state = d.hide ? 'rejected' : 'done'; redraw(a); }
});
$('#ask').onclick = openAsk;
