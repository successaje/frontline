# Architecture

Frontline turns "which frontend is official" from a question about DNS and hosting into a question about X Layer state. A protocol's release rule is a TapeOut circuit. A contract that holds that circuit is the only writer to the circuit's DeWEB container. Clients compare what a domain serves with what the circuit approved, reading X Layer through two independent RPC operators, and refuse to let the wallet sign on any mismatch.

This document describes the components, the life of a release, the trust assumptions, and how each part fails. File references point at the code that implements each claim.

## Components

```mermaid
flowchart LR
    subgraph team["Protocol team"]
        signers["Signer keys"]
        guardian["Guardian key"]
        console["Web app console"]
        cli["frontline CLI"]
    end

    subgraph xlayer["X Layer mainnet (chain 196)"]
        factory["FrontlineFactory"]
        gate["FrontlineGate (holds the circuit NFT)"]
        cpu["TapeOut processor: eval(policyId, inputs)"]
        container["Circuit container (ERC-6551 account)"]
        site["DeWEB SiteRegistry"]
        binding["DomainBinding (on-chain name)"]
    end

    subgraph users["User side"]
        domain["app.protocol.xyz (normal hosting)"]
        ext["Frontline extension or wallet check"]
        wallet["Wallet"]
        gateway["TapeKit gateway (verified copy)"]
    end

    watch["Watchtower: frontline watch"]

    signers -->|"propose, approve, revoke"| gate
    guardian -->|"veto"| gate
    console --> gate
    cli --> gate
    factory -->|"createGate, isGate"| gate
    gate -->|"eval on every execute"| cpu
    gate -->|"putFile, appendChunk (Merkle-checked)"| site
    site -->|"files stored under"| container
    binding -->|"name to container"| container
    watch -->|"reads proposals, can veto"| gate
    ext -->|"two RPC operators must agree"| gate
    ext -->|"reads approved manifest"| site
    ext -->|"hashes document and scripts"| domain
    ext -->|"allow or block signing"| wallet
    ext -->|"block page links to"| gateway
    gateway --> site
```

| Component | Code | Role |
|---|---|---|
| Policy compiler and checker | [core/policy.mjs](../core/policy.mjs), [core/netlist.mjs](../core/netlist.mjs) | Compiles a release rule (signers, threshold, fast path, guardian veto) into a NAND-only TAP-02 netlist. The checker evaluates the netlist bytes on every input vector and derives the rule from the truth table, without trusting the compiler. |
| `FrontlineGate` | [contracts/src/FrontlineGate.sol](../contracts/src/FrontlineGate.sol) | Holds the circuit NFT, so it controls the circuit's container. Records proposals, approvals (direct or EIP-712), revocations and vetoes. On `execute` it packs the facts into input bits and calls the processor's `eval`. Stores releases as (version, manifest SHA-256, upload Merkle root) and only uploads chunks that prove membership in the current root. |
| `FrontlineFactory` | [contracts/src/FrontlineFactory.sol](../contracts/src/FrontlineFactory.sol) | Deploys gates with a creator-bound CREATE2 salt and records `isGate`. Verifiers accept a circuit as Frontline-governed only if its NFT holder is a gate from the pinned factory. |
| Deploy script | [contracts/script/Deploy.s.sol](../contracts/script/Deploy.s.sol) | Creates or reuses a processor, mints transistors, tapes out the policy, opens and activates the container, creates the gate and transfers the circuit to it, then asserts the gate governs and can edit the container. |
| Release builder | [core/release-core.mjs](../core/release-core.mjs), [core/release.mjs](../core/release.mjs) | Hashes a build folder into a canonical manifest (every file's SHA-256, every inline script's SHA-256, allowed origins), splits files into 24,000-byte SiteRegistry chunks and builds the Merkle root the gate checks uploads against. Shared by the CLI (Node) and the console (browser). |
| Agreement RPC | [core/rpc.mjs](../core/rpc.mjs) | Every read is accepted only when at least two different operators return identical bytes at the same pinned block. Disagreement rejects the read; there is no majority vote. |
| Verifier | [core/verify.mjs](../core/verify.mjs) | `resolveRelease` turns an on-chain name into the approved release in seven fail-closed steps. `compareResources` checks observed resources against the manifest. `verifyUrl` does the same from Node for the CLI and CI. |
| Network constants | [core/config.mjs](../core/config.mjs), [contracts/src/XLayer.sol](../contracts/src/XLayer.sol) | TapeOut and DeWEB addresses, the accepted SiteRegistry implementation, and RPC nodes grouped by operator (OKX, dRPC). Pinned in the client, never fetched. |
| Extension (MV3) | [extension/src](../extension/src) | `guard.js` (page world) holds signing requests on pinned sites. `observer.js` reports the document, scripts, stylesheets, preloads and inline scripts. `background.js` resolves the release, compares, answers the guard, and replaces the tab with a block page on mismatch. |
| CLI and watchtower | [cli/frontline.mjs](../cli/frontline.mjs) | `policy`, `check-circuit`, `build`, `propose`, `approve`, `veto`, `execute`, `upload`, `status`, `verify`, `watch`. `watch --veto` vetoes release proposals whose manifest matches no expected build. |
| Web app | [app](../app) | Check a site, policy designer, release console and docs. Built to be self-contained so it can be published to DeWEB through its own gate. |
| Demo | [demo](../demo) | DemoSwap on one origin, plus a control port that swaps in hijacked bytes on the same origin. |

