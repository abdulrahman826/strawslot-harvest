/* Harvest: run the days one by one, warn farmers early, and re-plan when something goes wrong.
   Four helpers (Watcher, Planner, Agent, Messenger) follow fixed rules. Nothing changes until the user approves. */
'use strict';
const WEEK_KEY = 'strawslot.week.v1';
let week = null, offer = null, lang = 'en', savedWeek = null, beforeReport; // week stays null until the first day is run or a problem is reported

const current = () => week || E.startWeek(extra, plan().plan);
const fields = ids => (ids.length === 1 ? `Field ${ids[0]}` : `Fields ${ids.join(', ').replace(/, ([^,]*)$/, ' and $1')}`);
// The problems that break a promise on their own. If only the combination does, the last one reported.
const culprits = (w, id) => { const list = w.problems.filter(p => E.broken(c, { ...w, problems: [p] }).some(q => !id || q[1] === id)); return list.length ? list : id ? culprits(w) : w.problems.slice(-1); };
const STAND = { none: 'No truck', missed: 'Not cleared', tight: 'No spare day', safe: 'Day to spare', cleared: 'Cleared', out: 'Not in the plan' };

// Labels about where numbers come from do not change a plan, so they do not count when two farms are compared.
const plain = s => JSON.stringify(s, (k, v) => (k === 'source' ? undefined : v));
function storeWeek() {
  savedWeek = week && { s: JSON.stringify(c), w: week };
  try { savedWeek ? localStorage.setItem(WEEK_KEY, JSON.stringify(savedWeek)) : localStorage.removeItem(WEEK_KEY); } catch { /* private window: keep it for this visit */ }
}
function restoreWeek(scenario) {
  let v = savedWeek;
  if (!v) try { v = JSON.parse(localStorage.getItem(WEEK_KEY)); } catch { /* unreadable: start fresh */ }
  try { return v && plain(JSON.parse(v.s)) === plain(scenario) && E.validWeek(scenario, v.w) ? v.w : null; } catch { return null; }
}
function setWeek(next, message) {
  const before = week; week = next; storeWeek(); makeOffer(); hideToast(); render();
  const undo = () => { stopPlay(); setWeek(before); };
  if (message) toast(message, undo); return undo;
}
function makeOffer() {
  const off = week ? E.broken(c, week) : [];
  offer = off.length ? { off, ...E.replan(c, week), pick: 0 } : null;
}
const ahead = () => (offer ? offer.results[offer.pick].plan.slice(week.done.length) : current().plan);

