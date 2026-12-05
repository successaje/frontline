// Frontline service worker: for each pinned site, resolve the release its TapeOut circuit approved
// (two independent X Layer RPC operators must agree), compare every piece of code the page runs
// against it, answer the wallet guard, and close the tab on any mismatch.
import { AgreementRpc } from './core/rpc.mjs';
import { XLAYER_MAINNET, localFork, gatewayUrl } from './core/config.mjs';
import { resolveRelease, compareResources } from './core/verify.mjs';
import { sha256Hex } from './core/abi.mjs';

const RELEASE_TTL = 60_000; // TAP-10 §11: do not cache resolution results longer than 60 s
const GATE_TIMEOUT = 20_000;

// ---------------------------------------------------------------- configuration
let configPromise = null;
function config() {
  return (configPromise ||= (async () => {
    const pins = await (await fetch(chrome.runtime.getURL('pins.json'))).json();
    let dev = null;
    try {
      dev = await (await fetch(chrome.runtime.getURL('dev-config.json'))).json();
    } catch {
      /* production build */
    }
    const net = dev
      ? localFork({ rpc: dev.network.rpc, frontlineFactory: dev.network.frontlineFactory })
      : { ...XLAYER_MAINNET, frontlineFactory: pins.frontlineFactory ? pins.frontlineFactory.toLowerCase() : null };
    const list = [...(pins.sites || []), ...((dev && dev.pins) || [])].map((p) => ({ ...p, origin: new URL(p.origin).origin }));
    const rpc = new AgreementRpc({ nodes: net.nodes, minOperators: net.minOperators, pinLag: net.pinLag ?? 2 });
    return { net, pins: list, rpc };
  })());
}
const pinFor = (cfg, url) => {
  try {
    const o = new URL(url).origin;
    return cfg.pins.find((p) => p.origin === o) || null;
  } catch {
    return null;
  }
};

// ---------------------------------------------------------------- releases
const releases = new Map();
function release(cfg, name) {
  const hit = releases.get(name);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.promise;
  const promise = resolveRelease(cfg.rpc, cfg.net, name);
  const entry = { at: Date.now(), ttl: RELEASE_TTL, promise };
  releases.set(name, entry);
  promise.catch(() => (entry.ttl = 5_000)); // retry failures soon
  return promise;
}

// ---------------------------------------------------------------- per-document state
const docs = new Map(); // `${tabId}:${documentId}` -> doc
const docKey = (sender) => `${sender.tab && sender.tab.id}:${sender.documentId || sender.url}`;

async function overrideActive(origin) {
  const k = `override:${origin}`;
  const o = (await chrome.storage.session.get(k))[k];
  return !!(o && o.until > Date.now());
}

async function ensureDoc(sender, url) {
  const key = docKey(sender);
  if (docs.has(key)) return docs.get(key);
  const cfg = await config();
  const pin = pinFor(cfg, url);
  if (!pin) return null;
  const d = {
    key,
    tabId: sender.tab.id,
    documentId: sender.documentId,
    url,
    pin,
    state: 'checking',
    reason: '',
    info: null,
    violations: [],
    seen: 0,
    docSeen: false,
    final: false,
    override: await overrideActive(pin.origin),
    waiters: [],
  };
  d.infoPromise = release(cfg, pin.name).then(
    (info) => (d.info = info),
    (e) => {
      settle(d, 'error', `${e.code ? `[${e.code}] ` : ''}${e.message}`);
      return null;
    },
  );
  for (const [k, old] of docs) if (old.tabId === d.tabId) docs.delete(k); // earlier documents in this tab
  docs.set(key, d);
  paint(d);
  return d;
}

function settle(d, state, reason = '') {
  if (d.state === 'mismatch') return; // a mismatch is final for this document
  d.state = state;
  d.reason = reason;
  paint(d);
  if (state !== 'checking') for (const w of d.waiters.splice(0)) w();
}

function waitFinal(d) {
  if (d.state !== 'checking') return Promise.resolve();
  return new Promise((res) => {
    d.waiters.push(res);
    setTimeout(res, GATE_TIMEOUT);
  });
}

function paint(d) {
  const look = {
    checking: ['…', '#8a8f98', 'Frontline: checking this site against its approved release'],
    verified: ['✓', '#1a7f37', `Frontline: matches approved release v${d.info && d.info.release.version} of ${d.pin.name}`],
    mismatch: ['!', '#cf222e', 'Frontline: this site does NOT match its approved release'],
    error: ['?', '#9a6700', `Frontline: could not verify (${d.reason})`],
  }[d.override && d.state !== 'verified' ? 'error' : d.state];
  chrome.action.setBadgeText({ tabId: d.tabId, text: look[0] }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId: d.tabId, color: look[1] }).catch(() => {});
  chrome.action.setTitle({ tabId: d.tabId, title: look[2] }).catch(() => {});
}

