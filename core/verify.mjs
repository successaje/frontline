// Frontline verification: resolve a protocol's on-chain name to its circuit-approved release, then
// compare what a domain actually served against that release. Zero dependencies; runs in the
// extension service worker and in Node (CLI, monitors, CI).

import { SEL, IMPL_SLOT, encodeCall, decode, sameAddr, sha256Hex, fromHex } from './abi.mjs';
import { ChainError } from './rpc.mjs';
import { parseName } from './config.mjs';
import { analyze, describe } from './policy.mjs';

export const RELEASE_DIR = 'frontline/releases/';
const READ_SEGMENT = 98_304;
const MAX_MANIFEST = 2_000_000;

const fail = (code, message, detail) => {
  throw new ChainError(code, message, detail);
};

async function callDecode(rpc, pinned, to, sel, argTypes, args, retTypes) {
  const data = await rpc.call(to, encodeCall(sel, argTypes, args), pinned);
  return decode(retTypes, data);
}

async function tryCall(rpc, pinned, to, sel, argTypes, args, retTypes) {
  try {
    return await callDecode(rpc, pinned, to, sel, argTypes, args, retTypes);
  } catch (e) {
    if (e.code === 'call-reverted') return null;
    throw e;
  }
}

async function readFile(rpc, pinned, site, container, path) {
  const info = await callDecode(rpc, pinned, site, SEL.fileInfo, ['address', 'string'], [container, path], [
    'uint256',
    'string',
    'bytes32',
    'uint256',
    'uint256',
  ]);
  const [size, contentType, sha256, updatedAt, chunkCount] = info;
  if (chunkCount === 0n) return null;
  const n = Number(size);
  if (n > MAX_MANIFEST) fail('too-large', `${path} is ${n} bytes`);
  let bytes;
  if (n <= READ_SEGMENT) {
    [bytes] = await callDecode(rpc, pinned, site, SEL.read, ['address', 'string'], [container, path], ['bytes']);
  } else {
    const parts = [];
    for (let off = 0; off < n; off += READ_SEGMENT) {
      const [part] = await callDecode(rpc, pinned, site, SEL.readRange, ['address', 'string', 'uint256', 'uint256'], [
        container,
        path,
        off,
        READ_SEGMENT,
      ], ['bytes']);
      parts.push(part);
    }
    bytes = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
    let o = 0;
    for (const p of parts) {
      bytes.set(p, o);
      o += p.length;
    }
  }
  return { size: n, contentType, sha256, updatedAt: Number(updatedAt), bytes };
}

const policyCache = new Map();

async function readPolicy(rpc, pinned, cpu, id) {
  const [nIn, nOut, nState, gateCount] = await callDecode(rpc, pinned, cpu, SEL.circuitInfo, ['uint256'], [id], [
    'uint256',
    'uint256',
    'uint256',
    'uint256',
  ]);
  const [netlist] = await callDecode(rpc, pinned, cpu, SEL.netlist, ['uint256'], [id], ['bytes']);
  const key = (await sha256Hex(netlist)) + `:${nIn}:${nOut}`;
  if (!policyCache.has(key)) {
    let analysis = null;
    let summary;
    let checked = false;
    try {
      if (nState !== 0n) throw new Error('stateful circuit');
      const r = analyze({ netlist, nIn: Number(nIn), nOut: Number(nOut) });
      analysis = { properties: r.properties, cases: r.cases, vectors: r.vectors, gates: r.gates };
      summary = describe(r);
      checked = true;
    } catch (e) {
      summary = [`The policy circuit could not be checked exhaustively: ${e.message}.`];
    }
    policyCache.set(key, { analysis, summary, checked });
  }
  return { cpu, id, nIn: Number(nIn), nOut: Number(nOut), nState: Number(nState), gateCount: Number(gateCount), ...policyCache.get(key) };
}

export const RESOLVE_STEPS = Object.freeze([
  { id: 'pin', label: 'Pin a block that independent operators agree on' },
  { id: 'circuit', label: 'Resolve the on-chain name to its circuit' },
  { id: 'gate', label: 'Confirm a Frontline gate holds the circuit' },
  { id: 'store', label: 'Check the DeWEB site store is the audited version' },
  { id: 'release', label: 'Read the release the circuit approved' },
  { id: 'policy', label: 'Check the release rule on every input' },
  { id: 'manifest', label: 'Match the manifest against its approved hash' },
]);

/**
 * Resolve an on-chain name to the release its circuit approved.
 * `onStep(id, detail)` is called as each step in RESOLVE_STEPS completes.
 * Throws ChainError with a status code when the site is not Frontline-governed or anything fails closed.
 */
