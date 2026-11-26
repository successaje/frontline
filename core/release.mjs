// Release building (Node): hash a frontend build, write the canonical manifest, split every file
// into SiteRegistry chunks and commit to them with a Merkle root the gate checks uploads against.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep, extname } from 'node:path';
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
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

export const contentTypeOf = (path) => TYPES[extname(path).toLowerCase()] || 'application/octet-stream';
export const sha256Hex = (buf) => '0x' + createHash('sha256').update(buf).digest('hex');

function walk(dir, base = dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (name === '.DS_Store' || name.startsWith('.git')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, base, out);
    else out.push(relative(base, p).split(sep).join('/'));
  }
  return out;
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

/**
 * Build a release from a directory.
 * @returns {{ manifest, manifestBytes, manifestSha256, files: Array<{path, contentType, data, sha256}> }}
 */
export function buildRelease(dir, { name, version, origins = [], spaFallback = true, build = undefined }) {
  if (!Number.isInteger(version) || version < 1) throw new Error('version must be a positive integer');
  const paths = walk(dir);
  if (!paths.includes('index.html')) throw new Error(`${dir} has no index.html`);
  const files = [];
  const entries = {};
  const inline = new Set();
  for (const p of paths) {
    if (p.startsWith('frontline/')) throw new Error(`reserved path in build: ${p}`);
    const data = readFileSync(join(dir, p));
    if (data.length === 0) throw new Error(`empty file: ${p}`);
    if (data.length > CHUNK_MAX * MAX_CHUNKS) throw new Error(`file too large for SiteRegistry: ${p}`);
    const contentType = contentTypeOf(p);
    const sha256 = sha256Hex(data);
    files.push({ path: p, contentType, data, sha256 });
    entries['/' + p] = { sha256, size: data.length, type: contentType };
    if (contentType.startsWith('text/html')) for (const s of inlineScripts(data.toString('utf8'))) inline.add(sha256Hex(Buffer.from(s, 'utf8')));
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
  const manifestBytes = Buffer.from(canonicalJson(manifest), 'utf8');
  const manifestSha256 = sha256Hex(manifestBytes);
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

/** Split files into chunks and build the sorted-pair Merkle tree the gate verifies. */
export function buildUploadPlan(files) {
  const chunks = [];
  // the manifest and hashed assets first, index.html files last: the site flips to the new
  // release only when its entry page lands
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
  const proofOf = (leaf) => {
    let idx = leaves.indexOf(leaf);
    const proof = [];
    for (let l = 0; l < layers.length - 1; l++) {
      const layer = layers[l];
      const sib = idx ^ 1;
      if (sib < layer.length) proof.push(layer[sib]);
      idx >>= 1;
    }
    return proof;
  };
  for (const c of chunks) c.proof = proofOf(c.leaf);
  return { root, chunks };
}

function rank(path) {
  if (path.startsWith(RELEASE_DIR)) return 0;
  if (path === 'index.html' || path.endsWith('/index.html') || path.endsWith('.html')) return 2;
  return 1;
}

export function verifyProof(leaf, proof, root) {
  let h = leaf;
  for (const p of proof) h = hashPair(h, p);
  return h === root;
}
