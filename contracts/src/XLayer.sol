// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// TapeOut and DeWEB contracts on X Layer mainnet (chainId 196), from TAP-10 "Deployments"
/// and TapeKit kernel/src/config.js, re-read on 2026-11-26.
library XLayer {
    uint256 internal constant CHAIN_ID = 196;
    uint256 internal constant AREA_CODE = 2;
    address internal constant TAPE_FACTORY = 0x1f09DAeFA827f02CBb40967cc91b259763760761;
    address internal constant CONTAINER_OPENER = 0x536adD8F30f03b69f6fbF29d425A816A0dC50106;
    address internal constant SITE_REGISTRY = 0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6;
    address internal constant SITE_REGISTRY_IMPL = 0xa85c4143d1D4A77f54b8e4ecC9E6D1418Afea45f;
    address internal constant DOMAIN_BINDING = 0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9;
    address internal constant DOMAIN_BINDING_IMPL = 0x5eBF29b80789e548907C707530C3C7607C4347Df;
}
