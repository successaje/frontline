// Builds extension/dist (load it with chrome://extensions -> Load unpacked).
//   node scripts/build-extension.mjs          dev build: includes src/dev-config.json (local fork) if present
//   node scripts/build-extension.mjs --prod   production build: X Layer mainnet, pins.json only
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = resolve(ROOT, 'extension/src');
const DIST = resolve(ROOT, 'extension/dist');
const prod = process.argv.includes('--prod');

rmSync(DIST, { recursive: true, force: true });
mkdirSync(resolve(DIST, 'core'), { recursive: true });

const id = readFileSync(resolve(SRC, 'extension-id.txt'), 'utf8').trim();
const key = readFileSync(resolve(SRC, 'public-key.txt'), 'utf8').trim();
const pins = JSON.parse(readFileSync(resolve(SRC, 'pins.json'), 'utf8'));
const dev = !prod && existsSync(resolve(SRC, 'dev-config.json')) ? JSON.parse(readFileSync(resolve(SRC, 'dev-config.json'), 'utf8')) : null;

// only pinned origins get the page-to-extension channel the wallet guard uses
const origins = [...(pins.sites || []), ...((dev && dev.pins) || [])].map((p) => new URL(p.origin));
const matches = [...new Set(origins.map((u) => `${u.protocol}//${u.hostname}/*`))];
if (!matches.length) matches.push('https://frontline.invalid/*'); // Chrome requires at least one entry

const manifest = JSON.parse(readFileSync(resolve(SRC, 'manifest.json'), 'utf8'));
manifest.key = key;
manifest.externally_connectable.matches = matches;
if (dev) manifest.name = 'Frontline (local fork)';
writeFileSync(resolve(DIST, 'manifest.json'), JSON.stringify(manifest, null, 2));

for (const f of ['background.js', 'observer.js', 'blocked.html', 'blocked.js', 'popup.html', 'popup.js', 'ui.css', 'pins.json']) copyFileSync(resolve(SRC, f), resolve(DIST, f));
writeFileSync(resolve(DIST, 'guard.js'), readFileSync(resolve(SRC, 'guard.js'), 'utf8').replace('__EXTENSION_ID__', id));
if (dev) copyFileSync(resolve(SRC, 'dev-config.json'), resolve(DIST, 'dev-config.json'));
mkdirSync(resolve(DIST, 'fonts'), { recursive: true });
for (const [from, to] of [
  ['app/node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'geist.woff2'],
  ['app/node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2', 'geist-mono.woff2'],
]) {
  if (existsSync(resolve(ROOT, from))) copyFileSync(resolve(ROOT, from), resolve(DIST, 'fonts', to));
}
for (const f of ['abi.mjs', 'rpc.mjs', 'config.mjs', 'verify.mjs', 'policy.mjs', 'netlist.mjs']) copyFileSync(resolve(ROOT, 'core', f), resolve(DIST, 'core', f));

// icons: a shield with a check, drawn into an RGBA buffer
function png(size) {
  const px = Buffer.alloc(size * size * 4);
  const s = size / 128;
  const inShield = (x, y) => {
    const cx = 64, top = 10, bottom = 120, half = 50;
    if (y < top || y > bottom) return false;
    const t = (y - top) / (bottom - top);
    const w = t < 0.55 ? half : half * Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2));
    return Math.abs(x - cx) <= w;
  };
  const onCheck = (x, y) => {
    const d = (ax, ay, bx, by) => {
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
      return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
    };
    return Math.min(d(40, 64, 57, 82), d(57, 82, 90, 46)) < 8;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const X = (x + 0.5) / s, Y = (y + 0.5) / s, i = (y * size + x) * 4;
      if (!inShield(X, Y)) continue;
      const c = onCheck(X, Y) ? [255, 255, 255] : [20, 92, 209];
      px.set([...c, 255], i);
    }
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [16, 48, 128]) writeFileSync(resolve(DIST, `icon${n}.png`), png(n));

console.log(`built extension/dist (${prod ? 'production, X Layer mainnet' : dev ? 'dev, local fork' : 'X Layer mainnet'}); id ${id}`);
console.log(`  pinned: ${origins.map((u) => u.origin).join(', ') || 'none'}`);
