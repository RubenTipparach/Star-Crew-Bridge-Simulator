/* Play the bridge room mockup across devices on one network: a TV, a main screen, and a phone or laptop at each station.
 * It serves the page and passes each screen's messages to all the others. It holds no rules: one of the screens hosts the
 * simulation (docs/mockups/lib/bridge-room-link.js). For a trusted home network only; there is no password.
 * Run: node tools/bridge-room/lan.mjs [port]   then open the address it prints on every device. */
import http from 'node:http';
import os from 'node:os';
import { readFileSync } from 'node:fs';
const port = Number(process.argv[2] || 8080), page = new URL('../../docs/mockups/bridge-room.html', import.meta.url), screens = new Map();
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), id = url.searchParams.get('id') || '';
  if (req.method === 'POST' && url.pathname === '/send') {
    let body = ''; req.setEncoding('utf8');
    req.on('data', d => { body += d; if (body.length > 2e5) req.destroy(); });
    req.on('end', () => { if (!/[\r\n]/.test(body)) for (const [k, r] of screens) if (k !== id) r.write(`data: ${body}\n\n`); res.writeHead(204).end(); });
  } else if (url.pathname === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); res.write(': open\n\n'); screens.set(id, res); req.on('close', () => { if (screens.get(id) === res) screens.delete(id); });
  } else if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(readFileSync(page, 'utf8').replace('<head>', '<head><script>window.BRIDGE_LAN=1</script>')); } else res.writeHead(404).end();
}).listen(port, () => {
  const at = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address);
  console.log('Open one of these on every screen:'); for (const a of ['localhost', ...at]) console.log(`  http://${a}:${port}`);
});
