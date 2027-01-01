/* Scenario Explorer and Experiment Results on the Plan page. Scenarios are worked out on copies (ai/scenarios.js), so the saved plan is never touched.
   The evidence comes from assets/evidence.js, which tests/evidence.cjs writes from real test runs. */
'use strict';
const REAL_NOTE = 'The historical fire-analysis module uses real satellite observations. The farm logistics optimiser currently uses synthetic demonstration inputs. Fire-analysis results do not validate the logistics optimiser on real farms.';
let goalKey = '', goalData = null, goalPick = '', worth = 5000, caseFor = '', caseId = '', caseData = null, caseError = '', caseJob = 0;
const names = ids => (ids.length ? fields(ids) : 'None'), sign = (n, f) => (Math.abs(n) < .5 ? 'Same' : `${n > 0 ? '+' : '−'}${f(Math.abs(n))}`);

function drawExplorer() {
  if (c.benchmark) { $('#goals').innerHTML = $('#explore').innerHTML = $('#evidence').innerHTML = ''; return; }
  drawGoals(); if (caseId === 'own' && caseFor !== JSON.stringify([c, extra, weather])) pickCase('');
  if (!$('#explore').firstChild) {
    $('#explore').innerHTML = `<h2 class="over" id="explore-title">Scenario Explorer</h2><p class="muted">${SC.LIST.length} ready-made cases on a copy of the demonstration farm, or a combination of problems on your own numbers. The planner, the checker and the agent work out each one. Your plan is not changed.</p>
      ${[['One change', s => s.group !== 'Together', ''], ['Several problems at once', s => s.group === 'Together', '<button type="button" id="case-own" data-case="own" aria-pressed="false"><small>Your numbers</small><b>Build your own combination</b></button>']].map(([h, f, more]) => `<h3 class="sort">${h}</h3><div class="cases" role="group" aria-label="${h}">${SC.LIST.filter(f).map(s => `<button type="button" id="case-${s.id}" data-case="${s.id}" aria-pressed="false"><small>${s.group}</small><b>${s.name}</b></button>`).join('')}${more}</div>`).join('')}<div id="case" aria-live="polite"></div>`;
    $('#evidence').innerHTML = `<h2 class="over">Experiment results</h2><p class="muted">What was tested, and what it does not show. Choose a result for the details.</p><div class="proof">${EVIDENCE.items.map(v => `<button type="button" data-proof="${v.id}"><span class="tag ${v.real ? 'guess' : 'sum'}">${v.label}</span><strong>${v.big}</strong><span>${v.title}</span></button>`).join('')}</div>`;
    drawCase();
  }
}
// Other goals, solved on the same numbers. The normal plan stays the one for money until the coordinator takes another one.
const GOALS = { money: ['Most money', 'The normal plan of StrawSlot.'], farmers: ['Most farmers', 'As many farmers as possible, then money.'], deadline: ['Safest deadlines', 'As many farmers as possible, then pickups with a day to spare, then money.'], km: ['Fewest km', 'At least as much straw as the plan for money, with the least driving.'], balance: ['Balance', 'Money, plus an amount you set for each farmer served.'] };
function drawGoals() {
  const key = JSON.stringify([c, extra, worth]);
  if (key !== goalKey) { goalKey = key; goalData = null; work('goals', c, extra, worth).then(r => { if (key === goalKey) { goalData = r; paintGoals(); } }, e => { console.error(e); if (key === goalKey) $('#goals').innerHTML = '<p>The other goals could not be worked out. Your plan is not affected.</p>'; }); }
  paintGoals();
}
function paintGoals() {
  const focus = document.activeElement?.id, m = goalData?.[0], g = goalData?.find(v => v.id === goalPick), same = v => String(v.plan) === String(m.plan);
  const others = goalData?.filter(v => !same(v)) || [], rows = goalData?.map(v => [`<b>${GOALS[v.id][0]}</b><small class="sub">${GOALS[v.id][1]}</small>`, num(v.farmers), t(v.tonnes), rs(v.margin), v === m ? '' : same(v) ? 'Same plan' : sign(v.margin - m.margin, rs), `${num(2 * v.km)} km`, `${num(v.co2)} kg`, `${v.spare} of ${v.farmers}`, v.checked ? '<span class="ok">Passed</span>' : '<span class="no">Failed</span>',
    v === m || same(v) ? '' : `<button type="button" class="btn" id="goal-${v.id}" data-goal="${v.id}" aria-pressed="${v.id === goalPick}">Look</button>`]);
  const moves = g && !same(g) ? E.changes(c, m, g).map(({ id, from, to }) => `<li><b>Field ${id}</b> ${!to ? 'loses its pickup' : !from ? `gets a pickup on Day ${to[0]}, to ${HUB[to[2]]}` : `moves from Day ${from[0]}, ${HUB[from[2]]} to Day ${to[0]}, ${HUB[to[2]]}`}</li>`).join('') : '';
  $('#goals').innerHTML = `<h2 class="over">What matters most?</h2><p class="muted">The plan above earns the most money. These plans use the same trucks${extra ? `, with an extra truck on Day ${extra}` : ''} and the same rules, but another goal. None of them uses a trip that loses money. You decide.</p>
    <section class="card goals">${!goalData ? '<p class="busyline">Working out the other goals...</p>' : `${table([['Goal'], ['Farmers served', 1], ['Straw', 1], ['Left after costs', 1], ['Against most money', 1], ['Driving', 1], ['CO₂ of trucks', 1], ['With a spare day', 1], ['Separate check'], ['']], rows)}
      <p>${others.length ? `${others.length === 1 ? 'One goal leads' : `${others.length} goals lead`} to another plan.` : 'With these numbers, every goal leads to the same plan.'}</p>
      ${moves ? `<div class="moves" id="goal-moves"><h3>${GOALS[g.id][0]}, compared with most money</h3><ul>${moves}</ul><p>${g.farmers - m.farmers ? `${num(Math.abs(g.farmers - m.farmers))} ${g.farmers > m.farmers ? 'more' : 'fewer'} farmers served. ` : ''}${Math.abs(g.margin - m.margin) < .5 ? 'It leaves the same money.' : `It leaves ${rs(m.margin - g.margin)} less.`}</p><button type="button" class="btn dark" id="goal-use" data-use="${g.id}">Use this plan for the harvest</button>${week ? '<p class="muted">This replaces the harvest that is running.</p>' : ''}</div>` : ''}
      <form class="worth"><label for="worth">For Balance: serving one more farmer is worth</label><span class="box"><input id="worth" inputmode="numeric" autocomplete="off" value="${worth}"><i>₹</i></span><button class="btn">Update</button><p class="error" role="alert"></p></form><p class="muted">This amount is a judgement, not a measurement. CO₂ counts truck fuel only, with an assumed factor.</p>`}</section>`;
  const form = $('#goals form'); if (form) form.onsubmit = e => { e.preventDefault(); const v = Number($('#worth').value.replace(/,/g, '')); if (!$('#worth').value.trim() || !(v >= 0 && v <= 1e6)) { form.querySelector('.error').textContent = 'Use an amount from 0 to 10,00,000.'; return; } worth = v; drawGoals(); };
  if (focus && /^(goal|worth)/.test(focus)) keepFocus(focus);
}
function buildCase() {
  const w = E.startWeek(extra, plan().plan);
  open('Build your own combination', `<form><p>Farmers were promised the plan on screen${extra ? `, with an extra truck on Day ${extra}` : ''}. What goes wrong? Tick everything that applies. This is only a test.</p>${problemForm(w)}${actions('Work it out')}</form>`);
  wireProblems(w, next => { $('#case').scrollIntoView({ block: 'start' }); pickCase('own', { reports: next.problems, scenario: c, extra, weather }); });
}
async function pickCase(id, spec) {
  const mine = ++caseJob; caseId = id; caseFor = spec ? JSON.stringify([c, extra, weather]) : ''; caseData = null; caseError = ''; drawCase(); if (!id) return;
  try { const r = await work('scenario', spec || id); if (mine === caseJob) caseData = r; } catch (e) { if (mine === caseJob) caseError = e.message; }
  if (mine === caseJob) drawCase();
}
function drawCase() {
  document.querySelectorAll('[data-case]').forEach(b => b.setAttribute('aria-pressed', b.dataset.case === caseId));
  $('#case').innerHTML = !caseId ? '' : caseError ? `<section class="card"><p><b>This case could not be worked out.</b> ${esc(caseError)} Your plan is not affected.</p></section>` : caseData ? caseHTML(caseData) : '<section class="card"><p class="busyline">Planning, checking and assessing...</p></section>';
}
function dayBoard(days, mark) {
  return `<div class="mini">${days.map(d => `<section><h4>Day ${d.day}</h4><p class="muted">${d.trips.length} of ${d.trucks} ${d.trucks === 1 ? 'truck' : 'trucks'} used${d.extra ? ', 1 extra' : ''}</p><ul>${d.trips.map(p => `<li class="${p.hub} ${mark[p.field]?.[0] || ''}"><b>Field ${p.field}</b> ${t(p.tonnes)} to ${HUB[p.hub]}${mark[p.field] ? `<small>${mark[p.field][1]}</small>` : ''}</li>`).join('') || '<li class="free">No trip</li>'}</ul>${d.hubs.map(h => `<p class="room">${dot(h.hub)}${HUB[h.hub]}: ${num(h.used)} of ${t(h.space)}</p>`).join('')}</section>`).join('')}</div>`;
}
function caseHTML(r) {
  const was = r.old.money, same = r.same.money, next = r.next.money, two = r.next.extra > 0, pass = ok => (ok ? '<span class="ok">Passed</span>' : '<span class="no">Failed</span>');
  const gone = Object.fromEntries([...r.hit.map(f => [f, ['bad', 'Can no longer go like this']]), ...r.also.map(f => [f, ['bad', 'No pickup in the new plan']])]), moved = Object.fromEntries(r.moves.filter(m => m.to).map(m => [m.field, ['new', m.from ? `Was Day ${m.from[0]} to ${HUB[m.from[2]]}` : 'New pickup']]));
  const km = n => `${num(n)} km`, row = (label, k, f, strong) => [strong ? `<b>${label}</b>` : label, f(was[k]), f(same[k]), ...(two ? [f(next[k])] : []), sign(next[k] - was[k], f)];
  const sums = table([['Result'], ['Original plan', 1], [r.hit.length || r.inputs.length ? 'New plan, same trucks' : 'Same trucks', 1], ...(two ? [[`With an extra truck, Day ${r.next.extra}`, 1]] : []), ['Change from original', 1]],
    [row('Straw collected', 'tonnes', t), row('Farmers served in time', 'trips', num), row('Farmers without a pickup', 'missed', num), row('Pickups on the last possible day', 'tight', num), row('Extra trucks', 'extra', num), row('Driving, there and back', 'km', km), row('CO₂ of trucks', 'co2', n => `${num(n)} kg`), row('Sales', 'revenue', rs), row('Collection cost', 'collection', rs), row('Transport cost', 'transport', rs), row('Processing cost', 'processing', rs), row('Left after costs', 'margin', rs, 1), ['Separate check', pass(r.old.checked), pass(r.same.checked), ...(two ? [pass(r.next.checked)] : []), '']]);
  const wet = r.inputs.filter(i => / moisture$/.test(i.what)), up = new Set(wet.map(i => num(parseFloat(i.to) - parseFloat(i.from), 1))), list = wet.length === c.lots.length && up.size === 1 ? [...r.inputs.filter(i => !wet.includes(i)), { what: 'Moisture of all 12 fields', all: [...up][0] }] : r.inputs;
  const changed = r.inputs.length ? `<ul class="inputs">${list.map(i => i.all ? `<li>${i.what}: <b>${i.all} points higher</b></li>` : `<li>${esc(i.what)}: from ${esc(i.from)} to <b>${esc(i.to)}</b></li>`).join('')}</ul>` : '<p>Nothing. These are the numbers of the example.</p>';
  return `<section class="card case"><header><div><h2>${r.name} <span class="tag sum">${r.group}</span></h2><p>${r.what}</p></div><button type="button" class="btn" data-case="">Close</button></header>
    ${r.works ? '' : '<p class="stop"><b>No workable plan is left.</b> Every trip breaks a rule or loses money under these conditions. The system does not invent one.</p>'}<div class="facts3"><div><h3>What changed</h3>${changed}</div><div><h3>Fields affected</h3><p>${names(r.hit)}</p>${r.hit.length ? `<p>Still collected: ${names(r.kept)}.<br>No longer collected: ${names(r.lost)}.</p>` : ''}${r.also.length ? `<p>Also without a pickup in the new plan: ${names(r.also)}.</p>` : ''}</div>
      <div><h3>Extra truck</h3><p>${two ? `Adds up to <b>${r.gain >= 0 ? down(r.gain) : rs(r.gain)}</b> on Day ${r.next.extra} if it stays dry, before the price of booking it.${r.need?.extra_trucks_needed > 1 && r.need.then_collected.length ? ` To save ${names(r.need.then_collected)} too, ${r.need.extra_trucks_needed} extra trucks are needed.` : ''}${r.need?.no_truck_can_save.length ? ` No truck can save ${names(r.need.no_truck_can_save)}.` : ''}` : r.answer.alternatives.length ? 'Not recommended here.' : 'Not part of this case.'}</p></div></div>
    <div class="ai"><h3>Assessment ${tag('ai')}</h3>${answerHTML(r.answer, '', 3)}</div>
    <h3>Before and after</h3>${sums}
    <div class="versus"><div><h3>Original schedule</h3>${dayBoard(r.old.board, gone)}</div><div><h3>${r.moves.length ? 'New schedule' : 'Schedule, unchanged'}${two ? `, with an extra truck on Day ${r.next.extra}` : ''}</h3>${dayBoard(r.next.board, moved)}</div></div>
    <p class="muted">${r.id === 'own' ? 'Worked out from your numbers and your weather settings. This is a test, not a forecast, and it is not saved.' : 'A simulation on the demonstration farm, not a real event. This case is not saved. Rain chances use the default date, 25 October, so the result is the same every time.'}</p></section>`;
}
const evidenceTable = id => `<dl class="facts">${EVIDENCE.items.find(v => v.id === id).facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-case],[data-proof],[data-goal],[data-use]'); if (!b) return; const id = b.dataset.proof;
  if (b.dataset.goal) { goalPick = goalPick === b.dataset.goal ? '' : b.dataset.goal; return paintGoals(); }
  if (b.dataset.use) { const g = goalData.find(v => v.id === b.dataset.use); setWeek(E.startWeek(extra, g.plan), `The harvest now uses the plan for ${GOALS[g.id][0].toLowerCase()}.`); location.hash = 'harvest'; return; }
  if (b.dataset.case === 'own') return buildCase();
  if (!id) { const was = caseId; pickCase(b.dataset.case); if (!b.dataset.case) $(`#case-${was}`)?.focus(); return; }
  const v = EVIDENCE.items.find(x => x.id === id); open(v.title, `<p class="status"><span class="tag ${v.real ? 'guess' : 'sum'}">${v.label}</span> ${v.result}</p>${evidenceTable(id)}${id === 'fires' ? `<p>${REAL_NOTE}</p>` : ''}<p class="muted">Tests last run on ${EVIDENCE.date}. Files: ${v.files}.</p>`);
});
