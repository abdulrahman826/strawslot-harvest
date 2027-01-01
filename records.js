/* Planned and actual, kept apart. A coordinator writes down what really happened with a pickup, and the page compares it with the plan and with the moisture range.
   Practice records (made-up or unchecked numbers) and real records never count together. Nothing here learns on its own: dry_test/fit.py is run by a person, on a saved file. */
'use strict';
const REASONS = { rain: 'Rain', truck: 'No truck', hub: 'Hub closed or full', wet: 'Straw too wet', farmer: 'Farmer not ready, or cleared it another way', other: 'Another reason' }, ENOUGH = 30, DATES = 6;
function createRecords(E, R) {
  const num = (v, low, high) => Number.isFinite(v) && v >= low && v <= high, day = v => E.DAYS.includes(v), date = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  /* l: the field. first: the trips as they were promised. a: what the person typed. Returns { record } or { error, at }. */
  function make(c, l, first, a, now, wetter = 0) {
    const bad = (at, error) => ({ at, error });
    if (!date(a.date)) return bad('date', 'Choose the date.'); if (a.date > now) return bad('date', 'The date cannot be in the future.'); if (!day(a.day)) return bad('day', 'Choose the day of the harvest.');
    if (a.collected) {
      if (!num(a.tonnes, .01, 100)) return bad('tonnes', 'Enter the weighed straw, from 0.01 to 100 t.'); if (!E.HUBS.includes(a.hub)) return bad('hub', 'Choose the hub.'); if (typeof a.accepted !== 'boolean') return bad('accepted', 'Choose if the hub took it.');
    }
    if (a.moisture !== null && !num(a.moisture, 0, 99)) return bad('moisture', 'Moisture goes from 0 to 99%. Leave it empty if nobody measured it.');
    if (a.transport !== null && !num(a.transport, 0, 1e6)) return bad('transport', 'Use a cost from 0 to 10,00,000, or leave it empty.');
    if ((!a.collected || !a.accepted) && !Object.hasOwn(REASONS, a.reason)) return bad('reason', 'Choose the main reason.');
    if (!a.sure) return bad('sure', 'Confirm that you checked these numbers.');
    const leg = first.find(p => p[1] === l.id), got = a.collected;
    return { record: { v: 1, kind: l.source === 'confirmed' ? 'real' : 'practice', field: l.id, crop: l.crop, source: l.source, before: { moisture: l.moisture, tonnes: E.tonnes(l), wetter },
      planned: leg ? { day: leg[0], hub: leg[2], transport: E.score(c, [leg]).transport } : null, range: R.range(Math.min(99, l.moisture + wetter), a.day - 1),
      actual: { collected: got, date: a.date, day: a.day, hub: got ? a.hub : null, tonnes: got ? a.tonnes : null, moisture: a.moisture, transport: got ? a.transport : null, accepted: got ? a.accepted : null, reason: got && a.accepted ? null : a.reason } } };
  }
  // Saved records are checked before use, like everything that is read back.
  function valid(r) {
    try {
      const a = r.actual, p = r.planned, none = (v, ok) => v === null || ok(v);
      return r.v === 1 && ['real', 'practice'].includes(r.kind) && (r.kind === 'real') === (r.source === 'confirmed') && E.SOURCES.includes(r.source) && typeof r.field === 'string' && /^[A-L]$/.test(r.field) && ['Rice', 'Maize'].includes(r.crop) && num(r.before.moisture, 0, 99) && num(r.before.tonnes, 0, 1000) && num(r.before.wetter, 0, 1000)
        && (p === null || (day(p.day) && E.HUBS.includes(p.hub) && num(p.transport, 0, 1e9))) && r.range.length === 2 && r.range.every(v => num(v, 0, 99)) && typeof a.collected === 'boolean' && date(a.date) && day(a.day) && none(a.moisture, v => num(v, 0, 99)) && none(a.transport, v => num(v, 0, 1e6))
        && (a.collected ? num(a.tonnes, .01, 100) && E.HUBS.includes(a.hub) && typeof a.accepted === 'boolean' : a.tonnes === null && a.hub === null && a.accepted === null) && (a.collected && a.accepted ? a.reason === null : Object.hasOwn(REASONS, a.reason));
    } catch { return false; }
  }
  // Plain counts and averages for one kind of record. An average over nothing is null.
  function sums(list) {
    const mean = v => (v.length ? E.sum(v) / v.length : null), got = list.filter(r => r.actual.collected), dry = list.filter(r => r.actual.moisture !== null), paid = got.filter(r => r.planned && r.actual.transport !== null), planned = list.filter(r => r.planned);
    const reasons = {}, use = dry.filter(r => r.actual.collected && r.actual.day > 1 && !r.before.wetter); list.forEach(r => { if (r.actual.reason) reasons[r.actual.reason] = (reasons[r.actual.reason] || 0) + 1; });
    return { n: list.length, planned: planned.length, collected: planned.filter(r => r.actual.collected).length, onDay: planned.filter(r => r.actual.collected && r.actual.day === r.planned.day).length, refused: got.filter(r => !r.actual.accepted).length, tonnes: mean(got.map(r => r.actual.tonnes - r.before.tonnes)),
      measured: dry.length, inRange: dry.filter(r => r.actual.moisture >= r.range[0] && r.actual.moisture <= r.range[1]).length, moisture: mean(dry.map(r => r.actual.moisture - r.before.moisture)), transport: mean(paid.map(r => r.actual.transport - r.planned.transport)), reasons, usable: use.length, dates: new Set(use.map(r => r.actual.date)).size };
  }
  const COLS = [['kind', r => r.kind], ['date', r => r.actual.date], ['field', r => r.field], ['crop', r => r.crop], ['number_source', r => r.source], ['moisture_day1_pct', r => r.before.moisture], ['reported_wetter_points', r => r.before.wetter], ['tonnes_planned', r => r.before.tonnes], ['planned_day', r => r.planned?.day], ['planned_hub', r => r.planned?.hub], ['planned_transport_rs', r => r.planned?.transport], ['range_low_pct', r => r.range[0]], ['range_high_pct', r => r.range[1]],
    ['collected', r => r.actual.collected], ['actual_day', r => r.actual.day], ['actual_hub', r => r.actual.hub], ['actual_tonnes', r => r.actual.tonnes], ['actual_moisture_pct', r => r.actual.moisture], ['actual_transport_rs', r => r.actual.transport], ['accepted', r => r.actual.accepted], ['reason', r => r.actual.reason]];
  const csv = list => [COLS.map(v => v[0]), ...list.map(r => COLS.map(([, f]) => f(r) ?? ''))].map(r => r.join(',')).join('\r\n');
  return { make, valid, sums, csv, COLS };
}
globalThis.createRecords = createRecords;
if (typeof document === 'undefined') module.exports = createRecords;