## Life of a release

The policy below is the default 2-of-3 rule from [policies/2of3.json](../policies/2of3.json): 19 NAND gates, 5 inputs (3 signers, delay elapsed, vetoed), 1 output.

```mermaid
sequenceDiagram
    participant A as Signer A
    participant B as Signer B
    participant G as Guardian or watchtower
    participant Gate as FrontlineGate
    participant CPU as TapeOut processor
    participant Site as DeWEB SiteRegistry
    participant V as Verifier

    A->>Gate: propose(gate, 0, release(v, manifestSha256, uploadRoot))
    Note over Gate: proposer approves automatically, readyAt = now + delay
    B->>Gate: approve(id) or approveBySig
    Note over Gate,G: delay window, the guardian can veto(id)
    A->>Gate: execute(id), callable by anyone
    Gate->>CPU: eval(policyId, packed input bits)
    CPU-->>Gate: output bit 0 = 1
    Gate->>Gate: release() stores version, manifest hash, upload root
    A->>Gate: upload(chunks, Merkle proofs)
    Gate->>Site: putFile and appendChunk into the container
    V->>Gate: currentRelease() at a pinned block, two operators
    V->>Site: read frontline/releases/v.json and check its SHA-256
    V->>V: compare served bytes with the manifest
```

1. **Build.** `frontline build <dir>` (or dropping a folder in the console) produces a bundle: the manifest, its SHA-256, the chunk list and the upload Merkle root. The browser and the CLI produce byte-identical releases from the same files (covered by the app unit tests).
2. **Propose.** A signer calls `propose(target, value, data)` where `target` is the gate itself and `data` is `release(version, manifestSha256, uploadRoot)`. The proposer's approval is recorded at once, and `readyAt = now + delay`.
3. **Approve.** Other signers call `approve(id)`, or sign the EIP-712 `Approve(gate, proposalId, actionHash)` message offline for anyone to relay with `approveBySig`. A signer can `revoke` before execution.
4. **Delay and veto.** Until `readyAt`, the "delay elapsed" input is 0. A guardian can `veto(id)` at any time before execution; the veto is an input bit, so the circuit decides what it means (the default rule blocks in every case). The watchtower (`frontline watch --expect bundle.json --veto`) vetoes release proposals whose manifest hash is not in the expected set.
5. **Execute.** Anyone can call `execute(id)` within 14 days of `readyAt`. The gate builds the input bytes (bit i = signer i approved, bit n = delay elapsed, bit n+1 = vetoed, LSB first) and calls `policyCpu.eval(policyId, inputs)`. Only if output bit 0 is 1 does the call run. `inputsOf(id)` and `isApproved(id)` expose the exact bits and the current answer, which the console cross-checks.
6. **Record.** `release()` is callable only by the gate itself. It requires a strictly increasing version and makes the new release current. `rollback(index)` is also a governed action.
7. **Upload.** A signer or registered uploader submits chunks with Merkle proofs. Each leaf commits to path, content type, file SHA-256, file size, chunk index, chunk count and the chunk's keccak256. Chunks that are not in the current release's root revert with `NotInRelease`. The gate then calls `putFile` or `appendChunk` on the SiteRegistry, which accepts the write because the gate holds the container's NFT.
8. **Verify.** A client resolves the name to the release and compares the live domain (next section).

