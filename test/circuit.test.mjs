import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, evaluate, pack, unpack, hexToBytes, bytesToHex, checkNandOnly } from '../core/netlist.mjs';
import { compilePolicy, analyze, describe, equivalent, specPredicate } from '../core/policy.mjs';

const vectors = JSON.parse(readFileSync(new URL('./fixtures/tap02-vectors.json', import.meta.url)));

test('local evaluator matches the official TAP-02 combinational vectors', () => {
  for (const v of vectors.valid) {
    const records = decode(v.netlist);
    for (const row of v.truthTable) {
      const out = pack(evaluate(records, v.nIn, v.nOut, unpack(row.inputs, v.nIn)));
      assert.equal(bytesToHex(out).slice(2), row.outputs, `${v.name} inputs=${row.inputs}`);
    }
  }
});

test('decoder or well-formedness check rejects every ill-formed TAP-02 vector', () => {
  for (const v of vectors.illFormed) {
    let rejected = false;
    try {
      const wf = checkNandOnly(decode(v.netlist), v.nIn, v.nOut);
      rejected = !wf.ok;
    } catch {
      rejected = true;
    }
    assert.ok(rejected, `${v.name} should be rejected (${v.reason})`);
  }
});

test('compiled policies are equivalent to their spec on every input', () => {
  for (let n = 1; n <= 6; n++)
    for (let k = 1; k <= n; k++)
      for (const fast of [true, false]) {
        const spec = { signers: n, threshold: k, unanimousSkipsDelay: fast };
        const c = compilePolicy(spec);
        assert.equal(equivalent(c, spec).ok, true, JSON.stringify(spec));
      }
});

test('2-of-3 analysis states the rule plainly', () => {
  const r = analyze(compilePolicy({ signers: 3, threshold: 2 }));
  assert.equal(r.vectors, 32);
  assert.deepEqual(r.properties, {
    vetoAlwaysBlocks: true,
    noApprovalNoRelease: true,
    moreApprovalsNeverHurt: true,
    waitingNeverHurts: true,
  });
  assert.equal(r.cases.delayElapsed.minSigners, 2);
  assert.equal(r.cases.beforeDelay.minSigners, 3);
  const text = describe(r).join('\n');
  assert.match(text, /any 2 of 3 signers/);
  assert.match(text, /only all 3 signers/);
});

test('analysis flags a backdoored circuit', () => {
  // A "2-of-3" that also lets signer 0 alone through before the delay.
  const honest = specPredicate({ signers: 3, threshold: 2 });
  const evil = (bits) => (bits[0] && !bits[4] ? 1 : honest(bits));
  const r = analyze(compilePolicy({ signers: 3, threshold: 2 }), evil);
  assert.equal(r.cases.beforeDelay.minSigners, 1);
  assert.equal(r.properties.waitingNeverHurts, true);
  const text = describe(r).join('\n');
  assert.match(text, /\{S0\}/);
});

test('equivalence check reports a counterexample for a wrong netlist', () => {
  const c = compilePolicy({ signers: 3, threshold: 1, unanimousSkipsDelay: false });
  const r = equivalent(c, { signers: 3, threshold: 2, unanimousSkipsDelay: false });
  assert.equal(r.ok, false);
  assert.ok(Array.isArray(r.counterexample));
});

test('packing is LSB first and lenient on unpack', () => {
  assert.equal(bytesToHex(pack([1, 0, 1, 0, 0, 0, 0, 0, 1])), '0x0501');
  assert.deepEqual(unpack(hexToBytes('0x05'), 10), [1, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
});
