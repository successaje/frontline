// Release-approval policy compiler and exhaustive checker.
//
// Frontline input layout (v1), shared with FrontlineGate.sol:
//   bit 0 .. n-1  signer i has approved the proposal
//   bit n         the proposal's delay has elapsed
//   bit n+1       a guardian has vetoed the proposal
// Output bit 0 = 1 means "approved".
//
// The compiler turns a policy spec into a NAND-only TAP-02 netlist. The checker
// never trusts the compiler: it evaluates every one of the 2^(n+2) input vectors
// against the netlist bytes and derives the rule from the truth table alone.

import { encodeNands, decode, checkNandOnly, evaluate } from './netlist.mjs';

export const MAX_SIGNERS = 16;

class NandBuilder {
  constructor(nIn) {
    this.nIn = nIn;
    this.gates = [];
    this.memo = new Map();
    this.notOf = new Map(); // y -> x when y = NOT x
  }
  input(i) {
    return 2 + i;
  }
  emit(a, b) {
    const idx = 2 + this.nIn + this.gates.length;
    this.gates.push([a, b]);
    return idx;
  }
  nand(a, b) {
    if (a === 0 || b === 0) return 1;
    if (a === 1 && b === 1) return 0;
    if (a === b) return this.not(a);
    if (a === 1) return this.not(b);
    if (b === 1) return this.not(a);
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (this.memo.has(key)) return this.memo.get(key);
    const y = this.emit(Math.min(a, b), Math.max(a, b));
    this.memo.set(key, y);
    return y;
  }
  not(x) {
    if (x === 0) return 1;
    if (x === 1) return 0;
    if (this.notOf.has(x)) return this.notOf.get(x); // NOT NOT z = z
    const key = `${x},1`;
    if (this.memo.has(key)) return this.memo.get(key);
    const y = this.emit(x, 1);
    this.memo.set(key, y);
    this.notOf.set(y, x);
    return y;
  }
  and(a, b) {
    return this.not(this.nand(a, b));
  }
  or(a, b) {
    return this.nand(this.not(a), this.not(b));
  }
  /** Make `sig` the last emitted signal (TAP-02: outputs are the last nOut signals). */
  finish(sig) {
    if (sig < 2 + this.nIn) throw new Error('degenerate policy: output is a constant or an input');
    const last = 2 + this.nIn + this.gates.length - 1;
    if (sig !== last) {
      const inv = this.emit(sig, 1);
      this.emit(inv, 1);
    }
    return { netlist: encodeNands(this.gates), nIn: this.nIn, nOut: 1, gates: this.gates.length };
  }
}

export function normalizeSpec(spec) {
  const n = spec.signers;
  const k = spec.threshold;
  if (!Number.isInteger(n) || n < 1 || n > MAX_SIGNERS) throw new Error(`signers must be 1..${MAX_SIGNERS}`);
  if (!Number.isInteger(k) || k < 1 || k > n) throw new Error('threshold must be 1..signers');
  return { signers: n, threshold: k, unanimousSkipsDelay: spec.unanimousSkipsDelay !== false };
}

/** Compile a policy spec into a TAP-02 netlist. */
export function compilePolicy(specIn) {
  const spec = normalizeSpec(specIn);
  const { signers: n, threshold: k } = spec;
  const B = new NandBuilder(n + 2);
  const D = B.input(n);
  const V = B.input(n + 1);
  // T[j] = "at least j of the signers seen so far approved" (dynamic programming)
  let T = [1, ...Array(n).fill(0)];
  for (let i = 0; i < n; i++) {
    const x = B.input(i);
    const next = [1];
    for (let j = 1; j <= n; j++) next[j] = B.or(T[j], B.and(x, T[j - 1]));
    T = next;
  }
  let body = B.and(T[k], D);
  if (spec.unanimousSkipsDelay && k <= n) body = B.or(body, T[n]);
  const out = B.and(body, B.not(V));
  return { spec, ...B.finish(out) };
}

/** The intended rule, written independently of the compiler. */
export function specPredicate(specIn) {
  const { signers: n, threshold: k, unanimousSkipsDelay } = normalizeSpec(specIn);
  return (bits) => {
    let count = 0;
    for (let i = 0; i < n; i++) count += bits[i];
    const delay = bits[n] === 1;
    const veto = bits[n + 1] === 1;
    if (veto) return 0;
    if (count >= k && delay) return 1;
    if (unanimousSkipsDelay && count === n) return 1;
    return 0;
  };
}

const bitsOf = (x, width) => Array.from({ length: width }, (_, i) => (x >> i) & 1);
const popcount = (x) => {
  let c = 0;
  while (x) {
    c += x & 1;
    x >>= 1;
  }
  return c;
};

/**
 * Exhaustively evaluate a netlist under the Frontline input layout and derive
 * what it allows. `evalFn(bits) -> 0|1` defaults to the local TAP-02 evaluator;
 * pass an on-chain evaluator to check the deployed circuit instead.
 */
