# Frontline

**DeFi frontends that can't be hijacked.** A protocol's official frontend release is published to X Layer DeWEB, and it becomes official only when a TapeOut circuit approves it on chain (for example, 2 of 3 team keys plus a waiting period). A browser extension, or a check built into the wallet, compares what the normal domain serves against that approved release, and blocks signing before the user approves anything if they differ.

Stealing the registrar login is no longer enough to drain users. Stealing one team key isn't either.

**Live app:** [frontline-xlayer.vercel.app](https://frontline-xlayer.vercel.app) · **Demo video:** [youtu.be/7gHSCzJPxmg](https://youtu.be/7gHSCzJPxmg) · **Docs:** [Architecture](docs/ARCHITECTURE.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

![Frontline: the same domain serving the official release, then a hijacked one](docs/screens/landing.png)

**Proof points**

- The release rule is a real TapeOut circuit: the default "2 of 3 after 48h, all 3 skip the wait, guardian veto always blocks" compiles to 19 NAND gates (133 bytes) and is checked on all 32 inputs.
- `FrontlineGate` calls the processor's own `eval` for every proposal and is the only writer to the circuit's DeWEB container. It has no hard-coded rule.
- Mainnet-fork tests (`npm run test:fork`) drive the whole flow against the real TapeOut and DeWEB contracts on X Layer: create a processor, tape out, open and activate the container, approve through the real `eval`, upload to the real SiteRegistry.
- Every chain read by the verifier needs two independent RPC operators (OKX and dRPC) to agree byte for byte at a pinned block. Disagreement fails closed.
- 24 Foundry unit tests, 15 core unit tests and 13 app unit tests, wired into [CI](.github/workflows/ci.yml); browser end-to-end suites cover the extension and the release console on a fork. See [Tests](#tests).

## Contents

- [Why this matters](#why-this-matters)
- [Who it's for](#who-its-for)
- [How it works](#how-it-works)
- [How it uses X Layer and TapeOut](#how-it-uses-x-layer-and-tapeout)
- [Benefits](#benefits)
- [The app](#the-app)
- [What is built and tested](#what-is-built-and-tested)
- [Tests](#tests)
- [Try it locally](#try-it-locally-5-minutes-no-real-funds)
- [Put a protocol on X Layer mainnet](#put-a-protocol-on-x-layer-mainnet)
- [Security model](#security-model)
- [Business model](#business-model)
- [Roadmap](#roadmap)
- [Repository layout](#repository-layout)

## Why this matters

Attackers keep draining DeFi users without touching the smart contracts. They take over the website instead. Contracts are audited, verified on chain and often immutable. The website that tells the wallet what to sign is served by a registrar, a DNS provider, a CDN and a CI pipeline, and any one of them can be turned against users. When that happens, users sign with their own wallets and the contracts work exactly as designed.

- On October 31, 2026, a registrar-level DNS hijack sent users of Flap, Kintsu, Pickle Finance and others to sites loaded with the Step Drainer toolkit ([cryptobriefing](https://cryptobriefing.com/hackers-hijack-defi-websites-name-com/)).
- In April, the cow.fi domain was hijacked and redirected users to a phishing site that drained connected wallets ([kucoin](https://www.kucoin.com/zh-hant/blog/es-cow-swap-frontend-attack-explained-dns-hijacking-how-it-works-and-how-to-protect-your-wallet-in-defi)).
- Curve has been hit the same way three times.

Today there is no defence once the registrar account falls. Frontline moves the question "is this the real frontend?" from DNS and hosting to X Layer, where the answer is a circuit-approved hash that any client can read and check.

## Who it's for

Any team whose users sign transactions from a web frontend: DEXs, lending markets, bridges, launchpads, wallets with dApp browsers, and DAOs shipping governance UIs.

| Scenario | What happens with Frontline |
|---|---|
| Registrar or DNS takeover | The domain serves a drainer copy. Its document and scripts don't match the approved release, so the extension blocks signing and replaces the tab with a link to the verified copy on DeWEB. |
| Compromised CI or CDN | A build or script nobody approved goes live. Nothing approved it on chain, so it fails the same check. |
| Single stolen deploy key | The attacker proposes a drainer release. One key is not enough for the circuit, and the watchtower vetoes unknown builds during the delay. |
| Malicious insider | A signer proposes a backdoored build. The others see the file-by-file diff before approving, and the guardian can veto during the delay. |
| Emergency hotfix | All signers approve together and the default circuit skips the delay, so a fix can ship at once without weakening the normal path. |

## How it works

```mermaid
sequenceDiagram
    participant Team as Protocol team
    participant Gate as FrontlineGate
    participant CPU as TapeOut processor
    participant Site as DeWEB SiteRegistry
    participant Ext as Wallet or extension
    participant Dom as Normal domain

    Team->>Gate: propose release v with manifest sha256 and upload root
    Team->>Gate: approve with a second key, a guardian may veto during the delay
    Gate->>CPU: eval(policy, approvals + delayElapsed + vetoed)
    CPU-->>Gate: output 1 means approved
    Gate->>Site: release recorded, approved chunks uploaded to the container
    Ext->>Gate: currentRelease() read via two independent RPC operators
    Ext->>Site: read frontline/releases/v.json and check its sha256
    Ext->>Dom: hash the document, every script, stylesheet and inline script
    Ext-->>Ext: match allows signing, mismatch blocks the tab first
```

1. **The circuit is the protocol's identity and its release rule.** The team tapes out a small NAND circuit on X Layer (19 gates for "2 of 3 after 48h, all 3 can skip the wait, a guardian veto always blocks") and opens its DeWEB container. The circuit's on-chain name, such as `1.2.455.tape`, is the protocol's identity.
2. **The gate holds the circuit NFT**, so it is the only account that can write to that container. No team key can write there directly. Every change (a release, new signers, a new policy, renewing activation) is a proposal. The gate converts the facts into input bits and calls the processor's own `eval`. The gate has no hard-coded rule: swap the circuit and the same facts give a different answer (`test_policyIsWhateverTheCircuitSays`).
3. **A release is a manifest plus a Merkle root.** The manifest lists the SHA-256 of every file the domain may serve, and of every inline script. The root commits to every 24 KB chunk. Once the circuit approves, an uploader can write exactly those bytes into the container, and nothing else.
4. **The wallet-side check.** On pinned domains, the extension holds every signing request (`eth_sendTransaction`, `personal_sign`, `eth_signTypedData_v4`, `wallet_sendCalls`, and similar). It resolves the approved release from X Layer at a pinned block, requiring two independent RPC operators (OKX and dRPC) to agree. It then hashes everything the page runs. On a match, the request goes through. On a mismatch, the tab is replaced by a block page with a link to the verified copy on DeWEB, which TapeKit serves byte-verified from chain.
5. **Small circuits can be checked completely.** The checker evaluates the deployed netlist on every input (32 for 3 signers) and derives the rule from the truth table alone. It does not trust the compiler. So the wallet can tell users exactly what the release rule allows: *"After the delay: any 2 of 3 signers can approve. Before the delay: only all 3 together. A guardian veto always blocks."*

### Architecture

```mermaid
flowchart LR
    subgraph team["Protocol team"]
        teamKeys["Signer and guardian keys"]
        consoleApp["Web app console"]
        cli["frontline CLI"]
        watch["Watchtower: frontline watch"]
    end

    subgraph xlayer["X Layer mainnet"]
        factory["FrontlineFactory"]
        gate["FrontlineGate (holds the circuit NFT)"]
        cpu["TapeOut processor and policy circuit"]
        site["DeWEB SiteRegistry and circuit container"]
    end

    subgraph users["User side"]
        domain["app.protocol.xyz"]
        ext["Extension or wallet-native check"]
        wallet["Wallet"]
        gateway["TapeKit gateway (verified copy)"]
    end

    teamKeys --> consoleApp
    teamKeys --> cli
    consoleApp -->|"propose, approve, execute, upload"| gate
    cli -->|"propose, approve, execute, upload"| gate
    watch -->|"veto unknown builds"| gate
    factory -->|"creates, isGate"| gate
    gate -->|"eval on every proposal"| cpu
    gate -->|"only writer, Merkle-checked chunks"| site
    ext -->|"reads via OKX and dRPC, must agree"| gate
    ext -->|"approved manifest"| site
    ext -->|"hashes what is served"| domain
    ext -->|"allow or block signing"| wallet
    gateway -->|"serves approved bytes"| site
```

The full design, including the release lifecycle, trust assumptions and failure modes, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How it uses X Layer and TapeOut

| TapeOut / X Layer feature | How Frontline uses it | Where |
|---|---|---|
| **Circuits (TAP-02)** | The release rule is a NAND netlist taped out on X Layer. `FrontlineGate` calls the processor's `eval` for every proposal; the rule lives in the circuit, not the contract. | [FrontlineGate.sol](contracts/src/FrontlineGate.sol), [core/policy.mjs](core/policy.mjs) |
| **Processors** | The deploy script creates a "Frontline" processor (`createCPU`), mints its NAND transistors and tapes out the policy circuit. A new policy must be a stateless circuit on a genuine TapeOut processor (`isCPU`) with `signers + 2` inputs. | [Deploy.s.sol](contracts/script/Deploy.s.sol) |
| **Containers (ERC-6551) and DeWEB SiteRegistry** | The circuit's container hosts every release (`frontline/releases/<v>.json` plus the site files). The gate holds the circuit NFT, so only circuit-approved bytes can be written there. | `upload` in [FrontlineGate.sol](contracts/src/FrontlineGate.sol) |
| **DomainBinding** | The deploy script activates the container's on-chain name, so TapeKit shells and the tapekit.org gateway serve the verified copy. | [Deploy.s.sol](contracts/script/Deploy.s.sol) |
| **TapeKit / TAP-10** | Same name format (`1.2.N.tape`), the same multi-operator agreement rule (OKX + dRPC), the same pinned SiteRegistry implementation check. The block page links to the TapeKit gateway's verified copy. | [core/rpc.mjs](core/rpc.mjs), [core/config.mjs](core/config.mjs) |
| **Exhaustive verification** | Small circuits are checked on every input, so the wallet can show users exactly what the release rule allows. | [core/policy.mjs](core/policy.mjs) |
| **X Layer mainnet contracts** | Addresses are pinned in the client (TapeOut factory, container opener, SiteRegistry and its implementation, DomainBinding), and the fork tests run against them. | [contracts/src/XLayer.sol](contracts/src/XLayer.sol), [XLayerFork.t.sol](contracts/test/XLayerFork.t.sol) |

### Why X Layer and TapeOut

- **The rule lives in a taped-out circuit that anyone can evaluate.** The gate does not decide; it asks the circuit. Anyone can read the netlist from chain, run it on every input, and see what it allows. Changing the rule is itself a proposal the current circuit has to approve.
- **The approved bytes live on chain.** DeWEB stores each release under the circuit's own container, so the reference copy cannot be taken down by the same registrar or CDN failure it protects against.
- **Every release is an on-chain event.** Proposals, approvals, vetoes, the circuit evaluation and the upload all happen on X Layer, where gas is cheap enough to make that routine.
- **The verified copy has a public address.** The TapeKit gateway serves the container by its on-chain name, so a blocked user always has somewhere safe to go.
- **A wallet can enforce it natively.** The check is a few RPC reads at a pinned block and SHA-256 hashes of the page. OKX Wallet could run it for every pinned site with nothing for users to install.

## Benefits

| For | Benefit |
|---|---|
| **Protocols** | A registrar, DNS, CDN or CI compromise no longer reaches users. Releases get a review trail on chain, a delay window, a guardian veto and an emergency path, all defined by the team's own circuit. |
| **Users** | The wallet refuses to sign on a page that is not the approved release, before anything is approved, and points to the verified copy. |
| **Wallets** | A concrete, checkable signal per site instead of block lists: the page either matches its circuit-approved release or it does not. |
| **X Layer** | Every protected frontend lives on X Layer DeWEB, and every release is a proposal, approvals, a circuit evaluation and an upload on X Layer. |

## The app

One web app for everyone involved, fully self-contained so it can be published to DeWEB through Frontline itself (no CDN, no remote fonts, no analytics; the only traffic is X Layer RPC). Live at [frontline-xlayer.vercel.app](https://frontline-xlayer.vercel.app).

| Page | What it does |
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

## Tests

| Suite | Command | Needs | In CI | Tests |
|---|---|---|---|---|
| Core: TAP-02 vectors, policy compiler and checker, ABI codec, on-chain names, resource comparison, agreement RPC | `npm test` | nothing | yes | 15 |
| Contracts against TapeOut mocks (Solidity TAP-02 evaluator) | `npm run test:contracts` | Foundry | yes | 24 (the fork suite skips itself) |
| Contracts against the real TapeOut contracts on an X Layer mainnet fork | `npm run test:fork` | X Layer RPC (`FORK_XLAYER=1`) | no | 4 tests |
| App type check, lint, unit tests, production build | `cd app && npm run typecheck && npm run lint && npm test && VITE_NETWORK=mainnet npm run build` | nothing | yes | 13 unit tests, plus type check, lint and build |
| Extension end to end in Chromium | `CHROME_PATH="/path/to/chrome-for-testing" npm run test:e2e` | `npm run demo` running | no | 6 checks |
| App end to end: release flow, guardian veto, axe scans | `npm run app:e2e` | `npm run demo` running | no | 2 flows, 16 scans |

Every suite marked "In CI" was run locally with the same commands and passed (Node 24, Foundry 1.6); CI uses Node 22. CI is defined in [.github/workflows/ci.yml](.github/workflows/ci.yml); setup details are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Try it locally (5 minutes, no real funds)

Needs Node 22, Foundry and Chrome.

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

The full threat model, including what Frontline does not protect against and how to report a vulnerability, is in [SECURITY.md](SECURITY.md).

- **Defeats:** registrar or DNS hijack, CDN or hosting compromise, a malicious deploy pushed with stolen CI credentials, and a single stolen team key (the circuit needs 2 keys, and the delay gives the watchtower and guardian time to veto). It also defeats a lying RPC node: reads need two independent operators to agree, and any disagreement rejects the read.
- **Fails closed:** if the release can't be read, if operators disagree, or if the SiteRegistry implementation is not the pinned one, signing stays blocked on pinned sites. The block page offers a 10-minute, per-site override that the user chooses on purpose.
- **The pin list is the trust root.** A domain is checked only when it is pinned to an on-chain name. Pins ship with the client and are never fetched from a server (TAP-10 §21), so a hijacker can't re-pin a domain to their own gate. Whoever curates the list (ideally OKX Wallet's dApp directory) decides which name governs which domain.
- **Honest limitations:**
  - A page-world script can't be a perfect fence. Code that grabbed the wallet provider before the guard, or reaches wallet internals, can go around the request hold. The extension therefore also closes any tab whose code doesn't match, and a wallet can run the same check natively with no gap. That is why the pitch is aimed at OKX Wallet.
  - The extension re-fetches resources (from the HTTP cache where possible) to hash them. A server that answers the page and the checker differently could be noticed late. Wallet-native or browser-level hashing of the bytes actually executed closes this gap.
  - Code built at runtime with `eval` or `new Function` from approved scripts isn't covered. Releases should ship a CSP that forbids it.
  - The TapeOut factory is still upgradeable (processors are frozen as of 2026-10-22); TAP-02 and TAP-10 list this as open.

## Business model

- **Monthly subscription per protocol frontend.** It covers DeWEB hosting of every release, the watchtower that alerts on and vetoes unknown release proposals, CI checks that the live domain matches the approved release, and inclusion in the pinned list that wallets enforce.
- **Open source to self-host.** Everything in this repository is MIT licensed. A team can run its own gate, watchtower and checks.
- **Wallet integrations.** The check is designed to run inside a wallet. The goal is for OKX Wallet to run it natively so every user on every pinned protocol is protected with nothing to install.

Protocols keep paying because every release goes through the gate, so Frontline becomes part of the release process, and pinned status in wallets is an ongoing signal of safety to users.

## Roadmap

These are planned, not built:

- **Native wallet check.** Run the same verification inside OKX Wallet, hashing the bytes the page actually executes, which also closes the page-world gap of an extension.
- **More policy templates.** More ready-made release rules in the designer, each compiled to a circuit and checked on every input before a team tapes it out.
- **Hosted watchtower service.** Watch every pinned gate, alert the team on any unexpected proposal, and veto with the guardian key where the team delegates it.
- **CI integrations.** A ready-made CI step around `frontline build` and `frontline verify` so every deploy proposes its release and every live domain is checked continuously.
- **Frontends of other chains on X Layer DeWEB.** The gate governs a frontend, not the chain its contracts live on, so protocols on other chains can host and approve their frontends on X Layer.

## Repository layout

```
app/         the web app: landing, site check, policy designer, console, docs
core/        zero-dependency verifier and release builder shared by the app, CLI and extension
contracts/   FrontlineGate, FrontlineFactory, TapeOut interfaces, tests, deploy script
cli/         frontline CLI, including the watchtower
extension/   MV3 extension (src/ -> npm run build:ext -> dist/)
demo/        DemoSwap (honest), a simulated hijack, and the server that swaps them
test/        core unit tests, TAP-02 vectors, extension end-to-end checks
scripts/     local fork environment, fixtures, extension build, demo video recorder
policies/    compiled release-approval circuits
docs/        architecture, screenshots, logo
.github/     CI workflow
```

| Document | What it covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, the life of a release, verification steps, two-operator agreement, trust assumptions, failure modes |
| [SECURITY.md](SECURITY.md) | Threat model, what is and is not protected, reporting a vulnerability |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, every test command, generated files |
| [SUBMISSION.md](SUBMISSION.md) | Hackathon submission answers and launch checklist |

Built on TapeOut's TAP-02 (circuit netlists and evaluation), TAP-10 (DeWEB access layer, names, multi-operator reads) and TapeKit's reference constants. MIT licensed, see [LICENSE](LICENSE).
