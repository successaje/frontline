// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Minimal stand-ins for the TapeOut contracts, faithful where Frontline depends on them:
/// TAP-02 NAND evaluation and packing, ERC-721 holder semantics, holder-only site writes.

contract MockCircuits {
    struct C {
        bool exists;
        uint32 nIn;
        uint32 nOut;
        bytes netlist;
    }

    mapping(uint256 => C) internal _c;
    mapping(uint256 => address) public ownerOfId;
    uint256 public nextId = 1;
    string public name = "MockCPU";

    function tapeout(bytes calldata netlist_, uint32 nIn, uint32 nOut) external payable returns (uint256 id) {
        require(nOut > 0, "no outputs");
        require(netlist_.length % 7 == 0, "nand-only mock");
        uint256 next = 2 + nIn;
        for (uint256 off; off < netlist_.length; off += 7) {
            require(netlist_[off] == 0x00, "bad opcode");
            require(_u24(netlist_, off + 1) < next && _u24(netlist_, off + 4) < next, "NAND: future signal");
            next++;
        }
        require(2 + nIn + nOut <= next, "too few signals for outputs");
        id = nextId++;
        _c[id] = C(true, nIn, nOut, netlist_);
        ownerOfId[id] = msg.sender;
    }

    function circuitInfo(uint256 id) external view returns (uint32, uint32, uint32, uint32) {
        require(_c[id].exists, "no circuit");
        return (_c[id].nIn, _c[id].nOut, 0, uint32(_c[id].netlist.length / 7));
    }

    function netlist(uint256 id) external view returns (bytes memory) {
        return _c[id].netlist;
    }

    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory out) {
        C storage c = _c[id];
        require(c.exists, "no circuit");
        bytes memory nl = c.netlist;
        uint256 nIn = c.nIn;
        uint256 nRec = nl.length / 7;
        uint256 total = 2 + nIn + nRec;
        bytes memory s = new bytes(total);
        s[1] = 0x01;
        for (uint256 i; i < nIn; ++i) {
            uint256 byteIdx = i >> 3;
            uint8 bit = byteIdx < inputs.length ? (uint8(inputs[byteIdx]) >> (i & 7)) & 1 : 0;
            s[2 + i] = bytes1(bit);
        }
        for (uint256 r; r < nRec; ++r) {
            uint256 a = _u24m(nl, r * 7 + 1);
            uint256 b = _u24m(nl, r * 7 + 4);
            s[2 + nIn + r] = bytes1(1 - (uint8(s[a]) & uint8(s[b])));
        }
        out = new bytes((uint256(c.nOut) + 7) / 8);
        for (uint256 j; j < c.nOut; ++j) {
            if (s[total - c.nOut + j] == 0x01) out[j >> 3] = bytes1(uint8(out[j >> 3]) | uint8(1 << (j & 7)));
        }
    }

    function ownerOf(uint256 id) external view returns (address o) {
        o = ownerOfId[id];
        require(o != address(0), "ERC721: invalid token ID");
    }

    function transferFrom(address from, address to, uint256 id) public {
        require(ownerOfId[id] == from && msg.sender == from, "not owner");
        ownerOfId[id] = to;
    }

    function safeTransferFrom(address from, address to, uint256 id) external {
        transferFrom(from, to, id);
        if (to.code.length > 0) {
            (bool ok, bytes memory ret) =
                to.call(abi.encodeWithSignature("onERC721Received(address,address,uint256,bytes)", msg.sender, from, id, ""));
            require(ok && ret.length >= 32 && bytes4(ret) == bytes4(0x150b7a02), "ERC721: transfer to non receiver");
        }
    }

    function _u24(bytes calldata b, uint256 o) private pure returns (uint256) {
        return (uint256(uint8(b[o])) << 16) | (uint256(uint8(b[o + 1])) << 8) | uint256(uint8(b[o + 2]));
    }

    function _u24m(bytes memory b, uint256 o) private pure returns (uint256) {
        return (uint256(uint8(b[o])) << 16) | (uint256(uint8(b[o + 1])) << 8) | uint256(uint8(b[o + 2]));
    }
}

contract MockFactory {
    mapping(address => bool) public isCPU;

    function add(address cpu) external {
        isCPU[cpu] = true;
    }
}

contract MockSiteRegistry {
    struct F {
        uint32 size;
        string contentType;
        bytes32 sha;
        uint256 chunks;
        bytes data;
    }

    mapping(address => address) public cpuOf;
    mapping(address => uint256) public idOf;
    mapping(address => mapping(bytes32 => F)) internal _f;

    function register(address container, address cpu, uint256 id) external {
        cpuOf[container] = cpu;
        idOf[container] = id;
    }

    function canEdit(address container, address who) public view returns (bool) {
        return cpuOf[container] != address(0) && MockCircuits(cpuOf[container]).ownerOf(idOf[container]) == who;
    }

    function putFile(address container, string calldata path, string calldata ct, bytes32 sha, bytes calldata data) external {
        require(canEdit(container, msg.sender), "not editor");
        require(data.length <= 24_000, "chunk");
        F storage f = _f[container][keccak256(bytes(path))];
        f.contentType = ct;
        f.sha = sha;
        f.chunks = 1;
        f.data = data;
        f.size = uint32(data.length);
    }

    function appendChunk(address container, string calldata path, uint256 expectIndex, bytes calldata data) external {
        require(canEdit(container, msg.sender), "not editor");
        F storage f = _f[container][keccak256(bytes(path))];
        require(f.chunks == expectIndex && expectIndex > 0, "bad index");
        f.chunks++;
        f.data = bytes.concat(f.data, data);
        f.size = uint32(f.data.length);
    }

    function fileInfo(address container, string calldata path)
        external
        view
        returns (uint32 size, string memory contentType, bytes32 sha256Hash, uint40 updatedAt, uint256 chunkCount)
    {
        F storage f = _f[container][keccak256(bytes(path))];
        return (f.size, f.contentType, f.sha, 0, f.chunks);
    }

    function read(address container, string calldata path) external view returns (bytes memory) {
        return _f[container][keccak256(bytes(path))].data;
    }
}

contract MockOpener {
    MockSiteRegistry public immutable site;

    constructor(MockSiteRegistry site_) {
        site = site_;
    }

    function accountOf(address cpu, uint256 id) public pure returns (address) {
        return address(uint160(uint256(keccak256(abi.encode("container", cpu, id)))));
    }

    function open(address cpu, uint256 id) external payable {
        site.register(accountOf(cpu, id), cpu, id);
    }
}
