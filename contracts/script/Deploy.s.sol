// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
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

interface IERC20 {
    function approve(address, uint256) external returns (bool);
    function allowance(address, address) external view returns (uint256);
    function balanceOf(address) external view returns (uint256);
    function decimals() external view returns (uint8);
}

/// Sets a protocol up on X Layer in one run:
///   1. pick (or create) a TapeOut processor
///   2. mint transistors and tape out the release-approval circuit from POLICY (frontline policy --out)
///   3. open the circuit's DeWEB container and activate its on-chain name
///   4. deploy (or reuse) FrontlineFactory and create the gate
///   5. transfer the circuit NFT to the gate; from then on only the circuit can change the site
///
/// forge script script/Deploy.s.sol --rpc-url xlayer --account <keystore> --broadcast
/// Env: POLICY, SIGNERS, GUARDIANS, DELAY, [CPU_ADDRESS, CPU_INDEX], [FRONTLINE_FACTORY], [BIND_MONTHS]
contract Deploy is Script {
    ITapeFactory constant TAPE = ITapeFactory(XLayer.TAPE_FACTORY);
    IContainerOpener constant OPENER = IContainerOpener(XLayer.CONTAINER_OPENER);
    ISiteRegistry constant SITE = ISiteRegistry(XLayer.SITE_REGISTRY);
    IDomainBinding constant BINDING = IDomainBinding(XLayer.DOMAIN_BINDING);

    // deployment state (kept in storage to stay clear of stack limits)
    address deployer;
    ICircuits cpu;
    uint256 cpuIndex;
    uint256 circuitId;
    address container;
    FrontlineFactory factory;
    FrontlineGate gate;
    string name;
    address[] signers;
    address[] guardians;
    uint32 delay;

    function run() external {
        string memory policy = vm.readFile(vm.envOr("POLICY", string("../policies/2of3.json")));
        bytes memory netlist = vm.parseJsonBytes(policy, ".netlist");
        uint32 nIn = uint32(vm.parseJsonUint(policy, ".nIn"));
        uint32 nOut = uint32(vm.parseJsonUint(policy, ".nOut"));
        signers = vm.envAddress("SIGNERS", ",");
        guardians = vm.envOr("GUARDIANS", ",", new address[](0));
        delay = uint32(vm.envOr("DELAY", uint256(2 days)));
        require(nIn == signers.length + 2, "policy input count must be signers + 2");

        vm.startBroadcast();
        (, deployer,) = vm.readCallers();
        _processor();
        _tapeout(netlist, nIn, nOut);
        _activate();
        _gate();
        vm.stopBroadcast();

        require(gate.governed(), "gate does not hold the circuit");
        require(SITE.canEdit(container, address(gate)), "gate cannot edit the container");
        require(BINDING.isContainerLive(container), "container not activated");
        _report();
    }

    /// 1. pick or create the processor
    function _processor() internal {
        address cpuAddr = vm.envOr("CPU_ADDRESS", address(0));
        if (cpuAddr == address(0)) {
            cpuIndex = TAPE.cpuCount();
            _needs(IERC20(TAPE.bem()), TAPE.deployFee(), "the processor deploy fee");
            IERC20(TAPE.bem()).approve(address(TAPE), TAPE.deployFee());
            TAPE.createCPU("Frontline", "FRONT", "Release-approval circuits for DeFi frontends", 1_000_000_000, 0);
            cpu = ICircuits(TAPE.cpuAt(cpuIndex));
        } else {
            cpu = ICircuits(cpuAddr);
            cpuIndex = vm.envUint("CPU_INDEX");
            require(TAPE.cpuAt(cpuIndex) == cpuAddr, "CPU_INDEX does not match CPU_ADDRESS");
        }
    }

    /// 2. transistors (paid in BEM) and tape-out
    function _tapeout(bytes memory netlist, uint32 nIn, uint32 nOut) internal {
        ITransistors tr = ITransistors(cpu.transistors());
        uint256 need = netlist.length / 7;
        uint256 have = tr.balanceOf(deployer, 0);
        // everything paid in OKB from here: tape-out, the container and its on-chain name
        uint256 months = vm.envOr("BIND_MONTHS", uint256(120));
        uint256 okb = cpu.TAPEOUT_FEE() + OPENER.FEE() + BINDING.monthlyFee() * months;
        require(
            deployer.balance >= okb,
            string.concat("not enough OKB: tape-out, container and name need ", _fmt(okb, 18), " OKB plus gas; ", vm.toString(deployer), " has ", _fmt(deployer.balance, 18))
        );
        if (have < need) _needs(IERC20(TAPE.bem()), tr.mintPrice() * (need - have), "the NAND transistors");
        if (have < need) {
            // Processors created by the current factory sell transistors for BEM. For an older
            // processor, mint its transistors yourself first (they may be priced in OKB).
            require(vm.envOr("CPU_ADDRESS", address(0)) == address(0), "mint this processor's NAND transistors first");
            IERC20(TAPE.bem()).approve(address(tr), type(uint256).max);
            tr.mint(0, need - have);
        }
        circuitId = cpu.tapeout{value: cpu.TAPEOUT_FEE()}(netlist, nIn, nOut);
    }

    /// 3. open the container and activate its on-chain name (monthly fee read from chain; 0 today)
    function _activate() internal {
        OPENER.open{value: OPENER.FEE()}(address(cpu), circuitId);
        container = OPENER.accountOf(address(cpu), circuitId);
        name = string.concat(vm.toString(circuitId), ".2.", vm.toString(cpuIndex), ".tape");
        uint256 months = vm.envOr("BIND_MONTHS", uint256(120));
        BINDING.bind{value: BINDING.monthlyFee() * months}(name, container, months);
    }

    /// 4-5. factory + gate, then hand the circuit to the gate
    function _gate() internal {
        address f = vm.envOr("FRONTLINE_FACTORY", address(0));
        factory = f == address(0) ? new FrontlineFactory(TAPE, SITE, OPENER) : FrontlineFactory(f);
        gate = factory.createGate(cpu, circuitId, signers, guardians, delay);
        cpu.safeTransferFrom(deployer, address(gate), circuitId);
    }

    /// fail before broadcasting anything, with the amount in words rather than a raw ERC-20 revert
    function _needs(IERC20 token, uint256 amount, string memory what) internal view {
        uint256 bal = token.balanceOf(deployer);
        require(
            bal >= amount,
            string.concat("not enough BEM for ", what, ": need ", _fmt(amount, token.decimals()), " BEM; ", vm.toString(deployer), " has ", _fmt(bal, token.decimals()))
        );
    }

    function _fmt(uint256 amount, uint8 decimals) internal pure returns (string memory) {
        uint256 unit = 10 ** decimals;
        uint256 frac = ((amount % unit) * 1e6) / unit; // 6 places is plenty for fees
        bytes memory f = bytes(vm.toString(frac + 1e6)); // leading 1 keeps the zero padding
        bytes memory six = new bytes(6);
        for (uint256 i; i < 6; i++) six[i] = f[i + 1];
        return string.concat(vm.toString(amount / unit), ".", string(six));
    }

    function _report() internal {
        console2.log("on-chain name     ", name);
        console2.log("processor         ", address(cpu), cpuIndex);
        console2.log("circuit id        ", circuitId);
        console2.log("container         ", container);
        console2.log("FrontlineFactory  ", address(factory));
        console2.log("FrontlineGate     ", address(gate));
        string memory k = "deployment";
        vm.serializeUint(k, "chainId", block.chainid);
        vm.serializeString(k, "name", name);
        vm.serializeAddress(k, "processor", address(cpu));
        vm.serializeUint(k, "processorIndex", cpuIndex);
        vm.serializeUint(k, "circuitId", circuitId);
        vm.serializeAddress(k, "container", container);
        vm.serializeAddress(k, "frontlineFactory", address(factory));
        vm.serializeAddress(k, "signers", signers);
        vm.serializeAddress(k, "guardians", guardians);
        vm.serializeUint(k, "delay", delay);
        string memory json = vm.serializeAddress(k, "gate", address(gate));
        // a simulation's addresses are not real: never let the app pick them up as a deployment
        if (vm.isContext(VmSafe.ForgeContext.ScriptDryRun)) {
            console2.log("dry run: nothing broadcast, deployments/ left untouched");
            return;
        }
        vm.writeJson(json, string.concat("../deployments/", vm.envOr("DEPLOYMENT_NAME", vm.toString(block.chainid)), ".json"));
    }
}
