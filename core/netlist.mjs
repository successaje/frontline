// TAP-02 netlist encoding, decoding, well-formedness and one-beat evaluation.
// Scope: combinational circuits (NAND records only). Frontline approval circuits
// must be stateless so a gate contract can call `eval` on them; LATCH and REF
// records are decoded so foreign circuits can be inspected, but `evaluate`
// refuses them.

export const OP_NAND = 0x00;
export const OP_LATCH = 0x01;
export const OP_REF = 0x02;

const u24 = (n) => {
  if (!Number.isInteger(n) || n < 0 || n >= 1 << 24) throw new Error(`signal index out of range: ${n}`);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
};

/** Encode a list of NAND gates [[a,b], ...] into netlist bytes. */
export function encodeNands(gates) {
  const out = new Uint8Array(gates.length * 7);
  gates.forEach(([a, b], i) => {
    out.set([OP_NAND, ...u24(a), ...u24(b)], i * 7);
  });
  return out;
}

/** Decode netlist bytes into records. Throws on malformed input (TAP-02 §3 cond. 1). */
export function decode(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : hexToBytes(bytes);
  const records = [];
  let i = 0;
  const rd24 = (o) => (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
  while (i < b.length) {
    const op = b[i];
    if (op === OP_NAND) {
      if (i + 7 > b.length) throw new Error('truncated NAND record');
      records.push({ op: 'NAND', a: rd24(i + 1), b: rd24(i + 4) });
      i += 7;
    } else if (op === OP_LATCH) {
      if (i + 4 > b.length) throw new Error('truncated LATCH record');
      records.push({ op: 'LATCH', d: rd24(i + 1) });
      i += 4;
    } else if (op === OP_REF) {
      if (i + 31 > b.length) throw new Error('truncated REF record');
      const nIns = b[i + 29];
      const nOuts = b[i + 30];
      const len = 31 + 3 * nIns;
      if (i + len > b.length) throw new Error('truncated REF record');
      const cpu = '0x' + [...b.slice(i + 1, i + 21)].map((x) => x.toString(16).padStart(2, '0')).join('');
      let id = 0n;
      for (let k = 21; k < 29; k++) id = (id << 8n) | BigInt(b[i + k]);
      const ins = [];
      for (let k = 0; k < nIns; k++) ins.push(rd24(i + 31 + 3 * k));
      records.push({ op: 'REF', cpu, id, nIns, nOuts, ins });
      i += len;
    } else {
      throw new Error(`bad opcode 0x${op.toString(16)} at byte ${i}`);
    }
  }
  return records;
}

/**
 * Check TAP-02 §3 well-formedness for a combinational (NAND-only) netlist.
 * Returns { ok, reason, signals }.
 */
export function checkNandOnly(records, nIn, nOut) {
  if (nOut < 1) return { ok: false, reason: 'no outputs' };
  if (nIn > 65536 || nOut > 65536) return { ok: false, reason: 'too many pins' };
  let next = 2 + nIn;
  for (const r of records) {
    if (r.op !== 'NAND') return { ok: false, reason: `${r.op} record: approval circuits must be NAND-only` };
    if (r.a >= next || r.b >= next) return { ok: false, reason: 'NAND: future signal' };
    next += 1;
  }
  if (2 + nIn + nOut > next) return { ok: false, reason: 'too few signals for outputs' };
  return { ok: true, signals: next };
}

/** One beat of a NAND-only circuit. inputs: array of 0/1. Returns array of 0/1 outputs. */
export function evaluate(records, nIn, nOut, inputs) {
  const s = new Uint8Array(2 + nIn + records.length);
  s[0] = 0;
  s[1] = 1;
  for (let i = 0; i < nIn; i++) s[2 + i] = inputs[i] ? 1 : 0;
  let k = 2 + nIn;
  for (const r of records) {
    if (r.op !== 'NAND') throw new Error('evaluate: only NAND records are supported');
    s[k++] = 1 - (s[r.a] & s[r.b]);
  }
  return Array.from(s.slice(k - nOut, k));
}

/** TAP-02 §5 packing: bit i -> byte floor(i/8), bit (i mod 8), LSB first. */
export function pack(bits) {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((v, i) => {
    if (v) out[i >> 3] |= 1 << (i & 7);
  });
  return out;
}

/** Lenient unpack as the contracts do: missing bytes read as 0. */
export function unpack(bytes, n) {
  const b = bytes instanceof Uint8Array ? bytes : hexToBytes(bytes);
  const bits = [];
  for (let i = 0; i < n; i++) {
    const byte = i >> 3 < b.length ? b[i >> 3] : 0;
    bits.push((byte >> (i & 7)) & 1);
  }
  return bits;
}

export function hexToBytes(hex) {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (h.length % 2) throw new Error('odd hex length');
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
}

export const bytesToHex = (b) => '0x' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
