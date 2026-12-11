// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {ClobellPolicyRegistry} from "./ClobellPolicyRegistry.sol";

/// @notice Reference risk-increasing action guard; holds no funds and creates no lending positions.
/// @dev Integrators must independently validate collateral values and debt in identical units.
contract ClobellPolicyConsumer {
    ClobellPolicyRegistry public immutable registry;
    error InvalidRegistry();
    error PolicyUnavailable();
    error BorrowingRestricted();
    error BorrowLimitExceeded();
    error InvalidAmount();

    constructor(address registryAddress) {
        if (registryAddress.code.length == 0) revert InvalidRegistry();
        registry = ClobellPolicyRegistry(registryAddress);
    }

    function borrowingLimit(address asset, uint128 verifiedCollateralValue) public view returns (uint256) {
        (, uint16 maxBorrowBps, uint16 haircutBps, bool valid,) = registry.effectivePolicy(asset);
        if (!valid) revert PolicyUnavailable();
        // Round down at each step; uint128 input ensures products cannot overflow uint256.
        uint256 recoveryValue = uint256(verifiedCollateralValue) * (10_000 - haircutBps) / 10_000;
        return recoveryValue * maxBorrowBps / 10_000;
    }

    function assertBorrowAllowed(address asset, uint128 verifiedCollateralValue,
        uint128 existingDebt, uint128 additionalDebt) external view returns (uint256 limit) {
        if (additionalDebt == 0) revert InvalidAmount();
        limit = borrowingLimit(asset, verifiedCollateralValue);
        if (limit == 0) revert BorrowingRestricted();
        if (uint256(existingDebt) + additionalDebt > limit) revert BorrowLimitExceeded();
    }

    /// @notice This guard never blocks repayment or collateral addition; host protocol safety still applies.
    function riskReducingActionsAllowed() external pure returns (bool) { return true; }
    /// @notice Preview the same minimum used by enforcePositionBorrow. All values are USDC base units.
    function positionLimits(uint128 collateralValue, uint128 debt, uint16 ltvBps, uint128 verifiedCap)
        public pure returns (uint256 conventional, uint256 adjusted)
    {
        if (ltvBps > 10_000) revert InvalidAmount();
        uint256 totalLimit = uint256(collateralValue) * ltvBps / 10_000;
        conventional = totalLimit > debt ? totalLimit - debt : 0;
        adjusted = conventional < verifiedCap ? conventional : verifiedCap;
    }

    struct Position {
        address borrower;
        address asset;
        uint128 collateralUnits;
        uint128 collateralValue;
        uint128 debt;
        uint16 ltvBps;
        bytes32 configuration;
    }

    error InvalidEvidence();
    error EvidenceUsed();
    error LiquidityCapExceeded();
    mapping(bytes32 => bool) public usedEvidence;

    /// @dev A host vault must source position fields from its own state and call atomically before issuing debt.
    /// The authorized registry publisher commits to the preimage. The registry handles expiry and revocation.
    function positionEvidenceHash(address vault, Position calldata position, uint128 cap, bytes32 marketHash)
        public view returns (bytes32)
    {
        return keccak256(abi.encode(block.chainid, address(this), vault, position, cap, marketHash));
    }

    function enforcePositionBorrow(Position calldata position, uint128 amount, uint128 cap, bytes32 marketHash)
        external returns (uint256 adjusted)
    {
        (, , , bool valid,) = registry.effectivePolicy(position.asset);
        if (!valid) revert PolicyUnavailable();
        ClobellPolicyRegistry.Report memory report = registry.latestReport(position.asset);
        bytes32 commitment = positionEvidenceHash(msg.sender, position, cap, marketHash);
        bool legacyAuthorization = report.evidenceHash == commitment;
        bool authorized = legacyAuthorization || registry.positionAuthorizationValid(position.asset, commitment);
        if (!authorized || report.sourceChainId != 8453 ||
            position.borrower == address(0) || position.configuration == bytes32(0) ||
            marketHash == bytes32(0)) revert InvalidEvidence();
        if (usedEvidence[commitment]) revert EvidenceUsed();
        if (report.state != ClobellPolicyRegistry.State.NORMAL && report.state != ClobellPolicyRegistry.State.CAUTION)
            revert BorrowingRestricted();
        if (legacyAuthorization && position.ltvBps > report.maxBorrowBps) revert InvalidEvidence();
        (, adjusted) = positionLimits(position.collateralValue, position.debt, position.ltvBps, cap);
        if (amount == 0) revert InvalidAmount();
        if (amount > adjusted) revert LiquidityCapExceeded();
        if (uint256(position.debt) + amount > borrowingLimit(position.asset, position.collateralValue))
            revert BorrowLimitExceeded();
        usedEvidence[commitment] = true;
    }

}


