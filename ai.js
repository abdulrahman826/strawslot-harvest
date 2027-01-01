/* Predictions and the AI adviser on the existing pages. The adviser runs on the local server (server.js), which calls the real engine.
   This file shows what it says, next to plans worked out here. It can select an option. It can never approve one. */
'use strict';
const P = createPredict(Engine, RAIN), WEATHER_KEY = 'strawslot.weather.v1', TAG = { ai: 'AI', guess: 'Prediction', sum: 'Calculated' };
const tag = k => `<span class="tag ${k}">${TAG[k]}</span>`, pct = n => (n > 0 && n < .005 ? 'under 1%' : n < 1 && n > .995 ? 'over 99%' : `${Math.round(100 * n)}%`);
let weather = P.DEFAULT, ai = { ready: false, known: false, model: '' }, rainKey = '', rainData = null;
try { weather = P.weather(JSON.parse(localStorage.getItem(WEATHER_KEY))) || P.DEFAULT; } catch { /* use the default */ }

// ---------- rain: worked out in the background, then the page is drawn again ----------
// Index = option. Option 0 uses the trucks there are. null while it is being worked out.
function rainNow() {
  const inWeek = view === 'harvest' && week; if (c.benchmark || (inWeek && week.now > 4)) return null;
  const results = !inWeek ? A.results : offer ? offer.results : [E.score(c, [...week.done, ...week.plan])], key = JSON.stringify([c, inWeek && week, weather]);
  if (key === rainKey) return rainData;
  rainKey = key; rainData = null;
  analyse(c, { week: inWeek || null, results, weather }).then(data => { if (key === rainKey) { rainData = data; if (!playing) render(); } }, e => console.error(e));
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
    <h3>Local forecast, if you have one</h3><p class="muted">Chance of rain in percent. Leave a box empty to use the prediction.</p><div class="perday">${E.DAYS.map((d, i) => `<div class="field"><label for="w-${d}">Day ${d}</label><span class="box"><input id="w-${d}" inputmode="decimal" autocomplete="off" value="${weather.own[i] ?? ''}"><i>%</i></span></div>`).join('')}</div>
    <p class="muted">A day counts as rainy from 2.5 mm. The plan assumes that no truck runs on a rainy day.</p>${actions('Use this weather')}</form>`);
  const form = panel.querySelector('form'); form.noValidate = true; form.querySelector('.cancel').onclick = () => panel.close();
  form.onsubmit = e => {
    e.preventDefault(); const own = E.DAYS.map(d => { const s = $(`#w-${d}`).value.trim(); return s === '' ? null : Number(s); });
    const next = P.weather({ date: $('#w-date').value.slice(5), wet: $('#w-wet').checked, own });
    if (!next) { form.querySelector('.formerror').textContent = own.some(v => v !== null && !(v >= 0 && v <= 100)) ? 'Use a chance from 0 to 100.' : 'Choose a date in October or November.'; return; }
    weather = next; try { localStorage.setItem(WEATHER_KEY, JSON.stringify(weather)); } catch { /* keep it for this visit */ }
    panel.close(); render();
  };
}
function fieldOutlook(l) {
  const o = rainNow()?.[view === 'harvest' ? 0 : extra], p = leg(plan(), l.id), n = E.tonnes(l); if (!o || l.off || n <= 0) return '';
  const days = E.DAYS.filter(d => d >= l.a && d <= l.b && E.HUBS.some(j => !E.blocks(c, l, j).length && E.intake(c, d, j) >= n)), dry = days.length > 1 ? days.reduce((a, d) => (o.rain[d - 1] < o.rain[a - 1] - .005 ? d : a)) : 0;
  const wet = E.HUBS.filter(j => l.buyers.includes(j) && !(l.crop === 'Maize' && j === 'X') && l.moisture > c.sites[j].maxMoisture).map(j => `It must dry by ${num(l.moisture - c.sites[j].maxMoisture, 1)} points before ${HUB[j]} takes it.`);
  const near = E.HUBS.filter(j => p?.[2] === j && c.sites[j].maxMoisture - l.moisture < 3).map(j => `${c.sites[j].maxMoisture === l.moisture ? 'Exactly at' : `Only ${num(c.sites[j].maxMoisture - l.moisture, 1)} points below`} the moisture limit of ${HUB[j]}. Measure it again.`);
  return `<div class="outlook"><h3>Outlook ${tag('guess')}</h3><ul><li>${p ? `About ${pct(o.collected[l.id])} likely to be collected, if only rain can stop it.` : 'No pickup is planned.'} A dry day before the deadline: ${pct(o.dryDay[l.id])}.</li>
    <li>${days.length ? `A hub can take it on ${days.length === 1 ? 'only one day' : `${days.length} days`}: ${days.map(d => `Day ${d}`).join(', ')}.${dry && o.rain[dry - 1] < o.rain[days[0] - 1] - .005 ? ` Day ${dry} is the least likely to be wet.` : ''}` : 'No hub can take it on any day as things are.'}</li>${[...wet, ...near].map(s => `<li>${s}</li>`).join('')}</ul></div>`;
}
function rainMoney() {
  const all = rainNow(); if (!all) return '';
  return `<section class="card wide"><h2>What an extra truck is worth if it may rain ${tag('guess')}</h2>${table([['Extra truck'], ['No rain', 1], ['Average, counting rain', 1], ['Chance of rain that day', 1]], E.DAYS.map(d => [`Day ${d}`, down(Math.max(0, A.advice.gains[d])), rs(all[d].gain), pct(all[d].rain[d - 1])]))}
    <p class="muted">The average follows all 16 wet and dry stories of the week. After a rainy day the planner plans again with the trucks you have. <button class="link" data-weather>Set the weather</button></p></section>`;
}