async function hashCrossOrigin(resources) {
  return Promise.all(
    resources.map(async (r) => {
      if (!r.crossOrigin) return r;
      try {
        const res = await fetch(r.url, { credentials: 'omit' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return { kind: r.kind, url: r.url, sha256: await sha256Hex(await res.arrayBuffer()) };
      } catch (e) {
        return { kind: r.kind, url: r.url, error: e.message };
      }
    }),
  );
}

async function check(d, resources, final) {
  await d.infoPromise;
  if (!d.info) return;
  const hashed = await hashCrossOrigin(resources);
  d.seen += hashed.length;
  const r = compareResources(d.info.manifest, hashed);
  if (!r.ok) {
    d.violations.push(...r.violations);
    settle(d, 'mismatch', r.violations[0].reason);
    if (!d.override) await block(d);
    return;
  }
  // nothing is verified until the document itself has been hashed and matched: an empty or partial
  // list of resources proves nothing about the page
  if (hashed.some((x) => x.kind === 'document' && x.sha256 && !x.error)) d.docSeen = true;
  if (final && d.docSeen) d.final = true;
  if (d.final && d.state === 'checking') settle(d, 'verified');
}

async function block(d) {
  const details = {
    url: d.url,
    origin: d.pin.origin,
    label: d.pin.label || d.pin.origin,
    name: d.pin.name,
    version: d.info.release.version,
    proposalId: d.info.release.proposalId,
    block: d.info.block.number,
    operators: d.info.operators,
    dev: d.info.dev,
    gateway: gatewayUrl(d.info.name, (await config()).net),
    violations: d.violations.slice(0, 20).map((v) => ({ kind: v.kind, url: v.url || null, reason: v.reason })),
    at: Date.now(),
  };
  await chrome.storage.session.set({ [`blocked:${d.tabId}`]: details });
  await chrome.tabs.update(d.tabId, { url: chrome.runtime.getURL(`blocked.html?tab=${d.tabId}`) }).catch(() => {});
}

function summary(d) {
  if (!d) return { state: 'unpinned' };
  const i = d.info;
  return {
    state: d.state,
    override: d.override,
    reason: d.reason,
    origin: d.pin.origin,
    label: d.pin.label,
    name: d.pin.name,
    checked: d.seen,
    violations: d.violations.slice(0, 10),
    release: i && i.release,
    policy: i && { summary: i.policy.summary, gates: i.policy.gateCount, checked: i.policy.checked },
    signers: i && i.signers,
    delay: i && i.delay,
    gate: i && i.gate,
    container: i && i.container,
    block: i && i.block,
    operators: i && i.operators,
    dev: i && i.dev,
  };
}

// ---------------------------------------------------------------- messages from our content script
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === 'hello' && sender.tab) {
      const d = await ensureDoc(sender, msg.url);
      return d ? { pinned: true, name: d.pin.name } : { pinned: false };
    }
    if (msg.type === 'observed' && sender.tab) {
      const d = await ensureDoc(sender, msg.url);
      if (!d) return { state: 'unpinned' };
      await check(d, msg.resources || [], !!msg.final);
      return { state: d.state, version: d.info && d.info.release.version, name: d.pin.name };
    }
    if (msg.type === 'popup') {
      const d = [...docs.values()].filter((x) => x.tabId === msg.tabId).pop();
      const cfg = await config();
      return { ...summary(d), network: cfg.net.name, pins: cfg.pins, factory: cfg.net.frontlineFactory };
    }
    if (msg.type === 'blocked-details') {
      return (await chrome.storage.session.get(`blocked:${msg.tabId}`))[`blocked:${msg.tabId}`] || null;
    }
    if (msg.type === 'override') {
      // the user read the warning and chose to continue: allow this origin for 10 minutes
      await chrome.storage.session.set({ [`override:${msg.origin}`]: { until: Date.now() + 10 * 60_000 } });
      return { ok: true };
    }
    return null;
  })().then(reply, (e) => reply({ error: e.message }));
  return true;
});

// ---------------------------------------------------------------- the wallet guard (page world, via Chrome)
chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  (async () => {
    if (!msg || msg.type !== 'gate' || !sender.tab) return { allow: false, reason: 'bad request' };
    const d = await ensureDoc(sender, sender.url);
    if (!d) return { allow: false, reason: 'this site is not pinned' };
    // look again right before signing: anything injected since the last report is checked now
    try {
      const fresh = await chrome.tabs.sendMessage(d.tabId, { type: 'rescan' }, d.documentId ? { documentId: d.documentId } : { frameId: 0 });
      if (fresh && fresh.resources) await check(d, fresh.resources, true);
    } catch {
      /* the observer may still be starting; fall through to the recorded state */
    }
    await waitFinal(d);
    if (d.override) return { allow: true, state: d.state, reason: 'user override' };
    if (d.state === 'verified') return { allow: true, state: 'verified' };
    if (d.state === 'checking') return { allow: false, state: 'checking', reason: 'verification did not finish in time' };
    return { allow: false, state: d.state, reason: d.reason || 'this page does not match its approved release' };
  })().then(reply, (e) => reply({ allow: false, reason: e.message }));
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  for (const [k, d] of docs) if (d.tabId === tabId) docs.delete(k);
  chrome.storage.session.remove(`blocked:${tabId}`).catch(() => {});
});
