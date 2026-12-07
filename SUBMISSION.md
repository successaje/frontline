# Frontline: X Layer TapeOut Accelerate submission

Draft answers for the submission form (deadline December 7, 2026, 23:59 UTC). Fill in the `TODO` lines after the mainnet deploy.

## Launch checklist (in order, before December 7, 23:59 UTC)

Everything below was rehearsed end to end on a fork of X Layer mainnet on December 6. Fees were read from mainnet that day; gas was 0.02 gwei.

**You need:** Foundry, Node 22, and one X Layer wallet holding **at least 0.1 BEM and 0.1 OKB**. The deploy spends 0.1 BEM (processor fee) and 0.0813 OKB (0.0013 tape-out, 0.08 container, 0 for the name today) plus about 0.0003 OKB of gas. Publishing the app costs about 0.008 OKB more. Pick three signer addresses and one guardian. They can all be accounts in your own wallet: the first release uses the unanimous path, so all three approve once and it ships with no 48-hour wait.

1. **Put the deployer key in a Foundry keystore yourself.** You type the key at the prompt; it is never written in plain text:

   ```bash
   cast wallet import frontline --interactive
   ```

2. **Dry run.** No key is used and nothing is sent. It simulates the whole deploy against live mainnet with your real balances, and stops with the exact amount if anything is short (for example `not enough BEM for the processor deploy fee: need 0.100000 BEM`):

   ```bash
   cd contracts && POLICY=../policies/2of3.json SIGNERS=0xSIGNER1,0xSIGNER2,0xSIGNER3 GUARDIANS=0xGUARDIAN DELAY=172800 forge script script/Deploy.s.sol --rpc-url xlayer --sender 0xYOUR_DEPLOYER
   ```

   Expect `Script ran successfully` and the name you will get (`1.2.494.tape` if nobody creates a processor before you).

3. **Deploy.** The same command with your keystore and `--broadcast`. It writes `deployments/196.json` and prints the name, processor, circuit, container, factory and gate:

   ```bash
   cd contracts && POLICY=../policies/2of3.json SIGNERS=0xSIGNER1,0xSIGNER2,0xSIGNER3 GUARDIANS=0xGUARDIAN DELAY=172800 forge script script/Deploy.s.sol --rpc-url xlayer --account frontline --broadcast
   ```

4. **Build the app for DeWEB.** It reads `deployments/196.json`; hash URLs make every deep link work from the gateway:

   ```bash
   cd app && VITE_NETWORK=mainnet VITE_ROUTER=hash npm run build
   ```

5. **Publish the app through its own gate**, so the access link is Frontline protecting itself. Run the app locally against mainnet (`cd app && VITE_NETWORK=mainnet npm run dev`), open `/console/<your name>` and connect OKX Wallet with signer 1: **New release**, drop `app/dist`, propose v1. Switch the wallet to signers 2 and 3 and approve; **Execute** is enabled at once. Then **Releases → Upload** (about 33 transactions). Your keys stay in the wallet throughout. The same steps run from the CLI if you prefer (`build`, `propose`, `approve` twice, `execute`, `upload`; see the README), which is how they were rehearsed.

6. **Check the access link** at `https://<id>-2-<processor>.tapekit.org/` (for `1.2.494.tape`: `https://1-2-494.tapekit.org/`). It should load the landing page, and `/#/check/<your name>` should show the release verified.

7. **Fill in the addresses** below from `deployments/196.json`, and give the judges access to the private repository (add them as collaborators, or make it public for judging).

8. **Video:** narrate over `.frontline/video/frontline-demo.mp4` (2:36, 1920×1080) using the voiceover script at the end, upload it (YouTube unlisted or Google Drive), and paste the link into the form.

9. **Submit the Google Form.**

## Product

Frontline makes DeFi frontends that can't be hijacked. Each official release of a protocol's frontend is published to X Layer DeWEB under the protocol's TapeOut container. A release only becomes official when a small TapeOut circuit approves it on chain: for example, two of three team keys plus a 48-hour wait, with a guardian veto. A browser extension (and, the goal, OKX Wallet itself) compares what the normal domain is serving with the approved release and blocks signing before the user approves anything if they differ.

## Target users and how to reach them

- **Protocols** whose users sign from a web frontend: DEXs, lending markets, bridges, launchpads, starting with X Layer protocols and the teams hit by the October 31 registrar hijack. They are reached directly, and through the X Layer and TapeOut ecosystem programs.
- **Wallet users**, reached through the wallet. The adoption problem of any verification scheme is that it only protects users whose wallet runs the check. So the pitch is aimed at OKX: if OKX Wallet runs the check natively, every OKX Wallet user on every pinned protocol is protected with nothing to install. Until then, the extension serves security-conscious users, and the CLI's `verify` command lets anyone monitor a domain.

## Revenue model, and why protocols pay and keep paying

