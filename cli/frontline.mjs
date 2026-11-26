#!/usr/bin/env node
// frontline: publish circuit-approved frontend releases to X Layer DeWEB, and verify them.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createWalletClient, http, defineChain, encodeFunctionData, decodeFunctionData, toHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { compilePolicy, analyze, describe, equivalent } from '../core/policy.mjs';
import { bytesToHex, hexToBytes } from '../core/netlist.mjs';
import { buildRelease, buildUploadPlan, verifyProof } from '../core/release.mjs';
import { AgreementRpc } from '../core/rpc.mjs';
import { XLAYER_MAINNET, localFork, parseName, gatewayUrl } from '../core/config.mjs';
import { resolveRelease, verifyUrl } from '../core/verify.mjs';
import { SEL, encodeCall, decode } from '../core/abi.mjs';
import { GATE_ABI } from './abi.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ------------------------------------------------------------------ args
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[k] = true;
      else {
        out[k] = out[k] === undefined ? next : [].concat(out[k], next);
        i++;
      }
    } else out._.push(a);
  }
  return out;
}
const list = (v) => (v === undefined ? [] : [].concat(v));
const need = (args, k) => {
  if (args[k] === undefined || args[k] === true) die(`missing --${k}`);
  return args[k];
};
function die(msg) {
  console.error(`frontline: ${msg}`);
  process.exit(2);
}

