# Security

Frontline exists to stop one class of attack: users being drained through a DeFi frontend that was replaced, while the protocol's contracts are untouched. This file states what it defends against, what it does not, and how to report a problem. The design is described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Reporting a vulnerability

Please open a private security advisory on GitHub (the repository's **Security** tab, then **Report a vulnerability**). Do not open a public issue for anything that could put users at risk. Include the affected component (contracts, verifier, extension, CLI, app), steps to reproduce, and the impact you expect. We will acknowledge the report in the advisory thread and coordinate a fix and disclosure there.

The contracts have not had an external audit.

## Threat model

The attacker wants a user on `app.protocol.xyz` to sign something the protocol never shipped. The table lists the attacks Frontline was designed against and what stops each one.

| Attack | Example | What stops it |
|---|---|---|
| Registrar or DNS hijack | The registrar account is taken over and the domain points at a drainer copy of the site | The served document and scripts do not match the manifest the circuit approved. The extension blocks signing and replaces the tab. |
| CDN or hosting compromise | A script on the CDN is swapped, or an inline script is injected | Every script, stylesheet and inline script is hashed and compared; any file not in the release, with a different hash, or from an unlisted origin is a violation. |
| Malicious deploy from stolen CI credentials | CI pushes a build the team never reviewed | The build is not an approved release. Publishing a new release needs a circuit-approved proposal, which CI credentials alone cannot produce. |
| One stolen team key | The attacker proposes a release with a drainer build | With the 2-of-3 policy, one key is not enough before or after the delay (`test_oneStolenKeyCannotRelease`). The key also cannot write to the DeWEB container directly (`test_stolenKeyCannotWriteContainerDirectly`). |
| Malicious insider | One signer proposes a release carrying a backdoor | Other signers see the manifest and file diff before approving. During the delay, the watchtower (`frontline watch --expect ... --veto`) flags or vetoes any release whose manifest is not an expected build, and a guardian veto blocks in every case. |
| Uploading bytes outside the release | An uploader writes extra files into the container | Uploads must prove membership in the approved Merkle root (`NotInRelease`), so only the approved chunks can be written. |
| Compromised or lying RPC node | One RPC operator returns a fake release or fake block | Reads need two independent operators (OKX and dRPC) to return identical bytes at the same pinned block. Any disagreement rejects the read; there is no majority vote. Two hostnames of one operator do not count as two. |
| SiteRegistry implementation swapped | The DeWEB store proxy is upgraded to code that serves different bytes | The verifier reads the proxy's implementation slot and fails closed unless it is a pinned implementation. |
| Circuit moved to a non-Frontline holder | The circuit NFT is transferred away from the gate | The verifier requires the holder to be a gate from the pinned `FrontlineFactory`, and that gate to report it governs the circuit. |
| Re-pinning a domain | A hijacker tries to point the domain at their own gate | The domain-to-name pins ship with the client and are never fetched from a server, so a hijacker cannot change them. |
| Replay or reuse of approvals | An old approval or signature is reused | EIP-712 approvals bind the gate, the proposal id and the action hash. Executed proposals cannot run again, proposals expire 14 days after `readyAt`, and rotating signers invalidates pending proposals. Malleable signatures are rejected. |

## Fails closed

On a pinned site, signing stays blocked when the release cannot be read, when operators disagree, when the SiteRegistry implementation is not pinned, when the manifest is missing or does not hash to the approved value, or when verification does not finish within 20 seconds. The block page offers a 10-minute, per-origin override that the user has to choose on purpose.

## What Frontline does not protect against

- **Sites that are not pinned.** Only domains mapped to an on-chain name in the client's pin list are checked. Whoever curates that list decides which name governs which domain.
- **A malicious or compromised extension update, or a compromised wallet.** The check is only as trustworthy as the client that runs it. A malicious extension update could disable it. Distribute builds through a store with review, pin the extension ID (`extension/src/extension-id.txt` and `public-key.txt` keep it stable), and prefer a wallet-native check.
- **Code that runs before the guard.** A page-world script cannot be a perfect fence. Code that grabbed the wallet provider before `guard.js`, or that reaches wallet internals, can go around the request hold. The extension also replaces any tab whose code does not match, which limits the window, and a wallet-native check has no such gap.
- **A server that answers the page and the checker differently.** The extension re-fetches resources (from the HTTP cache where possible) to hash them. Browser-level or wallet-level hashing of the bytes actually executed would close this gap.
- **Runtime code generation.** Code built with `eval` or `new Function` from approved scripts is not covered. Releases should ship a Content Security Policy that forbids it.
- **A bad but approved release.** If enough signers approve a malicious build under the circuit's rule, Frontline will verify it. The policy, the delay, the guardian and the watchtower are the controls here.
- **Keys beyond the policy's tolerance.** With 2 of 3 keys an attacker satisfies the default policy after the delay unless a guardian vetoes. With all 3, they can also skip the delay; the guardian veto still blocks.
- **Two colluding RPC operators**, or a fault in X Layer or the TapeOut contracts themselves. The TapeOut factory is still upgradeable (processors are frozen as of 2026-10-22); TAP-02 and TAP-10 list this as open.
- **Contract bugs and phishing on other domains.** Frontline checks that a pinned domain serves the approved release. It does not audit the protocol's contracts or stop look-alike domains that are not pinned.

## Operational advice for protocol teams

- Keep signer keys on separate devices and people; use `approveBySig` so cold keys can approve offline.
- Run the watchtower with the guardian key and the expected build bundles, with `--veto`.
- Use a delay long enough for the watchtower and guardian to react (the default is 48 hours, the maximum is 30 days).
- Run `frontline verify --name <name> --url <domain>` from CI or a monitor; it exits non-zero on a mismatch.
- Ship a strict Content Security Policy with every release.