// ---------- on the Harvest page ----------
const RECORDS_KEY = 'strawslot.records.v1';
let REC = null, records = [], stuck = false; // stuck: this browser refuses to save, so the list on the page is the only one
function loadRecords() { REC ||= createRecords(E, R); if (!stuck) try { const v = JSON.parse(localStorage.getItem(RECORDS_KEY)); if (Array.isArray(v)) records = v.filter(REC.valid); } catch { /* none, or unreadable */ } }
function storeRecords() { try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); return true; } catch { stuck = true; return false; } }
globalThis.addEventListener?.('storage', e => { if (e.key === RECORDS_KEY && c && view === 'harvest') { loadRecords(); drawRecords(); } }); // saved in another tab
function drawRecords() {
  const el = $('#records'); if (c.benchmark) { el.innerHTML = ''; return; } if (!REC) loadRecords();
  const real = records.filter(r => r.kind === 'real'), practice = records.filter(r => r.kind === 'practice'), off = (v, f) => (v === null ? 'Not enough data' : Math.abs(v) < .05 ? 'As planned' : `${v > 0 ? '+' : '−'}${f(Math.abs(v))} on average`), t1 = n => `${num(n, 1)} t`;
  const group = (title, list, k, note) => { const s = REC.sums(list), why = Object.entries(s.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${REASONS[k]} (${n})`).join(', '); return `<section class="card"><h2>${title} ${tag(k)}</h2><p class="muted">${note}</p>${!list.length ? '<p>None yet.</p>' : `<dl class="facts"><div><dt>Planned pickups</dt><dd>${s.collected} of ${s.planned} collected, ${s.onDay} on the planned day</dd></div><div><dt>Straw against plan</dt><dd>${off(s.tonnes, t1)}</dd></div>
    <div><dt>Moisture against the entered number</dt><dd>${off(s.moisture, points)}</dd></div><div><dt>Inside the drying range</dt><dd>${s.measured ? `${s.inRange} of ${s.measured}` : 'Nothing measured'}</dd></div><div><dt>Transport cost against plan</dt><dd>${off(s.transport, rs)}</dd></div><div><dt>Refused by a hub</dt><dd>${s.refused}</dd></div>${why ? `<div><dt>Reasons given</dt><dd>${why}</dd></div>` : ''}</dl>`}</section>`; };
  const rows = records.map((r, i) => [r, i]).slice(-20).reverse().map(([r, i]) => { const a = r.actual; return [tag(r.source), a.date, `Field ${r.field}`, r.planned ? `Day ${r.planned.day} to ${HUB[r.planned.hub]}` : 'No pickup', a.collected ? `Day ${a.day} to ${HUB[a.hub]}${a.accepted ? '' : ', refused'}` : 'Not collected', a.tonnes === null ? '' : `${num(a.tonnes, 2)} of ${num(r.before.tonnes, 2)} t`, a.moisture === null ? 'Not measured' : `${num(a.moisture, 1)}% (${num(r.range[0], 1)} to ${num(r.range[1], 1)}%)`, a.reason ? REASONS[a.reason] : '', `<button type="button" class="link" data-unrecord="${i}" aria-label="Remove the record of Field ${r.field}">Remove</button>`]; });
  const { usable, dates } = REC.sums(real);
  el.innerHTML = `<h2 class="over">What really happened</h2><p class="muted">Write down each pickup after it ran, or why it did not. The page compares it with the plan that farmers were promised.</p>
    <div class="go left"><button type="button" class="btn dark" id="record">Record a pickup</button>${records.length ? '<button type="button" class="btn" id="rec-csv">Download (CSV)</button><button type="button" class="btn" id="rec-json">Download for the model (JSON)</button>' : ''}</div>
    <div class="cards">${group('Real records', real, 'confirmed', 'Fields whose numbers were marked as weighed and measured.')}${group('Practice records', practice, 'demo', 'Fields with numbers that are made up, only typed in, or unchecked. They never count as evidence.')}</div>
    ${rows.length ? `<section class="card recs">${table([['Kind'], ['Date'], ['Field'], ['Planned'], ['Actual'], ['Straw', 1], ['Moisture (range)', 1], ['Reason'], ['']], rows)}${records.length > 20 ? '<p class="muted">The newest 20 are shown. The files hold all of them.</p>' : ''}</section>` : ''}
    <p class="muted">${usable < ENOUGH || dates < DATES ? `The drying range can be fitted again after ${ENOUGH} real pickups with a measured moisture, on Day 2 or later, on ${DATES} different dates. There are ${usable}, on ${dates} ${dates === 1 ? 'date' : 'dates'}.` : 'There are enough real records to fit the drying range again with dry_test/fit.py.'} This app does not learn on its own. Records stay in this browser.</p>`;
  const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; }; on('record', openRecord); on('rec-csv', () => download('strawslot-records.csv', 'text/csv', REC.csv(records))); on('rec-json', () => download('strawslot-records.json', 'application/json', JSON.stringify({ app: 'StrawSlot', records }, null, 2)));
  el.querySelectorAll('[data-unrecord]').forEach(b => { b.onclick = () => { const gone = records[+b.dataset.unrecord], key = JSON.stringify(gone); loadRecords(); records = records.filter(r => JSON.stringify(r) !== key); storeRecords(); drawRecords(); toast('Record removed.', () => { loadRecords(); records.push(gone); storeRecords(); drawRecords(); }); $('#record').focus({ preventScroll: true }); }; });
}
function openRecord() {
  const first = week ? week.first || [...week.done, ...week.plan] : current().plan, live = c.lots.filter(l => !l.off && E.tonnes(l) > 0), order = [...first.map(p => lot(p[1])), ...live.filter(l => !first.some(p => p[1] === l.id))].filter(l => live.includes(l)); if (!order.length) return toast('No field is in this plan.');
  const d = new Date(), today = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), item = (id, label, input) => `<div class="field"><label for="r-${id}">${label}</label>${input}<p class="error" id="r-${id}-e"></p></div>`, pick = (id, label, list) => item(id, label, `<select id="r-${id}">${list.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>`), box = (id, label, unit) => item(id, label, `<span class="box"><input id="r-${id}" inputmode="decimal" autocomplete="off"><i>${unit}</i></span>`);
  open('Record a pickup', `<form><div class="grid">${pick('field', 'Field', order.map(l => [l.id, `Field ${l.id}`]))}${pick('collected', 'Was it collected?', [['yes', 'Yes'], ['no', 'No']])}${item('date', 'Date', `<input type="date" id="r-date" max="${today}" value="${today}">`)}${pick('day', 'Day of the harvest', E.DAYS.map(n => [n, `Day ${n}`]))}</div>
    <p class="status" id="r-plan"></p><div class="grid"><div class="yes-only">${box('tonnes', 'Weighed straw', 't')}</div><div class="yes-only">${pick('hub', 'Hub', Object.entries(HUB))}</div>${box('moisture', 'Measured moisture, if measured', '%')}<div class="yes-only">${box('transport', 'Transport cost, if known', '₹')}</div><div class="yes-only">${pick('accepted', 'Did the hub take it?', [['yes', 'Yes, accepted'], ['no', 'No, refused']])}</div><div class="why-only">${pick('reason', 'Main reason', [['', 'Choose'], ...Object.entries(REASONS)])}</div></div>
    <label class="check"><input type="checkbox" id="r-sure"> I am the coordinator, and I checked these numbers</label><p class="error" id="r-sure-e"></p><p class="muted">There is no login, so this box is only your own word.</p>${actions('Save record')}</form>`, true);
  const form = panel.querySelector('form'), v = id => $(`#r-${id}`).value.trim(); form.noValidate = true; form.querySelector('.cancel').onclick = () => panel.close();
  const sync = e => {
    const l = lot(v('field')), leg = first.find(p => p[1] === l.id), got = v('collected') === 'yes'; if (!e || e.target.id === 'r-field') { if (leg) { $('#r-day').value = leg[0]; $('#r-hub').value = leg[2]; } }
    $('#r-plan').innerHTML = `${leg ? `<b>Planned: Day ${leg[0]} to ${HUB[leg[2]]}.</b>` : '<b>No pickup was planned.</b>'} ${t(E.tonnes(l))} at ${num(l.moisture, 1)}% moisture. ${l.source === 'confirmed' ? 'This will be a real record.' : 'Nobody confirmed the numbers of this field, so this will be a practice record. You can confirm them on the Fields page first.'}`;
    form.querySelectorAll('.yes-only').forEach(x => { x.hidden = !got; }); form.querySelector('.why-only').hidden = got && v('accepted') === 'yes';
  };
  form.onchange = sync; sync();
  form.onsubmit = e => {
    e.preventDefault(); const n = id => (v(id) === '' ? null : Number(v(id))), got = v('collected') === 'yes', l = lot(v('field'));
    const r = REC.make(c, l, first, { collected: got, date: v('date'), day: +v('day'), hub: v('hub'), tonnes: n('tonnes'), moisture: n('moisture'), transport: n('transport'), accepted: v('accepted') === 'yes', reason: v('reason'), sure: $('#r-sure').checked }, today, week ? E.wetter(week, +v('day'), l.id) : 0); loadRecords();
    form.querySelectorAll('.error').forEach(x => { x.textContent = ''; }); if (r.error) { $(`#r-${r.at}-e`).textContent = r.error; $(`#r-${r.at}`).focus(); return; }
    if (records.some(x => x.field === r.record.field && x.actual.date === r.record.actual.date && x.kind === r.record.kind)) { form.querySelector('.formerror').textContent = `There is already a record for Field ${l.id} on this date. Remove it first.`; return; }
    records.push(r.record); const kept = storeRecords(); panel.close(); drawRecords(); toast(kept ? 'Record saved in this browser.' : 'This browser blocks saving. Download the records before you close the page.'); $('#record').focus({ preventScroll: true });
  };
}
