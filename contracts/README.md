# contracts

Foundry project for FrontlineGate and FrontlineFactory. See the [main README](../README.md).

- `forge test`: unit tests against TapeOut mocks (TAP-02 evaluator in Solidity)
- `FORK_XLAYER=1 forge test --match-contract XLayerFork -vv`: against the real TapeOut contracts on an X Layer mainnet fork
- `script/Deploy.s.sol`: sets a protocol up on X Layer
