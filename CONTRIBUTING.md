# Contributing

Thanks for helping. This file covers setup, the checks that must pass, and where things live. For how the system fits together, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); for the threat model, [SECURITY.md](SECURITY.md).

## Setup

You need Node 22 (Vitest and jsdom require 22.12 or later), [Foundry](https://book.getfoundry.sh/getting-started/installation), and Chrome or Chrome for Testing for the end-to-end checks.

```bash
git clone --recurse-submodules <repo-url>
cd frontline
npm ci
cd app && npm ci && cd ..
```

If you cloned without `--recurse-submodules`, run `git submodule update --init --recursive` to fetch `contracts/lib/forge-std`.

The root package (core, CLI, extension build, scripts) and the web app (`app/`) are separate npm projects, each with its own `package-lock.json`. There are no npm workspaces.

## Checks

These run without network access to X Layer and without secrets. CI runs them on every push and pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

| What | Command | Where |
|---|---|---|
| Core unit tests (circuit compiler, TAP-02 vectors, ABI, verifier, agreement RPC) | `npm test` | repo root |
| Contracts build | `forge build` | `contracts/` |
| Contract tests against TapeOut mocks | `npm run test:contracts` (runs `forge test`) | repo root |
| App type check | `npm run typecheck` | `app/` |
| App lint | `npm run lint` | `app/` |
| App unit tests | `npm test` | `app/` |
| App production build | `VITE_NETWORK=mainnet npm run build` | `app/` |

`npm run app:test` at the root runs the app type check and unit tests together.

Checks that need more than a checkout:

| What | Command | Needs |
|---|---|---|
| Contract tests against the real TapeOut contracts on an X Layer mainnet fork | `npm run test:fork` | RPC access to X Layer (`FORK_XLAYER=1`; set `XLAYER_RPC` to use another endpoint). Without `FORK_XLAYER`, the fork suite skips itself. |
| Extension end to end in Chromium | `CHROME_PATH=/path/to/chrome npm run test:e2e` | `npm run demo` running in another terminal |
| App end to end (release flow, guardian veto, axe scans) | `npm run app:e2e` | `npm run demo` running in another terminal |

`npm run demo` forks X Layer mainnet with anvil and deploys everything with throwaway keys, so it needs RPC access to X Layer.

## Generated files

If you change a contract's ABI or the Solidity test fixtures, regenerate them:

```bash
npm run fixtures
```

This rewrites `contracts/test/fixtures/Fixtures.sol` (compiled policy circuits and a sample release), rebuilds the contracts, and regenerates the gate and factory ABIs in `cli/abi.mjs` and `app/src/config/abi.ts`. Commit the results with the change.

## Style

- Plain JavaScript modules (`.mjs`) in `core/`, `cli/`, `extension/` and `scripts/`, with `.d.mts` declarations next to the core modules used by the app. `core/` stays free of runtime dependencies except `viem` in the release builder.
- TypeScript, React and Tailwind in `app/`. Format with `npm run format` in `app/`.
- Solidity 0.8.28, optimizer on, `cancun` EVM (see `contracts/foundry.toml`).
- Network addresses are constants in the client (`core/config.mjs`, `contracts/src/XLayer.sol`). Never add code that fetches pins, factory addresses or RPC lists from a server.
- Any change to what the verifier accepts needs a test that shows the rejected case.

## Pull requests

Keep each pull request to one change, describe what it does and how you checked it, and make sure the checks above pass. Report security issues privately (see [SECURITY.md](SECURITY.md)), not in a pull request.
