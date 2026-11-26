// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {FrontlineGate} from "../src/FrontlineGate.sol";
import {FrontlineFactory} from "../src/FrontlineFactory.sol";
import {XLayer} from "../src/XLayer.sol";
import {
    ICircuits,
    ITapeFactory,
    ISiteRegistry,
    IContainerOpener,
    IDomainBinding,
    ITransistors
} from "../src/interfaces/ITapeOut.sol";
import {Fixtures} from "./fixtures/Fixtures.sol";

interface IERC20 {
    function approve(address, uint256) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

/// End-to-end against the real TapeOut contracts on an X Layer mainnet fork:
/// create a processor, tape out the policy circuit, open its DeWEB container, hand it to a gate,
/// approve a release through the circuit's on-chain `eval`, and upload it into the real SiteRegistry.
/// Run with: FORK_XLAYER=1 forge test --match-contract XLayerFork -vv
contract XLayerForkTest is Test {
    ITapeFactory tapeFactory = ITapeFactory(XLayer.TAPE_FACTORY);
    ISiteRegistry site = ISiteRegistry(XLayer.SITE_REGISTRY);
    IContainerOpener opener = IContainerOpener(XLayer.CONTAINER_OPENER);
    IDomainBinding binding = IDomainBinding(XLayer.DOMAIN_BINDING);

    address team = makeAddr("protocol-team");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    address guardian = makeAddr("guardian");

    ICircuits cpu;
    uint256 cpuIndex;
    uint256 circuitId;
    FrontlineGate gate;

    function setUp() public {
        if (!vm.envOr("FORK_XLAYER", false)) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(vm.envOr("XLAYER_RPC", string("https://rpc.xlayer.tech")));
        vm.deal(team, 10 ether);

        // 1. a "Frontline" processor (deploy fee is paid in BEM)
        cpuIndex = tapeFactory.cpuCount();
        address bem = tapeFactory.bem();
        deal(bem, team, tapeFactory.deployFee());
        vm.startPrank(team);
        IERC20(bem).approve(address(tapeFactory), tapeFactory.deployFee());
        address created = tapeFactory.createCPU("Frontline", "FRONT", "Release-approval circuits for DeFi frontends", 1_000_000, 0);
        vm.stopPrank();
        cpu = ICircuits(tapeFactory.cpuAt(cpuIndex));
        assertTrue(tapeFactory.isCPU(address(cpu)));
        console2.log("createCPU returned", created);
        console2.log("processor", address(cpu), "transistors", cpu.transistors());

        // 2. mint transistors and tape out the 2-of-3 + delay + veto circuit
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_2OF3();
        ITransistors tr = ITransistors(cpu.transistors());
        uint256 gates = nl.length / 7;
        vm.startPrank(team);
        _mint(tr, gates);
        circuitId = cpu.tapeout{value: cpu.TAPEOUT_FEE()}(nl, nIn, nOut);
        assertEq(cpu.ownerOf(circuitId), team);
        assertEq(cpu.netlist(circuitId), nl);

        // 3. open the container and activate its on-chain name
        opener.open{value: opener.FEE()}(address(cpu), circuitId);
        address ctr = opener.accountOf(address(cpu), circuitId);
        binding.bind{value: binding.monthlyFee() * 120}(_name(), ctr, 120);
        vm.stopPrank();
        assertTrue(binding.isContainerLive(ctr));

        // 4. a gate, and hand it the circuit
        FrontlineFactory factory = new FrontlineFactory(tapeFactory, site, opener);
        address[] memory signers = new address[](3);
        signers[0] = alice;
        signers[1] = bob;
        signers[2] = carol;
        address[] memory guardians = new address[](1);
        guardians[0] = guardian;
        vm.startPrank(team);
        gate = factory.createGate(cpu, circuitId, signers, guardians, 2 days);
        cpu.safeTransferFrom(team, address(gate), circuitId);
        vm.stopPrank();
    }

    function _mint(ITransistors tr, uint256 amount) internal {
        // Transistors of new processors are paid for in BEM (ERC-20), not in OKB.
        address bem = tapeFactory.bem();
        console2.log("transistor mintPrice", tr.mintPrice(), "supplyCap", tr.supplyCap());
        deal(bem, team, IERC20(bem).balanceOf(team) + 1e12);
        IERC20(bem).approve(address(tr), type(uint256).max);
        uint256 before = IERC20(bem).balanceOf(team);
        tr.mint(0, amount);
        console2.log("BEM paid for transistors", before - IERC20(bem).balanceOf(team));
        assertGe(tr.balanceOf(team, 0), amount);
    }

    function _name() internal view returns (string memory) {
        return string.concat(vm.toString(circuitId), ".2.", vm.toString(cpuIndex), ".tape");
    }

    function test_realCircuitMatchesSpecOnEveryInput() public view {
        for (uint256 x; x < 32; ++x) {
            bytes memory out = cpu.eval(circuitId, abi.encodePacked(uint8(x)));
            uint256 count = (x & 1) + ((x >> 1) & 1) + ((x >> 2) & 1);
            bool delayOk = (x >> 3) & 1 == 1;
            bool vetoed = (x >> 4) & 1 == 1;
            bool want = !vetoed && ((count >= 2 && delayOk) || count == 3);
            assertEq(uint8(out[0]) & 1 == 1, want);
        }
    }

    function test_gateGovernsRealContainer() public view {
        assertTrue(gate.governed());
        assertTrue(site.canEdit(gate.container(), address(gate)));
        assertFalse(site.canEdit(gate.container(), alice));
        assertFalse(site.canEdit(gate.container(), team));
        console2.log("on-chain name", _name());
        console2.log("container", gate.container());
    }

    function test_releaseThroughRealEvalAndUploadToSiteRegistry() public {
        vm.prank(alice);
        uint256 id = gate.propose(
            address(gate), 0, abi.encodeCall(FrontlineGate.release, (1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT))
        );
        vm.warp(block.timestamp + 2 days);
        assertFalse(gate.isApproved(id), "one key is not enough");
        vm.prank(bob);
        gate.approve(id);
        assertTrue(gate.isApproved(id));
        uint256 g0 = gasleft();
        gate.execute(id);
        console2.log("execute gas (incl. real eval)", g0 - gasleft());

        for (uint256 i; i < Fixtures.RELEASE_CHUNKS; ++i) {
            (FrontlineGate.Chunk memory c, bytes32[] memory proof) = Fixtures.releaseChunk(i);
            FrontlineGate.Chunk[] memory cs = new FrontlineGate.Chunk[](1);
            cs[0] = c;
            bytes32[][] memory ps = new bytes32[][](1);
            ps[0] = proof;
            vm.prank(carol);
            gate.upload(cs, ps);
        }
        address ctr = gate.container();
        (uint32 size,, bytes32 sha,, uint256 chunks) = site.fileInfo(ctr, "frontline/releases/1.json");
        assertEq(sha, Fixtures.RELEASE_MANIFEST_SHA256);
        assertEq(sha256(site.read(ctr, "frontline/releases/1.json")), sha);
        assertEq(chunks, 1);
        assertGt(size, 0);
        (,, bytes32 appSha,, uint256 appChunks) = site.fileInfo(ctr, "assets/app.js");
        assertEq(appChunks, 2);
        assertEq(sha256(site.read(ctr, "assets/app.js")), appSha);
        assertEq(site.pathCount(ctr), 3);
    }

    function test_stolenTeamKeyCannotTouchRealContainer() public {
        address ctr = gate.container();
        vm.prank(team);
        vm.expectRevert();
        site.putFile(ctr, "index.html", "text/html", bytes32(0), bytes("<script>drain()</script>"));
        vm.prank(alice);
        vm.expectRevert();
        site.putFile(ctr, "index.html", "text/html", bytes32(0), bytes("<script>drain()</script>"));
    }
}
