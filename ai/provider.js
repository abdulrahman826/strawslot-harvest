/* The only file that talks to a language model. Any service with an OpenAI-style "chat completions" address works, hosted or local.
   To use a different kind of service, replace ask() and keep what it returns. */
'use strict';
function settings(env = process.env) {
  const url = (env.AI_BASE_URL || '').trim().replace(/\/+$/, ''), model = (env.AI_MODEL || '').trim(), key = (env.AI_API_KEY || '').trim();
  let local = false; try { const u = new URL(url); local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname); if (u.protocol !== 'https:' && !local) return null; } catch { return null; }
  return model && (key || local) ? { url, model, key, local } : null; // a key never travels over plain http, except inside this computer
}
const { setTimeout: wait } = require('node:timers/promises');
async function ask(cfg, messages, tools, signal) {
  const body = JSON.stringify({ model: cfg.model, messages, tools: tools.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } })), tool_choice: 'auto' });
  for (let turn = 0; ; turn++) {
    const r = await fetch(cfg.url + '/chat/completions', { method: 'POST', signal, redirect: 'error', headers: { 'content-type': 'application/json', ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}) }, body });
    if (r.ok) {
      let m; try { m = (await r.json())?.choices?.[0]?.message; } catch (e) { signal?.throwIfAborted(); throw new Error('The AI service sent something that is not an answer.'); }
      if (!m || typeof m !== 'object') throw new Error('The AI service sent an empty answer.');
      const calls = (Array.isArray(m.tool_calls) ? m.tool_calls : []).filter(t => t?.function).map(t => { let args = null; try { args = JSON.parse(t.function.arguments || '{}'); } catch { /* reported to the model as a bad argument */ } return { id: t.id, name: t.function?.name, args }; });
      return { message: m, calls }; // the message goes back unchanged: some services hide state in it
    }
    await r.body?.cancel();
    if (turn < 2 && (r.status === 429 || r.status >= 500)) { await wait(Math.min(8000, 1000 * (Number(r.headers.get('retry-after')) || 2 ** turn)), undefined, { signal }); continue; }
    throw new Error(r.status === 401 || r.status === 403 ? 'The AI service refused the key.' : r.status === 404 ? 'The AI service does not know this model or address.' : r.status === 429 ? 'The AI service is busy or its free limit is used up.' : `The AI service answered with error ${r.status}.`);
  }
}
module.exports = { settings, ask };
