'use strict';
const E = Engine, $ = s => document.querySelector(s), KEY = 'strawslot.v1';
const HUB = { X: 'Briquettes', Y: 'Compost' }, CROP = { Rice: 'rice', Maize: 'maize' };
let c = null, A = null, extra = 0, day = 0, view = 'plan', playing = false, saved = null, prior = null;

// ---------- words and numbers ----------
const esc = s => String(s).replace(/[&<>"']/g, m => `&#${m.charCodeAt(0)};`);
const num = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d + 0).toLocaleString('en-IN', { maximumFractionDigits: d });
const rs = n => (Math.round(n) < 0 ? '−₹' : '₹') + num(Math.abs(n));
const down = n => '₹' + Math.floor(n + 1e-6).toLocaleString('en-IN'); // "up to" is never rounded up
const t = n => `${num(n)} t`;
const dayList = d => d.map(n => `Day ${n}`).join(', ').replace(/, ([^,]*)$/, ' or $1');
const lot = id => c.lots.find(l => l.id === id), plan = () => A.results[extra], leg = (r, id) => r.plan.find(p => p[1] === id);
const gainText = g => (g < .5 ? 'No gain' : c.benchmark ? `+${t(g)}` : `+${down(g)}`);
const dot = j => `<i class="dot ${j}"></i>`;
const bale = l => `<img class="bale" src="assets/${CROP[l.crop]}-small.webp" width="160" height="120" alt="">`;
const icon = d => `<svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;

// ---------- working out a plan (in the background, or on the page if that is blocked) ----------
let worker = null, job = 0; const waiting = new Map();
// The same jobs run in the worker and on the page.
function createJobs(E, P, AG, SC) { return { goals: (c, x, worth) => E.goals(c, x, worth), analyse: c => E.analyse(c), rain: (c, x) => P.compare(c, x.week, x.results, x.weather), agent: ctx => AG.run(ctx), scenario: id => SC.run(id) }; }
try {
  const code = `${agentTools};${agentIntents};${agentPolicy};${agentExplain};const E=(${createEngine})(),P=(${createPredict})(E,${JSON.stringify(RAIN)}),R=(${createReady})(E,P,${JSON.stringify(DRY)}),AG=(${createAgent})(E,P,R),SC=(${createScenarios})(E,P,AG),J=(${createJobs})(E,P,AG,SC);onmessage=({data:[n,kind,args]})=>{try{postMessage([n,J[kind](...args)])}catch(e){postMessage([n,null,String(e.message)])}}`;
  worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  worker.onmessage = ({ data: [n, result, error] }) => { const w = waiting.get(n); waiting.delete(n); if (w) result ? w.done(result) : w.fail(new Error(error)); };
  worker.onerror = () => { worker = null; for (const [n, w] of waiting) { waiting.delete(n); local(w.kind, w.args).then(w.done, w.fail); } };
} catch { worker = null; }
const local = (kind, args) => new Promise((done, fail) => setTimeout(() => { try { done(createJobs(E, P, AG, SC)[kind](...args)); } catch (e) { fail(e); } }, 30));
const work = (kind, ...args) => (worker ? new Promise((done, fail) => { const n = ++job; waiting.set(n, { kind, args, done, fail }); worker.postMessage([n, kind, args]); }) : local(kind, args));

// The only way a scenario gets on screen. The old plan stays until the new one is ready and checked.
let turn = 0;
async function apply(raw, message, keptWeek = null) {
  const v = E.validate(raw);
  if (!v.ok) { toast(`That scenario was not opened. ${place(v.errors[0].path)}${v.errors[0].message}`); return; }
  // A label alone does not change the plan, so a running harvest goes on. Real changes end it, so ask first.
  const running = message && c ? (c.benchmark ? restoreWeek(restore()) : week) : null, same = message && c && !c.benchmark && plain(c) === plain(v.scenario);
  if (same) keptWeek = week; else if (running && !v.scenario.benchmark && !confirm('This ends the harvest that is running. Its finished trips and reports are removed. Continue?')) return;
  const mine = ++turn, dim = () => document.body.classList.add('busy');
  if (!worker) dim(); // without a worker the page pauses, so say so first
  const slow = setTimeout(dim, 150);
  try {
    const result = await work('analyse', v.scenario);
    if (mine !== turn) return;
    stopPlay();
    const previous = c?.benchmark ? restore() : c, hadWeek = c?.benchmark ? restoreWeek(previous) : week; // undo always leads back to the person's own plan
    prior = same ? prior : message && c && !c.benchmark ? A.results[0].plan : null; // the agent checks if the plan from before an edit still works
    week = null; offer = null; c = v.scenario; A = result; extra = same ? extra : A.advice.best[0] || 0; day = 0;
    if (!c.benchmark) { store(c); week = keptWeek && E.validWeek(c, keptWeek) ? keptWeek : null; storeWeek(); makeOffer(); }
    hideToast(); render(); if (message) toast(message + (hadWeek && !same ? ' The harvest starts again.' : ''), () => apply(previous, null, hadWeek));
  } catch (e) {
    console.error(e);
    if (mine === turn) toast('The plan could not be worked out, so nothing was changed.');
  } finally { clearTimeout(slow); if (mine === turn) document.body.classList.remove('busy'); }
}
const place = path => {
  const [a, i] = path.split('.');
  return a === 'lots' && i ? `Field ${E.IDS[i]}: ` : a === 'sites' ? `${HUB[i]}: ` : i ? `Day ${+i + 1}: ` : { rate: 'Cost per km: ', fee: 'Fixed cost per trip: ', collection: 'Collection: ', radius: 'Longest trip: ' }[a] || '';
};
function store(s) { saved = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: keep it for this visit */ } }
function restore() {
  if (saved) return saved;
  try { const v = E.validate(JSON.parse(localStorage.getItem(KEY))); if (v.ok && !v.scenario.benchmark) return v.scenario; } catch { /* unreadable: use the example */ }
  return E.seed();
}
let toastTimer = 0;
const hideToast = () => { $('#toast').className = ''; }; // an old Undo must never act on a newer state
function toast(text, undo) {
  $('#toast').innerHTML = `<span>${esc(text)}</span>${undo ? '<button id="undo">Undo</button>' : ''}`; $('#toast').className = 'on';
  if (undo) $('#undo').onclick = () => { $('#toast').className = ''; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').className = ''; }, 7000);
}

// ---------- plan ----------
function adviceHTML() {
  const { best, gain, gains } = A.advice, even = best.every(d => A.results[d].tonnes === A.results[best[0]].tonnes), more = best.length ? A.results[best[0]].tonnes - A.results[0].tonnes : 0;
  const moved = !even ? 'These days earn the same.' : more > 0 ? `It moves ${t(more)} more straw.` : more < 0 ? `It moves ${t(-more)} less straw but earns more.` : 'It moves the same amount of straw but earns more.';
  const text = !best.length ? `One more trip would not ${c.benchmark ? 'move more straw' : 'earn more'} on any day.`
    : c.benchmark ? moved : `${moved} The extra trip is worth up to <strong>${down(gain)}</strong>, on top of its normal cost.`;
  const rows = A.results.map((r, i) => `<label class="${best.includes(i) ? 'best' : ''}"><input type="radio" name="extra" id="extra-${i}" value="${i}" ${i === extra ? 'checked' : ''}>
    <span>${i ? `Extra truck, Day ${i}` : 'Your trucks now'}</span><span>${t(r.tonnes)}</span><b>${i ? gainText(gains[i]) : c.benchmark ? '' : rs(r.margin)}</b></label>`).join('');
  const moves = E.changes(c, A.results[0], plan()).map(({ id, from, to }) => {
    const where = p => `${HUB[p[2]]} on Day ${p[0]}`;
    return `<li><b>Field ${id}</b> ${!from ? `now goes to ${where(to)}` : !to ? 'is no longer collected' : `moves from ${where(from)} to ${where(to)}`}</li>`;
  }).join('');
  return `<div class="lead"><h1>${best.length ? `Book one extra truck on ${dayList(best)}` : 'No extra truck needed'}</h1>${best.length ? '<img src="assets/truck.webp" width="480" height="384" alt="">' : ''}</div><p>${text}</p>
    <fieldset class="options"><legend>Compare plans</legend>${rows}</fieldset>
    ${extra ? `<div class="moves"><h2>What changes with Day ${extra}</h2>${moves ? `<ul>${moves}</ul>` : '<p>Nothing. The extra truck would not help.</p>'}</div>` : ''}`;
}
function statsHTML() {
  const r = plan(), spare = E.sum(c.lots.map(E.tonnes)), trucks = E.sum(c.slots) + (extra ? 1 : 0);
  const stats = [['Straw collected', `${t(r.tonnes)}`, `of ${t(spare)} to spare`], ['Trips used', num(r.plan.length), `of ${trucks}`], ['Driving', `${num(2 * r.km)} km`, 'there and back'],
    c.benchmark ? null : ['Left after costs', rs(r.margin), 'collection, transport, processing']].filter(Boolean);
  return `<dl class="stats">${stats.map(([a, b, x]) => `<div><dt>${a}</dt><dd>${b}</dd><dd class="muted">${x}</dd></div>`).join('')}</dl>`;
}
function boardHTML() {
  const r = plan();
  const column = d => {
    const legs = r.plan.filter(p => p[0] === d), n = c.slots[d - 1] + (extra === d ? 1 : 0);
    const empty = Array.from({ length: n - legs.length }, () => '<li class="free">Truck not used</li>').join('');
    return `<section class="day ${day === d ? 'now' : ''}"><h3>Day ${d} <span>${n} ${n === 1 ? 'truck' : 'trucks'}</span>${extra === d ? '<em>1 extra</em>' : ''}</h3><ul>${legs.map(([, id, j]) => {
      const l = lot(id);
      return `<li><button class="trip ${j}" id="trip-${id}" data-lot="${id}">${bale(l)}<b>Field ${id}</b><span>${t(E.tonnes(l))} ${l.crop.toLowerCase()}</span><span class="to">${HUB[j]}, ${num(E.km(l, j), 1)} km</span></button></li>`;
    }).join('')}${empty}${n ? '' : '<li class="free">No trucks</li>'}</ul></section>`;
  };
  const held = c.lots.filter(l => !leg(r, l.id));
  return `<h2 class="over">Who is collected, day by day</h2>
    <div class="days">${E.DAYS.map(column).join('')}</div>
    ${held.length ? `<div class="held"><h3>Left in the field</h3><p>${held.map(l => `<button id="held-${l.id}" data-lot="${l.id}">Field ${l.id} <span>${l.off ? 'left out' : t(E.tonnes(l))}</span></button>`).join('')}</p><small>Choose a field to see why.</small></div>` : ''}`;
}
function drawPlan() {
  const r = plan(), focus = document.activeElement?.id;
  $('#advice').innerHTML = (c.benchmark ? '' : `<p class="lead">For cooperatives with straw to clear, few trucks and four days. ${ABOUT}</p>`) + adviceHTML(); $('#stats').innerHTML = statsHTML(); $('#board').innerHTML = boardHTML();
  $('#days').innerHTML = '<legend class="hide">Days shown on the map</legend>' + [0, ...E.DAYS].map(d => `<label><input type="radio" name="day" id="day-${d}" value="${d}" ${d === day ? 'checked' : ''}><span>${d ? `Day ${d}` : 'All'}</span></label>`).join('');
  $('#pins').innerHTML = hubPins() + c.lots.map(l => {
    const p = leg(r, l.id), [x, y] = SCENE.lots[l.id], on = p && (!day || p[0] === day);
    return `<button class="pin ${on ? p[2] : ''}" id="pin-${l.id}" data-lot="${l.id}" style="left:${x * 100}%;top:${y * 100}%" aria-label="Field ${l.id}, ${t(E.tonnes(l))}, ${p ? `Day ${p[0]} to ${HUB[p[2]]}` : 'left in the field'}">${l.id}</button>`;
  }).join('');
  if (!playing) mapStill();
  playLabel(); keepFocus(focus);
}
const hubPins = () => Object.entries(SCENE.hubs).map(([j, [x, y]]) => `<span class="hub ${j}" style="left:${x * 100}%;top:${y * 100}%">${HUB[j]}</span>`).join('');
function mapStill() { const p = plan().plan; FarmMap.show(day ? p.filter(l => l[0] < day).map(l => l[1]) : [], p.filter(l => !day || l[0] === day)); }
function playLabel() {
  $('#play').innerHTML = (playing ? icon('M5 4h10v12H5z') + 'Stop' : icon('M6 3.5v13l11-6.5z') + (day ? `Play Day ${day}` : 'Play the harvest'));
  $('#play').disabled = !playing && !plan().plan.some(l => !day || l[0] === day);
}
function stopPlay() { if (playing) FarmMap.stop(); }
$('#play').onclick = () => {
  if (playing) return stopPlay();
  const chosen = day; playing = true;
  FarmMap.play(plan().plan, day ? [day] : E.DAYS, d => { day = d; drawPlan(); }, () => { playing = false; day = chosen; drawPlan(); });
  playLabel();
};

// ---------- fields ----------
function reason(l, from = c, r = plan(), more = extra) {
  const why = E.whyHeld(from, r, more, l), [x, y] = E.HUBS.map(j => E.blocks(from, l, j)[0]);
  return why.code !== 'blocked' || x === y ? why.text : `${HUB.X}: ${x[0].toLowerCase() + x.slice(1)}. ${HUB.Y}: ${y[0].toLowerCase() + y.slice(1)}.`;
}
function fieldsHTML() {
  const live = c.lots.filter(l => !l.off), rain = rainNow()?.[extra];
  return `<div class="head fields"><h1>Fields</h1><p class="big">${t(E.sum(live.map(E.tonnes)))} <small>of straw free to sell</small></p><p>${t(E.sum(live.map(l => l.gross)))} in all, before soil cover and fodder.</p></div>
  ${c.benchmark ? '' : `<section class="card attention"><h2>Needs attention ${tag('ai')}</h2>${adviser({ shown: extra })}</section>`}<div class="scroll"><table class="lots"><thead><tr><th>Field</th><th class="n">To spare</th><th class="n">Moisture</th><th>Numbers are</th><th>Collection days</th><th>${extra ? `Plan with an extra truck on Day ${extra}` : 'Plan with your trucks'}</th></tr></thead><tbody>${c.lots.map(l => {
    const p = leg(plan(), l.id);
    return `<tr data-lot="${l.id}"><td><button class="name" id="row-${l.id}" data-lot="${l.id}">${bale(l)}<span>Field ${l.id}<small>${l.crop}</small></span></button></td>
      <td class="n">${t(E.tonnes(l))}</td><td class="n">${num(l.moisture, 1)}%</td><td>${tag(l.source)}</td>
      <td><span class="window" role="img" aria-label="${E.dayText(l)}">${E.DAYS.map(d => `<i class="${d >= l.a && d <= l.b ? 'in' : ''} ${p && p[0] === d ? p[2] : ''}">${d}</i>`).join('')}</span></td>
      <td>${p ? `${dot(p[2])}Day ${p[0]} to ${HUB[p[2]]}<small class="sub">${p[0] === l.b ? 'Last possible day' : `${l.b - p[0]} ${l.b - p[0] === 1 ? 'day' : 'days'} to spare`}${rain ? `. About ${pct(rain.collected[l.id])} likely, counting rain` : ''}</small>` : `<span class="muted">${esc(reason(l))}</span>`}</td></tr>`;
  }).join('')}</tbody></table></div>${c.benchmark ? '' : readyHTML()}`;
}

// ---------- money ----------
function table(heads, rows) {
  return `<div class="scroll"><table><thead><tr>${heads.map(([h, n]) => `<th class="${n ? 'n' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${heads[i][1] ? 'n' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function moneyHTML() {
  const r = plan(), name = extra ? `Plan with an extra truck on Day ${extra}` : 'Plan with your trucks';
  const costs = [['Sales', r.revenue, 'in'], ['Collection', -r.collection], ['Transport', -r.transport], ['Processing', -r.processing], ['Left after costs', r.margin, 'end']];
  let level = 0; const top = Math.max(1, r.revenue);
  const bars = costs.map(([label, v, kind]) => {
    const from = kind ? 0 : level + v, size = Math.abs(v); level = kind === 'in' ? v : kind ? level : level + v;
    return `<div class="${kind || ''}"><span>${label}</span><div class="track"><i style="left:${100 * Math.max(0, from) / top}%;width:${100 * Math.min(size, top) / top}%"></i></div><b>${rs(v)}</b></div>`;
  }).join('');
  const hub = j => {
    const p = E.score(c, r.plan.filter(l => l[2] === j)), room = E.sum(E.DAYS.map(d => E.intake(c, d, j))), cost = p.collection + p.transport + p.processing;
    return `<article class="hubcard"><img src="assets/${j === 'X' ? 'briquettes' : 'compost'}.webp" width="960" height="640" alt="${j === 'X' ? 'A heap of straw briquettes' : 'A heap of compost'}" loading="lazy">
      <div><h3>${dot(j)}${HUB[j]}</h3><p>${t(p.tonnes)} of straw in, ${num(p.output, 1)} t of product out. ${room ? `Uses ${num(100 * p.tonnes / room)}% of its space over four days.` : 'It has no space in this plan.'}</p>
      ${p.output ? `<p>Covers its costs at <strong>${rs(cost / p.output)}</strong> a tonne. Price used: ${rs(c.sites[j].price)}.</p>` : ''}</div></article>`;
  };
  const a = A.advice, held = A.whatIfs.filter(w => w.holds).length;
  const tests = table([['If this happens'], ['Best day to add a truck'], ['Worth up to', 1], ['Advice']], A.whatIfs.map(w => [w.label, w.best.length ? dayList(w.best) : 'None', w.gain ? down(w.gain) : '₹0',
    w.holds ? '<span class="yes">Still holds</span>' : '<span class="no">Changes</span>']));
  const base = A.results[0], worth = q => (c.benchmark ? q.tonnes : q.margin), show = v => (c.benchmark ? t(v) : rs(v));
  const rules = table([['How trucks are assigned'], ['Straw', 1], ...(c.benchmark ? [] : [['Left after costs', 1]]), ['Difference', 1]],
    [['<b>StrawSlot</b>', t(base.tonnes), ...(c.benchmark ? [] : [rs(base.margin)]), ''], ...A.rules.map(q => [q.label, t(q.tonnes), ...(c.benchmark ? [] : [rs(q.margin)]), Math.round(worth(base) - worth(q)) ? `−${show(worth(base) - worth(q))}` : 'Same'])]);
  const live = c.lots.filter(l => !l.off), gross = E.sum(live.map(l => l.gross)), spare = E.sum(live.map(E.tonnes));
  const parts = [['Kept for the soil', E.sum(live.map(E.soilKept)), 'soil'], ['Kept as fodder', E.sum(live.map(l => l.fodder)), 'fodder'], ['Collected', r.tonnes, 'got'], ['Left in the field', spare - r.tonnes, 'rest']];
  return `<div class="head money"><h1>Money</h1>${c.benchmark ? '' : `<p class="big">${rs(r.margin)} <small>left after costs</small></p>`}<p>${name}</p></div><div class="cards">
    ${c.benchmark ? '' : `<section class="card"><h2>What is left after costs</h2><div class="flow">${bars}</div><p class="muted">Does not include fixed costs, tax, or the price of booking the extra truck.</p></section>
    <section class="card hubs"><h2>The two hubs</h2>${hub('X')}${hub('Y')}</section>
    <section class="card wide"><h2>${a.best.length ? `The advice to book ${dayList(a.best)} holds in ${held} of ${A.whatIfs.length} tests` : `The advice to book no extra truck holds in ${held} of ${A.whatIfs.length} tests`}</h2>${tests}<p class="muted">Each test changes one thing and works out every plan again.</p></section>${rainMoney()}<section class="card wide"><h2>What is behind these numbers ${tag('ai')}</h2>${adviser({ shown: extra })}</section>`}
    <section class="card"><h2>Compared with simple rules</h2>${rules}<p class="muted">Same trucks and hubs, without an extra truck.</p></section>
    <section class="card"><h2>Where ${t(gross)} of straw goes</h2><div class="stack" aria-hidden="true">${parts.filter(p => p[1]).map(([, v, k]) => `<i class="${k}" style="flex:${v}"></i>`).join('')}</div>
      <ul class="parts">${parts.map(([l, v, k]) => `<li><i class="${k}"></i>${l}<b>${t(v)}</b></li>`).join('')}</ul>
      <p class="muted">At least a fifth of each field's straw stays on the soil. Trucks drive ${num(2 * r.km)} km, about ${num(r.co2)} kg of CO₂ from fuel.</p></section></div>
    <details class="limits"><summary>What this plan does not know</summary><p>${honest()} The emission figure is always an assumption. One truck carries one field's straw, 10 t at most. The plan leaves out storage, loading time, traffic, mixed loads and delivery of finished products. Compost earns money only after it matures, which is after these four days. No carbon credits or avoided burning are counted.</p></details>`;
}

// ---------- panels and forms ----------
const panel = $('#panel');
function open(title, body, side) {
  stopPlay();
  panel.className = side ? 'side' : ''; panel.innerHTML = `<header><h2 id="panel-title">${title}</h2><button class="close" aria-label="Close" type="button">${icon('M5 3.6 10 8.6l5-5L16.4 5l-5 5 5 5-1.4 1.4-5-5-5 5L3.6 15l5-5-5-5z')}</button></header>${body}`;
  panel.querySelector('.close').onclick = () => panel.close();
  if (!panel.open) panel.showModal(); panel.scrollTop = 0;
}
function field(path, label, unit = '', choices) {
  const v = path.split('.').reduce((o, k) => o[k], c), id = 'f-' + path.replaceAll('.', '-');
  const input = choices ? `<select id="${id}" name="${path}">${choices.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`
    : `<span class="box"><input id="${id}" name="${path}" inputmode="decimal" autocomplete="off" value="${v}" aria-describedby="${id}-e">${unit ? `<i>${unit}</i>` : ''}</span>`;
  return `<div class="field"><label for="${id}">${label}</label>${input}<p class="error" id="${id}-e"></p></div>`;
}
function readForm(form, base) {
  const draft = structuredClone(base);
  for (const el of form.querySelectorAll('[name]')) {
    const raw = el.value.trim(), v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : raw === '' ? NaN : Number(raw);
    const keys = el.name.split('.'), last = keys.pop(); keys.reduce((o, k) => o[k], draft)[last] = v;
  }
  return E.validate(draft);
}
function showErrors(form, errors) {
  form.querySelectorAll('.error').forEach(e => { e.textContent = ''; }); form.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
  let first = null;
  for (const { path, message } of errors) {
    const el = form.elements[path], out = el && document.getElementById(el.id + '-e');
    if (out && !out.textContent) { out.textContent = message; el.setAttribute('aria-invalid', 'true'); first ||= el; }
  }
  if (errors.length && !first) form.querySelector('.formerror').textContent = errors[0].message;
  return first;
}
function wire(message) {
  const form = panel.querySelector('form'), base = c; form.noValidate = true;
  form.oninput = () => { const v = readForm(form, base); if (form.dataset.tried) showErrors(form, v.errors); form.dispatchEvent(new CustomEvent('draft', { detail: v })); };
  form.onsubmit = async e => {
    e.preventDefault(); form.dataset.tried = '1';
    const v = readForm(form, base), bad = showErrors(form, v.errors);
    if (!v.ok) { bad?.focus(); return; }
    panel.close(); await apply(v.scenario, message);
  };
  form.querySelector('.cancel').onclick = () => panel.close();
  return form;
}
const actions = label => '<p class="error formerror" role="alert"></p><div class="actions"><button type="button" class="btn cancel">Cancel</button><button class="btn dark">' + label + '</button></div>';
const origin = now => ['Where do these numbers come from?', '', [...(now === 'demo' ? [['demo', 'Demonstration value']] : []), ['entered', 'Entered by me'], ['confirmed', 'Confirmed by weighing and measuring'], ['unverified', 'Not checked by anyone yet']]];
// What the whole page may say about its numbers.
function honest() {
  const all = [c.source, ...c.lots.filter(l => !l.off).map(l => l.source)], demo = all.filter(s => s === 'demo').length;
  return demo === all.length ? 'Demonstration harvest with synthetic inputs.' : demo ? 'Some of these inputs are demonstration values.' : all.every(s => s === 'confirmed') ? 'The coordinator marked all numbers as confirmed.' : 'Not all of these numbers are confirmed.';
}
function openLot(id) {
  const l = lot(id), i = c.lots.indexOf(l), p = leg(plan(), id);
  const checks = E.HUBS.map(j => {
    const why = E.blocks(c, l, j), m = why.length ? 0 : E.score(c, [[l.a, id, j]]).margin;
    return `<li>${dot(j)}<div><b>${HUB[j]}, ${num(E.km(l, j), 1)} km</b><span>${why.length ? why.map(esc).join('. ') + '.' : c.benchmark ? 'Can take this load.' : m < -1e-6 ? `Would lose ${rs(-m)}.` : `Would earn ${rs(m)} after costs.`}</span></div></li>`;
  }).join('');
  const k = `lots.${i}.`;
  open(`Field ${id}`, `<img class="hero" src="assets/${CROP[l.crop]}.webp" width="960" height="640" alt="Bales of ${l.crop === 'Rice' ? 'rice straw' : 'maize stalks'}">
    <p class="status">${p ? `<b>Day ${p[0]} to ${HUB[p[2]]}.</b> ${t(E.tonnes(l))} of ${l.crop.toLowerCase()} straw.` : `<b>Left in the field.</b> ${esc(E.whyHeld(c, plan(), extra, l).text)}`}</p>
    <ul class="checks">${checks}</ul>
    ${c.benchmark ? '' : fieldOutlook(l) + `<div class="outlook"><h3>Why this plan ${tag('ai')}</h3>${adviser({ field: id, shown: extra })}</div>`}
    ${c.benchmark ? '<p class="muted">The benchmark cannot be edited.</p>' : `<form><h3>Change this field</h3><div class="grid">
      ${field(k + 'gross', 'All straw', 't')}${field(k + 'moisture', 'Moisture', '%')}${field(k + 'soil', 'Keep for soil', 't')}${field(k + 'fodder', 'Keep as fodder', 't')}
      ${field(k + 'a', 'Ready on day')}${field(k + 'b', 'Clear by day')}${field(k + 'x', 'To Briquettes', 'km')}${field(k + 'y', 'To Compost', 'km')}
      ${field(k + 'crop', 'Crop', '', [['Rice', 'Rice'], ['Maize', 'Maize']])}${field(k + 'buyers', 'Agreement with', '', [['XY', 'Both hubs'], ['X', 'Briquettes'], ['Y', 'Compost']])}</div>
      ${field(k + 'source', ...origin(l.source))}
      <label class="check"><input type="checkbox" name="${k}off" ${l.off ? 'checked' : ''}> Leave this field out of the plan</label>
      <p class="muted" id="spare">To spare: ${t(E.tonnes(l))}</p>${actions('Update plan')}</form>`}`, true);
  if (!c.benchmark) wire(`Field ${id} updated.`).addEventListener('draft', ({ detail: v }) => {
    const q = v.scenario.lots[i], n = E.tonnes(q); $('#spare').textContent = `To spare: ${Number.isFinite(n) && n >= 0 ? t(n) : 'check the numbers'}`;
  });
}
function openNumbers() {
  if (c.benchmark) return open('Edit numbers', '<p>The benchmark cannot be edited. Go back to your own plan first.</p>');
  open('Edit numbers', `<form><h3>Trucks and hub space</h3><div class="perday">${E.DAYS.map((d, i) => `<fieldset><legend>Day ${d}</legend>${field(`slots.${i}`, 'Trucks')}${field(`caps.${i}.0`, 'Briquettes', 't')}${field(`caps.${i}.1`, 'Compost', 't')}</fieldset>`).join('')}</div>
    <h3>Collection and transport</h3><div class="grid four">${field('collection', 'Collection per tonne', '₹')}${field('fee', 'Fixed cost per trip', '₹')}${field('rate', 'Cost per km', '₹')}${field('radius', 'Longest one-way trip', 'km')}</div>
    <h3>Hubs</h3><div class="two">${E.HUBS.map(j => `<fieldset><legend>${dot(j)}${HUB[j]}</legend><div class="grid">${field(`sites.${j}.price`, 'Price per tonne', '₹')}${field(`sites.${j}.processing`, 'Processing per tonne', '₹')}${field(`sites.${j}.yield`, 'Product per dry tonne', 't')}${field(`sites.${j}.maxMoisture`, 'Moisture limit', '%')}${field(`sites.${j}.demand`, 'Buys per day, at most', 't')}</div></fieldset>`).join('')}</div>${field('source', ...origin(c.source).map((v, i) => (i === 2 ? v.map(([k, n]) => [k, k === 'confirmed' ? 'Confirmed from bills and agreements' : n]) : v)))}${actions('Update plan')}</form>`);
  wire('Plan updated.');
}
// The short introduction for somebody who sees StrawSlot for the first time. Texts only.
const ABOUT = '<button type="button" class="link" data-about>How StrawSlot works</button>';
function openAbout() {
  open('How StrawSlot works', `<dl class="facts">${[
    ['The problem', 'After the rice harvest, straw must leave the field within days, before wheat is sown. Trucks are few, and each buyer accepts only so much, and only dry enough straw. Straw that nobody collects is often burned.'],
    ['Who uses it', 'The coordinator of a farmer cooperative or a straw collection business. Farmers and drivers only receive messages.'],
    ['What it decides', 'Which field is collected on which day and goes to which buyer, which day deserves one more truck, and what to do after rain, a breakdown or a closed hub.'],
    ['How the plan is found', 'An exact search (dynamic programming) works day by day, remembers the best result for each group of collected fields, and keeps the plan that leaves the most money. A separate check then replays the plan against every rule.'],
    ['What the agent does', 'It follows fixed rules and is not a language model. It chooses which analyses to run with read-only tools, compares the planner\'s own plans, and explains its advice. You approve or reject.'],
    ['Why fire history is here', 'It shows where and when straw was burned in the past, which can help a cooperative decide where to start. It does not feed the plan, and StrawSlot has not been shown to prevent fires.'],
    ['How it could earn money', 'Proposed, not tested: free for single cooperatives, with paid setup and support for straw collectors and processing plants.']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <h3>What the data is</h3><dl class="facts">${[
    ['Demonstration', 'Farms, loads, prices, trucks and all scenarios are synthetic. Money and tonnes are calculated from them.'],
    ['Historical NASA data', 'Fire detections (FIRMS) and daily weather (POWER). The rain chance helps a little for the next day only.'],
    ['Experimental', 'The chance of a damp day and the drying range. Neither changes a plan.'],
    ['Awaiting field data', 'A straw moisture model, and any result from a real farm.']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`);
}
document.addEventListener('click', e => { if (e.target.closest('[data-about]')) openAbout(); });
function download(name, type, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function openFiles() {
  open('Files', `<div class="menu">
    <button id="csv"><b>Download the schedule</b><span>A spreadsheet of the plan on screen (CSV)</span></button>
    <button id="json"><b>Save this scenario</b><span>All your numbers in one file (JSON)</span></button>
    <button id="load"><b>Open a scenario</b><span>Load a file saved earlier</span></button><input type="file" id="file" accept=".json,application/json" hidden>
    <button id="print"><b>Print this page</b><span>Paper or PDF</span></button>
    <button id="bench"><b>${c.benchmark ? 'Go back to your plan' : 'Open benchmark seed 8'}</b><span>${c.benchmark ? 'Leave the benchmark' : 'The fixed test case that counts tonnes only'}</span></button>
    <button id="reset"><b>Start again from the example</b><span>You can undo this right after</span></button></div>`);
  $('#csv').onclick = () => {
    const rows = plan().plan.map(([d, id, j]) => { const l = lot(id); return [d, id, l.crop, E.tonnes(l), HUB[j], E.km(l, j), l.moisture, l.a, l.b]; });
    download(`strawslot-schedule-${extra ? `extra-day-${extra}` : 'current-trucks'}.csv`, 'text/csv', [['day', 'field', 'crop', 'tonnes', 'hub', 'one_way_km', 'moisture_pct', 'ready_day', 'last_day'], ...rows].map(r => r.join(',')).join('\r\n')); panel.close();
  };
  $('#json').onclick = () => { download('strawslot-scenario.json', 'application/json', JSON.stringify({ app: 'StrawSlot', synthetic: [c, ...c.lots].some(v => !v.off && v.source === 'demo'), scenario: c }, null, 2)); panel.close(); };
  $('#load').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    const f = e.target.files[0]; panel.close(); if (!f) return;
    try {
      if (f.size > 1e6) throw new Error('too big');
      const data = JSON.parse(await f.text()); await apply(data?.scenario ?? data?.inputs ?? data, 'Scenario opened.'); prior = null; render(); // another farm has no earlier plan here
    } catch { toast('That file is not a StrawSlot scenario.'); }
  };
  $('#print').onclick = () => { panel.close(); print(); };
  $('#bench').onclick = () => { panel.close(); c.benchmark ? leaveBenchmark() : apply({ ...E.seed(), benchmark: true }); };
  $('#reset').onclick = async () => { panel.close(); await apply(E.seed(), 'Back to the example.'); prior = null; render(); };
}

// ---------- page ----------
function keepFocus(id) { if (id && !panel.open) document.getElementById(id)?.focus({ preventScroll: true }); }
const VIEWS = ['plan', 'harvest', 'fields', 'money', 'fires'];
function leaveBenchmark() { const s = restore(); apply(s, null, restoreWeek(s)); }
function render() {
  const focus = document.activeElement?.id;
  stopPlay();
  $('#edit').disabled = $('#files').disabled = false;
  for (const v of VIEWS) { $('#view-' + v).hidden = v !== view; const tab = $('#tab-' + v); v === view ? tab.setAttribute('aria-current', 'page') : tab.removeAttribute('aria-current'); }
  $('#mode').hidden = !c.benchmark;
  $('#mode').innerHTML = c.benchmark ? 'Benchmark mode. This counts tonnes only. Costs, moisture, crop and distance limits are off. <button id="leave">Go back to your plan</button>' : '';
  if (c.benchmark) $('#leave').onclick = leaveBenchmark;
  $('footer').innerHTML = `${view === 'fires' ? 'Historical fire records: NASA FIRMS, VIIRS S-NPP. They do not feed the collection plan.' : honest() + ' Check real weights, moisture, distances and prices before using a plan.'} ${ABOUT}`;
  if (view === 'plan' || view === 'harvest') $(view === 'plan' ? '#plan-stage' : '#week-stage').prepend($('#scene')); // one map, shared by both pages
  if (view === 'plan') drawPlan(); else if (view === 'harvest') drawWeek(); else if (view === 'fires') drawFires(); else $('#view-' + view).innerHTML = view === 'fields' ? fieldsHTML() : moneyHTML();
  drawInsight(); keepFocus(focus);
}
function route() {
  if (c && location.hash === '#main') return; // the skip link
  const v = location.hash.slice(1); view = VIEWS.includes(v) ? v : 'plan'; if (c) { stopPlay(); render(); scrollTo(0, 0); }
}
addEventListener('hashchange', route);
document.addEventListener('change', e => {
  const { name, value } = e.target; if (name !== 'extra' && name !== 'day') return;
  stopPlay(); if (name === 'extra') { extra = +value; day = 0; } else day = +value;
  render(); keepFocus(`${name}-${value}`);
});
document.addEventListener('click', e => { const el = e.target.closest('[data-lot]'); if (el) openLot(el.dataset.lot); });
$('#edit').onclick = openNumbers; $('#files').onclick = openFiles;
route(); addEventListener('DOMContentLoaded', leaveBenchmark); // after every script has run
