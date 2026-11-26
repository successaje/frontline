// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ICircuits, ITapeFactory, ISiteRegistry, IContainerOpener} from "./interfaces/ITapeOut.sol";

/// @title FrontlineGate
/// @notice Holds a protocol's TapeOut circuit NFT and, with it, the only write access to that
///         circuit's DeWEB container. Every action (publishing a frontend release, changing signers,
///         renewing activation) is a proposal that executes only when a TapeOut policy circuit,
///         evaluated on chain with `eval`, outputs 1. The gate never decides by itself: it turns
///         facts (who approved, whether the delay passed, whether a guardian vetoed) into input
///         bits and asks the circuit.
///
/// Input layout v1 (bit i of the packed input, LSB first, TAP-02 §5):
///   bit 0 .. n-1  signer i approved the proposal
///   bit n         the proposal's delay has elapsed
///   bit n+1       a guardian vetoed the proposal
/// Output bit 0 = approved.
///
/// Release content is committed to as a Merkle root over upload chunks. Once the circuit approves
/// a release, uploaders can write exactly those chunks into the container, and nothing else.
contract FrontlineGate {
    // ------------------------------------------------------------------ constants
    uint256 public constant INPUT_LAYOUT = 1;
    uint256 public constant MAX_SIGNERS = 16;
    uint256 public constant MAX_DELAY = 30 days;
    uint256 public constant EXECUTION_WINDOW = 14 days;
    uint256 public constant CHUNK_MAX = 24_000;
    bytes32 public constant APPROVE_TYPEHASH = keccak256("Approve(address gate,uint256 proposalId,bytes32 actionHash)");

    // ------------------------------------------------------------------ wiring
    ITapeFactory public immutable tapeFactory;
    ISiteRegistry public immutable site;
    ICircuits public immutable identityCpu;
    uint256 public immutable identityId;
    address public immutable container;

    // ------------------------------------------------------------------ governed config
    ICircuits public policyCpu;
    uint256 public policyId;
    uint32 public delay;
    uint32 public signerEpoch;
    address[] private _signers;
    mapping(address => uint256) private _slot; // signer -> index + 1
    address[] private _guardians;
    mapping(address => uint256) private _guardianSlot; // index + 1
    address[] private _uploaders;
    mapping(address => uint256) private _uploaderSlot; // index + 1

    struct Proposal {
        address proposer;
        uint40 proposedAt;
        uint40 readyAt;
        uint40 executedAt;
        uint32 epoch;
        uint16 approvals;
        bool vetoed;
        address target;
        uint256 value;
        bytes data;
    }

    struct Release {
        uint64 version;
        bytes32 manifestSha256;
        bytes32 uploadRoot;
        uint40 approvedAt;
        uint64 proposalId;
    }

    struct Chunk {
        string path;
        string contentType;
        bytes32 fileSha256;
        uint32 fileSize;
        uint32 chunkIndex;
        uint32 chunkCount;
        bytes data;
    }

    Proposal[] private _proposals;
    Release[] private _releases;
    uint256 private _current; // index + 1; 0 = no release yet
    uint256 private _executing; // proposal id + 1 while executing; 0 otherwise

    // ------------------------------------------------------------------ events
    event Proposed(uint256 indexed id, address indexed proposer, address target, uint256 value, bytes data, uint40 readyAt);
    event Approved(uint256 indexed id, address indexed signer);
    event Revoked(uint256 indexed id, address indexed signer);
    event Vetoed(uint256 indexed id, address indexed guardian);
    event Executed(uint256 indexed id, bytes inputs);
    event ReleasePublished(uint256 indexed index, uint64 version, bytes32 manifestSha256, bytes32 uploadRoot, uint256 proposalId);
    event RolledBack(uint256 indexed index, uint64 version);
    event Uploaded(uint256 indexed releaseIndex, string path, uint32 chunkIndex);
    event SignersSet(address[] signers, uint32 epoch);
    event GuardianSet(address indexed guardian, bool enabled);
    event UploaderSet(address indexed uploader, bool enabled);
    event DelaySet(uint32 delay);
    event PolicySet(address indexed cpu, uint256 indexed id);

    // ------------------------------------------------------------------ errors
    error NotSigner();
    error NotGuardian();
    error NotUploader();
    error OnlySelf();
    error NoSuchProposal();
    error AlreadyExecuted();
    error StaleProposal();
    error Expired();
    error NotApproved(bytes inputs);
    error Reentrant();
    error BadSigners();
    error BadDelay();
    error BadPolicy(string reason);
    error BadSignature();
    error VersionNotIncreasing();
    error NoRelease();
    error NotInRelease();
    error ChunkTooLarge();
    error UnexpectedToken();

    modifier onlySelf() {
        if (msg.sender != address(this)) revert OnlySelf();
        _;
    }

    modifier onlySigner() {
        if (_slot[msg.sender] == 0) revert NotSigner();
        _;
    }

    constructor(
        ITapeFactory tapeFactory_,
        ISiteRegistry site_,
        IContainerOpener opener_,
        ICircuits identityCpu_,
        uint256 identityId_,
        address[] memory signers_,
        address[] memory guardians_,
        uint32 delay_
    ) {
        tapeFactory = tapeFactory_;
        site = site_;
        identityCpu = identityCpu_;
        identityId = identityId_;
        container = opener_.accountOf(address(identityCpu_), identityId_);
        _setSigners(signers_);
        _setPolicy(identityCpu_, identityId_);
        _setDelay(delay_);
        for (uint256 i; i < guardians_.length; ++i) {
            _setMember(_guardians, _guardianSlot, guardians_[i], true);
            emit GuardianSet(guardians_[i], true);
        }
    }

    receive() external payable {}

    /// Accept only the identity circuit NFT; it is what makes this gate the container's holder.
    function onERC721Received(address, address, uint256 tokenId, bytes calldata) external view returns (bytes4) {
        if (msg.sender != address(identityCpu) || tokenId != identityId) revert UnexpectedToken();
        return this.onERC721Received.selector;
    }

    // ================================================================== proposals

    function propose(address target, uint256 value, bytes calldata data) external onlySigner returns (uint256 id) {
        id = _proposals.length;
        uint40 readyAt = uint40(block.timestamp + delay);
        _proposals.push();
        Proposal storage p = _proposals[id];
        p.proposer = msg.sender;
        p.proposedAt = uint40(block.timestamp);
        p.readyAt = readyAt;
        p.epoch = signerEpoch;
        p.target = target;
        p.value = value;
        p.data = data;
        emit Proposed(id, msg.sender, target, value, data, readyAt);
        _approve(p, id, msg.sender);
    }

    function approve(uint256 id) external onlySigner {
        _approve(_open(id), id, msg.sender);
    }

    /// Approve with an EIP-712 signature, so cold keys can sign offline and anyone can relay.
    function approveBySig(uint256 id, address signer, uint8 v, bytes32 r, bytes32 s) external {
        if (_slot[signer] == 0) revert NotSigner();
        Proposal storage p = _open(id);
        bytes32 digest = approvalDigest(id);
        // reject malleable signatures (upper half of the curve order)
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) revert BadSignature();
        address got = ecrecover(digest, v, r, s);
        if (got == address(0) || got != signer) revert BadSignature();
        _approve(p, id, signer);
    }

    function revoke(uint256 id) external onlySigner {
        Proposal storage p = _open(id);
        p.approvals &= ~uint16(1 << (_slot[msg.sender] - 1));
        emit Revoked(id, msg.sender);
    }

    function veto(uint256 id) external {
        if (_guardianSlot[msg.sender] == 0) revert NotGuardian();
        Proposal storage p = _open(id);
        p.vetoed = true;
        emit Vetoed(id, msg.sender);
    }

    /// Anyone may execute once the circuit says yes.
    function execute(uint256 id) external returns (bytes memory result) {
        if (_executing != 0) revert Reentrant();
        Proposal storage p = _open(id);
        if (block.timestamp > uint256(p.readyAt) + EXECUTION_WINDOW) revert Expired();
        bytes memory inputs = _inputs(p);
        if (!_eval(inputs)) revert NotApproved(inputs);
        p.executedAt = uint40(block.timestamp);
        _executing = id + 1;
        bool ok;
        (ok, result) = p.target.call{value: p.value}(p.data);
        _executing = 0;
        if (!ok) {
            assembly {
                revert(add(result, 32), mload(result))
            }
        }
        emit Executed(id, inputs);
    }

    // ================================================================== governed actions (via execute only)

    function release(uint64 version, bytes32 manifestSha256, bytes32 uploadRoot) external onlySelf {
        uint256 n = _releases.length;
        if (n != 0 && version <= _releases[n - 1].version) revert VersionNotIncreasing();
        _releases.push(
            Release({
                version: version,
                manifestSha256: manifestSha256,
                uploadRoot: uploadRoot,
                approvedAt: uint40(block.timestamp),
                proposalId: uint64(_executing - 1)
            })
        );
        _current = n + 1;
        emit ReleasePublished(n, version, manifestSha256, uploadRoot, _executing - 1);
    }

    function rollback(uint256 index) external onlySelf {
        if (index >= _releases.length) revert NoRelease();
        _current = index + 1;
        emit RolledBack(index, _releases[index].version);
    }

    function setSigners(address[] calldata signers_) external onlySelf {
        _setSigners(signers_);
        _checkPolicy(policyCpu, policyId, signers_.length);
    }

    function setPolicy(ICircuits cpu, uint256 id) external onlySelf {
        _setPolicy(cpu, id);
    }

    function setDelay(uint32 delay_) external onlySelf {
        _setDelay(delay_);
    }

    function setGuardian(address guardian, bool enabled) external onlySelf {
        _setMember(_guardians, _guardianSlot, guardian, enabled);
        emit GuardianSet(guardian, enabled);
    }

    function setUploader(address uploader, bool enabled) external onlySelf {
        _setMember(_uploaders, _uploaderSlot, uploader, enabled);
        emit UploaderSet(uploader, enabled);
    }

    // ================================================================== uploads

    /// Write approved chunks of the current release into the container.
    function upload(Chunk[] calldata chunks, bytes32[][] calldata proofs) external {
        if (_uploaderSlot[msg.sender] == 0 && _slot[msg.sender] == 0) revert NotUploader();
        if (_current == 0) revert NoRelease();
        uint256 index = _current - 1;
        bytes32 root = _releases[index].uploadRoot;
        for (uint256 i; i < chunks.length; ++i) {
            Chunk calldata c = chunks[i];
            if (c.data.length > CHUNK_MAX) revert ChunkTooLarge();
            bytes32 leaf =
                uploadLeaf(c.path, c.contentType, c.fileSha256, c.fileSize, c.chunkIndex, c.chunkCount, keccak256(c.data));
            if (!_verify(proofs[i], root, leaf)) revert NotInRelease();
            if (c.chunkIndex == 0) site.putFile(container, c.path, c.contentType, c.fileSha256, c.data);
            else site.appendChunk(container, c.path, c.chunkIndex, c.data);
            emit Uploaded(index, c.path, c.chunkIndex);
        }
    }

    function uploadLeaf(
        string calldata path,
        string calldata contentType,
        bytes32 fileSha256,
        uint32 fileSize,
        uint32 chunkIndex,
        uint32 chunkCount,
        bytes32 dataHash
    ) public pure returns (bytes32) {
        return keccak256(
            bytes.concat(keccak256(abi.encode(path, contentType, fileSha256, fileSize, chunkIndex, chunkCount, dataHash)))
        );
    }

    // ================================================================== views

    /// True while this gate holds the identity circuit, i.e. while the container is governed by it.
    function governed() public view returns (bool) {
        try identityCpu.ownerOf(identityId) returns (address holder) {
            return holder == address(this);
        } catch {
            return false;
        }
    }

    function signers() external view returns (address[] memory) {
        return _signers;
    }

    function guardians() external view returns (address[] memory) {
        return _guardians;
    }

    function uploaders() external view returns (address[] memory) {
        return _uploaders;
    }

    function isGuardian(address who) external view returns (bool) {
        return _guardianSlot[who] != 0;
    }

    function isUploader(address who) external view returns (bool) {
        return _uploaderSlot[who] != 0;
    }

    function proposalCount() external view returns (uint256) {
        return _proposals.length;
    }

    function proposal(uint256 id) external view returns (Proposal memory) {
        if (id >= _proposals.length) revert NoSuchProposal();
        return _proposals[id];
    }

    function actionHash(uint256 id) public view returns (bytes32) {
        if (id >= _proposals.length) revert NoSuchProposal();
        Proposal storage p = _proposals[id];
        return keccak256(abi.encode(p.target, p.value, keccak256(p.data)));
    }

    function approvalDigest(uint256 id) public view returns (bytes32) {
        return keccak256(
            abi.encodePacked("\x19\x01", domainSeparator(), keccak256(abi.encode(APPROVE_TYPEHASH, address(this), id, actionHash(id))))
        );
    }

    function domainSeparator() public view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("FrontlineGate"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
    }

    /// The exact bytes the policy circuit is (or would be) evaluated on right now.
    function inputsOf(uint256 id) external view returns (bytes memory) {
        if (id >= _proposals.length) revert NoSuchProposal();
        return _inputs(_proposals[id]);
    }

    /// Whether `execute(id)` would pass the circuit right now.
    function isApproved(uint256 id) external view returns (bool) {
        if (id >= _proposals.length) return false;
        Proposal storage p = _proposals[id];
        if (p.executedAt != 0 || p.epoch != signerEpoch) return false;
        if (block.timestamp > uint256(p.readyAt) + EXECUTION_WINDOW) return false;
        return _eval(_inputs(p));
    }

    function releaseCount() external view returns (uint256) {
        return _releases.length;
    }

    function releaseAt(uint256 index) external view returns (Release memory) {
        if (index >= _releases.length) revert NoRelease();
        return _releases[index];
    }

    /// The release a verifier must compare the frontend against.
    function currentRelease() external view returns (uint256 index, Release memory r) {
        if (_current == 0) revert NoRelease();
        index = _current - 1;
        r = _releases[index];
    }

    // ================================================================== internals

    function _open(uint256 id) private view returns (Proposal storage p) {
        if (id >= _proposals.length) revert NoSuchProposal();
        p = _proposals[id];
        if (p.executedAt != 0) revert AlreadyExecuted();
        if (p.epoch != signerEpoch) revert StaleProposal();
    }

    function _approve(Proposal storage p, uint256 id, address signer) private {
        p.approvals |= uint16(1 << (_slot[signer] - 1));
        emit Approved(id, signer);
    }

    function _inputs(Proposal storage p) private view returns (bytes memory inputs) {
        uint256 n = _signers.length;
        inputs = new bytes((n + 2 + 7) / 8);
        uint256 bits = p.approvals;
        if (block.timestamp >= p.readyAt) bits |= 1 << n;
        if (p.vetoed) bits |= 1 << (n + 1);
        for (uint256 i; i < inputs.length; ++i) {
            inputs[i] = bytes1(uint8(bits >> (8 * i)));
        }
    }

    function _eval(bytes memory inputs) private view returns (bool) {
        bytes memory out = policyCpu.eval(policyId, inputs);
        return out.length != 0 && (uint8(out[0]) & 1) == 1;
    }

    function _setSigners(address[] memory signers_) private {
        uint256 n = signers_.length;
        if (n == 0 || n > MAX_SIGNERS) revert BadSigners();
        for (uint256 i; i < _signers.length; ++i) {
            delete _slot[_signers[i]];
        }
        delete _signers;
        for (uint256 i; i < n; ++i) {
            address s = signers_[i];
            if (s == address(0) || _slot[s] != 0) revert BadSigners();
            _slot[s] = i + 1;
            _signers.push(s);
        }
        unchecked {
            ++signerEpoch;
        }
        emit SignersSet(signers_, signerEpoch);
    }

    function _setPolicy(ICircuits cpu, uint256 id) private {
        _checkPolicy(cpu, id, _signers.length);
        policyCpu = cpu;
        policyId = id;
        emit PolicySet(address(cpu), id);
    }

    function _checkPolicy(ICircuits cpu, uint256 id, uint256 nSigners) private view {
        if (!tapeFactory.isCPU(address(cpu))) revert BadPolicy("not a TapeOut processor");
        (uint32 nIn, uint32 nOut, uint32 nState,) = cpu.circuitInfo(id);
        if (nIn != nSigners + 2) revert BadPolicy("input count must be signers + 2");
        if (nOut == 0) revert BadPolicy("no output");
        if (nState != 0) revert BadPolicy("policy must be stateless");
    }

    /// Add or remove `who` in an enumerable set kept as an array plus a 1-based index map.
    function _setMember(address[] storage list, mapping(address => uint256) storage slot, address who, bool enabled) private {
        uint256 at = slot[who];
        if (enabled) {
            if (at != 0 || who == address(0)) return;
            list.push(who);
            slot[who] = list.length;
        } else if (at != 0) {
            address last = list[list.length - 1];
            list[at - 1] = last;
            slot[last] = at;
            list.pop();
            delete slot[who];
        }
    }

    function _setDelay(uint32 delay_) private {
        if (delay_ > MAX_DELAY) revert BadDelay();
        delay = delay_;
        emit DelaySet(delay_);
    }

    function _verify(bytes32[] calldata proof, bytes32 root, bytes32 leaf) private pure returns (bool) {
        bytes32 h = leaf;
        for (uint256 i; i < proof.length; ++i) {
            bytes32 p = proof[i];
            h = h < p ? keccak256(abi.encode(h, p)) : keccak256(abi.encode(p, h));
        }
        return h == root;
    }
}
