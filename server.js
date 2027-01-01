/* Optional. Serves StrawSlot's files on this computer, for browsers or tools that want an address. The app also opens by double-click.
   Start: node server.js   Another port: set PORT. There is nothing else here: no keys, no outside calls, no data kept. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
// Only the files that the page uses are public. Tests, notes and the server itself are not.
const list = dir => fs.readdirSync(path.join(__dirname, dir)).map(f => `${dir}/${f}`);
const FILES = new Set(['index.html', 'style.css', 'engine.js', 'predict.js', 'ready.js', 'map.js', 'week.js', 'records.js', 'fires.js', 'ai.js', 'app.js', 'explore.js', ...list('ai'), ...list('assets')]);
const HEAD = { 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer' };

const createServer = () => http.createServer(async (req, res) => {
  const end = (status, text) => { res.writeHead(status, { ...HEAD, 'content-type': 'text/plain; charset=utf-8' }); res.end(text); };
  try {
    const port = req.socket.localPort; if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host)) return end(403, 'Open StrawSlot on this computer.'); // stops other sites that point their name here
    const name = req.url.split('?')[0].slice(1) || 'index.html'; if (!['GET', 'HEAD'].includes(req.method) || !FILES.has(name)) return end(404, 'Not found.');
    const data = await fs.promises.readFile(path.join(__dirname, name));
    res.writeHead(200, { ...HEAD, 'content-type': TYPES[path.extname(name)] || 'application/octet-stream', 'content-length': data.length }); res.end(req.method === 'HEAD' ? undefined : data);
  } catch (e) { console.error(e); if (!res.headersSent) end(500, 'Something went wrong on the server.'); else res.end(); }
});
module.exports = { createServer };
if (require.main === module) { const port = +process.env.PORT || 8123; createServer().listen(port, '127.0.0.1', () => console.log(`StrawSlot: http://localhost:${port}`)); }