// ------------------------------------------------------------------ network
function network(args) {
  const which = args.network || process.env.FRONTLINE_NETWORK || 'mainnet';
  if (which === 'fork') {
    const dep = readDeployment('fork');
    return localFork({ rpc: args.rpc || 'http://127.0.0.1:8545', frontlineFactory: args.factory || dep?.frontlineFactory });
  }
  if (which !== 'mainnet') die(`unknown network ${which}`);
  const dep = readDeployment('196');
  return { ...XLAYER_MAINNET, frontlineFactory: (args.factory || dep?.frontlineFactory || null)?.toLowerCase() ?? null };
}
function readDeployment(name) {
  const p = resolve(ROOT, 'deployments', `${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}
const chainOf = (net) =>
  defineChain({
    id: net.chainId,
    name: net.name,
    nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
    rpcUrls: { default: { http: [net.nodes[0].url] } },
  });
function clients(net, args) {
  const chain = chainOf(net);
  const pub = createPublicClient({ chain, transport: http(net.nodes[0].url) });
  const keyEnv = args['key-env'] || 'FRONTLINE_KEY';
  const key = process.env[keyEnv];
  const wallet = key ? createWalletClient({ chain, transport: http(net.nodes[0].url), account: privateKeyToAccount(key) }) : null;
  return { pub, wallet, keyEnv };
}
async function send(net, args, address, functionName, fnArgs, extra = {}) {
  const { pub, wallet, keyEnv } = clients(net, args);
  if (!wallet) die(`set ${keyEnv} to a signer's private key to send transactions`);
  const { request, result } = await pub.simulateContract({ address, abi: GATE_ABI, functionName, args: fnArgs, account: wallet.account, ...extra });
  const hash = await wallet.writeContract(request);
  const rcpt = await pub.waitForTransactionReceipt({ hash });
  if (rcpt.status !== 'success') die(`transaction ${hash} reverted`);
  return { hash, result, receipt: rcpt };
}
const agreement = (net) => new AgreementRpc({ nodes: net.nodes, minOperators: net.minOperators, pinLag: net.pinLag ?? 2 });

// ------------------------------------------------------------------ commands
const commands = {
  async policy(args) {
    const spec = { signers: Number(need(args, 'signers')), threshold: Number(need(args, 'threshold')), unanimousSkipsDelay: !args['no-fast-path'] };
    const c = compilePolicy(spec);
    const eq = equivalent(c, spec);
    if (!eq.ok) die(`compiler bug: ${eq.reason}`);
    const r = analyze(c);
    const summary = describe(r);
    console.log(`policy: ${spec.threshold}-of-${spec.signers}${spec.unanimousSkipsDelay ? ', unanimous skips delay' : ''}, guardian veto`);
    console.log(`circuit: ${c.gates} NAND gates, ${c.netlist.length} bytes, nIn=${c.nIn} nOut=${c.nOut}`);
    for (const l of summary) console.log('  ' + l);
    if (args.out) {
      const p = resolve(args.out);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, JSON.stringify({ spec, netlist: bytesToHex(c.netlist), nIn: c.nIn, nOut: c.nOut, gates: c.gates, summary }, null, 2) + '\n');
      console.log(`wrote ${p}`);
    }
  },

  async 'check-circuit'(args) {
    const net = network(args);
    const rpc = agreement(net);
    const pinned = await rpc.pin();
    let cpu = args.cpu;
    let id = args.id !== undefined ? BigInt(args.id) : undefined;
    if (args.name) {
      const n = parseName(args.name, net);
      if (!n) die('bad --name');
      [cpu] = decode(['address'], await rpc.call(net.tapeFactory, encodeCall(SEL.cpuAt, ['uint256'], [n.cpuIndex]), pinned));
      id = n.id;
    }
    if (!cpu || id === undefined) die('give --name or --cpu and --id');
    const [nIn, nOut, nState] = decode(['uint256', 'uint256', 'uint256'], await rpc.call(cpu, encodeCall(SEL.circuitInfo, ['uint256'], [id]), pinned));
    const [netlist] = decode(['bytes'], await rpc.call(cpu, encodeCall(SEL.netlist, ['uint256'], [id]), pinned));
    if (nState !== 0n) die('circuit has state (LATCH); not a valid approval policy');
    const c = { netlist, nIn: Number(nIn), nOut: Number(nOut) };
    console.log(`circuit #${id} on ${cpu} at block ${pinned.number} (operators: ${rpc.operators.join(', ')})`);
    const local = analyze(c);
    for (const l of describe(local)) console.log('  ' + l);
    if (args.onchain) {
      // evaluate every input with the processor's own eval and compare with the local evaluation
      let diffs = 0;
      for (let x = 0; x < 1 << c.nIn; x++) {
        const bytes = new Uint8Array(Math.ceil(c.nIn / 8));
        for (let i = 0; i < c.nIn; i++) if ((x >> i) & 1) bytes[i >> 3] |= 1 << (i & 7);
        const [out] = decode(['bytes'], await rpc.call(cpu, encodeCall(SEL.eval, ['uint256', 'bytes'], [id, bytes]), pinned));
        if ((out[0] & 1) !== local.table[x]) diffs++;
      }
      console.log(diffs === 0 ? `  on-chain eval agrees with the local evaluation on all ${1 << c.nIn} inputs` : `  MISMATCH: ${diffs} inputs differ from on-chain eval`);
      if (diffs) process.exitCode = 1;
    }
  },

  async build(args) {
    const dir = resolve(need(args, '_dir'));
    const version = Number(need(args, 'version'));
    const rel = await buildRelease(dir, { name: need(args, 'name'), version, origins: list(args.origin), build: args.commit ? { commit: args.commit } : undefined });
    const plan = buildUploadPlan(rel.files);
    for (const c of plan.chunks) if (!verifyProof(c.leaf, c.proof, plan.root)) die('internal: bad proof');
    const out = resolve(args.out || `.frontline/release-${version}.json`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(
      out,
      JSON.stringify(
        {
          version,
          manifestSha256: rel.manifestSha256,
          uploadRoot: plan.root,
          manifest: rel.manifest,
          chunks: plan.chunks.map((c) => ({ ...c, data: toHex(c.data) })),
        },
        null,
        1,
      ),
    );
    console.log(`release v${version}: ${rel.files.length} files, ${plan.chunks.length} chunks`);
    console.log(`  manifest sha256 ${rel.manifestSha256}`);
    console.log(`  upload root     ${plan.root}`);
    console.log(`  wrote ${out}`);
  },

  async propose(args) {
    const net = network(args);
    const gate = need(args, 'gate');
    const b = JSON.parse(readFileSync(need(args, 'bundle'), 'utf8'));
    const data = encodeFunctionData({ abi: GATE_ABI, functionName: 'release', args: [BigInt(b.version), b.manifestSha256, b.uploadRoot] });
    const { hash, result } = await send(net, args, gate, 'propose', [gate, 0n, data]);
    console.log(`proposed release v${b.version} as proposal #${result} (tx ${hash})`);
  },

  async approve(args) {
    const net = network(args);
    const { hash } = await send(net, args, need(args, 'gate'), 'approve', [BigInt(need(args, 'id'))]);
    console.log(`approved #${args.id} (tx ${hash})`);
  },

  async veto(args) {
    const net = network(args);
    const { hash } = await send(net, args, need(args, 'gate'), 'veto', [BigInt(need(args, 'id'))]);
    console.log(`vetoed #${args.id} (tx ${hash})`);
  },

  async execute(args) {
    const net = network(args);
    const { hash } = await send(net, args, need(args, 'gate'), 'execute', [BigInt(need(args, 'id'))]);
    console.log(`executed #${args.id} (tx ${hash})`);
  },

  async upload(args) {
    const net = network(args);
    const gate = need(args, 'gate');
    const b = JSON.parse(readFileSync(need(args, 'bundle'), 'utf8'));
    const { pub } = clients(net, args);
    const container = await pub.readContract({ address: gate, abi: GATE_ABI, functionName: 'container' });
    const site = net.siteRegistry;
    const perTx = Number(args['per-tx'] || 3);
    // skip files already present with the right hash and size
    const done = new Set();
    for (const path of new Set(b.chunks.map((c) => c.path))) {
      const c = b.chunks.find((x) => x.path === path);
      const info = await pub.call({ to: site, data: encodeCall(SEL.fileInfo, ['address', 'string'], [container, path]) });
      const [size, , sha, , count] = decode(['uint256', 'string', 'bytes32', 'uint256', 'uint256'], info.data);
      if (sha === c.fileSha256 && Number(size) === c.fileSize && Number(count) === c.chunkCount) done.add(path);
    }
    const todo = b.chunks.filter((c) => !done.has(c.path));
    console.log(`${done.size} files already uploaded; ${todo.length} chunks to send`);
    for (let i = 0; i < todo.length; i += perTx) {
      const batch = todo.slice(i, i + perTx);
      const chunks = batch.map((c) => ({ path: c.path, contentType: c.contentType, fileSha256: c.fileSha256, fileSize: c.fileSize, chunkIndex: c.chunkIndex, chunkCount: c.chunkCount, data: c.data }));
      const { hash } = await send(net, args, gate, 'upload', [chunks, batch.map((c) => c.proof)]);
      console.log(`  ${batch.map((c) => `${c.path}#${c.chunkIndex}`).join(', ')}  (tx ${hash.slice(0, 12)}…)`);
    }
  },

  async status(args) {
    const net = network(args);
    const { pub } = clients(net, args);
    const gate = need(args, 'gate');
    const read = (functionName, a = []) => pub.readContract({ address: gate, abi: GATE_ABI, functionName, args: a });
    const [governed, signers, delay, count, relCount, container] = await Promise.all([
      read('governed'),
      read('signers'),
      read('delay'),
      read('proposalCount'),
      read('releaseCount'),
      read('container'),
    ]);
    console.log(`gate ${gate}  governed=${governed}  container ${container}`);
    console.log(`signers (${signers.length}): ${signers.join(', ')}  delay ${Number(delay) / 3600}h`);
    if (relCount > 0n) {
      const [index, r] = await read('currentRelease');
      console.log(`current release: v${r.version} (index ${index}, proposal #${r.proposalId}) manifest ${r.manifestSha256}`);
    } else console.log('current release: none');
    const now = Math.floor(Date.now() / 1000);
    for (let i = 0n; i < count; i++) {
      const p = await read('proposal', [i]);
      if (p.executedAt !== 0) continue;
      let what = `${p.target}`;
      try {
        const d = decodeFunctionData({ abi: GATE_ABI, data: p.data });
        what = `${d.functionName}(${d.args.map(String).join(', ')})`;
      } catch {}
      const ok = await read('isApproved', [i]);
      const inputs = await read('inputsOf', [i]);
      const approvals = signers.filter((_, k) => (p.approvals >> k) & 1).length;
      console.log(`  #${i} ${what}  approvals ${approvals}/${signers.length}${p.vetoed ? ' VETOED' : ''}  ready ${p.readyAt <= now ? 'yes' : `in ${Math.ceil((p.readyAt - now) / 60)}m`}  circuit inputs ${inputs}  -> ${ok ? 'APPROVED' : 'not approved'}`);
    }
  },

  async verify(args) {
    const net = network(args);
    const rpc = agreement(net);
    const info = await resolveRelease(rpc, net, need(args, 'name'));
    console.log(`${info.name}: release v${info.release.version}, approved by the circuit at proposal #${info.release.proposalId}`);
    console.log(`  read at block ${info.block.number} from operators ${info.operators.join(', ')}${info.dev ? ' (DEV: single local node)' : ''}`);
    for (const l of info.policy.summary) console.log('  rule: ' + l);
    if (args.url) {
      const r = await verifyUrl(info, args.url);
      console.log(`${args.url}: checked ${r.checked} resources -> ${r.ok ? 'MATCHES the approved release' : 'DOES NOT MATCH'}`);
      for (const v of r.violations) console.log(`  ✗ ${v.kind} ${v.url || ''} ${v.reason}`);
      if (!r.ok) {
        console.log(`  verified copy on DeWEB: ${gatewayUrl(info.name, net)}`);
        process.exitCode = 1;
      }
    }
  },

  async watch(args) {
    const net = network(args);
    const { pub } = clients(net, args);
    const gate = need(args, 'gate');
    const expected = new Set(list(args.expect).map((f) => JSON.parse(readFileSync(f, 'utf8')).manifestSha256));
    const seen = new Set();
    const interval = Number(args.interval || 15) * 1000;
    console.log(`watching ${gate}; ${expected.size} expected release(s)`);
    for (;;) {
      const count = await pub.readContract({ address: gate, abi: GATE_ABI, functionName: 'proposalCount' });
      for (let i = 0n; i < count; i++) {
        if (seen.has(i)) continue;
        seen.add(i);
        const p = await pub.readContract({ address: gate, abi: GATE_ABI, functionName: 'proposal', args: [i] });
        if (p.executedAt !== 0 || p.vetoed) continue;
        let d = null;
        try {
          d = decodeFunctionData({ abi: GATE_ABI, data: p.data });
        } catch {}
        const isRelease = d && d.functionName === 'release' && p.target.toLowerCase() === gate.toLowerCase();
        const known = isRelease && expected.has(d.args[1]);
        if (known) {
          console.log(`  #${i} release v${d.args[0]} matches an expected build`);
          continue;
        }
        console.log(`  ALERT #${i}: ${isRelease ? `release v${d.args[0]} with UNKNOWN manifest ${d.args[1]}` : `governance call ${d ? d.functionName : p.target}`}`);
        if (args.veto) {
          const { hash } = await send(net, args, gate, 'veto', [i]);
          console.log(`    vetoed (tx ${hash})`);
        }
      }
      if (args.once) return;
      await new Promise((r) => setTimeout(r, interval));
    }
  },
};

const HELP = `frontline <command> [options]

  policy --signers N --threshold K [--no-fast-path] [--out policies/x.json]
        compile a release-approval circuit and print what it allows, checked on every input
  check-circuit (--name 1.2.455.tape | --cpu 0x.. --id N) [--onchain]
        read a policy circuit from X Layer and check it exhaustively (with --onchain: against eval)
  build <dir> --name NAME --version N --origin https://app.example [--out bundle.json]
        hash a frontend build into a release manifest and an upload Merkle root
  propose --gate 0x.. --bundle bundle.json        (signer key in $FRONTLINE_KEY)
  approve --gate 0x.. --id N
  veto    --gate 0x.. --id N                      (guardian key)
  execute --gate 0x.. --id N                      (anyone, once the circuit approves)
  upload  --gate 0x.. --bundle bundle.json        (signer or uploader key)
  status  --gate 0x..
  verify  --name 1.2.455.tape [--url https://app.example]
        resolve the approved release with two independent RPC operators; compare a live URL
  watch   --gate 0x.. --expect bundle.json [--veto] [--once]
        watchtower: alert on (and optionally veto) release proposals that match no expected build

  --network mainnet|fork   (fork = anvil on 127.0.0.1:8545 with deployments/fork.json)`;

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
if (cmd === 'build') args._dir = args._[1];
if (!cmd || !commands[cmd] || args.help) {
  console.log(HELP);
  process.exit(cmd && !commands[cmd] ? 2 : 0);
}
commands[cmd](args).catch((e) => {
  console.error(`frontline ${cmd}: ${e.code ? `[${e.code}] ` : ''}${e.shortMessage || e.message}`);
  process.exit(1);
});
