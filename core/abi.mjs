// Minimal, zero-dependency ABI encoding for the handful of calls the verifier makes.
// Runs unchanged in browsers, extension service workers and Node.

export const SEL = Object.freeze({
  cpuCount: '0xa94da8a7',
  cpuAt: '0x4bc7cbbd',
  isCPU: '0x5f5a364f',
  accountOf: '0x0c1905e5',
  isOpened: '0x8b508494',
  ownerOf: '0x6352211e',
  name: '0x06fdde03',
  circuitInfo: '0x084d60f1',
  netlist: '0x3fc4be56',
  eval: '0x934d06ea',
  fileInfo: '0x6c609107',
  read: '0xccaa7afb',
  readRange: '0x15a4cae2',
  isContainerLive: '0xdcca979e',
  isGate: '0xd033bcf9',
  governed: '0x7da53637',
  identityCpu: '0x173435f5',
  identityId: '0xe92b5a0d',
  container: '0x90e534a7',
  currentRelease: '0xfcfb9a6d',
  policyCpu: '0x808427ca',
  policyId: '0xee89ef3a',
  signers: '0x46f0975a',
  delay: '0x6a42b8f8',
  proposalCount: '0xda35c664',
  releaseCount: '0xb8d08db2',
  isApproved: '0x7910867b',
  inputsOf: '0xf309c0ba',
  INPUT_LAYOUT: '0x99eaf8f9',
  isGuardian: '0x0c68ba21',
  proposal: '0x30326c17',
  signerEpoch: '0x5b814063',
});

export const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

const strip = (h) => (h.startsWith('0x') ? h.slice(2) : h);
const word = (hex) => strip(hex).padStart(64, '0');
const utf8 = new TextEncoder();
const utf8d = new TextDecoder('utf-8', { fatal: false });

export function toHex(bytes) {
  let s = '0x';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

export function fromHex(hex) {
  const h = strip(hex);
  if (h.length % 2) throw new Error('odd hex');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(2 * i, 2), 16);
  return out;
}

function encodeDynamic(bytes) {
  const len = word(bytes.length.toString(16));
  const body = strip(toHex(bytes));
  return len + body.padEnd(Math.ceil(body.length / 64) * 64, '0');
}

/** Encode call data. types: 'address' | 'uint256' | 'bool' | 'bytes32' | 'string' | 'bytes'. */
export function encodeCall(selector, types = [], values = []) {
  let head = '';
  let tail = '';
  const headSize = 32 * types.length;
  types.forEach((t, i) => {
    const v = values[i];
    if (t === 'string' || t === 'bytes') {
      head += word((headSize + tail.length / 2).toString(16));
      tail += encodeDynamic(t === 'string' ? utf8.encode(v) : v instanceof Uint8Array ? v : fromHex(v));
    } else if (t === 'address') {
      if (!/^0x[0-9a-fA-F]{40}$/.test(v)) throw new Error(`bad address ${v}`);
      head += word(v.toLowerCase());
    } else if (t === 'bool') head += word(v ? '1' : '0');
    else if (t === 'bytes32') head += word(v);
    else head += word(BigInt(v).toString(16));
  });
  return selector + head + tail;
}

/** Decode return data. Adds 'address[]'. Static tuples: list their fields inline. */
export function decode(types, hex) {
  const h = strip(hex);
  const at = (byteOff) => h.substr(byteOff * 2, 64);
  const out = [];
  types.forEach((t, i) => {
    const w = at(32 * i);
    if (w.length < 64) throw new Error('short return data');
    if (t === 'address') out.push('0x' + w.slice(24));
    else if (t === 'bool') out.push(BigInt('0x' + w) !== 0n);
    else if (t === 'bytes32') out.push('0x' + w);
    else if (t === 'string' || t === 'bytes') {
      const off = Number(BigInt('0x' + w));
      const len = Number(BigInt('0x' + at(off)));
      const data = fromHex(h.substr((off + 32) * 2, len * 2));
      if (data.length !== len) throw new Error('short dynamic data');
      out.push(t === 'string' ? utf8d.decode(data) : data);
    } else if (t === 'address[]') {
      const off = Number(BigInt('0x' + w));
      const len = Number(BigInt('0x' + at(off)));
      const arr = [];
      for (let k = 0; k < len; k++) arr.push('0x' + at(off + 32 + 32 * k).slice(24));
      out.push(arr);
    } else out.push(BigInt('0x' + w));
  });
  return out;
}

export const sameAddr = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

export async function sha256Hex(bytes) {
  const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(d));
}
