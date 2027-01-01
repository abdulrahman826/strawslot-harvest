/* StrawSlot planning engine. Pure functions, no DOM, no dependencies.
   Kept inside one function so the browser can also run its source in a Web Worker. */
function createEngine() {
  'use strict';
  const CO2 = 0.8, TRUCK = 10, DAYS = [1, 2, 3, 4], IDS = 'ABCDEFGHIJKL', EPS = 1e-6, PROMISE = 500, FAIR = 2e7, FIRM = 2.5e8;
  const HUBS = ['X', 'Y'], km = (l, j) => (j === 'X' ? l.x : l.y), hubIndex = j => (j === 'X' ? 0 : 1);
  const sum = a => a.reduce((n, v) => n + v, 0);

  // Lots, dates, distances, slots and intake come from published seed 8. All other values are synthetic.
  function seed() {
    const rows = [
      [9,2,4,'X',30,32,15],[9,4,4,'XY',13,26,12],[10,1,2,'X',18,34,17],
      [10,4,4,'XY',8,17,12],[4,1,4,'XY',25,7,21],[8,1,2,'XY',6,32,11],
      [5,2,4,'X',35,3,14],[6,4,4,'XY',30,29,24],[8,3,4,'X',11,7,12],
      [8,3,4,'XY',13,20,15],[8,2,4,'Y',33,5,22],[8,2,2,'X',19,22,13]
    ];
    const lots = rows.map(([t, a, b, buyers, x, y, moisture], i) => {
      const fodder = 1 + i % 3, soil = Math.ceil((t + fodder) / 4);
      return { id: IDS[i], crop: [4, 7, 10].includes(i) ? 'Maize' : 'Rice', off: false, source: 'demo',
        gross: t + soil + fodder, soil, fodder, a, b, buyers, x, y, moisture };
    });
    return { benchmark: false, source: 'demo', lots, slots: [1, 2, 2, 1], caps: [[9, 17], [6, 7], [8, 9], [18, 14]],
      radius: 35, rate: 35, fee: 500, collection: 900,
      sites: {
        X: { price: 5500, yield: 0.9, processing: 1600, maxMoisture: 15, demand: 18 },
        Y: { price: 5200, yield: 0.65, processing: 800, maxMoisture: 35, demand: 15 }
      } };
  }

  // ---------- input checking: every scenario from a form, a file or storage passes through here ----------
  const RULES = {
    top: { radius: [0, 500], rate: [0, 9999], fee: [0, 100000], collection: [0, 100000] },
    site: { price: [0, 100000], yield: [0, 1], processing: [0, 100000], maxMoisture: [0, 99], demand: [0, 100, 1] },
    lot: { gross: [0, 100, 1], soil: [0, 100, 1], fodder: [0, 100, 1], moisture: [0, 99], a: [1, 4, 1], b: [1, 4, 1], x: [0, 500], y: [0, 500] },
    slot: [0, 3, 1], cap: [0, 100, 1]
  };
  // Where the numbers of a field come from. demo: the built-in example. entered: typed in, not measured. confirmed: a person marked them as measured.
  const SOURCES = ['demo', 'entered', 'confirmed', 'unverified'];
  function validate(raw) {
    const errors = [], bad = (path, message) => { errors.push({ path, message }); };
    const obj = v => (v && typeof v === 'object' ? v : {});
    function num(v, [min, max, whole], path) {
      if (typeof v !== 'number' || !Number.isFinite(v)) { bad(path, 'Enter a number.'); return min; }
      if (v < min || v > max) bad(path, `Use a value from ${min} to ${max.toLocaleString('en-IN')}.`);
      else if (whole && !Number.isInteger(v)) bad(path, 'Use a whole number.');
      return v + 0; // turns -0 into 0
    }
    const flag = (v, path) => {
      if (v !== undefined && typeof v !== 'boolean') bad(path, 'Use true or false.');
      return v === true;
    };
    const group = (src, rules, path) =>
      Object.fromEntries(Object.entries(rules).map(([k, r]) => [k, num(obj(src)[k], r, path + k)]));
    const r = obj(raw);
    for (const key of ['slots', 'caps', 'lots'])
      if (!Array.isArray(r[key]) || r[key].length !== (key === 'lots' ? IDS.length : DAYS.length))
        bad(key, key === 'lots' ? 'A scenario needs exactly 12 fields.' : 'A scenario needs exactly 4 days.');
    const c = { benchmark: flag(r.benchmark, 'benchmark'), ...group(r, RULES.top, '') };
    c.sites = Object.fromEntries(HUBS.map(j => [j, group(obj(r.sites)[j], RULES.site, `sites.${j}.`)]));
    c.slots = DAYS.map((_, i) => num(obj(r.slots)[i], RULES.slot, `slots.${i}`));
    c.caps = DAYS.map((_, i) => HUBS.map((_, h) => num(obj(obj(r.caps)[i])[h], RULES.cap, `caps.${i}.${h}`)));
    // The same label for trucks, hubs, prices and costs.
    const costs = s => JSON.stringify([s.radius, s.rate, s.fee, s.collection, s.sites, s.slots, s.caps]), same = costs(c) === costs(seed());
    c.source = !SOURCES.includes(r.source) ? (same ? 'demo' : 'unverified') : r.source === 'demo' && !same ? 'entered' : r.source;
    c.lots = [...IDS].map((id, i) => {
      const src = obj(obj(r.lots)[i]), path = `lots.${i}.`;
      const l = { id, crop: src.crop, buyers: src.buyers, off: flag(src.off, path + 'off'), source: src.source, ...group(src, RULES.lot, path) };
      const seeded = Object.entries(SEED[i]).every(([k, v]) => k === 'source' || k === 'off' || l[k] === v);
      if (!SOURCES.includes(l.source)) l.source = seeded ? 'demo' : 'unverified'; // older files have no source
      else if (l.source === 'demo' && !seeded) l.source = 'entered'; // somebody changed a made-up number
      if (src.id !== id) bad(path + 'id', `Expected field ${id} here.`);
      if (!['Rice', 'Maize'].includes(l.crop)) bad(path + 'crop', 'Choose Rice or Maize.');
      if (!['X', 'Y', 'XY'].includes(l.buyers)) bad(path + 'buyers', 'Choose at least one hub.');
      if (l.a > l.b) bad(path + 'b', 'The clear-by day cannot be before the ready day.');
      const t = tonnes({ ...l, off: false });
      if (!l.off && t < 0) bad(path + 'gross', 'After fodder and the soil reserve (at least a fifth of the straw), nothing is left to give.');
      if (!l.off && t > TRUCK && l.gross <= RULES.lot.gross[1]) bad(path + 'gross', `This leaves ${t} t. One truck carries ${TRUCK} t at most.`);
      return l;
    });
    return { ok: !errors.length, errors, scenario: c };
  }

  // ---------- model ----------
  const SEED = seed().lots;
  const soilKept = l => Math.max(l.soil, Math.ceil(l.gross / 5));
  const tonnes = l => (l.off ? 0 : l.gross - soilKept(l) - l.fodder);
  const intake = (c, d, j) => {
    const cap = c.caps[d - 1][hubIndex(j)];
    return c.benchmark ? cap : Math.min(cap, c.sites[j].demand);
  };
  function blocks(c, l, j) {
    const t = tonnes(l), s = c.sites[j], r = [];
    if (l.off) return ['Left out of this plan'];
    if (t <= 0) return ['No straw to spare'];
    if (!l.buyers.includes(j)) r.push('No agreement');
    if (!c.benchmark) {
      if (l.crop === 'Maize' && j === 'X') r.push('Takes rice straw only');
      if (l.moisture > s.maxMoisture) r.push(`Too wet (${l.moisture}%, limit ${s.maxMoisture}%)`);
      if (km(l, j) > c.radius) r.push(`Too far (${km(l, j)} km, limit ${c.radius} km)`);
    }
    if (!r.length && !DAYS.some(d => d >= l.a && d <= l.b && intake(c, d, j) >= t))
      r.push('Load is more than the hub can take on these days');
    return r;
  }
  // wetter: extra moisture points for a trip, measured during the harvest (see tally).
  function score(c, plan, wetter) {
    let t = 0, dist = 0, revenue = 0, output = 0, processing = 0;
    for (const [d, id, j] of plan) {
      const l = c.lots.find(v => v.id === id), s = c.sites[j], w = tonnes(l), wet = wetter ? Math.min(99, l.moisture + wetter(d, id)) : l.moisture;
      const product = w * (1 - wet / 100) * s.yield;
      t += w; dist += km(l, j); output += product;
      revenue += product * s.price; processing += w * s.processing;
    }
    const transport = 2 * dist * c.rate + plan.length * c.fee, collection = t * c.collection;
    return { plan, tonnes: t, km: dist, margin: revenue - processing - transport - collection,
      revenue, output, processing, transport, collection, co2: 2 * dist * CO2 };
  }

  // ---------- exact solver ----------
  // Money first (tonnes only, in benchmark mode), then tonnes, then fewer km.
  const better = (m, t, k, old) => !old || (Math.abs(m - old.m) > EPS ? m > old.m : t !== old.t ? t > old.t : k < old.k);
  // Best routing for every set of fields that can move on day d. Intake resets overnight,
  // so nothing except "which fields are gone" carries over to the next day.
  // promised: trips already promised to farmers. The order is: farmers whose trip can still run (firm) keep a pickup, then
  // as many other promised farmers as possible, then money. PROMISE extra rupees for the same day and hub mean small gains
  // never move anybody. One firm farmer outweighs twelve others, and one promised farmer outweighs any harvest.
  // aim: another goal. It gives the value of one trip instead of its money (see goals).
  function dayChoices(c, d, trips, promised, firm, aim) {
    const opts = [], sets = new Map(), legs = [];
    c.lots.forEach((l, i) => {
      if (d < l.a || d > l.b) return;
      for (const j of HUBS) {
        if (blocks(c, l, j).length) continue;
        const leg = [d, l.id, j], s = score(c, [leg]);
        if (!c.benchmark && s.margin < -EPS) continue;
        opts.push({ bit: 1 << i, leg, t: s.tonnes, k: s.km, m: c.benchmark ? 0 : aim ? aim(s, l, d) : s.margin + (firm?.some(p => p[1] === l.id) ? FIRM : promised?.some(p => p[1] === l.id) ? FAIR : 0) + (promised?.some(p => String(p) === String(leg)) ? PROMISE : 0),
          x: j === 'X' ? s.tonnes : 0, y: j === 'Y' ? s.tonnes : 0 });
      }
    });
    (function add(start, mask, m, t, k, x, y) {
      if (better(m, t, k, sets.get(mask))) sets.set(mask, { mask, m, t, k, legs: legs.slice() });
      if (legs.length === trips) return;
      for (let i = start; i < opts.length; i++) {
        const o = opts[i];
        if (mask & o.bit || o.x > x || o.y > y) continue;
        legs.push(o.leg);
        add(i + 1, mask | o.bit, m + o.m, t + o.t, k + o.k, x - o.x, y - o.y);
        legs.pop();
      }
    })(0, 0, 0, 0, 0, intake(c, d, 'X'), intake(c, d, 'Y'));
    return [...sets.values()];
  }
  // tail: an extra value for the set of fields that was collected in the end.
  function search(c, days, tail) {
    const memo = days.map(() => []), end = { m: 0, t: 0, k: 0, legs: [] };
    function best(d, used) {
      if (d === days.length) return tail ? { ...end, m: tail(used) } : end;
      if (memo[d][used]) return memo[d][used];
      let win = null;
      for (const a of days[d]) {
        if (a.mask & used) continue;
        const next = best(d + 1, used | a.mask), m = a.m + next.m, t = a.t + next.t, k = a.k + next.k;
        if (better(m, t, k, win)) win = { m, t, k, legs: a.legs, next };
      }
      return (memo[d][used] = win);
    }
    const plan = [];
    for (let node = best(0, 0); node; node = node.next) plan.push(...node.legs);
    return score(c, plan);
  }
  const trips = (c, extra) => c.slots.map((n, i) => n + (extra === i + 1 ? 1 : 0));
  const solve = (c, extra = 0) => search(c, trips(c, extra).map((n, i) => dayChoices(c, i + 1, n)));
  // Index 0 is the plan with today's trucks. Index d adds one truck on day d.
  function run(c) {
    const base = c.slots.map((n, i) => dayChoices(c, i + 1, n)), now = search(c, base);
    return [now, ...DAYS.map(d => {
      const r = search(c, base.map((v, i) => (i + 1 === d ? dayChoices(c, d, c.slots[i] + 1) : v)));
      // An equally good reshuffle is not a reason to change anyone's plan.
      return Math.abs(r.margin - now.margin) < EPS && r.tonnes === now.tonnes && r.km === now.km ? now : r;
    })];
  }
  /* Other goals, on the same trucks and with the same rules. Each one is solved exactly. Nothing here changes the normal plan, which is the first one.
     No goal may use a trip that loses money. worth: what the coordinator thinks it is worth to serve one more farmer, in rupees. */
  function goals(c, extra = 0, worth = 5000, only = null) {
    if (c.benchmark) return [];
    const plan = (aim, tail) => search(c, trips(c, extra).map((n, i) => dayChoices(c, i + 1, n, undefined, undefined, aim)), tail), money = plan(), SPARE = 2e7, FARMER = 2.6e8; // one farmer outweighs twelve spare days, and one spare day outweighs any harvest
    const moved = used => sum(c.lots.map((l, i) => (used >> i & 1 ? tonnes(l) : 0)));
    const make = { money: () => money, farmers: () => plan(s => s.margin + FARMER), deadline: () => plan((s, l, d) => s.margin + FARMER + (d < l.b ? SPARE : 0)),
      km: () => plan(s => s.margin - 1e9 * s.km, used => (moved(used) >= money.tonnes ? 0 : -1e17)), balance: () => plan(s => s.margin + worth) };
    return Object.keys(make).filter(id => !only || only.includes(id)).map(id => [id, make[id]()]).map(([id, r]) => ({ id, ...r, farmers: r.plan.length, spare: r.plan.filter(p => p[0] < c.lots.find(l => l.id === p[1]).b).length, checked: check(c, r, extra) }));
  }
  // Replays a plan against every rule without using the solver.
  function check(c, r, extra = 0) {
    const seen = new Set(), left = trips(c, extra), room = DAYS.map(d => ({ X: intake(c, d, 'X'), Y: intake(c, d, 'Y') }));
    for (const [d, id, j] of r.plan) {
      const l = c.lots.find(v => v.id === id);
      if (!l || seen.has(id) || !HUBS.includes(j) || !DAYS.includes(d) || d < l.a || d > l.b || blocks(c, l, j).length) return false;
      seen.add(id);
      if (--left[d - 1] < 0 || (room[d - 1][j] -= tonnes(l)) < 0) return false;
    }
    return Object.entries(score(c, r.plan)).every(([k, v]) => k === 'plan' || Math.abs(v - r[k]) < EPS);
  }

  // ---------- advice ----------
  const worth = (c, r) => (c.benchmark ? r.tonnes : r.margin);
  // best = days that share the largest useful gain (empty when no extra truck helps).
  function advise(c, results, skip = 0) {
    const gains = results.map(r => worth(c, r) - worth(c, results[0]));
    const open = DAYS.filter(d => d !== skip), top = Math.max(...open.map(d => gains[d]));
    const min = c.benchmark ? EPS : 0.5; // half a rupee: anything smaller is rounding, not advice
    return { gains, gain: top > min ? top : 0, best: top > min ? open.filter(d => gains[d] > min && top - gains[d] < min) : [] };
  }
  function changes(c, before, after) {
    const at = (r, id) => r.plan.find(p => p[1] === id) || null;
    return c.lots.map(l => ({ id: l.id, from: at(before, l.id), to: at(after, l.id) }))
      .filter(v => String(v.from) !== String(v.to));
  }
  // Why a field is not in a plan. Only states facts that can be read off the plan.
  function whyHeld(c, r, extra, l) {
    const open = HUBS.filter(j => !blocks(c, l, j).length);
    if (!open.length) {
      const both = HUBS.map(j => blocks(c, l, j));
      return { code: 'blocked', text: both[0][0] === both[1][0] ? both[0][0] + '.' : 'Neither hub can take it.' };
    }
    if (!c.benchmark && open.every(j => score(c, [[l.a, l.id, j]]).margin < -EPS))
      return { code: 'loss', text: 'Moving it would cost more than it earns.' };
    const have = trips(c, extra), left = have.map((n, i) => n - r.plan.filter(p => p[0] === i + 1).length);
    const days = DAYS.filter(d => d >= l.a && d <= l.b);
    if (days.every(d => !have[d - 1])) return { code: 'none', text: `No truck runs on ${dayText(l)}.` };
    if (days.every(d => left[d - 1] <= 0))
      return { code: 'trucks', text: days.some(d => !have[d - 1]) ? `No truck is free on ${dayText(l)}.` : `Every truck on ${dayText(l)} is already used in the best plan.` };
    return { code: 'intake', text: `On ${dayText(l)}, a free truck and enough space at a hub worth driving to never line up.` };
  }
  const dayText = l => (l.a === l.b ? `Day ${l.a}` : `Days ${l.a} to ${l.b}`);
  // Re-solve everything under a changed assumption and see whether the advice survives.
  function whatIfs(c, advice) {
    const tests = [
      ['Straw is 5 points wetter', x => x.lots.forEach(l => { l.moisture = Math.min(99, l.moisture + 5); })],
      ['Transport costs 20% more', x => { x.rate *= 1.2; x.fee *= 1.2; }],
      ['Product prices fall 15%', x => HUBS.forEach(j => { x.sites[j].price *= 0.85; })],
      ...DAYS.map(d => [`Rain stops all trucks on Day ${d}`, x => { x.slots[d - 1] = 0; }, d])
    ];
    return tests.map(([label, apply, skip = 0]) => {
      const x = JSON.parse(JSON.stringify(c)); apply(x);
      const results = run(x), a = advise(x, results, skip);
      const holds = advice.best.length ? advice.best.every(d => a.best.includes(d)) : !a.best.length;
      return { label, holds, best: a.best, gain: a.gain, tonnes: results[0].tonnes, margin: results[0].margin };
    });
  }
  // Simple rules a person might use, on the same trucks and hubs, for comparison.
  function rulesOfThumb(c) {
    const rules = {
      'Nearest field first': (l, j) => [km(l, j), l.b, -tonnes(l)],
      'Earliest deadline first': (l, j) => [l.b, -tonnes(l), km(l, j)],
      'Heaviest load first': (l, j) => [-tonnes(l), l.b, km(l, j)]
    };
    const less = (p, q) => { for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] < q[i]; return false; };
    return Object.entries(rules).map(([label, key]) => {
      const plan = [], used = new Set();
      for (const d of DAYS) {
        const room = { X: intake(c, d, 'X'), Y: intake(c, d, 'Y') };
        for (let n = c.slots[d - 1]; n > 0; n--) {
          let pick = null;
          for (const l of c.lots) for (const j of HUBS) {
            if (used.has(l.id) || d < l.a || d > l.b || tonnes(l) > room[j] || blocks(c, l, j).length) continue;
            if (!c.benchmark && score(c, [[d, l.id, j]]).margin < -EPS) continue;
            const k = key(l, j);
            if (!pick || less(k, pick.k)) pick = { k, l, j };
          }
          if (!pick) break;
          used.add(pick.l.id); room[pick.j] -= tonnes(pick.l); plan.push([d, pick.l.id, pick.j]);
        }
      }
      return { label, ...score(c, plan) };
    });
  }

  // ---------- harvest week: what is done, what went wrong, what to do next ----------
  // now: the day about to run (5 = finished). trucks: days with a booked extra truck. plan: trips promised but not yet run.
  // first: the plan as it was promised at the start, kept so that plan and outcome can be compared later.
  const startWeek = (extra, plan) => ({ now: 1, trucks: extra ? [extra] : [], done: [], problems: [], plan, first: plan });
  /* Problems. Each one only takes something away, so a new plan can never break a rule of the original numbers.
     On one day: rain (no truck runs), truck (one breaks down), hub (closed), space (the hub has only so many tonnes left).
     From the day of the report on: wet (straw measured wetter, one field or all), urgent (a field must be clear earlier), road (trips over so many km cannot run). */
  const PROBLEM = {
    rain: [], truck: [], hub: ['hub'], space: ['hub', 'tonnes'], wet: ['field', 'points'], urgent: ['field', 'by'], road: ['km']
  }, FROM_NOW = ['wet', 'urgent', 'road'];
  // One problem in words. Every page, the tools and the agent use these.
  function tell(p) {
    const hub = { X: 'Briquettes', Y: 'Compost' }[p.hub];
    return { rain: `Rain on Day ${p.day}`, truck: `One truck breaks down on Day ${p.day}`, hub: `${hub} closed on Day ${p.day}`, space: `${hub} has space for only ${p.tonnes} t on Day ${p.day}`, wet: `${p.field ? `Field ${p.field}` : 'All straw'} ${p.points} point${p.points === 1 ? '' : 's'} wetter`, urgent: `Field ${p.field} must be clear by Day ${p.by}`, road: `No trip over ${p.km} km` }[p.type];
  }
  function goodProblem(p) {
    const need = PROBLEM[p?.type]; if (!Object.hasOwn(PROBLEM, p?.type) || !DAYS.includes(p.day)) return false;
    const ok = { hub: HUBS.includes(p.hub), tonnes: Number.isInteger(p.tonnes) && p.tonnes >= 0 && p.tonnes <= 100, points: Number.isFinite(p.points) && p.points > 0 && p.points <= 50,
      by: DAYS.includes(p.by) && p.by >= p.day, km: Number.isFinite(p.km) && p.km >= 0 && p.km <= 500, field: IDS.includes(p.field) && p.field.length === 1 || (p.type === 'wet' && p.field === undefined) };
    return need.every(k => ok[k]) && Object.keys(p).every(k => k === 'type' || k === 'day' || need.includes(k));
  }
  // A problem can be reported when it can still happen and changes something: today or later, a truck that runs, a hub that is open.
  function canReport(c, w, p) {
    if (!goodProblem(p) || w.problems.length >= 20 || w.now > 4 || p.day < w.now || (FROM_NOW.includes(p.type) && p.day !== w.now)) return false;
    const x = remaining(c, w), l = x.lots.find(v => v.id === p.field), rain = w.problems.some(q => q.type === 'rain' && q.day === p.day);
    if (p.type === 'rain') return !rain;
    if (p.type === 'truck') return x.slots[p.day - 1] > 0;
    if (p.type === 'hub') return !rain && !w.problems.some(q => q.type === 'hub' && q.day === p.day && q.hub === p.hub);
    if (p.type === 'space') return !rain && p.tonnes < intake(x, p.day, p.hub);
    if (p.type === 'road') return p.km < x.radius;
    if (p.type === 'urgent') return !l.off && p.by < l.b;
    return p.field ? !l.off : x.lots.some(v => !v.off);
  }
  // The scenario that is left: past days, moved fields and everything that the problems took away are taken out.
  function remaining(c, w) {
    const x = JSON.parse(JSON.stringify(c)), hit = (type, d, hub) => w.problems.filter(p => p.type === type && p.day === d && p.hub === hub).length;
    x.slots = DAYS.map(d => (d < w.now || hit('rain', d) ? 0 : Math.max(0, c.slots[d - 1] + w.trucks.filter(n => n === d).length - hit('truck', d))));
    x.caps = c.caps.map((cap, i) => cap.map((v, h) => (hit('hub', i + 1, HUBS[h]) ? 0 : Math.min(v, ...w.problems.filter(p => p.type === 'space' && p.day === i + 1 && p.hub === HUBS[h]).map(p => p.tonnes)))));
    x.radius = Math.min(c.radius, ...w.problems.filter(p => p.type === 'road').map(p => p.km));
    x.lots.forEach(l => {
      l.moisture = Math.min(99, l.moisture + wetter(w, 4, l.id)); l.b = deadline(w, l);
      if (w.done.some(p => p[1] === l.id) || l.b < w.now) l.off = true; else l.a = Math.max(l.a, w.now);
      if (l.a > l.b) l.off = true; // it has to be clear before it is even ready
    });
    return x;
  }
  const wetter = (w, d, id) => sum(w.problems.filter(p => p.type === 'wet' && p.day <= d && (!p.field || p.field === id)).map(p => p.points));
  // Money of a whole harvest: a trip counts with the moisture that was known on its day.
  const tally = (c, w, plan) => score(c, plan, w.problems.some(p => p.type === 'wet') ? (d, id) => wetter(w, d, id) : undefined);
  // Promised trips that can no longer run as promised, or that would now lose money. If a day has too few trucks, or a hub too little space, all trips that share it are affected.
  function broken(c, w) {
    const x = remaining(c, w), lot = id => x.lots.find(l => l.id === id);
    return DAYS.flatMap(d => {
      const legs = w.plan.filter(p => p[0] === d), lost = legs.filter(p => d < lot(p[1]).a || d > lot(p[1]).b || blocks(x, lot(p[1]), p[2]).length || !intake(x, d, p[2]) || !x.slots[d - 1] || (w.problems.length && score(x, [p]).margin < -EPS));
      for (const j of HUBS) { const rest = legs.filter(p => p[2] === j && !lost.includes(p)); if (sum(rest.map(p => tonnes(lot(p[1])))) > intake(x, d, j)) lost.push(...rest); }
      return legs.length - lost.length > x.slots[d - 1] ? legs : legs.filter(p => lost.includes(p));
    });
  }
  // Index 0 is the best plan for the days left. Index d adds one more truck on day d (null when no truck can run that day, or when day d is not in more).
  function replan(c, w, more = DAYS) {
    const x = remaining(c, w), off = broken(c, w), firm = w.plan.filter(p => !off.includes(p));
    const day = (d, n) => dayChoices(x, d, n, w.plan, firm), base = x.slots.map((n, i) => day(i + 1, n));
    const now = search(x, base), open = d => more.includes(d) && d >= w.now && !w.problems.some(p => p.type === 'rain' && p.day === d);
    const results = [now, ...DAYS.map(d => (open(d) ? search(x, base.map((v, i) => (i + 1 === d ? day(d, x.slots[i] + 1) : v))) : null))];
    results.forEach((r, i) => { if (r && !check(x, r, i)) throw new Error('A new plan failed its own safety check.'); });
    const gains = results.map(r => (r ? r.margin - now.margin : 0)), top = Math.max(...gains);
    return { results: results.map(r => r && tally(c, w, [...w.done, ...r.plan])), gains, best: top >= 0.5 ? gains.findIndex(g => top - g < 0.5) : 0 };
  }
  // A new plan is offered when it earns more, or saves more of the farmers who were hit (off), than the trucks there are.
  const offered = (o, off, i) => !!o.results[i] && (!i || o.gains[i] >= .5 || off.filter(p => o.results[i].plan.some(q => q[1] === p[1])).length > off.filter(p => o.results[0].plan.some(q => q[1] === p[1])).length);
  // The day a field must really be clear: the farmer may have asked for an earlier one.
  const deadline = (w, l) => Math.min(l.b, ...w.problems.filter(p => p.type === 'urgent' && p.field === l.id).map(p => p.by));
  // Where one farmer stands. plan: the trips still ahead.
  function standing(c, w, plan, l) {
    const did = w.done.find(p => p[1] === l.id), leg = plan.find(p => p[1] === l.id);
    if (did) return { code: 'cleared', leg: did };
    if (l.off || tonnes(l) <= 0) return { code: 'out' };
    const b = deadline(w, l); if (leg) return { code: leg[0] === b ? 'tight' : 'safe', leg, spare: b - leg[0] };
    return { code: b < w.now ? 'missed' : 'none', left: b - w.now };
  }
  // Runs today's trips. The caller makes sure they are not broken first.
  const finishDay = w => ({ ...w, now: w.now + 1, done: [...w.done, ...w.plan.filter(p => p[0] === w.now)], plan: w.plan.filter(p => p[0] !== w.now) });
  // Saved weeks are replayed against every rule before use, like plans and scenarios.
  function validWeek(c, w) {
    try {
      const day = (v, top = 4) => Number.isInteger(v) && v >= 1 && v <= top, legs = a => Array.isArray(a) && a.every(p => Array.isArray(p) && p.length === 3 && day(p[0]) && IDS.includes(p[1]) && HUBS.includes(p[2]));
      if (c.benchmark || !day(w.now, 5) || !Array.isArray(w.trucks) || !w.trucks.every(d => day(d)) || w.trucks.length > 24 || !legs(w.done) || !legs(w.plan)) return false;
      if (!Array.isArray(w.problems) || w.problems.length > 20 || !w.problems.every(goodProblem) || (w.first !== undefined && !legs(w.first))) return false;
      if (w.done.some(p => p[0] >= w.now) || w.plan.some(p => p[0] < w.now)) return false;
      const all = { ...c, slots: DAYS.map(d => c.slots[d - 1] + w.trucks.filter(n => n === d).length) };
      return check(all, score(c, [...w.done, ...w.plan]));
    } catch { return false; }
  }
  function analyse(c) {
    const results = run(c), advice = advise(c, results);
    if (!results.every((r, i) => check(c, r, i))) throw new Error('A plan failed its own safety check.');
    return { results, advice, whatIfs: c.benchmark ? [] : whatIfs(c, advice), rules: rulesOfThumb(c) };
  }

  return { seed, validate, RULES, soilKept, tonnes, intake, blocks, score, solve, run, check, advise,
    changes, whyHeld, dayText, whatIfs, rulesOfThumb, analyse, startWeek, remaining, broken, replan, tally, deadline, wetter, goodProblem, tell, goals, PROBLEM, SOURCES, offered, standing, finishDay, validWeek, canReport, PROMISE, km, sum, DAYS, HUBS, IDS, CO2, TRUCK };
}
globalThis.createEngine = createEngine;
globalThis.Engine = createEngine();
if (typeof module !== 'undefined') module.exports = globalThis.Engine;
