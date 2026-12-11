// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ClobellPolicyConsumer} from "./ClobellPolicyConsumer.sol";
import {ClobellPolicyRegistry} from "./ClobellPolicyRegistry.sol";
import {ClobellReferenceVault, IReferenceVaultToken} from "./ClobellReferenceVault.sol";

interface IDemoApproval {
    function approve(address spender, uint256 amount) external returns (bool);
}

/// @notice Single-operator Base Sepolia demonstration of the reference vault.
/// @dev Runs publication and borrowing atomically so the reports keep their original expiry.
contract ClobellSepoliaDemo {
    address public immutable operator;
    ClobellPolicyRegistry public immutable registry;
    ClobellReferenceVault public immutable vault;

    error Unauthorized();
    error TokenOperationFailed();
    error InvalidSource();

    constructor(ClobellPolicyConsumer consumer, IReferenceVaultToken collateral,
        IReferenceVaultToken settlement, address sourceAsset)
    {
        operator = msg.sender;
        registry = consumer.registry();
        vault = new ClobellReferenceVault(consumer, collateral, settlement, sourceAsset);
    }

    modifier onlyOperator() {
        if (msg.sender != operator) revert Unauthorized();
        _;
    }

    function postCollateral(uint128 amount) external onlyOperator {
        IReferenceVaultToken token = vault.collateralToken();
        if (!token.transferFrom(operator, address(this), amount) ||
            !IDemoApproval(address(token)).approve(address(vault), amount)) revert TokenOperationFailed();
        vault.addCollateral(amount);
    }

    function publishAndBorrow(ClobellPolicyRegistry.Report calldata report, uint128 amount,
        uint128 collateralValue, uint128 cap) external onlyOperator returns (uint256 limit)
    {
        if (report.sourceChainId != 8453) revert InvalidSource();
        address asset = vault.sourceAsset();
        ClobellPolicyConsumer consumer = vault.consumer();
        bytes32 commitment = consumer.positionEvidenceHash(
            address(vault), vault.position(address(this), collateralValue), cap, report.evidenceHash
        );
        registry.publish(asset, report);
        registry.publishPosition(asset, commitment, report.observedAt, report.validUntil, report.sourceBlock);
        return vault.borrow(amount, collateralValue, cap, report.evidenceHash);
    }

    function repay(uint128 amount) external onlyOperator {
        if (!IDemoApproval(address(vault.debtToken())).approve(address(vault), amount)) revert TokenOperationFailed();
        vault.repay(amount);
    }

    function withdrawCollateral(uint128 amount) external onlyOperator {
        vault.withdrawCollateral(amount);
        if (!vault.collateralToken().transfer(operator, amount)) revert TokenOperationFailed();
    }
}