- **Monthly subscription per protocol frontend.** It covers DeWEB hosting of every release, the watchtower that alerts on and vetoes unknown release proposals, CI checks that the live domain matches the approved release, and inclusion in the pinned list that wallets enforce.
- **Why they pay:** a frontend hijack drains users while the contracts are untouched. The damage to users and to the protocol's reputation dwarfs the subscription, and today there is no defence once the registrar account falls. With Frontline, an attacker needs the domain *and* two team keys *and* to slip past a 48-hour window watched by the watchtower.
- **Why they keep paying:** every release goes through the gate, so Frontline becomes part of the release process. Pinned status in wallets is an ongoing signal of safety to users.
- **For X Layer:** every migrated frontend lives on X Layer DeWEB. Each release is an on-chain proposal, an approval, a circuit evaluation and an upload, all on X Layer.

## How it uses TapeOut and the ecosystem

| TapeOut feature | How Frontline uses it |
|---|---|
| **Circuits (TAP-02)** | The release rule is a NAND netlist taped out on X Layer. `FrontlineGate` calls the processor's `eval` for every proposal; the rule lives in the circuit, not the contract. |
| **Processors** | The deploy script creates a "Frontline" processor (`createCPU`) and mints its transistors to tape out policy circuits. |
| **Containers (ERC-6551) and DeWEB SiteRegistry** | The circuit's container hosts every release (`frontline/releases/<v>.json` plus the site files). The gate holds the circuit NFT, so only circuit-approved bytes can be written there. |
| **DomainBinding** | The deploy script activates the container's on-chain name, so TapeKit shells and the tapekit.org gateway serve the verified copy. |
| **TapeKit / TAP-10** | Same name format (`1.2.N.tape`), the same multi-operator agreement rule (OKX + dRPC), the same pinned SiteRegistry implementation check. The block page links to the TapeKit gateway's verified copy. |
| **Exhaustive verification** | Small circuits are checked on every input, so the wallet can show users exactly what the release rule allows. |

## Addresses

From `deployments/196.json` after step 3 of the checklist.

- On-chain name: `TODO` (likely `1.2.494.tape`)
- Processor (address and number) and circuit ID: `TODO`
- FrontlineFactory: `TODO`
- FrontlineGate: `TODO`
- Container: `TODO`
- Access link: `TODO` (`https://<id>-2-<processor>.tapekit.org/`, the app served from its own circuit's DeWEB container, published in step 5)

## What was built during the event

Everything in this repository: the circuit compiler and exhaustive checker, `FrontlineGate` and `FrontlineFactory`, the mainnet-fork tests against the real TapeOut contracts, the deploy script, the verifier, the CLI with watchtower, the MV3 extension, the DemoSwap hijack demo, and the web app:

- **Check a site:** a public trust report for any pinned domain or on-chain name, verified live by two RPC operators.
- **Policy designer:** a design-tool workspace that compiles a release rule into a TapeOut circuit, checks every input, and lets you pan, zoom, select and run the circuit.
- **Console:** protocol teams propose, approve, veto, execute and upload releases, with the circuit's exact inputs shown and cross-checked on chain.

## Demo video (under 3 minutes)

`npm run video` records it from the real product (web app, extension, DemoSwap and the X Layer fork) with on-screen captions, and writes `.frontline/video/frontline-demo.mp4` (1920×1080, 2:36 on the current build). Narrate over it using the script below. It publishes a release on the fork, so restart `npm run demo` afterwards.

### Voiceover script

Timed to the current recording, about 320 words at an easy pace. Each line starts when its caption appears and ends before the next one, so read at a normal speed and pause between lines.

| Start | Line |
|---|---|
| 0:00 | This is Frontline: DeFi frontends that can't be hijacked. |
| 0:05 | Attackers skip the contracts and take over the website. Users sign whatever it serves. |
| 0:10 | On October 31st, one registrar hijack sent users of several protocols to a drainer. |
| 0:16 | Frontline makes every release pass a TapeOut circuit on X Layer. This one: two of three signers, then a 48-hour delay. |
| 0:24 | All three together can skip the delay, and a guardian can always veto. It's nineteen NAND gates. Flip an input, and watch the signal move. |
| 0:34 | Select any part to see what it does. And because the circuit is small, it's checked on all thirty-two inputs, so anyone can read exactly what the rule allows. |
| 0:47 | The wallet checks the page against its approved release first. It matches, so the swap goes through. |
| 0:53 | Now the domain is hijacked: same URL, same look, plus a drainer script. |
| 0:58 | Frontline closes the tab before anything is signed, and shows exactly which files changed. |
| 1:06 | One click opens the verified copy, served byte for byte from X Layer DeWEB. |
| 1:14 | For teams, every release goes through the gate that holds the circuit. |
| 1:22 | Alice drops in the new build, hashed file by file in the browser. Signers see exactly what changed, and approve two hashes that commit to every byte. |
| 1:34 | One approval isn't enough; the circuit needs another. Bob approves. |
| 1:43 | Two of three. The 48-hour delay starts, and a guardian can still veto. |
| 1:49 | Two days later, these exact bits go to the circuit's eval on X Layer. The drawing matches the chain, and Bob executes. |
| 2:00 | Only approved bytes can be uploaded to the DeWEB container. Nothing else can be written there. |
| 2:07 | What about an insider with one stolen key? Alice's key proposes the drainer build. |
| 2:18 | The guardian's watchtower flags the unknown build during the delay, and vetoes it. |
| 2:24 | Protocols pay monthly per frontend, or self-host the open source. |
| 2:28 | Our ask: OKX Wallet runs this check natively, so every user is protected with nothing to install. |
