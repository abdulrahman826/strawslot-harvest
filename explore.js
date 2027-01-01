/* Scenario Explorer and Experiment Results on the Plan page. Scenarios are worked out on copies (ai/scenarios.js), so the saved plan is never touched.
   The evidence comes from assets/evidence.js, which tests/evidence.cjs writes from real test runs. */
'use strict';
const REAL_NOTE = 'The historical fire-analysis module uses real satellite observations. The farm logistics optimiser currently uses synthetic demonstration inputs. Fire-analysis results do not validate the logistics optimiser on real farms.';
let caseId = '', caseData = null, caseError = '', caseJob = 0;
const names = ids => (ids.length ? fields(ids) : 'None'), sign = (n, f) => (Math.abs(n) < .5 ? 'Same' : `${n > 0 ? '+' : '−'}${f(Math.abs(n))}`);

function drawExplorer() {
  if (c.benchmark) { $('#explore').innerHTML = $('#evidence').innerHTML = ''; return; }
  if (!$('#explore').firstChild) {
    $('#explore').innerHTML = `<h2 class="over" id="explore-title">Scenario Explorer</h2><p class="muted">Eight cases on a copy of the made-up example farm. Choose one to see what the planner, the checker and the agent do. Your own plan is not changed.</p>
      <div class="cases" role="group" aria-labelledby="explore-title">${SC.LIST.map(s => `<button type="button" id="case-${s.id}" data-case="${s.id}" aria-pressed="false"><small>${s.group}</small><b>${s.name}</b></button>`).join('')}</div><div id="case" aria-live="polite"></div>`;
    $('#evidence').innerHTML = `<h2 class="over">Experiment results</h2><p class="muted">What was tested, and what it does not show. Choose a result for the details.</p><div class="proof">${EVIDENCE.items.map(v => `<button type="button" data-proof="${v.id}"><span class="tag ${v.real ? 'guess' : 'sum'}">${v.label}</span><strong>${v.big}</strong><span>${v.title}</span></button>`).join('')}</div>`;
    drawCase();
  }
}
async function pickCase(id) {
  const mine = ++caseJob; caseId = id; caseData = null; caseError = ''; drawCase(); if (!id) return;
  try { const r = await work('scenario', id); if (mine === caseJob) caseData = r; } catch (e) { if (mine === caseJob) caseError = e.message; }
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
    [row('Straw collected', 'tonnes', t), row('Trips', 'trips', num), row('Driving, there and back', 'km', km), row('Sales', 'revenue', rs), row('Collection cost', 'collection', rs), row('Transport cost', 'transport', rs), row('Processing cost', 'processing', rs), row('Left after costs', 'margin', rs, 1), ['Separate check', pass(r.old.checked), pass(r.same.checked), ...(two ? [pass(r.next.checked)] : []), '']]);
  const changed = r.inputs.length ? `<ul class="inputs">${r.inputs.map(i => `<li>${esc(i.what)}: from ${esc(i.from)} to <b>${esc(i.to)}</b></li>`).join('')}</ul>` : '<p>Nothing. These are the numbers of the example.</p>';
  return `<section class="card case"><header><div><h2>${r.name} <span class="tag sum">${r.group}</span></h2><p>${r.what}</p></div><button type="button" class="btn" data-case="">Close</button></header>
    <div class="facts3"><div><h3>What changed</h3>${changed}</div><div><h3>Fields affected</h3><p>${names(r.hit)}</p>${r.hit.length ? `<p>Still collected: ${names(r.kept)}.<br>No longer collected: ${names(r.lost)}.</p>` : ''}${r.also.length ? `<p>Also without a pickup in the new plan: ${names(r.also)}.</p>` : ''}</div>
      <div><h3>Extra truck</h3><p>${two ? `Adds up to <b>${r.gain >= 0 ? down(r.gain) : rs(r.gain)}</b> on Day ${r.next.extra} if it stays dry, before the price of booking it.` : r.answer.alternatives.length ? 'Not recommended here.' : 'Not part of this case.'}</p></div></div>
    <div class="ai"><h3>Assessment ${tag('ai')}</h3>${answerHTML(r.answer, '', 3)}</div>
    <h3>Before and after</h3>${sums}
    <div class="versus"><div><h3>Original schedule</h3>${dayBoard(r.old.board, gone)}</div><div><h3>${r.moves.length ? 'New schedule' : 'Schedule, unchanged'}${two ? `, with an extra truck on Day ${r.next.extra}` : ''}</h3>${dayBoard(r.next.board, moved)}</div></div>
    <p class="muted">Made-up example numbers. This case is not saved. Rain chances use the default date, 25 October, so the result is the same every time.</p></section>`;
}
const evidenceTable = id => `<dl class="facts">${EVIDENCE.items.find(v => v.id === id).facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-case],[data-proof]'); if (!b) return; const id = b.dataset.proof;
  if (!id) { const was = caseId; pickCase(b.dataset.case); if (!b.dataset.case) $(`#case-${was}`)?.focus(); return; }
  const v = EVIDENCE.items.find(x => x.id === id); open(v.title, `<p class="status"><span class="tag ${v.real ? 'guess' : 'sum'}">${v.label}</span> ${v.result}</p>${evidenceTable(id)}${id === 'fires' ? `<p>${REAL_NOTE}</p>` : ''}<p class="muted">Tests last run on ${EVIDENCE.date}. Files: ${v.files}.</p>`);
});