// ---------- Messenger ----------
const WORDS = {
  en: { name: 'English', hub: HUB_NAMES('Briquettes', 'Compost'), rain: d => `rain on Day ${d}`, truck: d => `a truck broke down on Day ${d}`, closed: (d, h) => `the ${h} hub is closed on Day ${d}`, space: (d, h) => `the ${h} hub has little space on Day ${d}`, wet: () => 'the straw is wetter than before', urgent: () => 'a field must be cleared earlier', road: () => 'a long road cannot be used',
    pickup: (f, n, d) => `StrawSlot, Field ${f}: a truck will collect ${n} t of straw from you on Day ${d}. Please have the bales ready. After that you can sow your wheat.`,
    moved: (f, a, b, why) => `StrawSlot, Field ${f}: your truck will now come on Day ${b}, not Day ${a}. Reason: ${why}. Please have the bales ready on Day ${b}.`,
    lost: (f, a, b, why) => `StrawSlot, Field ${f}: sorry, the truck for Day ${a} cannot come. Reason: ${why}. We have no other truck for you by Day ${b}. Please contact the cooperative today about another way to clear the field.`,
    none: (f, b) => `StrawSlot, Field ${f}: your field must be clear by Day ${b}, but we have no truck for you by then. Please contact the cooperative today about another way to clear it.`,
    driver: d => `StrawSlot, driver, Day ${d}:`, idle: (d, why) => `StrawSlot, drivers: there are no trips on Day ${d}. Reason: ${why}.`, stop: (f, h, n, k) => `Field ${f} to ${h}, ${n} t, ${k} km` },
  hi: { name: 'Hindi', hub: HUB_NAMES('ब्रिकेट केंद्र', 'खाद केंद्र'), rain: d => `दिन ${d} को बारिश`, truck: d => `दिन ${d} को ट्रक खराब`, closed: (d, h) => `दिन ${d} को ${h} बंद`, space: (d, h) => `दिन ${d} को ${h} में जगह कम`, wet: () => 'फसल अवशेष में नमी ज़्यादा', urgent: () => 'एक खेत जल्दी साफ़ करना ज़रूरी', road: () => 'लंबा रास्ता बंद',
    pickup: (f, n, d) => `StrawSlot, खेत ${f}: दिन ${d} को ट्रक आपके खेत से ${n} टन फसल अवशेष ले जाएगा। कृपया गांठें तैयार रखें। इसके बाद आप गेहूं बो सकते हैं।`,
    moved: (f, a, b, why) => `StrawSlot, खेत ${f}: आपका ट्रक अब दिन ${a} की जगह दिन ${b} को आएगा। कारण: ${why}। कृपया दिन ${b} को गांठें तैयार रखें।`,
    lost: (f, a, b, why) => `StrawSlot, खेत ${f}: माफ़ कीजिए, दिन ${a} का ट्रक नहीं आ सकेगा। कारण: ${why}। दिन ${b} तक हमारे पास आपके लिए कोई और ट्रक नहीं है। खेत साफ़ करने के दूसरे तरीके के लिए कृपया आज ही सहकारी समिति से संपर्क करें।`,
    none: (f, b) => `StrawSlot, खेत ${f}: आपका खेत दिन ${b} तक साफ़ होना है, लेकिन तब तक हमारे पास आपके लिए कोई ट्रक नहीं है। खेत साफ़ करने के दूसरे तरीके के लिए कृपया आज ही सहकारी समिति से संपर्क करें।`,
    driver: d => `StrawSlot, ड्राइवर, दिन ${d}:`, idle: (d, why) => `StrawSlot, ड्राइवर: दिन ${d} को कोई फेरा नहीं है। कारण: ${why}।`, stop: (f, h, n, k) => `खेत ${f} से ${h}, ${n} टन, ${k} किमी` },
  pa: { name: 'Punjabi', hub: HUB_NAMES('ਬ੍ਰਿਕੇਟ ਕੇਂਦਰ', 'ਖਾਦ ਕੇਂਦਰ'), rain: d => `ਦਿਨ ${d} ਨੂੰ ਮੀਂਹ`, truck: d => `ਦਿਨ ${d} ਨੂੰ ਟਰੱਕ ਖ਼ਰਾਬ`, closed: (d, h) => `ਦਿਨ ${d} ਨੂੰ ${h} ਬੰਦ`, space: (d, h) => `ਦਿਨ ${d} ਨੂੰ ${h} ਵਿੱਚ ਜਗ੍ਹਾ ਘੱਟ`, wet: () => 'ਫ਼ਸਲ ਦੀ ਰਹਿੰਦ-ਖੂੰਹਦ ਵਿੱਚ ਨਮੀ ਜ਼ਿਆਦਾ', urgent: () => 'ਇੱਕ ਖੇਤ ਜਲਦੀ ਸਾਫ਼ ਕਰਨਾ ਜ਼ਰੂਰੀ', road: () => 'ਲੰਬਾ ਰਸਤਾ ਬੰਦ',
    pickup: (f, n, d) => `StrawSlot, ਖੇਤ ${f}: ਦਿਨ ${d} ਨੂੰ ਟਰੱਕ ਤੁਹਾਡੇ ਖੇਤ ਤੋਂ ${n} ਟਨ ਫ਼ਸਲ ਦੀ ਰਹਿੰਦ-ਖੂੰਹਦ ਲੈ ਜਾਵੇਗਾ। ਕਿਰਪਾ ਕਰਕੇ ਗੰਢਾਂ ਤਿਆਰ ਰੱਖੋ। ਇਸ ਤੋਂ ਬਾਅਦ ਤੁਸੀਂ ਕਣਕ ਬੀਜ ਸਕਦੇ ਹੋ।`,
    moved: (f, a, b, why) => `StrawSlot, ਖੇਤ ${f}: ਤੁਹਾਡਾ ਟਰੱਕ ਹੁਣ ਦਿਨ ${a} ਦੀ ਥਾਂ ਦਿਨ ${b} ਨੂੰ ਆਵੇਗਾ। ਕਾਰਨ: ${why}। ਕਿਰਪਾ ਕਰਕੇ ਦਿਨ ${b} ਨੂੰ ਗੰਢਾਂ ਤਿਆਰ ਰੱਖੋ।`,
    lost: (f, a, b, why) => `StrawSlot, ਖੇਤ ${f}: ਮਾਫ਼ ਕਰਨਾ, ਦਿਨ ${a} ਦਾ ਟਰੱਕ ਨਹੀਂ ਆ ਸਕੇਗਾ। ਕਾਰਨ: ${why}। ਦਿਨ ${b} ਤੱਕ ਸਾਡੇ ਕੋਲ ਤੁਹਾਡੇ ਲਈ ਕੋਈ ਹੋਰ ਟਰੱਕ ਨਹੀਂ ਹੈ। ਖੇਤ ਸਾਫ਼ ਕਰਨ ਦੇ ਹੋਰ ਤਰੀਕੇ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਅੱਜ ਹੀ ਸਹਿਕਾਰੀ ਸਭਾ ਨਾਲ ਸੰਪਰਕ ਕਰੋ।`,
    none: (f, b) => `StrawSlot, ਖੇਤ ${f}: ਤੁਹਾਡਾ ਖੇਤ ਦਿਨ ${b} ਤੱਕ ਸਾਫ਼ ਹੋਣਾ ਹੈ, ਪਰ ਉਦੋਂ ਤੱਕ ਸਾਡੇ ਕੋਲ ਤੁਹਾਡੇ ਲਈ ਕੋਈ ਟਰੱਕ ਨਹੀਂ ਹੈ। ਖੇਤ ਸਾਫ਼ ਕਰਨ ਦੇ ਹੋਰ ਤਰੀਕੇ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਅੱਜ ਹੀ ਸਹਿਕਾਰੀ ਸਭਾ ਨਾਲ ਸੰਪਰਕ ਕਰੋ।`,
    driver: d => `StrawSlot, ਡਰਾਈਵਰ, ਦਿਨ ${d}:`, idle: (d, why) => `StrawSlot, ਡਰਾਈਵਰ: ਦਿਨ ${d} ਨੂੰ ਕੋਈ ਗੇੜਾ ਨਹੀਂ ਹੈ। ਕਾਰਨ: ${why}।`, stop: (f, h, n, k) => `ਖੇਤ ${f} ਤੋਂ ${h}, ${n} ਟਨ, ${k} ਕਿਲੋਮੀਟਰ` }
};
function HUB_NAMES(X, Y) { return { X, Y }; }
// Each message is a small record, so it can be shown in any language later.
function farmerNote(l, w, next) {
  const s = E.standing(c, w, next, l);
  return s.leg && s.code !== 'cleared' ? { kind: 'pickup', id: l.id, args: [num(E.tonnes(l)), s.leg[0]] } : s.code === 'none' ? { kind: 'none', id: l.id, args: [E.deadline(w, l)] } : null;
}
function changeNotes(w, next) {
  const before = w.plan, all = culprits(w), at = (legs, id) => legs.find(p => p[1] === id), notes = c.lots.map(l => {
    const a = at(before, l.id), b = at(next, l.id), why = culprits(w, l.id);
    if (a && b) return a[0] === b[0] ? null : { kind: 'moved', id: l.id, args: [a[0], b[0]], why };
    return a ? { kind: 'lost', id: l.id, args: [a[0], E.deadline(w, l)], why } : b ? { kind: 'pickup', id: l.id, args: [num(E.tonnes(l)), b[0]] } : null;
  }).filter(Boolean);
  // Drivers need the new list for every day that changed, also when only the hub changed.
  const day = (legs, d) => legs.filter(p => p[0] === d).map(String).sort().join();
  return [...notes, ...E.DAYS.filter(d => day(before, d) !== day(next, d)).map(d => ({ kind: 'driver', day: d, legs: next.filter(p => p[0] === d), why: all }))];
}
function noteText(n) {
  const L = WORDS[lang];
  const why = n.why && n.why.map(p => L[p.type === 'hub' ? 'closed' : p.type](p.day, L.hub[p.hub])).join(', ');
  if (n.kind === 'driver') return !n.legs.length ? L.idle(n.day, why) : [L.driver(n.day), ...n.legs.map(([, id, j], i) => `${i + 1}. ${L.stop(id, L.hub[j], num(E.tonnes(lot(id))), num(E.km(lot(id), j), 1))}`)].join('\n');
  return L[n.kind](n.id, ...n.args, why);
}
function openNotes(title, notes, ready) {
  const draw = () => {
    open(title, `<fieldset class="seg langs"><legend class="hide">Language</legend>${Object.entries(WORDS).map(([k, L]) => `<label><input type="radio" name="lang" id="lang-${k}" value="${k}" ${k === lang ? 'checked' : ''}><span>${L.name}</span></label>`).join('')}</fieldset>
      ${lang === 'en' ? '' : `<p class="muted">Ask a ${WORDS[lang].name} speaker to check the wording before you send it.</p>`}
      ${ready ? '<p class="muted">WhatsApp opens with the text filled in. You choose the person and press send.</p>' : '<p class="muted">Preview. You can send these after you approve the new plan.</p>'}
      ${notes.length ? '' : '<p>No messages are needed.</p>'}
      ${notes.map((n, i) => { const text = noteText(n); return `<article class="msg"><h3>${n.kind === 'driver' ? `Drivers, Day ${n.day}` : `Field ${n.id}`}</h3><p lang="${lang}">${esc(text)}</p>
        ${ready ? `<div><button type="button" class="btn" data-copy="${i}">Copy</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Open in WhatsApp</a></div>` : ''}</article>`; }).join('')}`, true);
    panel.querySelectorAll('[name=lang]').forEach(el => { el.onchange = () => { lang = el.value; draw(); $(`#lang-${lang}`).focus(); }; });
    panel.querySelectorAll('[data-copy]').forEach(b => { b.onclick = async () => {
      try { await navigator.clipboard.writeText(noteText(notes[b.dataset.copy])); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(b.closest('.msg').querySelector('p')); b.textContent = 'Press Ctrl+C'; }
    }; });
  };
  draw();
}