// ---------- the adviser ----------
const asked = new Map(); let aiCount = 0; // one entry for each situation that was shown, so nothing is asked twice
const facts = () => ({ scenario: c, week: view === 'harvest' ? week : null, weather });
const situation = () => JSON.stringify(facts());
function adviser({ field, question, shown = 0, auto = false, label = 'Ask the AI adviser', quiet = false } = {}) {
  if (c.benchmark || (view === 'harvest' && week?.now > 4)) return '';
  const body = { page: view, shown, field, question, ...facts() }, key = JSON.stringify(body);
  let a = asked.get(key); if (!a) { a = { id: `ai-${++aiCount}`, body, at: situation(), state: 'idle', steps: [], label, quiet }; asked.set(key, a); if (asked.size > 60) asked.delete(asked.keys().next().value); }
  if (auto && ai.ready && a.state === 'idle') setTimeout(() => { if (a.state === 'idle' && document.getElementById(a.id)) askAI(a); }, 1200);
  return `<div class="ai" id="${a.id}" aria-live="polite">${aiHTML(a)}</div>`;
}
const find = id => [...asked.values()].find(a => a.id === id);
function redraw(a) { const el = document.getElementById(a.id), focus = el?.contains(document.activeElement); if (el) { el.innerHTML = aiHTML(a); if (focus) { el.tabIndex = -1; el.focus({ preventScroll: true }); } } }
const options = () => (view === 'harvest' ? (offer ? offer.results : [null]) : A.results);
function aiHTML(a) {
  if (!ai.ready) return a.quiet ? '' : `<p class="muted">${!ai.known ? 'Looking for the AI adviser...' : 'The AI adviser is off. Everything else works without it. <button class="link" data-setup>How to turn it on</button>'}</p>`;
  if (a.state === 'idle') return `<button class="btn" data-ask="${a.id}">${a.label}</button>`;
  if (a.state === 'busy') return `<p class="busyline">${a.steps.length ? 'Studying the results...' : 'Reading the situation...'}</p>${stepList(a.steps)}`;
  if (a.state === 'error') return `<p><b>No AI advice this time.</b> ${esc(a.error)} The plan on this page is not affected.</p><button class="btn" data-ask="${a.id}">Try again</button>`;
  if (a.state === 'hidden') return `<p class="muted">You set this advice aside. <button class="link" data-show="${a.id}">Show it again</button></p>`;
  const r = a.answer, i = r.choice === 'none' ? -1 : +r.choice.slice(-1), plan = a.at === situation() && a.body.page === view && JSON.stringify(options()[i]?.plan) === JSON.stringify(a.plan) ? options()[i] : null, chosen = view === 'harvest' ? offer?.pick : extra;
  const more = [['Could go wrong', r.risks], ['Assumes', r.assumptions], ['Not certain', r.unsure]].filter(v => v[1].length);
  return `<p class="headline">${esc(r.headline)}</p>
    ${plan ? `<div class="pick"><p><b>${i ? `One more truck on Day ${i}` : 'The trucks you have'}</b>: ${t(plan.tonnes)}, ${rs(plan.margin)} left after costs. <span class="ok">Passed the separate check</span></p><div>${i === chosen ? '<span class="muted">This plan is selected.</span>' : `<button class="btn" data-take="${a.id}">Select this plan</button>`}<button class="link" data-hide="${a.id}">Set aside</button></div></div>` : ''}
    <ul class="why">${r.because.map(b => `<li>${esc(b.text)}</li>`).join('')}</ul>
    <details><summary>Risks, assumptions and how it was worked out</summary>${more.map(([h, v]) => `<h3>${h}</h3><ul>${v.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`).join('')}<h3>What the AI looked at</h3>${stepList(a.steps)}</details>
    <p class="muted">Written by AI (${esc(a.model)}). Its figures were checked against the planner's results. Its wording can still be wrong.</p>`;
}
const stepList = s => (s.length ? `<ol class="steps">${s.map(v => `<li>${esc(v.label)}${v.args?.field ? `: Field ${esc(v.args.field)}` : v.args?.type ? `: ${esc({ rain: 'rain', truck: 'a truck breaks down', hub: 'a hub closes' }[v.args.type])} on Day ${esc(v.args.day)}` : ''}</li>`).join('')}</ol>` : '');
// Questions about numbers that have changed are stopped, so they cost nothing more and do not block the next one.
const halt = a => { a.stop.abort(); a.state = 'idle'; redraw(a); }, same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
function dropOld() {
  for (const a of asked.values()) if (a.state === 'busy' && !(same(a.body.scenario, c) && same(a.body.weather, weather) && (a.body.page !== 'harvest' || same(a.body.week, week)))) halt(a);
}
const dropQuestion = () => { for (const a of asked.values()) if (a.state === 'busy' && a.body.question) halt(a); };
panel.addEventListener('close', dropQuestion);
async function askAI(a) {
  dropOld(); const stop = new AbortController(); Object.assign(a, { state: 'busy', steps: [], error: '', stop }); redraw(a);
  try {
    const send = () => fetch('api/ai', { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(a.body) });
    let r = await send(); if (r.status === 429) { await new Promise(d => setTimeout(d, 400)); r = await send(); } // a question that was just stopped may still be closing
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || 'The server did not answer.');
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', done = null;
    for (;;) {
      const { value, done: end } = await reader.read(); if (end) break; rest += value;
      for (let n; (n = rest.indexOf('\n')) >= 0; rest = rest.slice(n + 1)) { const v = JSON.parse(rest.slice(0, n)); if (v.step) { a.steps.push(v.step); redraw(a); } else if (v.error) throw new Error(v.error); else done = v.done; }
    }
    if (!done) throw new Error('The connection was cut.');
    // The page trusts its own plan only. If the server worked with another one, nothing is shown. aiHTML compares again when the page comes back.
    const i = done.answer.choice === 'none' ? -1 : +done.answer.choice.slice(-1);
    if (i >= 0 && a.at === situation() && a.body.page === view && options()[i] && JSON.stringify(options()[i].plan) !== JSON.stringify(done.plan)) throw new Error('The advice was for a different plan.');
    Object.assign(a, { state: 'done', answer: done.answer, plan: done.plan, model: done.model });
  } catch (e) { if (stop.signal.aborted) return; Object.assign(a, { state: 'error', error: e instanceof TypeError ? 'StrawSlot\'s server cannot be reached.' : e.message }); }
  redraw(a);
}
function take(a) {
  const i = +a.answer.choice.slice(-1);
  if (a.at !== situation() || a.body.page !== view || !options()[i] || (view === 'harvest' && !E.offered(offer, offer.off, i))) return toast('The numbers have changed since this advice. Ask again.');
  if (panel.open) panel.close();
  if (view === 'harvest') { offer.pick = i; drawWeek(); drawInsight(); toast('Selected. Read it, then approve it or cancel.'); } else { extra = i; day = 0; render(); toast(i ? `Showing the plan with an extra truck on Day ${i}.` : 'Showing the plan with your trucks.'); }
}
function openAsk() {
  const ideas = { plan: ['What happens if it rains on Day 4?', 'Why is Field A left behind?', 'Is the extra truck still worth it if prices fall 20%?'], harvest: ['Which farmer is most at risk now?', 'What if a truck breaks down tomorrow?'], fields: ['Which fields should I measure again?', 'Which field loses the most if it is dropped?'], money: ['Where does the extra money come from?', 'What would make the extra truck worthless?'], fires: ['Can the fire map tell me where to send trucks?'] }[view];
  open('Ask about this plan', `<form class="askform"><label for="q">The AI adviser can read the plan and test changes. It cannot change anything.</label><textarea id="q" rows="3" maxlength="300"></textarea><div class="ideas">${ideas.map(q => `<button type="button" data-idea>${q}</button>`).join('')}</div><button class="btn dark">Ask</button></form><div id="reply"></div>`, true);
  const q = $('#q'); q.focus(); panel.querySelectorAll('[data-idea]').forEach(b => { b.onclick = () => { q.value = b.textContent; q.focus(); }; });
  panel.querySelector('form').onsubmit = e => {
    e.preventDefault(); const question = q.value.trim(); if (!question) return q.focus(); dropQuestion();
    $('#reply').innerHTML = adviser({ question, shown: view === 'harvest' ? 0 : extra }); const a = find($('#reply .ai').id); if (['idle', 'error'].includes(a.state)) askAI(a);
  };
}
function openSetup() {
  open('Turn on the AI adviser', `<ol class="setup"><li>Copy <code>.env.example</code> to <code>.env</code> in the StrawSlot folder.</li><li>Fill in the address, the model and the key of an AI service. A model on this computer needs no key.</li><li>Run <code>node server.js</code> in the folder and open the address it prints.</li></ol><p class="muted">When it is on, the numbers of your plan are sent to that service. The key stays in the server and never reaches this page.</p>`);
}
function drawInsight() {
  dropOld(); $('#ask').hidden = !ai.ready || !c || c.benchmark || (view === 'harvest' && week?.now > 4);
  const best = A.advice.best[0] || 0, list = c.benchmark ? '' : watchList(plan(), extra);
  if (view === 'plan') $('#insight').innerHTML = c.benchmark ? '' : `<section class="card"><h2>Assessment ${ai.ready ? tag('ai') : ''}</h2>${adviser({ shown: best, auto: true })}${list ? `<div class="watch"><h3>Weak points of this plan ${tag('sum')}</h3><ul>${list}</ul></div>` : ''}</section>${rainCard(extra, A.results)}`;
  if (view === 'harvest') {
    const show = !c.benchmark && !(week?.now > 4), i = offer ? offer.pick : week ? 0 : extra, results = week ? (offer ? offer.results : [E.score(c, [...week.done, ...week.plan])]) : A.results;
    $('#insight-week').innerHTML = !show ? '' : `${offer || !ai.ready ? '' : `<section class="card"><h2>Assessment ${tag('ai')}</h2>${adviser({ shown: i, label: 'Assess this harvest' })}</section>`}${rainCard(i, results)}`;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, a = find(d.ask || d.take || d.hide || d.show);
  if (d.weather !== undefined) openWeather(); else if (d.setup !== undefined) openSetup();
  else if (!a) return; else if (d.ask) askAI(a); else if (d.take) take(a); else { a.state = d.hide ? 'hidden' : 'done'; redraw(a); }
});
$('#ask').onclick = openAsk;
(async () => {
  try { if (location.protocol.startsWith('http')) { const r = await fetch('api/ai'); if (r.ok && /json/.test(r.headers.get('content-type'))) ai = await r.json(); } } catch { /* no server: the planner works alone */ }
  ai.known = true; if (c && A) render();
})();
