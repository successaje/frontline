// Serves DemoSwap on one origin. A control port flips what that same origin serves, to simulate
// a registrar/DNS hijack: same domain, same look, different bytes.
//   node demo/server.mjs [--port 5273] [--control 5274]
//   curl localhost:5274/hijack   |   curl localhost:5274/restore
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const port = Number(arg('port', 5273));
const control = Number(arg('control', 5274));
const here = fileURLToPath(new URL('.', import.meta.url));
let mode = process.argv.includes('--hijacked') ? 'hijacked' : 'site';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const root = join(here, mode);
  const file = normalize(join(root, p));
  if (!file.startsWith(root)) return res.writeHead(400).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    if (!extname(p)) { // SPA fallback
      const body = await readFile(join(root, 'index.html'));
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
      return res.end(body);
    }
    res.writeHead(404).end('not found');
  }
}).listen({ port, host: '::', ipv6Only: false }, () => console.log(`DemoSwap on http://localhost:${port} (serving ${mode})`));

createServer((req, res) => {
  if (req.url === '/hijack') mode = 'hijacked';
  else if (req.url === '/restore') mode = 'site';
  res.writeHead(200, { 'content-type': 'text/plain' }).end(`serving ${mode}\n`);
  console.log(`now serving ${mode}`);
}).listen({ port: control, host: '::', ipv6Only: false }, () => console.log(`control on http://localhost:${control}/hijack | /restore`));
