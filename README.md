# Frontline

**DeFi frontends that can't be hijacked.** A protocol's official frontend release is published to X Layer DeWEB, and it becomes official only when a TapeOut circuit approves it on chain (for example, 2 of 3 team keys plus a waiting period). A browser extension, or a check built into the wallet, compares what the normal domain serves against that approved release, and blocks signing before the user approves anything if they differ.

Stealing the registrar login is no longer enough to drain users. Stealing one team key isn't either.

![Frontline: the same domain serving the official release, then a hijacked one](docs/screens/landing.png)

## The problem

Attackers keep draining DeFi users without touching the smart contracts. They take over the website instead:

- On October 31, 2026, a registrar-level DNS hijack sent users of Flap, Kintsu, Pickle Finance and others to sites loaded with the Step Drainer toolkit ([cryptobriefing](https://cryptobriefing.com/hackers-hijack-defi-websites-name-com/)).
- In April, the cow.fi domain was hijacked and redirected users to a phishing site that drained connected wallets ([kucoin](https://www.kucoin.com/zh-hant/blog/es-cow-swap-frontend-attack-explained-dns-hijacking-how-it-works-and-how-to-protect-your-wallet-in-defi)).
- Curve has been hit the same way three times.

## How it works

```mermaid
sequenceDiagram
    participant Team as Protocol team (3 keys)
    participant Gate as FrontlineGate (holds the circuit NFT)
    participant CPU as TapeOut processor (X Layer)
    participant Site as DeWEB SiteRegistry (container)
    participant Ext as Wallet / Frontline extension
    participant Dom as app.protocol.xyz (the normal domain)

    Team->>Gate: propose release(v, manifest sha256, upload root)
    Team->>Gate: approve (2nd key); a guardian may veto during the delay
    Gate->>CPU: eval(policyCircuit, [approvals, delayElapsed, vetoed])
    CPU-->>Gate: 1 = approved
    Gate->>Site: release recorded; approved chunks uploaded under the container
    Ext->>Gate: currentRelease() (2 independent RPC operators must agree)
    Ext->>Site: read frontline/releases/v.json, check its sha256
    Ext->>Dom: hash the document, every script, stylesheet, inline script
    Ext-->>Ext: match: signing allowed. mismatch: tab blocked before any signature
```

1. **The circuit is the protocol's identity and its release rule.** The team tapes out a small NAND circuit on X Layer (19 gates for "2 of 3 after 48h, all 3 can skip the wait, a guardian veto always blocks") and opens its DeWEB container. The circuit's on-chain name, such as `1.2.455.tape`, is the protocol's identity.
2. **The gate holds the circuit NFT**, so it is the only account that can write to that container. No team key can write there directly. Every change (a release, new signers, a new policy, renewing activation) is a proposal. The gate converts the facts into input bits and calls the processor's own `eval`. The gate has no hard-coded rule: swap the circuit and the same facts give a different answer (`test_policyIsWhateverTheCircuitSays`).
3. **A release is a manifest plus a Merkle root.** The manifest lists the SHA-256 of every file the domain may serve, and of every inline script. The root commits to every 24 KB chunk. Once the circuit approves, an uploader can write exactly those bytes into the container, and nothing else.
4. **The wallet-side check.** On pinned domains, the extension holds every signing request (`eth_sendTransaction`, `personal_sign`, `eth_signTypedData_v4`, `wallet_sendCalls`, and similar). It resolves the approved release from X Layer at a pinned block, requiring two independent RPC operators (OKX and dRPC) to agree. It then hashes everything the page runs. On a match, the request goes through. On a mismatch, the tab is replaced by a block page with a link to the verified copy on DeWEB, which TapeKit serves byte-verified from chain.
5. **Small circuits can be checked completely.** The checker evaluates the deployed netlist on every input (32 for 3 signers) and derives the rule from the truth table alone. It does not trust the compiler. So the wallet can tell users exactly what the release rule allows: *"After the delay: any 2 of 3 signers can approve. Before the delay: only all 3 together. A guardian veto always blocks."*

## The app

One web app for everyone involved, fully self-contained so it can be published to DeWEB through Frontline itself (no CDN, no remote fonts, no analytics; the only traffic is X Layer RPC).

| | |
|---|---|
| **Check a site** (`/check`) | Anyone enters a domain or on-chain name. The seven verification steps tick off live as two RPC operators agree; then the approved release with every file hash, the rule in plain language, and who can change it. |
| **Policy designer** (`/designer`) | A design-tool workspace for the release rule. Pick a template or set signers, threshold and fast path; the rule compiles to a TapeOut NAND circuit and is checked on every input. Pan and zoom the circuit, select any gate to see its live truth table and which inputs decide it, flip inputs and watch the signal travel, or run every case against the truth table. Export the policy for the deploy script. |
| **Console** (`/console/:name`) | For protocol teams: proposals with the exact bits the gate sends to `eval` (cross-checked against the chain), approve, revoke, veto and execute by role, countdowns on chain time; drop a build folder to propose a release with a diff against the live one; resumable uploads to DeWEB; policy view with an on-chain re-evaluation of every input; settings as proposals. |
| **Docs** (`/docs`) | Setup with real costs, CLI, wallet integration, security model, addresses. |

<table>
  <tr>
    <td><img src="docs/screens/check.png" alt="Site check: a verified trust report"></td>
    <td><img src="docs/screens/proposal-dark.png" alt="A proposal, with the circuit evaluating its approvals"></td>
  </tr>
  <tr>
    <td><img src="docs/screens/designer.png" alt="Policy designer with a live circuit"></td>
    <td><img src="docs/screens/landing-dark.png" alt="Landing page, dark theme, hijacked scenario"></td>
  </tr>
</table>

Built with React 19, TypeScript, Vite, Tailwind CSS 4, Radix primitives, Motion, wagmi and viem. Light and dark themes, keyboard accessible, reduced-motion aware, and scanned with axe against WCAG 2.1 AA on every main page in both themes.

## What is built and tested

| Part | Where | Tested |
|---|---|---|
| Release-approval circuit compiler (TAP-02 NAND netlists) and exhaustive checker | [core/policy.mjs](core/policy.mjs), [core/netlist.mjs](core/netlist.mjs) | Matches the official TAP-02 vectors. Every policy up to 6 signers is equivalent to its spec on every input. Backdoored circuits are flagged. |
| `FrontlineGate`, `FrontlineFactory` | [contracts/src](contracts/src) | 24 Foundry tests, including an exhaustive gate-vs-spec check, veto, expiry, signer rotation, EIP-712 offline approvals, and Merkle-gated uploads |
| Against real X Layer contracts | [contracts/test/XLayerFork.t.sol](contracts/test/XLayerFork.t.sol) | Mainnet fork: creates a processor, tapes out the circuit, opens and activates the container, hands it to a gate. A release goes through the real `eval` (221k gas) and is uploaded to the real SiteRegistry; stolen keys can't write. The real `eval` matches the spec on all 32 inputs. |
| Deploy script | [contracts/script/Deploy.s.sol](contracts/script/Deploy.s.sol) | Run end to end on a mainnet fork by `npm run demo` |
| Verifier (2-operator agreement, pinned block, pinned SiteRegistry implementation) | [core/verify.mjs](core/verify.mjs), [core/rpc.mjs](core/rpc.mjs) | Unit tests; live reads against X Layer mainnet (OKX + dRPC) |
| CLI: policy, check-circuit, build, propose, approve, veto, execute, upload, status, verify, watch | [cli/frontline.mjs](cli/frontline.mjs) | Driven end to end on the fork |
| Watchtower (alert on, and optionally veto, release proposals that match no known build) | `frontline watch` | Vetoed a one-stolen-key release on the fork |
| Browser extension (MV3) | [extension/src](extension/src) | 6 Playwright checks in real Chromium: honest site verifies and the swap reaches the wallet; hijacked site is blocked; a signing request fired before the verdict is refused |
| Web app | [app](app) | 13 unit tests (including byte-identical releases from the browser and the CLI); 2 end-to-end flows in Chromium on the fork (a build folder becomes a verified release through propose, approve, delay, execute and upload; a guardian veto); 16 axe scans, WCAG 2.1 AA, light and dark |
| Demo dApp + hijack simulator | [demo](demo) | Same origin, swap the bytes, as a registrar hijack does |

## Try it locally (5 minutes, no real funds)

Needs Node 20+, Foundry and Chrome.

```bash
npm install
```

```bash
npm run demo
```

This forks X Layer mainnet with anvil and runs the real deploy script against the real TapeOut contracts (fresh throwaway keys, faked balances). It publishes DemoSwap v1 through propose, approve, a 48h wait, execute and upload, builds `extension/dist`, and serves DemoSwap on http://localhost:5273. Then:

1. Open the app against the fork, in another terminal:

```bash
npm run app
```

   It runs on http://localhost:5180. On the fork, the wallet menu offers Alice, Bob, Carol and the guardian, impersonated by anvil, so you can play every role without keys.

2. `chrome://extensions` → Developer mode → **Load unpacked** → `extension/dist`
3. Open http://localhost:5273. A green "verified release v1" badge appears, and the swap reaches your wallet.
4. Simulate the hijack (same domain, different bytes), then reload. Frontline replaces the tab before anything is signed:

```bash
curl localhost:5274/hijack
```

5. Put the honest site back:

```bash
curl localhost:5274/restore
```

Tests:

```bash
npm test
```

```bash
npm run test:contracts
```

```bash
npm run test:fork
```

```bash
CHROME_PATH="/path/to/chrome-for-testing" npm run test:e2e
```

```bash
npm run app:test
```

```bash
npm run app:e2e
```

`test:e2e` and `app:e2e` need `npm run demo` running in another terminal.

## Put a protocol on X Layer mainnet

1. Compile and check the policy:

```bash
node cli/frontline.mjs policy --signers 3 --threshold 2 --out policies/2of3.json
```

2. Deploy. This creates a "Frontline" processor (0.1 BEM deploy fee), mints 19 NAND transistors (paid in BEM), tapes out the circuit (0.0013 OKB), opens the container (0.08 OKB) and activates its name (X Layer's monthly fee is 0 today, read from chain). It then creates the gate and hands it the circuit:

```bash
cd contracts && POLICY=../policies/2of3.json SIGNERS=0xA,0xB,0xC GUARDIANS=0xG DELAY=172800 forge script script/Deploy.s.sol --rpc-url xlayer --account <keystore> --broadcast
```

   The output (name, gate, container, factory) lands in `deployments/196.json`. Pass `FRONTLINE_FACTORY=` to reuse an existing factory.

   Rehearse first: the same command with `--sender 0xYOU` instead of `--account` and `--broadcast` simulates the whole deploy against mainnet with your real balances, sends nothing, and says exactly what is missing if a balance is short. A simulation never writes `deployments/`.

3. Publish a release (signer keys in `FRONTLINE_KEY`):

```bash
node cli/frontline.mjs build dist --name MyDEX --version 1 --origin https://app.mydex.xyz
```

```bash
node cli/frontline.mjs propose --gate 0xGATE --bundle .frontline/release-1.json
```

```bash
node cli/frontline.mjs approve --gate 0xGATE --id 0
```

```bash
node cli/frontline.mjs execute --gate 0xGATE --id 0
```

```bash
node cli/frontline.mjs upload --gate 0xGATE --bundle .frontline/release-1.json
```

   To serve a frontend straight from DeWEB (`https://<id>-2-<processor>.tapekit.org/`), build it for exact-path hosting; for this app that is `VITE_NETWORK=mainnet VITE_ROUTER=hash npm run build`, which gives hash URLs so deep links never need a fallback page. The console does the same steps in the browser with your wallet.

4. Run the watchtower with the guardian key, and check the live domain from CI:

```bash
node cli/frontline.mjs watch --gate 0xGATE --expect .frontline/release-1.json --veto
```

```bash
node cli/frontline.mjs verify --name 1.2.N.tape --url https://app.mydex.xyz
```

5. Add `{ "origin": "https://app.mydex.xyz", "name": "1.2.N.tape" }` to [extension/src/pins.json](extension/src/pins.json), set `frontlineFactory`, then run `npm run build:ext:prod`.

## Security model

- **Defeats:** registrar or DNS hijack, CDN or hosting compromise, a malicious deploy pushed with stolen CI credentials, and a single stolen team key (the circuit needs 2 keys, and the delay gives the watchtower and guardian time to veto). It also defeats a lying RPC node: reads need two independent operators to agree, and any disagreement rejects the read.
- **Fails closed:** if the release can't be read, if operators disagree, or if the SiteRegistry implementation is not the pinned one, signing stays blocked on pinned sites. The block page offers a 10-minute, per-site override that the user chooses on purpose.
- **The pin list is the trust root.** A domain is checked only when it is pinned to an on-chain name. Pins ship with the client and are never fetched from a server (TAP-10 §21), so a hijacker can't re-pin a domain to their own gate. Whoever curates the list (ideally OKX Wallet's dApp directory) decides which name governs which domain.
- **Honest limitations:**
  - A page-world script can't be a perfect fence. Code that grabbed the wallet provider before the guard, or reaches wallet internals, can go around the request hold. The extension therefore also closes any tab whose code doesn't match, and a wallet can run the same check natively with no gap. That is why the pitch is aimed at OKX Wallet.
  - The extension re-fetches resources (from the HTTP cache where possible) to hash them. A server that answers the page and the checker differently could be noticed late. Wallet-native or browser-level hashing of the bytes actually executed closes this gap.
  - Code built at runtime with `eval` or `new Function` from approved scripts isn't covered. Releases should ship a CSP that forbids it.
  - The TapeOut factory is still upgradeable (processors are frozen as of 2026-10-22); TAP-02 and TAP-10 list this as open.

## Repository

```
app/         the web app: landing, site check, policy designer, console, docs
core/        zero-dependency verifier and release builder shared by the app, CLI and extension
contracts/   FrontlineGate, FrontlineFactory, TapeOut interfaces, tests, deploy script
cli/         frontline CLI
extension/   MV3 extension (src/ -> npm run build:ext -> dist/)
demo/        DemoSwap (honest), a simulated hijack, and the server that swaps them
scripts/     local fork environment, fixtures, extension build
policies/    compiled release-approval circuits
```

Built on TapeOut's TAP-02 (circuit netlists and evaluation), TAP-10 (DeWEB access layer, names, multi-operator reads) and TapeKit's reference constants. MIT licensed.
