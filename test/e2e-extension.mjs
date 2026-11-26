// End-to-end: real Chromium with the built extension, a stub wallet in the page, DemoSwap served by
// demo/server.mjs, and the release resolved from the local X Layer fork (scripts/dev-fork.mjs --keep).
//   node scripts/build-extension.mjs && node demo/server.mjs & node test/e2e-extension.mjs
import { chromium } from 'playwright';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXT = resolve(ROOT, 'extension/dist');
const ID = readFileSync(resolve(ROOT, 'extension/src/extension-id.txt'), 'utf8').trim();
const SITE = 'http://localhost:5173/';
const control = (m) => fetch(`http://localhost:5174/${m}`).then((r) => r.text());

// A minimal EIP-1193 wallet that records what it was asked to sign.
const STUB_WALLET = () => {
  const calls = [];
  const provider = {
    isStubWallet: true,
    async request({ method, params }) {
      calls.push({ method, params });
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return ['0x1111111111111111111111111111111111111111'];
      if (method === 'eth_chainId') return '0xc4';
      if (method === 'eth_sendTransaction') return '0x' + 'fe'.repeat(32);
      return null;
    },
    on() {},
    removeListener() {},
  };
  Object.defineProperty(window, '__walletCalls', { value: calls });
  Object.defineProperty(window, '__rawRequest', { value: provider.request });
  window.ethereum = provider;
};

const profile = mkdtempSync(join(tmpdir(), 'frontline-e2e-'));
// Use CHROME_PATH, or Playwright's own Chromium (npx playwright install chromium)
const ctx = await chromium.launchPersistentContext(profile, {
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' }),
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
let failures = 0;
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`  ✔ ${name}`);
  } catch (e) {
    failures++;
    console.log(`  ✘ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
  }
};

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  assert.ok(sw.url().startsWith(`chrome-extension://${ID}/`), `extension id ${sw.url()}`);
  await ctx.addInitScript(STUB_WALLET);
  console.log(`extension ${ID} loaded`);

  await control('restore');
  await step('honest release: page verifies, swap reaches the wallet', async () => {
    const page = await ctx.newPage();
    await page.goto(SITE);
    await page.waitForSelector('frontline-badge', { state: 'attached', timeout: 15_000 });
    await page.click('#connect');
    await page.click('#swap');
    await page.waitForFunction(() => /Swap sent/.test(document.getElementById('log').textContent), null, { timeout: 15_000 });
    const calls = await page.evaluate(() => window.__walletCalls.map((c) => c.method));
    assert.ok(calls.includes('eth_sendTransaction'), `wallet calls: ${calls}`);
    const tx = await page.evaluate(() => window.__walletCalls.find((c) => c.method === 'eth_sendTransaction').params[0].to);
    assert.equal(tx, '0x000000000000000000000000000000000000d3e0');
    await page.close();
  });

  await step('pages only ever see the guarded provider', async () => {
    const page = await ctx.newPage();
    await page.goto(SITE);
    await page.waitForSelector('frontline-badge', { state: 'attached', timeout: 15_000 });
    const r = await page.evaluate(() => {
      const before = window.ethereum.request !== window.__rawRequest;
      // a wallet (or a script) re-installing the provider later is wrapped too
      const fresh = { request: async () => 'raw' };
      Object.defineProperty(window, 'ethereum', { value: fresh, configurable: true });
      return { before, after: window.ethereum.request !== fresh.request, stub: window.ethereum !== fresh };
    });
    assert.deepEqual(r, { before: true, after: true, stub: true });
    await page.close();
  });

  await control('hijack');
  await step('hijacked domain: tab is replaced by the block page, nothing reaches the wallet', async () => {
    const page = await ctx.newPage();
    const navs = [];
    page.on('framenavigated', (f) => f === page.mainFrame() && navs.push(f.url()));
    await page.goto(SITE);
    // try to swap as fast as a user could; the drainer's request must be held, then the tab blocked
    await page.click('#swap', { timeout: 3_000 }).catch(() => {});
    await page.waitForURL(`chrome-extension://${ID}/blocked.html*`, { timeout: 15_000 });
    await page.waitForFunction(() => document.querySelectorAll('#violations li').length > 0, null, { timeout: 5_000 });
    const text = await page.textContent('#violations');
    assert.match(text, /connect-helper/);
    assert.match(await page.getAttribute('#deweb', 'href'), /^https:\/\/1-2-\d+\.tapekit\.org\/$/);
    console.log(`    block page lists: ${text.replace(/\s+/g, ' ').trim().slice(0, 160)}`);
    await page.screenshot({ path: resolve(ROOT, 'docs/blocked-page.png') });
    await page.close();
  });

  await step('hijacked domain: a signing request made before the verdict is refused', async () => {
    const page = await ctx.newPage();
    await page.goto(SITE, { waitUntil: 'commit' });
    const result = await page
      .evaluate(async () => {
        await new Promise((r) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
        try {
          await window.ethereum.request({ method: 'personal_sign', params: ['0x68656c6c6f', '0x1111111111111111111111111111111111111111'] });
          return { signed: true, calls: window.__walletCalls.map((c) => c.method) };
        } catch (e) {
          return { signed: false, message: e.message, code: e.code, calls: window.__walletCalls.map((c) => c.method) };
        }
      })
      .catch((e) => ({ navigatedAway: true, message: e.message }));
    // either the guard refused it, or the tab was blocked while it was held: never signed
    assert.notEqual(result.signed, true, JSON.stringify(result));
    if (result.calls) assert.ok(!result.calls.includes('personal_sign'), 'wallet saw personal_sign');
    console.log(`    ${result.navigatedAway ? 'request held until the tab was blocked' : `refused: ${result.message}`}`);
    await page.close();
  });

  await control('restore');
  await step('after restore: verified again', async () => {
    const page = await ctx.newPage();
    await page.goto(SITE);
    await page.waitForSelector('frontline-badge', { state: 'attached', timeout: 15_000 });
    await page.screenshot({ path: resolve(ROOT, 'docs/verified-page.png') });
    await page.close();
  });

  await step('popup reports the release and the rule', async () => {
    const page = await ctx.newPage();
    await page.goto(SITE);
    await page.waitForSelector('frontline-badge', { state: 'attached', timeout: 15_000 });
    const popup = await ctx.newPage();
    // the popup reads the active tab; open it as a page and point it at the DemoSwap tab
    await popup.goto(`chrome-extension://${ID}/popup.html`);
    const status = await sw.evaluate(async () => {
      const [t] = await chrome.tabs.query({ url: 'http://localhost:5173/*' });
      return t && t.id;
    });
    const s = await popup.evaluate((tabId) => chrome.runtime.sendMessage({ type: 'popup', tabId }), status);
    assert.equal(s.state, 'verified');
    assert.ok(s.policy.summary.some((l) => /any 2 of 3/.test(l)), JSON.stringify(s.policy));
    await popup.close();
    await page.close();
  });
} finally {
  await control('restore').catch(() => {});
  await ctx.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : 'all e2e checks passed');
process.exit(failures ? 1 : 0);
