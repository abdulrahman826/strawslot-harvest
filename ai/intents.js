/* Reads a question with fixed rules. It finds fields, days, hubs and amounts, turns words into ideas, and scores every question type.
   It knows the question types below and no others. When two fit equally well, or something is missing, it asks back. */
function agentIntents() {
  'use strict';
  // idea -> words that express it. Phrases are replaced by their idea first.
  const PHRASES = [
    [/\b(?:fuel|diesel|petrol|transport|transportation|freight) (?:prices?|costs?|rates?|charges?)\b|\b(?:price|cost)s? of (?:fuel|diesel|petrol|transport|transportation|freight)\b/g, ' ~transport '], [/\b(?:risk|danger|odds|possibility) of (?:rain|storms?)\b/g, ' ~chance ~rain '],
    [/\b(?:no|without an?y?|lacks? a|not get a|n't get a|not have a|n't have a) (?:trucks?|lorry|lorries|vehicles?|pickups?)\b/g, ' ~notruck '],
    [/\b(?:will it|is it going to|is it likely to|when will it) rain\b/g, ' ~chance ~rain '], [/\b(?:wet|rainy) (?:day|weather)s?\b/g, ' ~rain '], [/\b(?:bad weather)\b/g, ' ~rain '],
    [/\b(?:one more|another|a second|a third)\b/g, ' ~extra '], [/\b(?:break|breaks|broke|broken|breaking) ?-?down\b/g, ' ~break '], [/\bout of (?:order|action|service)\b/g, ' ~gone '],
    [/\bwhat (?:should|must|can|do|shall) (?:i|we|you|the (?:coordinator|cooperative|co-operative))\b[^.?]*\b(?:do|decide|recommend|suggest)\b|\bnext (?:step|action|move)s?\b|\bwhat(?:'s| is)? (?:now|next)\b/g, ' ~next '],
    [/\b(?:not worth|no longer worth|stop being worth|not pay|lose its value)\b/g, ' ~worthless '], [/\b(?:clear|cleared|ready) by\b|\blast (?:possible )?day\b|\brun(?:s|ning)? out of time\b|\bin time\b/g, ' ~deadline '],
    [/\bleft after costs\b/g, ' ~money '], [/\b(?:left|leave|leaving|leaves) out\b|\bwithout (?=field)/g, ' ~drop '], [/\b(?:left|stay|stays) (?:behind|in the field)\b/g, ' ~assign '], [/\b(?:cost|costs|rate) per km\b/g, ' ~transport '], [/\bhow (?:likely|probable)\b/g, ' ~chance '],
    [/\b(?:most|more|as many|maximum number of) farmers\b(?! is)|\bwhat matters most\b|\bother goals?\b/g, ' ~goal '], [/\bdry enough\b|\bready (?:to|for) (?:collect|collection|load|loading|be collected)\b|\btoo wet\b/g, ' ~moist '],
    [/\bwhat can you (?:do|answer)\b|\bwho are you\b|\bhow do you work\b/g, ' ~help '], [/\bright now\b/g, ' ~now '], [/\bbest plan\b/g, ' ~next ']
  ];
  const WORDS = {
    rain: 'rain rains raining rained rainy rainfall storm storms shower showers monsoon downpour', chance: 'chance chances forecast probability likelihood likely probable weather outlook', truck: 'truck trucks lorry lorries vehicle vehicles tractor tractors trip trips driver',
    break: 'breakdown breakdowns break breaks breaking broken broke puncture', gone: 'unavailable down fails fail failing stops missing lost', close: 'close closes closed closing closure shut shuts shutdown', hub: 'hub hubs plant plants buyer buyers factory yard centre center',
    extra: 'extra additional book booking add adding hire hiring rent', compare: 'compare comparing comparison versus vs which', worth: 'worth worthwhile pays pay value benefit gain gains', worthless: 'worthless pointless useless',
    why: 'why reason reasons explain explanation because', whatif: 'if suppose happens happen happening imagine assume assuming', affect: 'affect affects affected affecting impact impacts hit hits hurt hurts', risk: 'risk risks risky danger endangered vulnerable threatened unsafe problem problems',
    urgent: 'urgent urgency hurry soonest', deadline: 'deadline deadlines', money: 'margin margins money profit profits earn earns earnings revenue sales income cost costs financial finances rupees', plan: 'plan plans planning schedule schedules',
    goal: 'goal goals priority priorities objective objectives fair fairer fairest fairness fairly emission emissions co2 carbon shortest balance balanced',
    describe: 'describe summarise summarize summary overview show tell current today', next: 'recommend recommendation recommendations advise advice suggest suggestion', valid: 'valid validate validated legal check checked checks verify verified rules feasible allowed',
    moist: 'moisture moist wet wetter drier dry dryer drying damp measure remeasure', price: 'price prices', transport: 'transport diesel fuel petrol transportation freight', fire: 'fire fires burn burns burning burned smoke nasa satellite satellites firms viirs', drop: 'drop dropped skip skipped remove removed exclude excluded',
    assign: 'assigned assign allocated allocation scheduled selected select chosen choose chose picked sent send goes go going collected collect collection pickup pickups left moved place placed', field: 'field fields farmer farmers farm farms lot lots', help: 'help hi hello hey', now: 'now currently'
  };
  // Words that carry no meaning here. Any other unknown word counts against the question.
  const FILLER = new Set(('a an the is are was were be been do does did will would could should can may might must shall it its this that these those there here of to on in at by for from with and or but so as than then not no any some each every all most more less much many how what when where who whose whom i we you me my our your they their them he she day days please give let make made about into over under up out off still also just only very really actually have has had get gets got coordinator cooperative straw harvest week percent points point tonne tonnes better best good most least first tomorrow particular become becomes cause causes come comes mean means need needs needed want know see look looking like straight specific happening one two three four by due because back during whole total on-time between want wants else change changes changed new using use used even if become ' +
    'rise rises rising rose increase increases increased higher raise raised dearer fall falls fell falling decrease decreases decreased lower lowers reduce reduced cheaper').split(' '));
  const VOCAB = new Map(Object.entries(WORDS).flatMap(([k, v]) => v.split(' ').map(w => [w, k]))), LONG = [...VOCAB.keys()].filter(w => w.length > 4);
  // Edit distance with swapped letters, so "breakdwon" still works. Stops being useful above 2.
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
    return d[a.length][b.length];
  }
  const idea = w => VOCAB.get(w) || (FILLER.has(w) ? 'filler' : w.length > 4 ? VOCAB.get(LONG.find(v => v[0] === w[0] && Math.abs(v.length - w.length) < 3 && distance(v, w) <= (v.length > 7 ? 2 : 1))) : undefined);

  const NUM = { one: 1, two: 2, three: 3, four: 4, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7 }, toDay = s => NUM[s] || +s;
  // text: the question. now: today in the harvest, for "today" and "tomorrow".
  function entities(text, now = 1) {
    let s = ` ${text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ')} `; const out = { fields: [], days: [], hubs: [], wrong: [] };
    const add = (list, v) => { if (!list.includes(v)) list.push(v); }, d = v => (v >= 1 && v <= 4 ? add(out.days, v) : add(out.wrong, `Day ${v}`));
    // "Field J", "fields J, K and L". Then single capitals, except A and I, which are also words.
    s = s.replace(/\b(?:fields?|farmers?|farms?|lots?)\s+((?:[A-Za-z]\b(?:\s*(?:,|and|or|&|\/)\s*(?=[A-Za-z]\b))*)+)/gi, (m, list) => { const ids = list.match(/\b[A-Za-z]\b/g); ids.forEach(v => { v = v.toUpperCase(); /[A-L]/.test(v) ? add(out.fields, v) : add(out.wrong, `Field ${v}`); }); return ' field '; });
    s = s.replace(/\b[B-HJ-L]\b/g, v => { add(out.fields, v); return ' field '; });
    s = s.toLowerCase().replace(/\b(?:day|d)[ -]?(\d+)\b/g, 'day $1');
    s = s.replace(/\bday after tomorrow\b/g, () => { d(now + 2); return ' '; });
    s = s.replace(/\bdays?\s+(\d+(?:\.\d+)?|one|two|three|four)((?:\s*(?:,|and|or|&|to|-)\s*(?:days?\s+)?(?:\d+|one|two|three|four)\b(?! ?(?:%|percent|points?|t\b|tonnes?)))*)/g, (m, a, rest) => {
      const all = [toDay(a), ...(rest.match(/\d+|one|two|three|four/g) || []).map(toDay)]; if (/\bto\b|-/.test(rest) && all.length === 2 && all[0] < all[1] && all[1] <= 4) for (let n = all[0]; n <= all[1]; n++) d(n); else all.forEach(d); return ' ~day '; });
    s = s.replace(/\b(first|second|third|fourth|fifth|sixth|seventh|\d+(?:st|nd|rd|th))\s+day\b/g, (m, a) => { d(NUM[a] || parseInt(a, 10)); return ' ~day '; });
    s = s.replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\byesterday\b|\bweekend\b|\bnext week\b/g, m => { add(out.wrong, m); return ' '; });
    s = s.replace(/\b(today|tonight|tomorrow)\b/g, (m, a) => { const n = a === 'tomorrow' ? now + 1 : now; if (n <= 4) { d(n); out.relative = a; } else out.wrong.push(a); return ' ~day '; });
    s = s.replace(/\bbri(?:qu|k)et+e?s?\b|\bhub x\b/g, () => { add(out.hubs, 'X'); return ' hub '; }).replace(/\bcompost(?:ing)?\b|\bhub y\b/g, () => { add(out.hubs, 'Y'); return ' hub '; });
    const pct = s.match(/(-?\d+(?:\.\d+)?)\s*(?:%|per ?cent)/), pts = s.match(/(-?\d+(?:\.\d+)?)\s*(?:moisture )?points?/);
    if (pct) { out.percent = +pct[1]; s = s.replace(pct[0], ' '); } if (pts) { out.points = +pts[1]; s = s.replace(pts[0], ' '); }
    out.down = /\b(?:fall|falls|fell|falling|drop|drops|dropped|decrease|decreases|decreased|lower|lowers|less|cheaper|down|reduce|reduced|drier|dryer)\b/.test(s); out.up = /\b(?:rise|rises|rising|rose|increase|increases|increased|higher|more|dearer|up|raise|raised|wetter|damper)\b/.test(s);
    return { out, rest: s };
  }

  // need: every item must be present ("a|b" = one of them). Points are added for what is present.
  const has = (I, k) => k.split('|').some(v => I.has(v));
  const TYPES = [
    { id: 'what_if_rain', need: { rain: 2 }, plus: { whatif: 1, affect: 1, day: 1 } },
    { id: 'what_if_truck', need: { break: 4 }, plus: { truck: 1, whatif: 1, affect: 1, day: 1 } },
    { id: 'what_if_hub', need: { close: 4 }, plus: { hub: 1, whatif: 1, affect: 1, day: 1 } },
    { id: 'what_if_numbers', need: { 'price|transport|moist|drop': 2, 'amount|whatif|direction': 2 }, plus: { amount: 2, direction: 1, whatif: 1 } },
    { id: 'sensitivity', need: { worthless: 5 }, plus: { extra: 1, truck: 1 } },
    { id: 'compare_trucks', need: { extra: 2, 'truck|money|worth|day': 2 }, plus: { compare: 2, worth: 1, money: 1 } },
    { id: 'compare_trucks', need: { truck: 2, 'compare|worth': 2 }, plus: { extra: 1, day: 1 } },
    { id: 'why_hub', need: { why: 2, hub: 2 }, plus: { assign: 1, entity: 2 } },
    { id: 'why_field', need: { entity: 2, 'why|assign|describe|day|risk|urgent|deadline|moist|money': 2 }, plus: { why: 1, assign: 1, risk: 1 } },
    { id: 'why_field', need: { why: 2, field: 1, 'assign|day': 1 }, plus: {} },
    { id: 'fields_at_risk', need: { risk: 3 }, plus: { field: 1, compare: 1, now: 1 } },
    { id: 'urgent_deadlines', need: { 'urgent|deadline': 3 }, plus: { field: 1, compare: 1, assign: 1 } },
    { id: 'margin', need: { money: 3 }, plus: { plan: 1, describe: 1, assign: 1, now: 1 } },
    { id: 'weather', need: { chance: 3 }, plus: { rain: 2, day: 1 } },
    { id: 'moisture', need: { moist: 3 }, plus: { field: 1, compare: 1 } },
    { id: 'goals', need: { goal: 4 }, plus: { plan: 1, compare: 1, field: 1, describe: 1 } },
    { id: 'next_step', need: { next: 4 }, plus: { plan: 1, now: 1 } },
    { id: 'explain_plan', need: { plan: 2, 'why|describe|now': 2 }, plus: { describe: 1, now: 1 } },
    { id: 'validate', need: { valid: 3 }, plus: { plan: 2 } },
    { id: 'fires', need: { fire: 4 }, plus: { risk: 1, chance: 1, compare: 1, truck: 1, plan: 1, field: 1 } },
    { id: 'help', need: { help: 4 }, plus: {} }
  ];
  const ASK = { what_if_rain: e => `What happens if it rains on ${e.days[0] ? `Day ${e.days[0]}` : 'any day'}?`, what_if_truck: e => `What happens if a truck breaks down on ${e.days[0] ? `Day ${e.days[0]}` : 'any day'}?`, what_if_hub: e => `What happens if ${e.hubs[0] === 'Y' ? 'Compost' : 'Briquettes'} is closed on ${e.days[0] ? `Day ${e.days[0]}` : 'any day'}?`,
    what_if_numbers: () => 'What happens if prices fall 20%?', sensitivity: () => 'What would make the extra truck worthless?', compare_trucks: () => 'Compare an extra truck on each day', why_hub: e => `Why was this hub selected for Field ${e.fields[0] || 'D'}?`, why_field: e => `Why is Field ${e.fields[0] || 'J'} where it is in the plan?`,
    fields_at_risk: () => 'Which fields are at risk?', urgent_deadlines: () => 'Which fields have urgent deadlines?', margin: () => 'What is the current collection margin?', weather: () => 'What is the chance of rain?', moisture: () => 'Which fields should I measure for moisture again?', next_step: () => 'What should the coordinator do next?', explain_plan: () => 'Explain the current plan', validate: () => 'Does the plan pass the check?', goals: () => 'Which plan serves the most farmers?', fires: () => 'What does the fire study show?', help: () => 'What can you answer?' };
  const SUPPORTED = ['next_step', 'explain_plan', 'compare_trucks', 'why_field', 'fields_at_risk', 'urgent_deadlines', 'margin', 'goals', 'what_if_rain', 'what_if_truck', 'what_if_hub'];
  const option = (id, e) => ({ label: ASK[id](e), question: ASK[id](e) }), blank = { fields: [], days: [], hubs: [] };
  const clarify = (why, options, found, intent = null) => ({ kind: 'clarify', intent, why, options, found }), refuse = (why, found) => ({ kind: 'unsupported', why, options: SUPPORTED.map(id => option(id, { ...blank, days: id.startsWith('what_if') ? [3] : [] })), found });
  const EVENT = { what_if_rain: /rain|storm|shower|~rain/, what_if_truck: /~break|break|broke|truck|lorry/, what_if_hub: /hub|clos|shut/ };
  // What each kind of question really uses. Anything else that was found leads to a question back, so no detail is dropped in silence.
  const USES = { what_if_rain: 'days', what_if_truck: 'days', what_if_hub: 'days hubs', what_if_numbers: 'percent points', compare_trucks: 'days', why_hub: 'fields days hubs', why_field: 'fields days hubs', weather: 'days', urgent_deadlines: 'days', explain_plan: 'days', validate: 'days', fires: 'fields days hubs' };
  const CHANGES = 'I can test a change in prices, transport costs or moisture, or leave out one field. Other numbers can be edited on the Plan page.';
  // Returns a question back if the best reading would ignore or turn around a part of the question. s: the text with its phrases replaced.
  function doubt(top, e, I, s, raw, found) {
    const uses = `${USES[top] || ''}${top === 'what_if_numbers' && I.has('drop') ? ' fields' : ''}`, test = top.startsWith('what_if'), events = [['rain', 'what_if_rain'], ['break', 'what_if_truck'], ['close', 'what_if_hub']].filter(([k, id]) => I.has(k) && id !== top && !(k === 'rain' && top === 'weather')).map(v => v[1]);
    const ask = (why, ids = [top], v = e) => clarify(why, [...new Set(ids)].map(id => option(id, v)), found, top), none = { ...blank }, list = k => pretty({ ...blank, ...(Array.isArray(e[k]) ? { [k]: e[k] } : { [k]: e[k] }) });
    if (events.length && top !== 'fires') return ask('If this has already happened, report it on the Harvest page. I can also test what it would do, one thing at a time. For several problems together, use the Scenario Explorer on the Plan page.', events);
    if ((test || ['fields_at_risk', 'urgent_deadlines'].includes(top)) && (/\b(?:not|never|no|without)\b|n't\b/.test(s) || (top === 'what_if_rain' && /\bstop/.test(s)))) return ask(['what_if_rain', 'what_if_truck', 'what_if_hub'].includes(top) ? 'The plan already assumes that nothing goes wrong. I can test what happens if something does.' : 'I cannot read a question with "not" safely. Is this what you want to ask?');
    if (['what_if_truck', 'compare_trucks'].includes(top) && /\b(?:two|three|four|[2-9]|all|both|several|many|every|more)\s+(?:more |extra |additional |of the |the )?(?:trucks|lorries|vehicles)\b/.test(s)) return ask('I test one truck at a time.', [top], { ...e, hubs: [] });
    if (['what_if_rain', 'what_if_truck', 'what_if_hub'].includes(top)) {
      if (/\b(?:every|all|each|whole|entire)\b[^.?]*\b(?:days?|week)\b/.test(s)) return ask('I test each day alone, not several days together.', [top], { ...e, days: [] });
      if (e.days.length > 1) return clarify('I test one day at a time. Which one first?', e.days.map(d => option(top, { ...e, days: [d] })), found, top);
    }
    if (top === 'what_if_numbers') {
      const kinds = ['price', 'transport', 'moist', 'drop'].filter(k => I.has(k)); if (kinds.length > 1) return ask(`I test one change at a time. ${CHANGES}`);
      if (/\blimits?\b/.test(s)) return ask(`I cannot change the limit of a hub here. ${CHANGES}`); if (/\bto -?\d+(?:\.\d+)?\s*(?:%|per ?cent|points?)/i.test(raw)) return ask('I can change a number by an amount, but not to an amount. By how much should it change?');
    } else if (e.percent !== undefined || e.points !== undefined) return ask(top === 'weather' ? 'I cannot use that chance here. Enter your forecast with "Set the weather" on the Plan page, and everything is worked out with it.' : `I cannot use ${[...list('percent'), ...list('points')].join(' and ')} in this answer. ${CHANGES}`, [top], { ...none, days: uses.includes('days') ? e.days : [] });
    if (I.has('whatif') && !test && (top === 'margin' || I.has('direction')) && ['margin', 'explain_plan', 'next_step', 'validate', 'fields_at_risk', 'urgent_deadlines', 'moisture'].includes(top)) return ask(CHANGES, ['what_if_numbers', 'compare_trucks'], none);
    const extra = ['fields', 'days', 'hubs'].filter(k => e[k].length && !uses.includes(k) && !(k === 'days' && e.relative && e.days.length === 1));
    if (extra.length) return ask(`I can answer this for the whole plan only, not for ${extra.flatMap(list).join(' and ')}.`, [top, ...(extra.includes('fields') && e.fields.length === 1 ? ['why_field'] : []), ...(extra.includes('hubs') && e.hubs.length === 1 ? ['what_if_hub'] : [])], e);
    return null;
  }
  const pretty = e => [...e.fields.map(f => `Field ${f}`), ...e.days.map(d => `Day ${d}`), ...e.hubs.map(h => (h === 'X' ? 'Briquettes' : 'Compost')), ...(e.percent !== undefined ? [`${e.percent}%`] : []), ...(e.points !== undefined ? [`${e.points} points`] : [])];

  // Returns { kind: 'intent', intent, fields, days, hubs, change, found } or a question back, or a refusal.
  function parse(text, now = 1) {
    if (typeof text !== 'string' || !text.trim()) return refuse('Type a question about this plan.', []);
    if (text.length > 300) return refuse('Use 300 characters at most.', []);
    const { out: e, rest } = entities(text, now); let s = rest;
    if (/[^\x00-\x7f₹–—…]/.test(s.replace(/[“”]/g, ''))) return refuse('Questions can be read in English only.', pretty(e));
    for (const [re, to] of PHRASES) s = s.replace(re, to);
    const I = new Set(), unknown = []; let known = 0;
    for (const w of s.match(/~?[a-z]+/g) || []) { if (w === '~day') I.add('day'); else if (w[0] === '~') { I.add(w.slice(1)); known++; } else { const k = idea(w); if (k === 'filler') continue; if (k) { I.add(k); known++; } else unknown.push(w); } }
    if (e.fields.length) I.add('entity'); if (e.hubs.length) I.add('hub'); if (e.days.length) I.add('day');
    if (e.percent !== undefined || e.points !== undefined) I.add('amount'); if (e.up || e.down) I.add('direction');
    if (I.has('notruck') && !I.has('whatif') && !e.fields.length) I.add('risk');
    if (I.has('gone')) { if (I.has('hub')) I.add('close'); else if (I.has('truck')) I.add('break'); }
    if (/(?<!~)\b(?:drops?|dropped)\b/.test(s) && (I.has('price') || I.has('transport') || I.has('moist'))) I.delete('drop');
    const found = pretty(e);
    if (e.wrong.length) return clarify(`${e.wrong.map(w => w[0].toUpperCase() + w.slice(1)).join(' and ')} ${e.wrong.length > 1 ? 'are' : 'is'} not in this plan. It has Fields A to L and Days 1 to 4.`, [], found);
    // Orders are never carried out here.
    const order = text.trim().match(/^(?:please |can you |could you |now |go ahead and )*(approve|accept|reject|confirm|book|hire|rent|add|send|message|call|cancel|delete|remove|change|edit|set|move|reassign|assign|swap|run|start|finish|save|buy|pay)\b/i);
    if (order && !I.has('whatif') && !I.has('compare')) return { kind: 'order', why: `I only read and recommend. I cannot ${order[1].toLowerCase()} anything. You do that on the page, and a new plan needs your approval.`, options: [option(/^(approve|accept|confirm|send|message|call|run|start|finish)$/i.test(order[1]) ? 'next_step' : 'compare_trucks', e)], found };
    const scores = new Map();
    for (const q of TYPES) { if (!Object.keys(q.need).every(k => has(I, k))) continue; let n = 0; for (const [k, v] of [...Object.entries(q.need), ...Object.entries(q.plus)]) if (has(I, k)) n += v; scores.set(q.id, Math.max(n, scores.get(q.id) || 0)); }
    const list = [...scores].sort((a, b) => b[1] - a[1]), events = ['what_if_rain', 'what_if_truck', 'what_if_hub'].filter(id => scores.has(id));
    if (!list.length) return refuse('I can answer questions about this plan only.', found);
    const [top, best] = list[0];
    if (unknown.length > 1 && unknown.length >= known) return clarify(`I do not know the words ${unknown.slice(0, 3).map(w => `"${w}"`).join(', ')}. Is this what you want to ask?`, list.slice(0, 2).map(([id]) => option(id, e)), found, top);
    const place = id => s.search(EVENT[id]);
    if (events.length > 1 && events.includes(top)) return clarify('I test one problem at a time here. For several problems together, use the Scenario Explorer on the Plan page. Which one first?', events.sort((a, b) => place(a) - place(b)).map((id, i) => option(id, { ...e, days: e.days.length > 1 ? [e.days[i] ?? e.days[0]] : e.days })), found, top);
    const tied = list.filter(v => v[1] === best).map(v => v[0]); if (tied.length > 1) return clarify('I can read this in more than one way. Which do you mean?', tied.slice(0, 3).map(id => option(id, e)), found);
    const unsure = doubt(top, e, I, s, text, found); if (unsure) return unsure;
    const r = { kind: 'intent', intent: top, fields: e.fields, days: e.days, hubs: e.hubs, found };
    if (top === 'what_if_hub' && !e.hubs.length) return clarify('Which hub becomes unavailable?', ['X', 'Y'].map(h => option(top, { ...e, hubs: [h] })), found, top);
    if (top === 'what_if_hub' && e.hubs.length > 1) return clarify('I test one hub at a time. Which one first?', e.hubs.map(h => option(top, { ...e, hubs: [h] })), found, top);
    if (top === 'why_field' || top === 'why_hub') {
      if (!e.fields.length) return clarify(top === 'why_hub' ? 'Which field do you mean? Each field has its own hub.' : 'Which field do you mean?', [...'DEFGIJ'].map(f => option(top, { ...e, fields: [f] })), found, top);
      if (e.fields.length > 1) return clarify('I explain one field at a time. Which one first?', e.fields.map(f => option(top, { ...e, fields: [f] })), found, top);
    }
    if (top === 'what_if_numbers') {
      const what = has(I, 'price') ? 'price_percent' : has(I, 'transport') ? 'transport_percent' : has(I, 'moist') ? 'moisture_points' : 'leave_out_field';
      if (what === 'leave_out_field') { if (e.fields.length !== 1) return clarify('Which one field should be left out?', (e.fields.length ? e.fields : [...'DGJ']).map(f => ({ label: `What if Field ${f} is left out?`, question: `What if Field ${f} is left out?` })), found, top); return { ...r, change: { leave_out_field: e.fields[0] } }; }
      const n = what === 'moisture_points' ? e.points ?? e.percent : e.percent, name = { price_percent: 'prices', transport_percent: 'transport costs', moisture_points: 'straw' }[what], say = (v, up) => (what === 'moisture_points' ? `What if the straw is ${v} points ${up ? 'wetter' : 'drier'}?` : `What if ${name} ${up ? 'rise' : 'fall'} ${v}%?`), both = v => [true, false].map(up => ({ label: say(v, up), question: say(v, up) }));
      if (n === undefined) return clarify(`By how much should ${name === 'straw' ? 'the moisture' : name} change?`, what === 'moisture_points' ? both(3) : both(20), found, top);
      if (n > 0 && e.up === e.down) return clarify('Up or down?', both(n), found, top);
      return { ...r, change: { [what]: e.down && n > 0 ? -n : n } };
    }
    return r;
  }
  return { parse, entities, ASK, SUPPORTED };
}
globalThis.agentIntents = agentIntents;
if (typeof module !== 'undefined') module.exports = agentIntents;
