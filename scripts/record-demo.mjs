// Records the hackathon demo video from the real product: the web app, the extension, DemoSwap
// and the X Layer fork, with on-screen captions and a visible cursor. Narrate over the result.
//
//   npm run demo                 # terminal 1: fork + DemoSwap
//   npm run app                  # terminal 2: web app on :5180
//   CHROME_PATH=... node scripts/record-demo.mjs
//
// Writes .frontline/video/frontline-demo.mp4 (1920x1080, under 3 minutes). It publishes a new release
// on the fork, so restart `npm run demo` afterwards for a clean v1.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '.frontline/video');
const APP = 'http://localhost:5180';
const SITE = 'http://localhost:5273/';
const NAME = JSON.parse(readFileSync(resolve(ROOT, 'deployments/fork.json'), 'utf8')).name;
const GATE = `/console/${NAME}`;
const EXT = resolve(ROOT, 'extension/dist');
// Chrome's screencast captures the CSS viewport, so record a 16:9 viewport and upscale to 1080p.
const SIZE = { width: 1440, height: 810 };
const exe = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
const control = (m) => fetch(`http://localhost:5274/${m}`).then((r) => r.text());
const rpc = (method, params = []) =>
  fetch('http://127.0.0.1:8545', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then((r) => r.json());

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ overlays: captions, title card, cursor
const OVERLAY = () => {
  if (window.top !== window || window.__fl) return;
  const css = `
    .fl-cap{position:fixed;left:50%;bottom:28px;transform:translate(-50%,12px);z-index:2147483646;max-width:1000px;
      padding:14px 22px;border-radius:14px;background:rgba(12,14,20,.88);color:#fff;backdrop-filter:blur(8px);
      font:500 21px/1.35 'Geist Variable',Geist,ui-sans-serif,system-ui,-apple-system,sans-serif;letter-spacing:-.01em;
      box-shadow:0 12px 40px rgba(0,0,0,.35);opacity:0;transition:opacity .35s,transform .35s;text-align:center;pointer-events:none}
    .fl-cap.on{opacity:1;transform:translate(-50%,0)}
    .fl-cap.top{bottom:auto;top:64px}
    .fl-cap b{color:#9db4ff;font-weight:600}
    .fl-title{position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;
      gap:18px;background:#0e1016;color:#fff;font-family:'Geist Variable',Geist,ui-sans-serif,system-ui,sans-serif;transition:opacity .6s;pointer-events:none}
    .fl-title h1{margin:0;font-size:64px;letter-spacing:-.04em;font-weight:650}
    .fl-title p{margin:0;font-size:24px;color:#aab3c2}
    .fl-cursor{position:fixed;left:0;top:0;z-index:2147483647;width:22px;height:22px;margin:-3px 0 0 -3px;pointer-events:none;
      transition:transform .06s linear,opacity .2s;opacity:0}
    .fl-cursor.seen{opacity:1}
    .fl-cursor.down svg{transform:scale(.85)}`;
  const mount = () => {
    const style = document.createElement('style');
    style.textContent = css;
    document.documentElement.append(style);
    const cap = document.createElement('div');
    cap.className = 'fl-cap';
    const cur = document.createElement('div');
    cur.className = 'fl-cursor';
    cur.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 9.5-6.6 1.4L16 20l-3 1.4-3.5-7.2L4 18z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.append(cap, cur);
    addEventListener('mousemove', (e) => {
      cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      cur.classList.add('seen');
    }, true);
    addEventListener('mousedown', () => cur.classList.add('down'), true);
    addEventListener('mouseup', () => cur.classList.remove('down'), true);
    window.__fl = {
      caption(html, top) {
        cap.classList.remove('on');
        setTimeout(() => {
          if (!html) return;
          cap.innerHTML = html;
          cap.classList.toggle('top', !!top);
          cap.classList.add('on');
        }, html && cap.textContent ? 250 : 0);
      },
      title(h, p, ms) {
        const t = document.createElement('div');
        t.className = 'fl-title';
        t.innerHTML = `<svg width="72" height="72" viewBox="0 0 32 32"><path fill="#5b7cfa" d="M8 4.5h16A1.5 1.5 0 0 1 25.5 6v8.5a9.5 9.5 0 0 1-19 0V6A1.5 1.5 0 0 1 8 4.5z"/><circle fill="#5b7cfa" cx="16" cy="27.6" r="2.1"/><path fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" d="m11.4 13.4 3.2 3.2 6-6.3"/></svg><h1>${h}</h1><p>${p}</p>`;
        document.documentElement.append(t);
        setTimeout(() => (t.style.opacity = '0'), ms);
        setTimeout(() => t.remove(), ms + 700);
      },
    };
  };
  if (document.documentElement) mount();
  else addEventListener('DOMContentLoaded', mount, { once: true });
};

const STUB_WALLET = () => {
  const provider = {
    async request({ method }) {
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x1111111111111111111111111111111111111111'];
      if (method === 'eth_chainId') return '0xc4';
      if (method === 'eth_sendTransaction') return '0x' + '9a'.repeat(32);
      return null;
    },
    on() {},
    removeListener() {},
  };
  window.ethereum = provider;
};

// ------------------------------------------------------------------ helpers
const wait = (page, ms) => page.waitForTimeout(ms);
async function ensureOverlay(page) {
  await page.evaluate(`(${OVERLAY.toString()})()`).catch(() => {});
}
async function say(page, html, ms = 3000, top = false) {
  await ensureOverlay(page);
  await page.evaluate(([h, t]) => window.__fl && window.__fl.caption(h, t), [html, top]);
  if (ms) await wait(page, ms);
}
async function point(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) return;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 22 });
  await wait(page, 220);
}
async function click(page, locator, after = 600) {
  await point(page, locator);
  await locator.click();
  await wait(page, after);
}
async function smoothScroll(page, y, ms = 1200) {
  await page.evaluate(
    ([to, dur]) =>
      new Promise((done) => {
        const from = scrollY;
        const t0 = performance.now();
        const step = (t) => {
          const k = Math.min(1, (t - t0) / dur);
          scrollTo(0, from + (to - from) * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
    [y, ms],
  );
}
async function scrollToEl(page, locator, offset = 90, ms = 1200) {
  const y = await locator.evaluate((el, off) => el.getBoundingClientRect().top + scrollY - off, offset)
  await smoothScroll(page, Math.max(0, y), ms)
}
async function connectAs(page, who) {
  const header = page.getByRole('banner');
  const menu = header.getByRole('button', { name: /0x/ });
  if (await menu.isVisible().catch(() => false)) {
    await click(page, menu, 300);
    await click(page, page.getByRole('menuitem', { name: 'Disconnect' }), 400);
  }
  await click(page, header.getByRole('button', { name: 'Connect' }), 700);
  await click(page, page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${who} \\(dev\\)`) }), 900);
}
async function appContext(browser) {
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE }, colorScheme: 'dark' });
  await ctx.addInitScript(OVERLAY);
  return ctx;
}
async function finish(ctx, name) {
  const page = ctx.pages()[0];
  const video = page.video();
  await ctx.close();
  const p = await video.path();
  renameSync(p, join(OUT, `${name}.webm`));
}

// ------------------------------------------------------------------ scenes
const WINDOW = [`--window-size=${SIZE.width},${SIZE.height}`]
const browser = await chromium.launch({ ...exe, headless: true, args: WINDOW });

// A: the problem, and the rule
{
  const ctx = await appContext(browser);
  const page = await ctx.newPage();
  await page.goto(APP + '/', { waitUntil: 'networkidle' });
  await page.evaluate(() => window.__fl.title('Frontline', 'DeFi frontends that can’t be hijacked', 2800));
  await wait(page, 3400);
  await say(page, 'Attackers drain DeFi users by taking over the <b>website</b>, not the contracts.', 3800);
  await scrollToEl(page, page.getByRole('heading', { name: 'Registrar-level DNS hijack' }), 420, 1600);
  await say(page, 'Oct 31, 2026: a registrar hijack sent users of several protocols to a drainer kit.', 4000);
  await page.goto(APP + '/designer', { waitUntil: 'networkidle' });
  await wait(page, 900);
  await say(page, 'Frontline makes every release pass an on-chain <b>TapeOut circuit</b> on X Layer.', 3400, true);
  await say(page, 'This rule: <b>2 of 3 signers</b> after a 48-hour delay, all 3 can skip it, and a guardian can always veto.', 4400, true);
  const sim = page.getByRole('group', { name: 'Circuit inputs' });
  await say(page, 'It compiles to 19 NAND gates. Flip an input and watch the signal travel through them.', 0, true);
  await click(page, sim.getByRole('button', { name: /Bob approves/ }), 1500);
  await click(page, sim.getByRole('button', { name: /Bob approves/ }), 1300);
  await click(page, sim.getByRole('button', { name: /Guardian veto/ }), 1500);
  await click(page, sim.getByRole('button', { name: /Guardian veto/ }), 1200);
  // select the gate that decides the output, Figma style: the inspector explains it
  const lamp = page.locator('[data-node="-1"]');
  await click(page, lamp, 600);
  await say(page, 'Select any part to see what it does and which inputs decide it.', 3000, true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await wait(page, 500);
  await say(page, 'Small enough to check on <b>all 32 inputs</b>, so users can read exactly what the rule allows.', 0, true);
  await page.keyboard.press('r');
  await wait(page, 5000);
  await say(page, '');
  await finish(ctx, 'a');
}

// B: what users see (the extension; a wallet can run the same check natively)
{
  const profile = mkdtempSync(join(tmpdir(), 'frontline-rec-'));
  await control('restore');
  const ctx = await chromium.launchPersistentContext(profile, {
    ...exe,
    headless: true,
    viewport: SIZE,
    recordVideo: { dir: OUT, size: SIZE },
    args: [...WINDOW, `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.addInitScript(STUB_WALLET);
  await ctx.addInitScript(OVERLAY);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(SITE);
  await say(page, 'Users: on a protected site, the wallet waits until the page matches its approved release.', 0);
  await page.waitForSelector('frontline-badge', { state: 'attached', timeout: 20_000 });
  await wait(page, 2400);
  await click(page, page.getByRole('button', { name: 'Connect wallet' }), 500);
  await say(page, 'Verified, so the swap reaches the wallet as usual.', 0);
  await click(page, page.getByRole('button', { name: 'Swap' }), 2600);
  await control('hijack');
  await say(page, 'Now the domain is <b>hijacked</b>: same URL, same look, a drainer script injected.', 4200);
  await page.reload();
  await page.waitForURL(/blocked\.html/, { timeout: 20_000 });
  await wait(page, 600);
  await say(page, 'Frontline closes the tab <b>before anything is signed</b>, and shows exactly what changed.', 5000);
  await point(page, page.locator('#violations li').nth(1));
  await wait(page, 1200);
  await point(page, page.locator('#deweb'));
  await say(page, 'One click opens the verified copy, served byte for byte from X Layer DeWEB.', 4200);
  await say(page, '');
  await control('restore');
  const video = page.video();
  await ctx.close();
  renameSync(await video.path(), join(OUT, 'b.webm'));
  rmSync(profile, { recursive: true, force: true });
}

// C: what teams do (the release console), then the insider case, then the business
{
  const build = mkdtempSync(join(tmpdir(), 'frontline-build-'));
  cpSync(join(ROOT, 'demo/site'), build, { recursive: true });
  const css = join(build, 'assets/style.7c1e04.css');
  writeFileSync(css, readFileSync(css, 'utf8').replace('--accent: #1f6feb;', '--accent: #0f9d6b;'));
  const evil = mkdtempSync(join(tmpdir(), 'frontline-evil-'));
  cpSync(join(ROOT, 'demo/hijacked'), evil, { recursive: true });

  const ctx = await appContext(browser);
  const page = await ctx.newPage();
  await page.goto(APP + GATE, { waitUntil: 'networkidle' });
  await say(page, 'Teams: every release goes through the gate that holds the circuit.', 3200);
  await click(page, page.getByRole('link', { name: 'New release' }).first(), 900);
  await connectAs(page, 'Alice');
  await say(page, 'Alice drops the new build. Every file is hashed in the browser.', 0);
  await page.locator('input[type=file]').setInputFiles(build);
  await page.getByText('1 changed').waitFor()
  await wait(page, 1200);
  await scrollToEl(page, page.getByRole('heading', { name: 'What changes' }), 100, 900);
  await say(page, 'Signers see exactly what changed, and approve two hashes that commit to every byte.', 3400);
  const version = await page.getByLabel('Version').inputValue();
  await click(page, page.getByRole('button', { name: `Propose release v${version}` }), 0);
  await page.getByRole('heading', { name: `Release v${version} proposed` }).waitFor({ timeout: 30_000 });
  await wait(page, 1400);
  await click(page, page.getByRole('link', { name: /Open proposal/ }), 1200);
  await say(page, 'One approval is not enough: the circuit needs one more.', 3000);
  await connectAs(page, 'Bob');
  await click(page, page.getByRole('button', { name: 'Approve as Bob' }), 0);
  await page.getByText('In delay').first().waitFor({ timeout: 30_000 });
  await say(page, 'Two of three. Now the 48-hour delay runs, while a guardian can still veto.', 3400);
  await rpc('evm_increaseTime', [48 * 3600 + 5]);
  await rpc('evm_mine');
  await say(page, '48 hours later…', 1800);
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('Matches on-chain eval').waitFor({ timeout: 30_000 });
  await say(page, 'These exact bits go to the circuit’s <b>eval</b> on X Layer. The drawing matches the chain.', 4200);
  await click(page, page.getByRole('button', { name: 'Execute' }), 700);
  await click(page, page.getByRole('dialog').getByRole('button', { name: 'Execute' }), 0);
  await page.getByText('Executed').first().waitFor({ timeout: 30_000 });
  await wait(page, 1500);
  await page.goto(APP + GATE + '/releases', { waitUntil: 'networkidle' });
  await say(page, 'Approved bytes are uploaded to the DeWEB container. Nothing else can be written there.', 0);
  await click(page, page.getByRole('button', { name: /^Upload \d+ chunk/ }), 0);
  await page.getByText('Complete').waitFor({ timeout: 60_000 });
  await wait(page, 2200);

  await page.goto(APP + GATE + '/releases/new', { waitUntil: 'networkidle' });
  await say(page, 'And an insider with one stolen key? Alice’s key proposes the drainer build…', 0);
  await page.locator('input[type=file]').setInputFiles(evil);
  await page.getByText(/changed/).first().waitFor();
  const v2 = await page.getByLabel('Version').inputValue();
  await wait(page, 1200);
  await click(page, page.getByRole('button', { name: `Propose release v${v2}` }), 0);
  await page.getByRole('link', { name: /Open proposal/ }).waitFor({ timeout: 30_000 });
  await click(page, page.getByRole('link', { name: /Open proposal/ }), 900);
  await connectAs(page, 'Guardian');
  await say(page, '…the guardian’s watchtower flags an unknown build during the delay, and vetoes it.', 0);
  await click(page, page.getByRole('button', { name: 'Veto as guardian' }), 700);
  await click(page, page.getByRole('dialog').getByRole('button', { name: 'Veto proposal' }), 0);
  await page.getByText('A guardian vetoed this proposal.').waitFor({ timeout: 30_000 });
  await wait(page, 2600);

  await page.goto(APP + '/#pricing', { waitUntil: 'networkidle' });
  await smoothScroll(page, await page.evaluate(() => document.getElementById('pricing').getBoundingClientRect().top + scrollY - 40), 10);
  await wait(page, 600);
  await say(page, 'Protocols pay monthly per frontend. Open source to run yourself.', 3400);
  await say(page, 'The ask: <b>OKX Wallet runs this check natively</b>, so every user is protected with nothing to install.', 4800);
  await say(page, '');
  await wait(page, 600);
  await finish(ctx, 'c');
  rmSync(build, { recursive: true, force: true });
  rmSync(evil, { recursive: true, force: true });
}
await browser.close();

// ------------------------------------------------------------------ edit: trim the blank start, fade, join
const parts = ['a', 'b', 'c'].map((n) => join(OUT, `${n}.webm`));
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const filters = [];
const inputs = [];
parts.forEach((f, i) => {
  const d = dur(f);
  const start = 0.6;
  inputs.push('-i', f);
  filters.push(
    `[${i}:v]trim=start=${start},setpts=PTS-STARTPTS,fps=30,scale=1920:1080:flags=lanczos,format=yuv420p,fade=t=in:st=0:d=0.35,fade=t=out:st=${(d - start - 0.4).toFixed(2)}:d=0.4[v${i}]`,
  );
});
filters.push(`${parts.map((_, i) => `[v${i}]`).join('')}concat=n=${parts.length}:v=1:a=0[out]`);
const mp4 = join(OUT, 'frontline-demo.mp4');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', mp4]);
console.log(`${mp4}  ${dur(mp4).toFixed(1)} s`);
for (const f of readdirSync(OUT)) if (f.endsWith('.webm')) console.log(`  segment ${f}: ${dur(join(OUT, f)).toFixed(1)} s`);