export async function resolveRelease(rpc, net, nameInput, { onStep = () => {} } = {}) {
  const name = parseName(nameInput, net);
  if (!name) fail('bad-name', `not an X Layer on-chain name: ${nameInput}`);
  if (!net.frontlineFactory) fail('not-configured', 'no FrontlineFactory is pinned for this network');
  const pinned = await rpc.pin();
  onStep('pin', { block: pinned.number, operators: rpc.operators });

  const [count] = await callDecode(rpc, pinned, net.tapeFactory, SEL.cpuCount, [], [], ['uint256']);
  if (BigInt(name.cpuIndex) >= count) fail('no-such-cpu', `processor ${name.cpuIndex} does not exist`);
  const [cpu] = await callDecode(rpc, pinned, net.tapeFactory, SEL.cpuAt, ['uint256'], [name.cpuIndex], ['address']);
  const [container] = await callDecode(rpc, pinned, net.opener, SEL.accountOf, ['address', 'uint256'], [cpu, name.id], ['address']);
  const owner = await tryCall(rpc, pinned, cpu, SEL.ownerOf, ['uint256'], [name.id], ['address']);
  if (!owner) fail('no-such-token', `circuit #${name.id} does not exist on processor ${name.cpuIndex}`);
  const holder = owner[0];
  onStep('circuit', { cpu, id: name.id.toString(), container });

  // the holder must be a genuine Frontline gate, governing exactly this circuit
  const [isGate] = await callDecode(rpc, pinned, net.frontlineFactory, SEL.isGate, ['address'], [holder], ['bool']);
  if (!isGate) fail('not-governed', `${name.canonical} is held by ${holder}, which is not a Frontline gate`, { holder });
  const gate = holder;
  const [[idCpu], [idId], [gContainer], [governed]] = await Promise.all([
    callDecode(rpc, pinned, gate, SEL.identityCpu, [], [], ['address']),
    callDecode(rpc, pinned, gate, SEL.identityId, [], [], ['uint256']),
    callDecode(rpc, pinned, gate, SEL.container, [], [], ['address']),
    callDecode(rpc, pinned, gate, SEL.governed, [], [], ['bool']),
  ]);
  if (!governed || !sameAddr(idCpu, cpu) || idId !== name.id || !sameAddr(gContainer, container))
    fail('not-governed', 'gate does not govern this circuit');
  onStep('gate', { gate });

  // the site store must still run an implementation this client accepts (fail closed)
  const slot = await rpc.storageAt(net.siteRegistry, IMPL_SLOT, pinned);
  const impl = '0x' + slot.slice(-40);
  if (!net.siteRegistryImpls.some((a) => sameAddr(a, impl))) fail('store-changed', `SiteRegistry implementation ${impl} is not pinned`);
  onStep('store', { implementation: impl });

  const cur = await tryCall(rpc, pinned, gate, SEL.currentRelease, [], [], [
    'uint256',
    'uint256',
    'bytes32',
    'bytes32',
    'uint256',
    'uint256',
  ]);
  if (!cur) fail('no-release', `${name.canonical} has no approved release yet`);
  const [index, version, manifestSha256, uploadRoot, approvedAt, proposalId] = cur;
  onStep('release', { version: Number(version), proposalId: Number(proposalId) });

  const [[policyCpu], [policyId], [signers], [delay]] = await Promise.all([
    callDecode(rpc, pinned, gate, SEL.policyCpu, [], [], ['address']),
    callDecode(rpc, pinned, gate, SEL.policyId, [], [], ['uint256']),
    callDecode(rpc, pinned, gate, SEL.signers, [], [], ['address[]']),
    callDecode(rpc, pinned, gate, SEL.delay, [], [], ['uint256']),
  ]);
  const policy = await readPolicy(rpc, pinned, policyCpu, policyId);
  if (policy.nIn !== signers.length + 2) policy.summary.push('WARNING: the policy circuit does not match the signer count.');
  onStep('policy', { checked: policy.checked, gates: policy.gateCount });

  const path = `${RELEASE_DIR}${version}.json`;
  const file = await readFile(rpc, pinned, net.siteRegistry, container, path);
  if (!file) fail('manifest-missing', `${path} has not been uploaded to the container yet`);
  const got = await sha256Hex(file.bytes);
  if (got !== manifestSha256 || file.sha256 !== manifestSha256 || file.bytes.length !== file.size)
    fail('manifest-mismatch', `${path} does not match the approved hash`, { got, want: manifestSha256 });
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(file.bytes));
  } catch {
    fail('manifest-mismatch', 'manifest is not valid JSON');
  }
  if (manifest.frontline !== 1 || BigInt(manifest.version) !== version) fail('manifest-mismatch', 'manifest version mismatch');
  onStep('manifest', { sha256: manifestSha256, files: Object.keys(manifest.files || {}).length });

  return {
    name: name.canonical,
    chainId: net.chainId,
    network: net.name,
    dev: !!net.dev,
    block: pinned,
    operators: rpc.operators,
    cpu,
    cpuIndex: name.cpuIndex,
    circuitId: name.id.toString(),
    container,
    gate,
    release: {
      index: Number(index),
      version: Number(version),
      manifestSha256,
      uploadRoot,
      approvedAt: Number(approvedAt),
      proposalId: Number(proposalId),
    },
    signers,
    delay: Number(delay),
    policy: { ...policy, id: policy.id.toString() },
    manifest,
  };
}

