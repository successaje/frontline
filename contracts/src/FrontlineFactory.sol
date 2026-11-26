// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FrontlineGate} from "./FrontlineGate.sol";
import {ICircuits, ITapeFactory, ISiteRegistry, IContainerOpener} from "./interfaces/ITapeOut.sol";

/// @title FrontlineFactory
/// @notice Deploys FrontlineGates and records which addresses are genuine gates. Verifiers pin this
///         factory's address per chain; a circuit is "Frontline-governed" only when its NFT is held by
///         an address for which `isGate` is true.
contract FrontlineFactory {
    ITapeFactory public immutable tapeFactory;
    ISiteRegistry public immutable site;
    IContainerOpener public immutable opener;

    mapping(address => bool) public isGate;
    address[] public gates;

    event GateCreated(address indexed gate, address indexed cpu, uint256 indexed id, address creator);

    constructor(ITapeFactory tapeFactory_, ISiteRegistry site_, IContainerOpener opener_) {
        tapeFactory = tapeFactory_;
        site = site_;
        opener = opener_;
    }

    /// Deploy a gate for circuit (cpu, id). The caller then transfers the circuit NFT to the gate.
    /// The salt includes the caller so nobody can front-run a team's deterministic gate address.
    function createGate(ICircuits cpu, uint256 id, address[] calldata signers, address[] calldata guardians, uint32 delay)
        external
        returns (FrontlineGate gate)
    {
        gate = new FrontlineGate{salt: keccak256(abi.encode(msg.sender, cpu, id))}(
            tapeFactory, site, opener, cpu, id, signers, guardians, delay
        );
        isGate[address(gate)] = true;
        gates.push(address(gate));
        emit GateCreated(address(gate), address(cpu), id, msg.sender);
    }

    function gateCount() external view returns (uint256) {
        return gates.length;
    }

    /// The address `createGate` will deploy to for these arguments.
    function predictGate(
        address creator,
        ICircuits cpu,
        uint256 id,
        address[] calldata signers,
        address[] calldata guardians,
        uint32 delay
    ) external view returns (address) {
        bytes memory init = abi.encodePacked(
            type(FrontlineGate).creationCode,
            abi.encode(tapeFactory, site, opener, cpu, id, signers, guardians, delay)
        );
        bytes32 h = keccak256(
            abi.encodePacked(bytes1(0xff), address(this), keccak256(abi.encode(creator, cpu, id)), keccak256(init))
        );
        return address(uint160(uint256(h)));
    }
}