// ---------- Harvest view ----------
function standReason(l, w, next) {
  const x = E.remaining(c, w), q = x.lots.find(v => v.id === l.id);
  return reason(q, x, { plan: next }, offer?.pick || 0);
}
function weekPanelHTML(w, next) {
  const by = code => c.lots.filter(l => E.standing(c, w, next, l).code === code).map(l => l.id), none = by('none'), pips = `<ol class="pips" aria-label="${w.now > 4 ? 'All four days are finished' : `Day ${w.now} of 4`}">${E.DAYS.map(d => `<li class="${d < w.now ? 'past' : d === w.now ? 'now' : ''}">Day ${d}</li>`).join('')}</ol>`;
  if (offer) {
    const now = offer.results[0], before = E.tally(c, { ...w, problems: [] }, [...w.done, ...w.plan]), after = offer.results[offer.pick], names = offer.off.map(p => p[1]), cause = culprits(w), last = cause[0], short = cause.length === 1 && last.type === 'truck' && E.remaining(c, w).slots[last.day - 1];
    const moves = E.changes(c, { plan: w.plan }, { plan: next }).map(({ id, from, to }) => `<li><b>Field ${id}</b> ${!to ? 'loses its truck' : !from ? `gets a truck on Day ${to[0]}` : from[0] === to[0] ? `goes to ${HUB[to[2]]} instead` : `moves from Day ${from[0]} to Day ${to[0]}`}</li>`).join('');
    const options = offer.results.map((r, i) => (E.offered(offer, offer.off, i) ? `<label><input type="radio" name="offer" id="offer-${i}" value="${i}" ${i === offer.pick ? 'checked' : ''}><span>${i ? `Add one more truck on Day ${i}` : 'Use the trucks you have'}</span><span>${t(r.tonnes)}</span><b>${i ? offer.gains[i] >= 0 ? `+${down(offer.gains[i])}` : `−${rs(-offer.gains[i])}` : rs(now.margin)}</b></label>` : '')).join('');
    const less = before.margin - after.margin, notes = changeNotes(w, next);
    return `${pips}<h1>${cause.length > 1 ? `${cause.length} problems hit the plan` : E.tell(last)}</h1>${w.problems.length > 1 ? `<ul class="moves all">${w.problems.map(p => `<li>${E.tell(p)}</li>`).join('')}</ul>` : ''}
      <ol class="helpers"><li><h2>Watcher</h2><p>${short ? `There are not enough trucks on Day ${last.day} for ${fields(names)}.` : `${names.length === 1 ? 'This trip' : 'These trips'} cannot run as planned: ${fields(names)}.`}</p></li>
      <li><h2>Planner</h2><fieldset class="options"><legend class="hide">Choose a new plan</legend>${options}</fieldset>${next.length ? '' : `<p class="stop">${offer.results.some((r, i) => i && E.offered(offer, offer.off, i) && r.plan.length > w.done.length) ? '<b>No trip can run with the trucks you have.</b> One more truck would help.' : '<b>No workable plan is left</b> for the days ahead. Every trip breaks a rule or loses money.'}</p>`}${moves ? `<ul class="moves">${moves}</ul>` : ''}<p>${Math.abs(less) < .5 ? 'The plan is worth the same as the promised one.' : `The plan is now worth ${rs(Math.abs(less))} ${less > 0 ? 'less' : 'more'} than the promised one.`} Farmers whose trips can still run keep a pickup. The farmers affected come next, before anyone new.</p></li>
      <li><h2>Assessment ${tag('ai')}</h2>${adviser()}</li>
      <li><h2>Messenger</h2><p>${notes.length} ${notes.length === 1 ? 'message is' : 'messages are'} ready. <button class="link" id="preview">Read first</button></p></li></ol>
      <div class="go"><button class="btn dark" id="approve">${next.length ? 'Approve new plan' : 'Approve: cancel all pickups'}</button><button class="btn" id="report">Report another problem</button><button class="btn" id="cancel-problem">Cancel report</button></div>
      <p class="muted">The helpers follow fixed rules, and every plan is checked. Nothing changes until you approve.</p>`;
  }
  const late = by('missed'), cleared = by('cleared'), live = c.lots.filter(l => E.standing(c, w, next, l).code !== 'out').length;
  if (!live) return `${pips}<h1>No fields are in this plan</h1><p>Every field is left out or has no straw to spare. Add one back on the <a href="#fields">Fields</a> page.</p>`;
  if (w.now > 4) {
    const r = E.tally(c, w, w.done);
    return `${pips}<h1>${cleared.length} of ${live} fields cleared in time</h1><p>${t(r.tonnes)} of straw collected, with ${rs(r.margin)} left after costs. ${late.length ? `${fields(late)} had no truck.` : ''}</p><div class="go"><button class="btn dark" id="again">Start the harvest again</button></div>${reported(w)}`;
  }
  return `${pips}<h1>${none.length ? `Warn ${none.length} ${none.length === 1 ? 'farmer' : 'farmers'} today` : live === cleared.length + late.length ? 'No more pickups to plan' : 'Every waiting farmer gets a truck in time'}</h1>
    <p>${none.length ? `The plan has no truck for ${fields(none)}. Tell them now, while they can still clear the field another way.` : 'Nobody has to be warned today.'}</p>
    <div class="go"><button class="btn dark" id="run">${icon('M6 3.5v13l11-6.5z')}Run Day ${w.now}</button><button class="btn" id="report">Report a problem</button><button class="btn" id="notes">Messages</button></div>
    ${week ? `<p class="muted"><button class="link" id="again">Start the harvest again</button><br>This harvest keeps its own plan, even if you change the Plan page.</p>` : `<p class="muted">Uses the plan ${extra ? `with an extra truck on Day ${extra}` : 'with your trucks'}. You can change it on the <a href="#plan">Plan</a> page.</p>`}${reported(w)}`;
}
const reported = w => (w.problems.length ? `<div class="moves"><h2>Reported so far</h2><ul>${w.problems.map(p => `<li>${E.tell(p)}</li>`).join('')}</ul></div>` : '');
function farmersHTML(w, next) {
  const item = l => {
    const s = E.standing(c, w, next, l), left = n => (n === 0 ? 'today' : n === 1 ? 'in 1 day' : `in ${n} days`);
    const [head, tail] = s.code === 'cleared' ? [`Collected on Day ${s.leg[0]}`, 'Ready for wheat'] : s.leg ? [`${dot(s.leg[2])}Day ${s.leg[0]} to ${HUB[s.leg[2]]}`, s.spare ? `${s.spare} ${s.spare === 1 ? 'day' : 'days'} to spare` : 'No spare day']
      : s.code === 'missed' ? ['Not collected', `Had to be clear by Day ${E.deadline(w, l)}`] : s.code === 'out' ? [l.off ? 'Left out of this plan' : 'No straw to spare', ''] : [`Must be clear by Day ${E.deadline(w, l)}, ${left(s.left)}`, esc(standReason(l, w, next))];
    return `<li class="${s.code}"><b>Field ${l.id}</b><span>${head}</span>${tail ? `<small>${tail}</small>` : ''}</li>`;
  };
  const group = (title, codes, empty) => {
    const list = c.lots.map(l => [l, E.standing(c, w, next, l)]).filter(([, s]) => codes.includes(s.code)).sort(([a, p], [b, q]) => (p.leg && q.leg ? p.leg[0] - q.leg[0]   : E.deadline(w, a) - E.deadline(w, b))).map(([l]) => item(l));
    return `<section class="group"><h2>${title} <span>${list.length}</span></h2>${list.length ? `<ul>${list.join('')}</ul>` : `<p class="muted">${empty}</p>`}</section>`;
  };
  return `<div class="groups">${group(w.now > 4 ? 'Not cleared' : 'No truck: warn now', ['none', 'missed', 'out'], 'Nobody.')}${group('Pickup planned', ['tight', 'safe'], 'No pickups left.')}${group('Cleared', ['cleared'], 'Nothing collected yet.')}</div>`;
}
const look = (w, next) => ({ sown: w.done.map(p => p[1]), tint: Object.fromEntries(c.lots.map(l => [l.id, { none: '#c22a1f', missed: '#c22a1f', tight: '#e07a1f' }[E.standing(c, w, next, l).code]]).filter(v => v[1])) });
function drawWeek() {
  if (c.benchmark) { $('#week-panel').innerHTML = '<h1>Harvest</h1><p>The benchmark has no harvest week. Go back to your plan to use this page.</p>'; $('#farmers').innerHTML = ''; $('#pins').innerHTML = ''; FarmMap.show([], []); return; }
  const w = current(), next = ahead(), focus = document.activeElement?.id;
  $('#week-panel').innerHTML = weekPanelHTML(w, next); $('#farmers').innerHTML = farmersHTML(w, next);
  $('#pins').innerHTML = hubPins() + c.lots.map(l => { const s = E.standing(c, w, next, l), [x, y] = SCENE.lots[l.id]; return `<span class="pin ${s.code}" style="left:${x * 100}%;top:${y * 100}%" role="img" aria-label="Field ${l.id}: ${STAND[s.code]}">${l.id}</span>`; }).join('');
  if (!playing) FarmMap.show([], next.filter(p => p[0] === w.now), look(w, next));
  const on = (id, f) => { const el = $('#' + id); if (el) el.onclick = f; };
  on('run', runDay); on('report', openReport); on('again', () => setWeek(null, 'The harvest starts again.'));
  on('notes', () => openNotes('Messages', [...c.lots.map(l => farmerNote(l, w, next)).filter(Boolean).sort((a, b) => (a.kind === 'none' ? 0 : 1) - (b.kind === 'none' ? 0 : 1)), ...(next.some(p => p[0] === w.now) ? [{ kind: 'driver', day: w.now, legs: next.filter(p => p[0] === w.now) }] : [])], true));
  on('cancel-problem', () => {
    let back = beforeReport; beforeReport = undefined; // after a reload nobody knows what the last report was: take back the latest problems until the plan works again
    if (back === undefined) { back = week; while (back.problems.length && E.broken(c, back).length) back = { ...back, problems: back.problems.slice(0, -1) }; }
    setWeek(back);
  });
  on('preview', () => openNotes('Messages to send', changeNotes(week, next), false));
  on('approve', () => {
    const notes = changeNotes(week, next); let fresh;
    try { fresh = AG.approve({ scenario: c, week, plan: next, truck: offer.pick }); } catch (e) { return toast(e.message); } // checked once more, at the last moment
    beforeReport = undefined; const undo = setWeek(fresh); openNotes('Send these messages', notes, true);
    panel.addEventListener('close', () => toast('New plan approved.', undo), { once: true }); // the open panel would cover Undo
  });
  // When the button that was used is gone, focus moves to the new heading, which also reads it out.
  const title = $('#week-panel h1'); title.tabIndex = -1;
  if (focus && !document.getElementById(focus) && !panel.open) title.focus({ preventScroll: true }); else keepFocus(focus);
}
function runDay() {
  if (playing) return stopPlay();
  const w = current(); playing = true;
  FarmMap.play(w.plan, [w.now], () => { }, done => { playing = false; done ? setWeek(E.finishDay(w), `Day ${w.now} is done.`) : drawWeek(); }, look(w, w.plan));
  if (playing) { $('#run').innerHTML = `${icon('M5 4h10v12H5z')}Stop`; $('#report').disabled = $('#notes').disabled = true; if ($('#again')) $('#again').disabled = true; }
}
// One form for all kinds of problems. The harvest report and the Scenario Explorer both use it.
function problemForm(w) {
  const days = E.DAYS.filter(d => d >= w.now).map(d => [d, `Day ${d}`]), live = c.lots.filter(l => !l.off && !w.done.some(p => p[1] === l.id)).map(l => [l.id, `Field ${l.id}`]), hubs = Object.entries(HUB);
  const pick = (id, label, list) => `<div class="field"><label for="p-${id}">${label}</label><select id="p-${id}">${list.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>`, box = (id, label, unit, v) => `<div class="field"><label for="p-${id}">${label}</label><span class="box"><input id="p-${id}" inputmode="decimal" autocomplete="off" value="${v}"><i>${unit}</i></span></div>`;
  return `<fieldset class="probs"><legend class="hide">Problems</legend>${[['rain', 'Rain: no truck can run', `<fieldset class="ticks"><legend class="hide">Rainy days</legend>${days.map(([d, n]) => `<label class="check"><input type="checkbox" id="p-rain-${d}" value="${d}"> ${n}</label>`).join('')}</fieldset>`],
    ['truck', 'A truck breaks down', pick('truck-day', 'Day', days)], ['hub', 'A hub is closed', pick('hub-hub', 'Hub', hubs) + pick('hub-day', 'Day', days)], ['space', 'A hub has little space', pick('space-hub', 'Hub', hubs) + pick('space-day', 'Day', days) + box('space-tonnes', 'Space left', 't', 9)],
    ['wet', 'Straw is wetter than entered', pick('wet-field', 'Which straw', [['', 'All straw'], ...live]) + box('wet-points', 'Wetter by', 'points', 3)], ['urgent', 'A farmer needs the field sooner', pick('urgent-field', 'Field', live) + pick('urgent-by', 'Clear by', days)], ['road', 'Long trips cannot run', box('road-km', 'Longest one-way trip', 'km', 15)]]
    .map(([k, label, more]) => `<div class="prob"><label class="check"><input type="checkbox" id="p-${k}" name="problem" value="${k}"> ${label}</label><div class="more" hidden>${more}</div></div>`).join('')}</fieldset>`;
}
function readProblems(w) {
  const v = id => $(`#p-${id}`).value.trim(), n = id => (v(id) === '' ? NaN : Number(v(id))), day = w.now;
  const make = { rain: () => E.DAYS.filter(d => $(`#p-rain-${d}`)?.checked).map(d => ({ type: 'rain', day: d })), truck: () => [{ type: 'truck', day: +v('truck-day') }], hub: () => [{ type: 'hub', day: +v('hub-day'), hub: v('hub-hub') }], space: () => [{ type: 'space', day: +v('space-day'), hub: v('space-hub'), tonnes: n('space-tonnes') }],
    wet: () => [{ type: 'wet', day, points: n('wet-points'), ...(v('wet-field') ? { field: v('wet-field') } : {}) }], urgent: () => [{ type: 'urgent', day, field: v('urgent-field'), by: +v('urgent-by') }], road: () => [{ type: 'road', day, km: n('road-km') }] };
  const list = [...panel.querySelectorAll('[name=problem]:checked')].map(el => make[el.value]()); if (!list.length) throw new Error('Tick at least one problem.'); if (list.some(l => !l.length)) throw new Error('Choose at least one rainy day.');
  const BAD = { space: 'Space left must be a whole number of tonnes, from 0 to 100.', wet: 'Wetter by must be more than 0 and at most 50 points.', road: 'The longest trip must be from 0 to 500 km.' };
  const NO = { rain: p => `Rain on Day ${p.day} is already reported.`, truck: p => `No truck is running on Day ${p.day}.`, hub: p => `${HUB[p.hub]} is already closed on Day ${p.day}, or no truck runs that day.`, space: p => `${HUB[p.hub]} already has ${p.tonnes} t of space or less on Day ${p.day}.`, wet: () => 'This field is not waiting for a truck.', urgent: p => `Field ${p.field} already has to be clear by Day ${p.by} or earlier.`, road: p => `No trip is allowed over ${num(Math.min(c.radius, p.km))} km already.` };
  return list.flat().reduce((x, p) => { if (!E.goodProblem(p)) throw new Error(BAD[p.type] || 'Check the numbers.'); if (x.problems.length >= 20) throw new Error('One harvest can hold 20 problems at most.'); if (!E.canReport(c, x, p)) throw new Error(NO[p.type](p)); return { ...x, problems: [...x.problems, p] }; }, w);
}
function wireProblems(w, done) {
  const form = panel.querySelector('form'), out = form.querySelector('.formerror'); form.noValidate = true; form.querySelector('.cancel').onclick = () => panel.close();
  form.onchange = e => { out.textContent = ''; if (e.target.name === 'problem') e.target.closest('.prob').querySelector('.more').hidden = !e.target.checked; };
  form.onsubmit = e => { e.preventDefault(); let next; try { next = readProblems(w); } catch (x) { out.textContent = x.message; return; } panel.close(); done(next); };
}
function openReport() {
  const w = current();
  open('Report a problem', `<form><p>Tick everything that happened. All of it is planned for together.</p>${problemForm(w)}${actions('Find a new plan')}</form>`);
  wireProblems(w, next => {
    if (!offer) beforeReport = week;
    const fresh = next.problems.slice(w.problems.length), hurt = E.broken(c, next).length; if (!hurt) beforeReport = undefined;
    setWeek(next, hurt ? null : `${fresh.map(E.tell).join('. ')}. No pickup is affected, so the plan stays.`); if (hurt) scrollTo(0, 0);
  });
}
document.addEventListener('change', e => { if (e.target.name === 'offer') { offer.pick = +e.target.value; drawWeek(); drawInsight(); } });
