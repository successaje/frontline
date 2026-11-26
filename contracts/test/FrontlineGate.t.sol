// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {FrontlineGate} from "../src/FrontlineGate.sol";
import {FrontlineFactory} from "../src/FrontlineFactory.sol";
import {ICircuits, ITapeFactory, ISiteRegistry, IContainerOpener} from "../src/interfaces/ITapeOut.sol";
import {MockCircuits, MockFactory, MockSiteRegistry, MockOpener} from "./mocks/TapeOutMocks.sol";
import {Fixtures} from "./fixtures/Fixtures.sol";

contract FrontlineGateTest is Test {
    MockCircuits cpu;
    MockFactory tapeFactory;
    MockSiteRegistry site;
    MockOpener opener;
    FrontlineFactory factory;
    FrontlineGate gate;
    uint256 circuitId;

    uint256 constant DELAY = 2 days;
    uint256 aliceKey = 0xA11CE;
    uint256 bobKey = 0xB0B;
    uint256 carolKey = 0xCA201;
    address alice;
    address bob;
    address carol;
    address guardian = makeAddr("guardian");
    address attacker = makeAddr("attacker");
    address uploader = makeAddr("ci-uploader");

    function setUp() public {
        alice = vm.addr(aliceKey);
        bob = vm.addr(bobKey);
        carol = vm.addr(carolKey);
        cpu = new MockCircuits();
        tapeFactory = new MockFactory();
        tapeFactory.add(address(cpu));
        site = new MockSiteRegistry();
        opener = new MockOpener(site);
        factory = new FrontlineFactory(ITapeFactory(address(tapeFactory)), ISiteRegistry(address(site)), IContainerOpener(address(opener)));

        // the protocol team tapes out its release-approval circuit and opens its container
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_2OF3();
        circuitId = cpu.tapeout(nl, nIn, nOut);
        opener.open(address(cpu), circuitId);

        address[] memory signers = new address[](3);
        signers[0] = alice;
        signers[1] = bob;
        signers[2] = carol;
        address[] memory guardians = new address[](1);
        guardians[0] = guardian;
        address predicted = factory.predictGate(address(this), ICircuits(address(cpu)), circuitId, signers, guardians, uint32(DELAY));
        gate = factory.createGate(ICircuits(address(cpu)), circuitId, signers, guardians, uint32(DELAY));
        assertEq(address(gate), predicted, "predictGate");

        // hand the circuit (and with it the container) to the gate
        cpu.safeTransferFrom(address(this), address(gate), circuitId);
    }

    // ------------------------------------------------------------ helpers

    function _proposeRelease(address by, uint64 version, bytes32 sha, bytes32 root) internal returns (uint256 id) {
        vm.prank(by);
        id = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.release, (version, sha, root)));
    }

    function _uploadAll(address by) internal {
        for (uint256 i; i < Fixtures.RELEASE_CHUNKS; ++i) {
            (FrontlineGate.Chunk memory c, bytes32[] memory proof) = Fixtures.releaseChunk(i);
            FrontlineGate.Chunk[] memory cs = new FrontlineGate.Chunk[](1);
            cs[0] = c;
            bytes32[][] memory ps = new bytes32[][](1);
            ps[0] = proof;
            vm.prank(by);
            gate.upload(cs, ps);
        }
    }

    // ------------------------------------------------------------ wiring

    function test_gateHoldsCircuitAndGovernsContainer() public view {
        assertTrue(factory.isGate(address(gate)));
        assertTrue(gate.governed());
        assertEq(gate.container(), opener.accountOf(address(cpu), circuitId));
        assertTrue(site.canEdit(gate.container(), address(gate)));
        assertFalse(site.canEdit(gate.container(), alice));
        assertEq(address(gate.policyCpu()), address(cpu));
        assertEq(gate.policyId(), circuitId);
    }

    function test_rejectsUnrelatedNft() public {
        MockCircuits other = new MockCircuits();
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_2OF3();
        uint256 id = other.tapeout(nl, nIn, nOut);
        vm.expectRevert(bytes("ERC721: transfer to non receiver"));
        other.safeTransferFrom(address(this), address(gate), id);
    }

    // ------------------------------------------------------------ the rule lives in the circuit

    function test_twoOfThreeAfterDelayPublishesRelease() public {
        uint256 id = _proposeRelease(alice, 1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT);
        vm.prank(bob);
        gate.approve(id);
        assertFalse(gate.isApproved(id), "not before delay");
        vm.expectRevert(abi.encodeWithSelector(FrontlineGate.NotApproved.selector, hex"03"));
        gate.execute(id);

        vm.warp(block.timestamp + DELAY);
        assertEq(gate.inputsOf(id), hex"0b"); // alice | bob | delay
        assertTrue(gate.isApproved(id));
        vm.prank(attacker); // anyone can execute once the circuit says yes
        gate.execute(id);

        (uint256 index, FrontlineGate.Release memory r) = gate.currentRelease();
        assertEq(index, 0);
        assertEq(r.version, 1);
        assertEq(r.manifestSha256, Fixtures.RELEASE_MANIFEST_SHA256);
        assertEq(r.uploadRoot, Fixtures.RELEASE_ROOT);
        assertEq(r.proposalId, id);
    }

    function test_oneStolenKeyCannotRelease() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(uint256(0xbad)), bytes32(uint256(0xbad)));
        vm.warp(block.timestamp + DELAY + 7 days); // waiting longer does not help
        assertEq(gate.inputsOf(id), hex"09"); // alice | delay
        assertFalse(gate.isApproved(id));
        vm.expectRevert(abi.encodeWithSelector(FrontlineGate.NotApproved.selector, hex"09"));
        gate.execute(id);
    }

    function test_allThreeSkipDelay() public {
        uint256 id = _proposeRelease(alice, 1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT);
        vm.prank(bob);
        gate.approve(id);
        vm.prank(carol);
        gate.approve(id);
        assertEq(gate.inputsOf(id), hex"07");
        gate.execute(id);
        assertEq(gate.releaseCount(), 1);
    }

    function test_guardianVetoBlocksEvenUnanimous() public {
        uint256 id = _proposeRelease(alice, 1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT);
        vm.prank(bob);
        gate.approve(id);
        vm.prank(guardian);
        gate.veto(id);
        vm.prank(carol);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        assertEq(gate.inputsOf(id), hex"1f");
        assertFalse(gate.isApproved(id));
        vm.expectRevert(abi.encodeWithSelector(FrontlineGate.NotApproved.selector, hex"1f"));
        gate.execute(id);
    }

    function test_onlyGuardiansVeto() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        vm.prank(attacker);
        vm.expectRevert(FrontlineGate.NotGuardian.selector);
        gate.veto(id);
    }

    function test_revokeDropsApproval() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        vm.prank(bob);
        gate.approve(id);
        vm.prank(bob);
        gate.revoke(id);
        vm.warp(block.timestamp + DELAY);
        assertFalse(gate.isApproved(id));
    }

    /// The gate has no hard-coded rule: swap the circuit and the same facts give a different answer.
    function test_policyIsWhateverTheCircuitSays() public {
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_1OF3_NO_FAST();
        uint256 looseId = cpu.tapeout(nl, nIn, nOut);
        uint256 p = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        vm.prank(bob);
        gate.approve(p);
        vm.warp(block.timestamp + DELAY);
        uint256 change = 0;
        vm.prank(alice);
        change = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setPolicy, (ICircuits(address(cpu)), looseId)));
        vm.prank(bob);
        gate.approve(change);
        vm.warp(block.timestamp + DELAY);
        gate.execute(change);
        assertEq(gate.policyId(), looseId);

        // under the new circuit a single signer is enough after the delay
        uint256 q = _proposeRelease(carol, 1, bytes32(0), bytes32(0));
        assertFalse(gate.isApproved(q));
        vm.warp(block.timestamp + DELAY);
        assertTrue(gate.isApproved(q));
    }

    function test_policyMustMatchSignerCount() public {
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_2OF4();
        uint256 fourId = cpu.tapeout(nl, nIn, nOut);
        vm.prank(alice);
        uint256 id = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setPolicy, (ICircuits(address(cpu)), fourId)));
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        vm.expectRevert(abi.encodeWithSelector(FrontlineGate.BadPolicy.selector, "input count must be signers + 2"));
        gate.execute(id);
    }

    function test_rejectsNonTapeOutPolicy() public {
        MockCircuits rogue = new MockCircuits();
        (bytes memory nl, uint32 nIn, uint32 nOut) = Fixtures.POLICY_1OF3_NO_FAST();
        uint256 rid = rogue.tapeout(nl, nIn, nOut);
        vm.prank(alice);
        uint256 id = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setPolicy, (ICircuits(address(rogue)), rid)));
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        vm.expectRevert(abi.encodeWithSelector(FrontlineGate.BadPolicy.selector, "not a TapeOut processor"));
        gate.execute(id);
    }

    // ------------------------------------------------------------ uploads

    function test_approvedChunksLandInContainer() public {
        uint256 id = _proposeRelease(alice, 1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT);
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        gate.execute(id);

        vm.prank(alice);
        gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setUploader, (uploader, true)));
        // uploader is not yet allowed (that proposal is still pending)
        (FrontlineGate.Chunk memory c0, bytes32[] memory p0) = Fixtures.releaseChunk(0);
        FrontlineGate.Chunk[] memory cs = new FrontlineGate.Chunk[](1);
        cs[0] = c0;
        bytes32[][] memory ps = new bytes32[][](1);
        ps[0] = p0;
        vm.prank(uploader);
        vm.expectRevert(FrontlineGate.NotUploader.selector);
        gate.upload(cs, ps);

        _uploadAll(carol); // signers may upload approved bytes without further approval

        address ctr = gate.container();
        (uint32 size,, bytes32 sha,, uint256 chunks) = site.fileInfo(ctr, "frontline/releases/1.json");
        assertEq(sha, Fixtures.RELEASE_MANIFEST_SHA256);
        assertEq(sha256(site.read(ctr, "frontline/releases/1.json")), Fixtures.RELEASE_MANIFEST_SHA256);
        assertGt(size, 0);
        assertEq(chunks, 1);
        (uint32 appSize,, bytes32 appSha,, uint256 appChunks) = site.fileInfo(ctr, "assets/app.js");
        assertEq(appChunks, 2);
        assertGt(appSize, 24_000);
        assertEq(sha256(site.read(ctr, "assets/app.js")), appSha);
        (,, bytes32 idxSha,,) = site.fileInfo(ctr, "index.html");
        assertEq(sha256(site.read(ctr, "index.html")), idxSha);
    }

    function test_unapprovedBytesCannotBeUploaded() public {
        uint256 id = _proposeRelease(alice, 1, Fixtures.RELEASE_MANIFEST_SHA256, Fixtures.RELEASE_ROOT);
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        gate.execute(id);

        (FrontlineGate.Chunk memory c, bytes32[] memory proof) = Fixtures.releaseChunk(Fixtures.RELEASE_CHUNKS - 1);
        c.data = bytes("<script>drain()</script>");
        FrontlineGate.Chunk[] memory cs = new FrontlineGate.Chunk[](1);
        cs[0] = c;
        bytes32[][] memory ps = new bytes32[][](1);
        ps[0] = proof;
        vm.prank(alice);
        vm.expectRevert(FrontlineGate.NotInRelease.selector);
        gate.upload(cs, ps);
    }

    function test_stolenKeyCannotWriteContainerDirectly() public {
        address ctr = gate.container();
        vm.prank(alice);
        vm.expectRevert(bytes("not editor"));
        site.putFile(ctr, "index.html", "text/html", bytes32(0), bytes("<script>drain()</script>"));
    }

    function test_uploadNeedsARelease() public {
        (FrontlineGate.Chunk memory c, bytes32[] memory proof) = Fixtures.releaseChunk(0);
        FrontlineGate.Chunk[] memory cs = new FrontlineGate.Chunk[](1);
        cs[0] = c;
        bytes32[][] memory ps = new bytes32[][](1);
        ps[0] = proof;
        vm.prank(alice);
        vm.expectRevert(FrontlineGate.NoRelease.selector);
        gate.upload(cs, ps);
    }

    // ------------------------------------------------------------ lifecycle

    function test_versionsIncreaseAndRollback() public {
        uint256 a = _proposeRelease(alice, 1, bytes32(uint256(1)), bytes32(uint256(1)));
        uint256 b = _proposeRelease(alice, 2, bytes32(uint256(2)), bytes32(uint256(2)));
        uint256 c = _proposeRelease(alice, 2, bytes32(uint256(3)), bytes32(uint256(3)));
        for (uint256 i = a; i <= c; ++i) {
            vm.prank(bob);
            gate.approve(i);
        }
        vm.warp(block.timestamp + DELAY);
        gate.execute(a);
        gate.execute(b);
        vm.expectRevert(FrontlineGate.VersionNotIncreasing.selector);
        gate.execute(c);

        vm.prank(alice);
        uint256 rb = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.rollback, (0)));
        vm.prank(carol);
        gate.approve(rb);
        vm.warp(block.timestamp + DELAY);
        gate.execute(rb);
        (uint256 index, FrontlineGate.Release memory r) = gate.currentRelease();
        assertEq(index, 0);
        assertEq(r.version, 1);
    }

    function test_executedProposalCannotRunTwice() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY);
        gate.execute(id);
        vm.expectRevert(FrontlineGate.AlreadyExecuted.selector);
        gate.execute(id);
    }

    function test_proposalsExpire() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        vm.prank(bob);
        gate.approve(id);
        vm.warp(block.timestamp + DELAY + gate.EXECUTION_WINDOW() + 1);
        assertFalse(gate.isApproved(id));
        vm.expectRevert(FrontlineGate.Expired.selector);
        gate.execute(id);
    }

    function test_rotatingSignersInvalidatesPendingProposals() public {
        uint256 pending = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        address dave = makeAddr("dave");
        address[] memory next = new address[](3);
        next[0] = bob;
        next[1] = carol;
        next[2] = dave;
        vm.prank(alice);
        uint256 rot = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setSigners, (next)));
        vm.prank(bob);
        gate.approve(rot);
        vm.prank(bob);
        gate.approve(pending);
        vm.warp(block.timestamp + DELAY);
        gate.execute(rot);
        assertEq(gate.signers()[2], dave);
        assertFalse(gate.isApproved(pending));
        vm.expectRevert(FrontlineGate.StaleProposal.selector);
        gate.execute(pending);
        vm.prank(alice);
        vm.expectRevert(FrontlineGate.NotSigner.selector);
        gate.propose(address(gate), 0, "");
    }

    function test_governedCallsAreSelfOnly() public {
        vm.prank(alice);
        vm.expectRevert(FrontlineGate.OnlySelf.selector);
        gate.release(1, bytes32(0), bytes32(0));
        vm.expectRevert(FrontlineGate.OnlySelf.selector);
        gate.setDelay(0);
    }

    // ------------------------------------------------------------ offline approvals

    function test_approveBySig() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        bytes32 digest = gate.approvalDigest(id);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(carolKey, digest);
        vm.prank(attacker); // any relayer
        gate.approveBySig(id, carol, v, r, s);
        vm.warp(block.timestamp + DELAY);
        assertEq(gate.inputsOf(id), hex"0d"); // alice | carol | delay
        assertTrue(gate.isApproved(id));
    }

    function test_approveBySigRejectsWrongSigner() public {
        uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(0xBAD, gate.approvalDigest(id));
        vm.expectRevert(FrontlineGate.BadSignature.selector);
        gate.approveBySig(id, carol, v, r, s);
    }

    // ------------------------------------------------------------ exhaustive: gate agrees with circuit

    /// For every approval set, veto flag and delay state, the gate's decision equals the spec.
    function test_exhaustiveAgainstSpec() public {
        for (uint256 mask; mask < 8; ++mask) {
            for (uint256 v; v < 2; ++v) {
                for (uint256 d; d < 2; ++d) {
                    uint256 snap = vm.snapshotState();
                    uint256 id = _proposeRelease(alice, 1, bytes32(0), bytes32(0));
                    if (mask & 1 == 0) {
                        vm.prank(alice);
                        gate.revoke(id);
                    }
                    if (mask & 2 != 0) {
                        vm.prank(bob);
                        gate.approve(id);
                    }
                    if (mask & 4 != 0) {
                        vm.prank(carol);
                        gate.approve(id);
                    }
                    if (v == 1) {
                        vm.prank(guardian);
                        gate.veto(id);
                    }
                    if (d == 1) vm.warp(block.timestamp + DELAY);
                    uint256 count = (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
                    bool want = v == 0 && ((count >= 2 && d == 1) || count == 3);
                    assertEq(gate.isApproved(id), want);
                    vm.revertToState(snap);
                }
            }
        }
    }

    // ------------------------------------------------------------ enumerable roles

    function test_guardiansAndUploadersAreListed() public {
        address[] memory g = gate.guardians();
        assertEq(g.length, 1);
        assertEq(g[0], guardian);
        assertTrue(gate.isGuardian(guardian));

        address g2 = makeAddr("guardian-2");
        vm.prank(alice);
        uint256 a = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setGuardian, (g2, true)));
        vm.prank(alice);
        uint256 b = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setUploader, (uploader, true)));
        vm.prank(alice);
        uint256 c = gate.propose(address(gate), 0, abi.encodeCall(FrontlineGate.setGuardian, (guardian, false)));
        for (uint256 i = a; i <= c; ++i) {
            vm.prank(bob);
            gate.approve(i);
        }
        vm.warp(block.timestamp + DELAY);
        gate.execute(a);
        gate.execute(b);
        gate.execute(c);

        g = gate.guardians();
        assertEq(g.length, 1);
        assertEq(g[0], g2);
        assertFalse(gate.isGuardian(guardian));
        assertEq(gate.uploaders().length, 1);
        assertTrue(gate.isUploader(uploader));
    }
}