Every other change (signers, guardians, uploaders, delay, policy circuit, renewing the name's activation) is a proposal through the same circuit. Rotating signers bumps `signerEpoch`, which invalidates every pending proposal. A new policy must be a circuit on a genuine TapeOut processor (`isCPU`), stateless, with exactly `signers + 2` inputs.

## Verification

`resolveRelease` in [core/verify.mjs](../core/verify.mjs) runs these steps, each against one pinned block:

| Step | What is checked | Fails with |
|---|---|---|
| pin | The lowest head among operators minus 2 blocks; every operator must return the same block hash | `rpc-unavailable`, `chain-disagreement` |
| circuit | The name `ID.2.N.tape` resolves to processor N and circuit ID, and its container address | `bad-name`, `no-such-cpu`, `no-such-token` |
| gate | The NFT holder is a gate of the pinned `FrontlineFactory`, and that gate's identity circuit and container match | `not-configured`, `not-governed` |
| store | The SiteRegistry proxy's implementation slot holds a pinned implementation | `store-changed` |
| release | `currentRelease()` exists | `no-release` |
| policy | The policy netlist is read and checked on every input; a plain-language summary is produced | the summary says the circuit could not be checked |
| manifest | `frontline/releases/<v>.json` exists, its bytes hash to the approved SHA-256, and its version matches | `manifest-missing`, `manifest-mismatch` |

Then `compareResources` checks every observed resource: the document and each script, stylesheet and module preload must have a manifest entry with the same SHA-256; inline scripts must be in the manifest's inline list; anything from an origin the release does not list is a violation, as is anything that could not be read.

In the extension, the guard holds signing requests (`eth_sendTransaction`, `eth_sign`, `personal_sign`, `eth_signTypedData*`, `wallet_sendCalls` and others) until the service worker answers. The worker rescans the page right before answering, only allows when the document itself has been hashed and matched, and denies if verification has not finished within 20 seconds. Resolved releases are cached for 60 seconds; failures are retried after 5 seconds.

## Why the rule lives in a circuit

- **One rule, evaluated on chain, by a contract nobody at Frontline controls.** The gate has no hard-coded threshold. It converts facts into bits and asks the processor. Replace the circuit and the same facts give a different answer (`test_policyIsWhateverTheCircuitSays`).
- **The rule is small enough to check completely.** A 3-signer policy has 5 inputs, so 32 cases. The checker reads the deployed netlist bytes and evaluates all of them, so the extension and the app can state exactly what the rule allows. A backdoored circuit (in the tests, a "2 of 3" that also lets one signer through alone before the delay) shows up in that statement instead of hiding behind its label. The compiler is not part of the trusted base.
- **The circuit is also the identity.** The circuit NFT owns the DeWEB container, and the circuit's on-chain name (`1.2.N.tape`) is the protocol's name. Holding the circuit is what makes the gate the only writer, so the approval rule and the hosting authority cannot drift apart.

## Two-operator agreement

[core/rpc.mjs](../core/rpc.mjs) follows the TapeKit and TAP-10 rule. Nodes are grouped by operator: `rpc.xlayer.tech` and `xlayerrpc.okx.com` both count as OKX, and `xlayer.drpc.org` is dRPC. For each read, one answer per operator is taken (the first node of that operator that answers). The read is accepted only when at least two operators answered and every answer is byte-identical, including reverts. Any difference throws `chain-disagreement`; fewer than two operators throws `rpc-unavailable`. Two hostnames of one operator never satisfy the rule (tested in [test/verify.test.mjs](../test/verify.test.mjs)).

All reads for one verification use the same pinned block, chosen as the lowest reported head minus 2, with the block hash agreed by every operator. This prevents mixing state across blocks and lets independent operators answer the same question.

The local fork configuration (`localFork` in [core/config.mjs](../core/config.mjs)) uses one node and is labelled as a dev network in every result.

## Trust assumptions

- **X Layer and the TapeOut contracts** compute `eval`, store containers and enforce container ownership correctly. The TapeOut factory is still upgradeable (processors are frozen); TAP-02 and TAP-10 list this as open.
- **At least one of the two RPC operators is honest**, or they do not collude. A single lying operator is detected; two colluding operators are not.
- **The pin list and network constants** that ship with the client (`extension/src/pins.json`, `core/config.mjs`) are correct. They map each domain to its on-chain name and name the `FrontlineFactory` and the accepted SiteRegistry implementation. They are never fetched from a server.
- **The policy itself is sound.** Frontline shows exactly what the circuit allows, but a team that chooses a 1-of-1 rule gets a 1-of-1 rule.
- **Signer and guardian keys** are not compromised beyond what the policy tolerates.
- **The extension or wallet code** that runs the check is the code that was reviewed.

## Failure modes

| Situation | Behaviour |
|---|---|
| Fewer than two operators answer | Read rejected (`rpc-unavailable`); signing stays blocked on pinned sites |
| Operators return different bytes or block hashes | Read rejected (`chain-disagreement`); no majority vote |
| SiteRegistry implementation changed | Rejected (`store-changed`) until the client pins the new implementation |
| Circuit NFT moved out of the gate | `governed()` is false and the holder is not a factory gate: `not-governed` |
| Release approved but manifest not uploaded yet | `manifest-missing`; signing blocked until the upload finishes |
| Served file differs, is missing from the release, or comes from an unlisted origin | Mismatch; the tab is replaced by the block page, which lists the violations and links to the verified copy on the TapeKit gateway |
| Verification does not finish within 20 seconds | The signing request is refused (`checking`) |
| User needs to proceed anyway | The block page offers a 10-minute, per-origin override that the user must choose |
| A proposal is not executed within 14 days of `readyAt` | `Expired`; it must be proposed again |
| Signers rotated while proposals are pending | Pending proposals become `StaleProposal` |
| Uploader tries to write bytes outside the release | `NotInRelease`; nothing is written |
| Circuit returns 0 | `execute` reverts with `NotApproved(inputs)`, showing the exact bits |

See [SECURITY.md](../SECURITY.md) for the threat model and the known limitations of a browser-extension check.
