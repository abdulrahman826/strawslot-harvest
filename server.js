/* Serves StrawSlot on this computer and lets the page ask the AI adviser. It holds the key, so the browser never sees it.
   Start: node server.js   Settings: see .env.example */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const E = require('./engine.js'); require('./assets/rain.js');
const P = require('./predict.js')(E, globalThis.RAIN), provider = require('./ai/provider.js'), { advise } = require('./ai/agent.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const PAGES = ['plan', 'harvest', 'fields', 'money', 'fires'], HEAD = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer' };
// Only these files are public. Settings, tests and the server itself are not.
const FILES = new Set(['index.html', 'style.css', 'engine.js', 'predict.js', 'map.js', 'week.js', 'fires.js', 'ai.js', 'app.js', ...fs.readdirSync(path.join(__dirname, 'assets')).map(f => 'assets/' + f)]);

// Nothing from the browser is trusted: the scenario, the harvest and the weather go through the same checks as in the app.
function context(b) {
  const bad = m => { throw Object.assign(new Error(m), { status: 400 }); };
  if (!b || typeof b !== 'object') bad('Send a scenario.');
  const v = E.validate(b.scenario); if (!v.ok || v.scenario.benchmark) bad('The scenario has a mistake in it.');
  if (!PAGES.includes(b.page)) bad('Unknown page.');
  if (!Number.isInteger(b.shown) || b.shown < 0 || b.shown > 4) bad('Unknown option.');
  const week = b.week ?? null; if (week && (!E.validWeek(v.scenario, week) || week.now > 4)) bad('The harvest does not fit the scenario, or is over.');
  const weather = P.weather(b.weather); if (!weather) bad('The weather settings have a mistake in them.');
  if (b.field !== undefined && !/^[A-L]$/.test(b.field)) bad('Unknown field.');
  if (b.question !== undefined && (typeof b.question !== 'string' || !b.question.trim() || b.question.length > 300)) bad('Ask a question of 300 characters at most.');
  return { scenario: v.scenario, week, weather, page: b.page, shown: b.shown, field: b.field, question: b.question?.trim(), example: JSON.stringify(v.scenario) === JSON.stringify(E.seed()) };
}
async function body(req) {
  let size = 0; const parts = [];
  const big = () => { throw Object.assign(new Error('Too much data.'), { status: 413 }); };
  for await (const p of req) { if ((size += p.length) > 5e6) big(); if (size <= 100000) parts.push(p); } // reads a little too much, so that the page gets the answer
  if (size > 100000) big();
  try { return JSON.parse(Buffer.concat(parts)); } catch { throw Object.assign(new Error('That is not JSON.'), { status: 400 }); }
}

function createServer({ cfg = provider.settings(), ask = (m, t, signal) => provider.ask(cfg, m, t, signal), timeout = 90000, perMinute = 20 } = {}) {
  let busy = 0, recent = [];
  const send = (res, status, data) => { res.writeHead(status, { ...HEAD, 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  return http.createServer(async (req, res) => {
    try {
      const port = req.socket.localPort, hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
      if (!hosts.includes(req.headers.host)) return send(res, 403, { error: 'Open StrawSlot on this computer.' }); // stops other sites that point their name here
      if (!URL.canParse(req.url, 'http://localhost')) return send(res, 400, { error: 'Bad address.' });
      const url = new URL(req.url, 'http://localhost'), name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (name === 'api/ai' && req.method === 'GET') return send(res, 200, { ready: !!cfg, model: cfg?.model || null, local: !!cfg?.local });
      if (name === 'api/ai' && req.method === 'POST') {
        if (!hosts.map(h => 'http://' + h).includes(req.headers.origin) || !/^application\/json\b/.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'Only the StrawSlot page can ask.' });
        if (!cfg) return send(res, 503, { error: 'No AI model is set up.' });
        const ctx = context(await body(req)), now = Date.now(); recent = recent.filter(t => now - t < 60000);
        if (busy >= 2 || recent.length >= perMinute) return send(res, 429, { error: 'Too many questions at once. Try again in a minute.' });
        recent.push(now); busy++;
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('The AI took too long.')), timeout); res.on('close', () => stop.abort(new Error('The page went away.')));
        res.writeHead(200, { ...HEAD, 'content-type': 'application/x-ndjson' });
        const line = v => { if (!res.writableEnded) res.write(JSON.stringify(v) + '\n'); };
        try {
          const r = await advise({ ask: (m, t) => ask(m, t, stop.signal), E, P, ctx, onStep: step => line({ step }) }); line({ done: { ...r, model: cfg.model } });
        } catch (e) { const why = stop.signal.aborted ? stop.signal.reason : e; console.error('AI:', why.message); line({ error: why.cause || why.message === 'fetch failed' ? 'The AI service cannot be reached.' : why.message }); }
        finally { clearTimeout(timer); busy--; res.end(); }
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method) || !FILES.has(name)) return send(res, 404, { error: 'Not found.' });
      const data = await fs.promises.readFile(path.join(__dirname, name));
      res.writeHead(200, { ...HEAD, 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'content-length': data.length }); res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) { if (!e.status) console.error(e); if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Something went wrong on the server.' }); else res.end(); }
  });
}
module.exports = { createServer, context };
if (require.main === module) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* no .env file: the planner runs without AI */ }
  const port = +process.env.PORT || 8123, cfg = provider.settings();
  createServer({ cfg }).listen(port, '127.0.0.1', () => console.log(`StrawSlot: http://localhost:${port}\nAI adviser: ${cfg ? `${cfg.model}${cfg.local ? ', on this computer' : ''}` : 'off. Copy .env.example to .env and fill it in. The planner works without it.'}`));
}
