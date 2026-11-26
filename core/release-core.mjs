// Release building, environment-neutral: runs in browsers (the Frontline console) and in Node
// (the CLI). Hashes a frontend build into the canonical manifest, splits every file into
// SiteRegistry chunks and commits to them with the Merkle root FrontlineGate checks uploads against.

import { encodeAbiParameters, keccak256, concat, toHex } from 'viem';

export const CHUNK_MAX = 24_000;
export const MAX_CHUNKS = 350;
export const RELEASE_DIR = 'frontline/releases/';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

const extOf = (path) => {
  const m = /\.[^./]+$/.exec(path);
  return m ? m[0].toLowerCase() : '';
};
export const contentTypeOf = (path) => TYPES[extOf(path)] || 'application/octet-stream';

const hex = (buf) => '0x' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256Hex(bytes) {
  return hex(await globalThis.crypto.subtle.digest('SHA-256', bytes));
}

/** Inline <script> bodies, exactly as the DOM exposes them through `textContent`. */
export function inlineScripts(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    if (m[2].length === 0) continue;
    out.push(m[2].replace(/\r\n?/g, '\n')); // the HTML parser normalizes newlines before textContent
  }
  return out;
}

/** Deterministic JSON: keys sorted at every level, no whitespace. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .filter((k) => value[k] !== undefined)
        .map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value);
}

/** Normalize a build-relative path ("./assets\\a.js" -> "assets/a.js") and reject unsafe ones. */
export function normalizePath(p) {
  const s = String(p).replace(/\\/g, '/').replace(/^\.?\/+/, '');
  if (!s || s.split('/').some((seg) => seg === '' || seg === '.' || seg === '..') || /[\u0000-\u001f\u007f]/.test(s))
    throw new Error(`unsafe path: ${p}`);
  return s;
}

const IGNORED = /(^|\/)(\.DS_Store|Thumbs\.db|\.git(\/|$))/;

/**
 * Build a release from in-memory files.
 * @param {{path: string, data: Uint8Array}[]} input
 * @param {{name: string, version: number, origins?: string[], spaFallback?: boolean, build?: object}} opts
 */
export async function buildReleaseFromFiles(input, { name, version, origins = [], spaFallback = true, build = undefined }) {
  if (!Number.isInteger(version) || version < 1) throw new Error('version must be a positive integer');
  const files = [];
  const entries = {};
  const inline = new Set();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const sorted = input
    .map((f) => ({ path: normalizePath(f.path), data: f.data }))
    .filter((f) => !IGNORED.test(f.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if (!sorted.some((f) => f.path === 'index.html')) throw new Error('the build has no index.html at its root');
  for (const { path, data } of sorted) {
    if (path.startsWith('frontline/')) throw new Error(`reserved path in build: ${path}`);
    if (data.length === 0) throw new Error(`empty file: ${path}`);
    if (data.length > CHUNK_MAX * MAX_CHUNKS) throw new Error(`file too large for SiteRegistry: ${path}`);
    const contentType = contentTypeOf(path);
    const sha256 = await sha256Hex(data);
    files.push({ path, contentType, data, sha256 });
    entries['/' + path] = { sha256, size: data.length, type: contentType };
    if (contentType.startsWith('text/html'))
      for (const s of inlineScripts(decoder.decode(data))) inline.add(await sha256Hex(encoder.encode(s)));
  }
  const manifest = {
    frontline: 1,
    name,
    version,
    origins,
    entry: '/index.html',
    spaFallback,
    files: entries,
    inlineScripts: [...inline].sort(),
    build,
  };
  const manifestBytes = encoder.encode(canonicalJson(manifest));
  const manifestSha256 = await sha256Hex(manifestBytes);
  files.push({ path: `${RELEASE_DIR}${version}.json`, contentType: 'application/json', data: manifestBytes, sha256: manifestSha256 });
  return { manifest, manifestBytes, manifestSha256, files };
}

const LEAF_PARAMS = [
  { type: 'string' },
  { type: 'string' },
  { type: 'bytes32' },
  { type: 'uint32' },
  { type: 'uint32' },
  { type: 'uint32' },
  { type: 'bytes32' },
];

/** Same as FrontlineGate.uploadLeaf. */
export function uploadLeaf({ path, contentType, fileSha256, fileSize, chunkIndex, chunkCount, data }) {
  const inner = keccak256(
    encodeAbiParameters(LEAF_PARAMS, [path, contentType, fileSha256, fileSize, chunkIndex, chunkCount, keccak256(toHex(data))]),
  );
  return keccak256(inner);
}

const hashPair = (a, b) => (BigInt(a) < BigInt(b) ? keccak256(concat([a, b])) : keccak256(concat([b, a])));

function rank(path) {
  if (path.startsWith(RELEASE_DIR)) return 0;
  if (path.endsWith('.html')) return 2;
  return 1;
}

/** Split files into chunks and build the sorted-pair Merkle tree the gate verifies. */
export function buildUploadPlan(files) {
  const chunks = [];
  // the manifest and hashed assets first, HTML last: the site flips to the new release only when
  // its entry page lands
  const ordered = [...files].sort((a, b) => rank(a.path) - rank(b.path) || (a.path < b.path ? -1 : 1));
  for (const f of ordered) {
    const n = Math.max(1, Math.ceil(f.data.length / CHUNK_MAX));
    for (let i = 0; i < n; i++) {
      const data = f.data.subarray(i * CHUNK_MAX, (i + 1) * CHUNK_MAX);
      const c = { path: f.path, contentType: f.contentType, fileSha256: f.sha256, fileSize: f.data.length, chunkIndex: i, chunkCount: n, data };
      c.leaf = uploadLeaf(c);
      chunks.push(c);
    }
  }
  const leaves = [...new Set(chunks.map((c) => c.leaf))].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  const layers = [leaves];
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? hashPair(prev[i], prev[i + 1]) : prev[i]);
    layers.push(next);
  }
  const root = layers[layers.length - 1][0];
  const index = new Map(leaves.map((l, i) => [l, i]));
  const proofOf = (leaf) => {
    let idx = index.get(leaf);
    const proof = [];
    for (let l = 0; l < layers.length - 1; l++) {
      const sib = idx ^ 1;
      if (sib < layers[l].length) proof.push(layers[l][sib]);
      idx >>= 1;
    }
    return proof;
  };
  for (const c of chunks) c.proof = proofOf(c.leaf);
  return { root, chunks };
}

export function verifyProof(leaf, proof, root) {
  let h = leaf;
  for (const p of proof) h = hashPair(h, p);
  return h === root;
}
