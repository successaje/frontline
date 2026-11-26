import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeCall, decode, SEL, toHex } from '../core/abi.mjs';
import { parseName, gatewayUrl, XLAYER_MAINNET } from '../core/config.mjs';
import { compareResources, manifestKey } from '../core/verify.mjs';
import { AgreementRpc } from '../core/rpc.mjs';
import { inlineScripts, canonicalJson } from '../core/release.mjs';
import { encodeAbiParameters, encodeFunctionData, parseAbi } from 'viem';

test('abi encoder matches viem', () => {
  const ours = encodeCall(SEL.fileInfo, ['address', 'string'], ['0x09447DB2Cb01e86dFFd282A797897917d9c630BD', 'frontline/releases/1.json']);
  const theirs = encodeFunctionData({
    abi: parseAbi(['function fileInfo(address,string)']),
    args: ['0x09447DB2Cb01e86dFFd282A797897917d9c630BD', 'frontline/releases/1.json'],
  });
  assert.equal(ours, theirs);
  const evalData = encodeCall(SEL.eval, ['uint256', 'bytes'], [7n, new Uint8Array([0x0b])]);
  assert.equal(evalData, encodeFunctionData({ abi: parseAbi(['function eval(uint256,bytes)']), args: [7n, '0x0b'] }));
});

test('abi decoder reads mixed static and dynamic returns', () => {
  const data = encodeAbiParameters(
    [{ type: 'uint32' }, { type: 'string' }, { type: 'bytes32' }, { type: 'uint40' }, { type: 'uint256' }],
    [1234, 'text/html; charset=utf-8', '0x' + 'ab'.repeat(32), 99, 1n],
  );
  const [size, ct, sha, at, chunks] = decode(['uint256', 'string', 'bytes32', 'uint256', 'uint256'], data);
  assert.equal(size, 1234n);
  assert.equal(ct, 'text/html; charset=utf-8');
  assert.equal(sha, '0x' + 'ab'.repeat(32));
  assert.equal(at, 99n);
  assert.equal(chunks, 1n);
  const arr = encodeAbiParameters([{ type: 'address[]' }], [['0x0000000000000000000000000000000000000001', '0x00000000000000000000000000000000000000ff']]);
  assert.deepEqual(decode(['address[]'], arr)[0], ['0x0000000000000000000000000000000000000001', '0x00000000000000000000000000000000000000ff']);
  const bytes = encodeAbiParameters([{ type: 'bytes' }], ['0x0102030405']);
  assert.equal(toHex(decode(['bytes'], bytes)[0]), '0x0102030405');
});

test('on-chain names (TAP-10 §3.1) for X Layer', () => {
  assert.deepEqual(parseName('1.2.455.tape'), { id: 1n, cpuIndex: 455, canonical: '1.2.455.tape' });
  assert.deepEqual(parseName('tape://12.2.0/index.html').canonical, '12.2.0.tape');
  assert.equal(parseName('4246.0.tape'), null, 'a BNB Chain name is not an X Layer name');
  assert.equal(parseName('01.2.455'), null);
  assert.equal(parseName('1.3.455'), null, 'Base area code');
  assert.equal(gatewayUrl('1.2.455.tape', XLAYER_MAINNET), 'https://1-2-455.tapekit.org/');
});

const manifest = {
  frontline: 1,
  version: 3,
  origins: ['https://app.example'],
  entry: '/index.html',
  spaFallback: true,
  files: {
    '/index.html': { sha256: '0x01' },
    '/assets/app.js': { sha256: '0x02' },
    'https://cdn.example/lib.js': { sha256: '0x03' },
  },
  inlineScripts: ['0x04'],
};

test('compareResources accepts exactly the approved release', () => {
  const ok = compareResources(manifest, [
    { kind: 'document', url: 'https://app.example/', sha256: '0x01' },
    { kind: 'document', url: 'https://app.example/swap/eth', sha256: '0x01' },
    { kind: 'script', url: 'https://app.example/assets/app.js?v=1', sha256: '0x02' },
    { kind: 'script', url: 'https://cdn.example/lib.js', sha256: '0x03' },
    { kind: 'inline-script', sha256: '0x04' },
  ]);
  assert.equal(ok.ok, true, JSON.stringify(ok.violations));
});

test('compareResources rejects every kind of tampering', () => {
  const cases = [
    [{ kind: 'document', url: 'https://app.example/', sha256: '0xff' }, /differs/],
    [{ kind: 'script', url: 'https://app.example/assets/drainer.js', sha256: '0x02' }, /not part/],
    [{ kind: 'script', url: 'https://evil.example/x.js', sha256: '0x03' }, /origin/],
    [{ kind: 'inline-script', sha256: '0x99' }, /inline/],
    [{ kind: 'script', url: 'https://app.example/assets/app.js', error: 'HTTP 500' }, /could not be read/],
    [{ kind: 'style', url: 'https://app.example/assets/app.js', sha256: '0x09' }, /differs/],
  ];
  for (const [r, re] of cases) {
    const res = compareResources(manifest, [r]);
    assert.equal(res.ok, false, JSON.stringify(r));
    assert.match(res.violations[0].reason, re);
  }
  assert.equal(manifestKey(manifest, 'https://app.example/a%2'), '\u0000bad');
});

test('inline scripts are hashed the way the DOM exposes them', () => {
  const html = '<script>a()\r\nb()</script><script src="/x.js"></script><script type="module">c()</script><script></script>';
  assert.deepEqual(inlineScripts(html), ['a()\nb()', 'c()']);
  assert.equal(canonicalJson({ b: 1, a: [{ d: 2, c: 3 }] }), '{"a":[{"c":3,"d":2}],"b":1}');
});

function fakeNodes(answers) {
  // answers: url -> (method) => result | { error }
  return async (url, init) => {
    const { method } = JSON.parse(init.body);
    const a = answers[url](method);
    return new Response(JSON.stringify(a && a.error ? { jsonrpc: '2.0', id: 1, error: a.error } : { jsonrpc: '2.0', id: 1, result: a }));
  };
}

test('agreement rpc rejects disagreeing operators and never votes', async () => {
  const head = (m) => (m === 'eth_blockNumber' ? '0x10' : m === 'eth_getBlockByNumber' ? { hash: '0xaa', timestamp: '0x1' } : '0x01');
  const lie = (m) => (m === 'eth_call' ? '0x02' : head(m));
  const rpc = new AgreementRpc({
    nodes: [
      { url: 'a', operator: 'okx' },
      { url: 'b', operator: 'drpc' },
      { url: 'c', operator: 'third' },
    ],
    fetch: fakeNodes({ a: head, b: head, c: lie }),
  });
  const pinned = await rpc.pin();
  assert.equal(pinned.number, 14);
  await assert.rejects(rpc.call('0x0000000000000000000000000000000000000001', '0x', pinned), (e) => e.code === 'chain-disagreement');
});

test('agreement rpc needs two operators, not two hostnames of one operator', async () => {
  const ok = (m) => (m === 'eth_blockNumber' ? '0x10' : { hash: '0xaa', timestamp: '0x1' });
  const rpc = new AgreementRpc({
    nodes: [
      { url: 'a', operator: 'okx' },
      { url: 'b', operator: 'okx' },
      { url: 'c', operator: 'drpc' },
    ],
    fetch: async (url, init) => {
      if (url === 'c') throw new Error('down');
      return fakeNodes({ a: ok, b: ok })(url, init);
    },
  });
  await assert.rejects(rpc.pin(), (e) => e.code === 'rpc-unavailable');
});
