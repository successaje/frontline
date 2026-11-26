// Local end-to-end environment on a fork of X Layer mainnet (real TapeOut contracts, no real funds):
//   1. start anvil forking X Layer
//   2. run contracts/script/Deploy.s.sol: Frontline processor, policy circuit, container, gate
//   3. build DemoSwap v1, propose -> approve -> wait out the delay -> execute -> upload, all via the CLI
//   4. write extension/dev-config.json so the extension pins http://localhost:5273 to the new name
// Usage: node scripts/dev-fork.mjs [--keep]   (--keep leaves anvil running in the foreground)
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { keccak256, encodeAbiParameters, padHex, toHex } from 'viem';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const RPC = 'http://127.0.0.1:8545';
const FORK = process.env.XLAYER_RPC || 'https://rpc.xlayer.tech';
const BEM = '0x60e62Efa9405d6873C5deaBD4E6CC91c25363952';
const BEM_BALANCE_SLOT = 5n; // mapping(address => uint256) base slot, found with forge-std stdStorage
const ORIGIN = 'http://localhost:5273';

// Fresh throwaway keys for this fork only. (anvil's well-known default keys are public, and on
// X Layer mainnet account #0 even carries delegated code, which breaks ERC-1155 receipts.)
const KEYS = Array.from({ length: 5 }, () => generatePrivateKey());
const [deployer, alice, bob, carol, guardian] = KEYS.map((k) => privateKeyToAccount(k).address);

const rpc = async (method, params = []) => {
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
};
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', ...opts, env: { ...process.env, FOUNDRY_DISABLE_NIGHTLY_WARNING: '1', ...(opts.env || {}) } });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`${cmd} ${args.join(' ')} failed`);
  }
  return r.stdout;
};
const cli = (key, ...args) => {
  const out = run('node', ['cli/frontline.mjs', ...args, '--network', 'fork'], { env: { FRONTLINE_KEY: key } });
  process.stdout.write(out.replace(/^/gm, '    '));
  return out;
};

async function waitForAnvil() {
  for (let i = 0; i < 60; i++) {
    try {
      return await rpc('eth_chainId');
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error('anvil did not start');
}

console.log(`starting anvil (fork of ${FORK})…`);
const anvil = spawn('anvil', ['--fork-url', FORK, '--port', '8545', '--silent'], { stdio: 'inherit' });
process.on('exit', () => anvil.kill());
const chainId = await waitForAnvil();
console.log(`  chainId ${Number(chainId)}`);

for (const a of [deployer, alice, bob, carol, guardian]) await rpc('anvil_setBalance', [a, toHex(10n ** 21n)]);

// BEM for the processor deploy fee and transistors
const slot = keccak256(encodeAbiParameters([{ type: 'address' }, { type: 'uint256' }], [deployer, BEM_BALANCE_SLOT]));
await rpc('anvil_setStorageAt', [BEM, slot, padHex(toHex(10n ** 12n), { size: 32 })]);

console.log('deploying (contracts/script/Deploy.s.sol)…');
mkdirSync(resolve(ROOT, 'deployments'), { recursive: true });
run('forge', ['script', 'script/Deploy.s.sol', '--rpc-url', RPC, '--private-key', KEYS[0], '--broadcast', '--slow'], {
  cwd: resolve(ROOT, 'contracts'),
  env: { POLICY: '../policies/2of3.json', SIGNERS: [alice, bob, carol].join(','), GUARDIANS: guardian, DELAY: String(2 * 24 * 3600), DEPLOYMENT_NAME: 'fork' },
});
const dep = JSON.parse(readFileSync(resolve(ROOT, 'deployments/fork.json'), 'utf8'));
console.log(`  ${dep.name}  gate ${dep.gate}  factory ${dep.frontlineFactory}`);

console.log('release v1 of DemoSwap…');
cli(KEYS[1], 'build', 'demo/site', '--name', 'DemoSwap', '--version', '1', '--origin', ORIGIN, '--out', '.frontline/release-1.json');
cli(KEYS[1], 'propose', '--gate', dep.gate, '--bundle', '.frontline/release-1.json');
const count = Number(BigInt(await rpc('eth_call', [{ to: dep.gate, data: '0xda35c664' }, 'latest'])));
const id = String(count - 1);
cli(KEYS[2], 'approve', '--gate', dep.gate, '--id', id);
await rpc('evm_increaseTime', [2 * 24 * 3600]);
await rpc('evm_mine', []);
cli(KEYS[3], 'execute', '--gate', dep.gate, '--id', id);
cli(KEYS[3], 'upload', '--gate', dep.gate, '--bundle', '.frontline/release-1.json');
await rpc('evm_mine', []);
cli(KEYS[0], 'status', '--gate', dep.gate);

const devConfig = {
  network: { key: 'xlayer-fork', rpc: 'http://127.0.0.1:8545', frontlineFactory: dep.frontlineFactory },
  pins: [{ origin: ORIGIN, name: dep.name, label: 'DemoSwap' }],
};
writeFileSync(resolve(ROOT, 'extension/src/dev-config.json'), JSON.stringify(devConfig, null, 2) + '\n');
mkdirSync(resolve(ROOT, '.frontline'), { recursive: true });
writeFileSync(resolve(ROOT, '.frontline/fork-keys.json'), JSON.stringify({ note: 'throwaway keys for the local fork only', deployer: KEYS[0], alice: KEYS[1], bob: KEYS[2], carol: KEYS[3], guardian: KEYS[4] }, null, 2) + '\n');
console.log(`wrote extension/src/dev-config.json (pins ${ORIGIN} -> ${dep.name})`);
process.stdout.write(run('node', ['scripts/build-extension.mjs']));

if (process.argv.includes('--keep')) {
  const server = spawn('node', ['demo/server.mjs'], { cwd: ROOT, stdio: 'inherit' });
  process.on('exit', () => server.kill());
  process.on('SIGINT', () => process.exit(0));
  await new Promise((r) => setTimeout(r, 500));
  console.log(`
Ready. anvil (X Layer fork) on 127.0.0.1:8545, DemoSwap on ${ORIGIN}.
  1. chrome://extensions -> Developer mode -> Load unpacked -> extension/dist
  2. open ${ORIGIN}                         -> green "verified release v1" badge
  3. curl localhost:5274/hijack                     -> reload: Frontline blocks the tab
  4. curl localhost:5274/restore
  CLI: node cli/frontline.mjs verify --network fork --name ${dep.name} --url ${ORIGIN}
Ctrl-C stops everything.`);
  await new Promise(() => {});
} else {
  anvil.kill();
  process.exit(0);
}
