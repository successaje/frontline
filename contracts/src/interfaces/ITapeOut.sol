// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// TapeOut processor contract (TAP-02 §6). One ERC-721 per processor; each token is a circuit.
interface ICircuits {
    function circuitInfo(uint256 id) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount);
    function netlist(uint256 id) external view returns (bytes memory);
    function eval(uint256 id, bytes calldata inputs) external view returns (bytes memory);
    function nextId() external view returns (uint256);
    function ownerOf(uint256 id) external view returns (address);
    function name() external view returns (string memory);
    function transferFrom(address from, address to, uint256 id) external;
    function safeTransferFrom(address from, address to, uint256 id) external;
    function tapeout(bytes calldata netlist, uint32 nIn, uint32 nOut) external payable returns (uint256 id);
    function TAPEOUT_FEE() external view returns (uint256);
    function transistors() external view returns (address);
}

/// Per-processor transistor token (ERC-1155; id 0 = NAND, id 1 = LATCH). Burned on tape-out.
interface ITransistors {
    function mint(uint256 id, uint256 amount) external payable;
    function mintPrice() external view returns (uint256);
    function supplyCap() external view returns (uint256);
    function minted() external view returns (uint256);
    function balanceOf(address account, uint256 id) external view returns (uint256);
}

/// TapeOut processor factory (TAP-10 Appendix A).
interface ITapeFactory {
    function cpuCount() external view returns (uint256);
    function cpuAt(uint256 i) external view returns (address);
    function isCPU(address cpu) external view returns (bool);
    function createCPU(string calldata name, string calldata symbol, string calldata story, uint256 supplyCap, uint256 mintPrice)
        external
        returns (address);
    function deployFee() external view returns (uint256);
    function bem() external view returns (address);
}

/// Container opener: deterministic ERC-6551 account per circuit.
interface IContainerOpener {
    function open(address circuits, uint256 tokenId) external payable;
    function accountOf(address circuits, uint256 tokenId) external view returns (address);
    function isOpened(address circuits, uint256 tokenId) external view returns (bool);
    function FEE() external view returns (uint256);
}

/// DeWEB site store (TAP-10 Appendix A). Writes are allowed to the container's holder or its operator.
interface ISiteRegistry {
    function putFile(address container, string calldata path, string calldata contentType, bytes32 sha256Hash, bytes calldata data)
        external;
    function appendChunk(address container, string calldata path, uint256 expectIndex, bytes calldata data) external;
    function removeFile(address container, string calldata path) external;
    function setFallback(address container, string calldata path) external;
    function setOperator(address container, address op, uint256 ttl) external;
    function fileInfo(address container, string calldata path)
        external
        view
        returns (uint32 size, string memory contentType, bytes32 sha256Hash, uint40 updatedAt, uint256 chunkCount);
    function read(address container, string calldata path) external view returns (bytes memory);
    function canEdit(address container, address who) external view returns (bool);
    function isOwner(address container, address who) external view returns (bool);
    function pathCount(address container) external view returns (uint256);
    function CHUNK_MAX() external view returns (uint256);
}

/// DeWEB activation / domain payments.
interface IDomainBinding {
    function bind(string calldata name, address container, uint256 months) external payable;
    function isLive(string calldata name, address container) external view returns (bool);
    function isContainerLive(address container) external view returns (bool);
    function monthlyFee() external view returns (uint256);
}