// ---------------------------------------------------------------- page comparison

const EXT = /\.[a-z0-9]{1,8}$/i;

/** Map a served URL to its manifest key, or null if it belongs to no approved origin. */
export function manifestKey(manifest, url) {
  const u = new URL(url);
  const origins = (manifest.origins || []).map((o) => new URL(o).origin);
  if (!origins.includes(u.origin)) return null;
  let p;
  try {
    p = decodeURIComponent(u.pathname);
  } catch {
    return '\u0000bad';
  }
  if (p.endsWith('/')) p += 'index.html';
  return p;
}

/**
 * Compare observed resources with the approved manifest.
 * observed: [{ kind: 'document'|'script'|'style'|'worker'|'inline-script', url?, sha256 }]
 */
export function compareResources(manifest, observed) {
  const violations = [];
  const files = manifest.files || {};
  const inline = new Set(manifest.inlineScripts || []);
  let checked = 0;
  for (const r of observed) {
    checked++;
    if (r.kind === 'inline-script') {
      if (!inline.has(r.sha256)) violations.push({ ...r, reason: 'inline script is not in the approved release' });
      continue;
    }
    if (r.error) {
      violations.push({ ...r, reason: `could not be read for checking (${r.error})` });
      continue;
    }
    let key = manifestKey(manifest, r.url);
    let entry;
    if (key === null) {
      // cross-origin: allowed only if the release lists the exact URL
      entry = files[r.url];
      if (!entry) {
        violations.push({ ...r, reason: 'loaded from an origin the release does not approve' });
        continue;
      }
    } else {
      entry = files[key];
      if (!entry && r.kind === 'document' && !EXT.test(key)) entry = files[key + '/index.html'];
      if (!entry && r.kind === 'document' && manifest.spaFallback) entry = files[manifest.entry || '/index.html'];
      if (!entry) {
        violations.push({ ...r, reason: 'not part of the approved release' });
        continue;
      }
    }
    if (entry.sha256 !== r.sha256) violations.push({ ...r, reason: 'content differs from the approved release', want: entry.sha256 });
  }
  return { ok: violations.length === 0, checked, violations };
}

/** Node / CLI helper: fetch a page and its scripts and styles, hash them, compare. */
export async function verifyUrl(info, url, { fetch: f = globalThis.fetch } = {}) {
  const observed = [];
  const res = await f(url, { redirect: 'follow' });
  const docBytes = new Uint8Array(await res.arrayBuffer());
  observed.push({ kind: 'document', url: res.url || url, sha256: await sha256Hex(docBytes) });
  const html = new TextDecoder().decode(docBytes);
  const base = res.url || url;
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>|<link\b([^>]*)>/gi;
  let m;
  const refs = [];
  while ((m = re.exec(html))) {
    if (m[3] !== undefined) {
      const rel = /\brel\s*=\s*["']?([^"'\s>]+)/i.exec(m[3]);
      const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(m[3]);
      if (rel && href && /^(stylesheet|modulepreload|preload)$/i.test(rel[1]) && !/\bas\s*=\s*["']?(font|image)/i.test(m[3]))
        refs.push({ kind: rel[1].toLowerCase() === 'stylesheet' ? 'style' : 'script', url: new URL(href[1], base).href });
      continue;
    }
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[1]);
    if (src) refs.push({ kind: 'script', url: new URL(src[1], base).href });
    else if (m[2].length) observed.push({ kind: 'inline-script', sha256: await sha256Hex(new TextEncoder().encode(m[2])) });
  }
  for (const r of refs) {
    try {
      const rr = await f(r.url);
      observed.push({ ...r, sha256: await sha256Hex(new Uint8Array(await rr.arrayBuffer())) });
    } catch (e) {
      observed.push({ ...r, error: e.message });
    }
  }
  return { url, observed, ...compareResources(info.manifest, observed) };
}

export { fromHex };