export function analyze({ netlist, nIn, nOut }, evalFn) {
  if (nIn < 3 || nIn - 2 > MAX_SIGNERS) throw new Error(`nIn ${nIn} does not fit the Frontline layout`);
  const records = decode(netlist);
  const wf = checkNandOnly(records, nIn, nOut);
  if (!wf.ok) throw new Error(`netlist rejected: ${wf.reason}`);
  const f = evalFn || ((bits) => evaluate(records, nIn, nOut, bits)[0]);
  const n = nIn - 2;
  const full = (1 << n) - 1;
  const table = new Uint8Array(1 << nIn);
  for (let x = 0; x < 1 << nIn; x++) table[x] = f(bitsOf(x, nIn));
  const at = (signers, delay, veto) => table[signers | (delay << n) | (veto << (n + 1))];

  const cases = {};
  for (const [label, d, v] of [
    ['delayElapsed', 1, 0],
    ['beforeDelay', 0, 0],
    ['vetoedAfterDelay', 1, 1],
    ['vetoedBeforeDelay', 0, 1],
  ]) {
    const approving = [];
    for (let s = 0; s <= full; s++) if (at(s, d, v)) approving.push(s);
    // minimal approving sets: no proper subset also approves
    const minimal = approving.filter((s) => !approving.some((t) => t !== s && (t & s) === t));
    const minCount = approving.length ? Math.min(...approving.map(popcount)) : null;
    cases[label] = { approvingSets: approving.length, minimal, minSigners: minCount };
  }

  let monotone = true;
  for (let x = 0; x < 1 << nIn && monotone; x++) {
    if (!table[x]) continue;
    for (let i = 0; i < n; i++) if (!table[x | (1 << i)]) monotone = false;
  }
  let delayHelps = true; // approving before delay implies approving after delay
  for (let s = 0; s <= full; s++) if (at(s, 0, 0) && !at(s, 1, 0)) delayHelps = false;

  const properties = {
    vetoAlwaysBlocks: cases.vetoedAfterDelay.approvingSets === 0 && cases.vetoedBeforeDelay.approvingSets === 0,
    noApprovalNoRelease: !at(0, 1, 0) && !at(0, 0, 0),
    moreApprovalsNeverHurt: monotone,
    waitingNeverHurts: delayHelps,
  };
  return { signers: n, nIn, gates: records.length, vectors: 1 << nIn, table, cases, properties };
}

export function describe(report) {
  const n = report.signers;
  const lines = [];
  const after = report.cases.delayElapsed;
  const before = report.cases.beforeDelay;
  const fmtSet = (s) =>
    '{' +
    Array.from({ length: n }, (_, i) => i)
      .filter((i) => (s >> i) & 1)
      .map((i) => `S${i}`)
      .join(', ') +
    '}';
  const p = report.properties;
  lines.push(`Checked all ${report.vectors} input combinations of a ${report.gates}-gate circuit (${n} signers).`);
  if (after.minSigners === null) lines.push('After the delay: no combination of signers can approve a release.');
  else {
    const uniform = after.minimal.every((s) => popcount(s) === after.minSigners);
    const total = after.minimal.length;
    const binom = choose(n, after.minSigners);
    lines.push(
      uniform && total === binom
        ? `After the delay: any ${after.minSigners} of ${n} signers can approve.`
        : `After the delay: approval needs one of these signer sets: ${after.minimal.map(fmtSet).join(' ')}.`,
    );
  }
  if (before.minSigners === null) lines.push('Before the delay: nothing can be approved.');
  else if (before.minimal.length === 1 && popcount(before.minimal[0]) === n)
    lines.push(`Before the delay: only all ${n} signers together can approve (emergency path).`);
  else lines.push(`Before the delay: approval needs one of: ${before.minimal.map(fmtSet).join(' ')}.`);
  lines.push(p.vetoAlwaysBlocks ? 'A guardian veto always blocks, in every case.' : 'WARNING: a guardian veto does NOT always block.');
  if (!p.noApprovalNoRelease) lines.push('WARNING: a release can be approved with zero signer approvals.');
  if (!p.moreApprovalsNeverHurt) lines.push('WARNING: adding an approval can turn an approved release into a rejected one.');
  if (!p.waitingNeverHurts) lines.push('WARNING: some releases approved before the delay are rejected after it.');
  return lines;
}

function choose(n, k) {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Compare a netlist against an intended spec over every input. Returns first counterexample or null. */
export function equivalent({ netlist, nIn, nOut }, specIn) {
  const spec = normalizeSpec(specIn);
  if (nIn !== spec.signers + 2 || nOut < 1) return { ok: false, reason: `pin mismatch: nIn=${nIn} nOut=${nOut}` };
  const records = decode(netlist);
  const wf = checkNandOnly(records, nIn, nOut);
  if (!wf.ok) return { ok: false, reason: wf.reason };
  const want = specPredicate(spec);
  for (let x = 0; x < 1 << nIn; x++) {
    const bits = bitsOf(x, nIn);
    const got = evaluate(records, nIn, nOut, bits)[0];
    if (got !== want(bits)) return { ok: false, reason: 'differs from spec', counterexample: bits, got, want: want(bits) };
  }
  return { ok: true, vectors: 1 << nIn };
}
