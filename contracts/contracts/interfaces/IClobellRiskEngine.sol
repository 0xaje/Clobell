// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IClobellRiskEngine
/// @notice Consumer interface for Clobell risk intelligence.
/// @dev States: 0 NORMAL, 1 CAUTION, 2 PROTECTION, 3 REOPENING.
///      Modes:  0 LIVE_REFERENCE, 1 GUARDED_BLEND, 2 STALE_HOLD, 3 UNAVAILABLE.
///      Action bits: 1 ALLOW_BORROW, 2 ALLOW_WITHDRAW, 4 LIQUIDATE_STANDARD,
///      8 LIQUIDATE_BAND_GATED, 16 PAUSE_LIQUIDATIONS.
interface IClobellRiskEngine {
    struct RiskReport {
        uint256 estimatedPrice; // USD per token, 1e18
        uint256 lowerBound;
        uint256 upperBound;
        uint256 referencePrice;
        uint256 blendPrice;
        uint64 referenceUpdatedAt;
        uint64 timestamp;
        uint32 bandBps;
        uint32 capBps;
        int32 divergenceBps;
        uint32 dispersionBps;
        uint8 confidence; // 0-100
        uint8 liquidityScore; // 0-100
        uint8 riskScore; // 0-100
        uint8 state;
        uint8 mode;
        uint32 flags;
        uint8 actions;
        uint16 ltvHaircutBps;
        uint256 totalLiquidityUsd; // 1e18
    }

    event StateChanged(address indexed asset, uint8 from, uint8 to, uint32 flags, uint256 estimatedPrice);

    function getRiskReport(address asset) external view returns (RiskReport memory);

    function getEstimatedPrice(address asset) external view returns (uint256 price, uint256 updatedAt);

    function getConfidenceBand(address asset)
        external
        view
        returns (uint256 lower, uint256 estimate, uint256 upper, uint8 confidence);

    function getRiskScore(address asset) external view returns (uint8);

    function getMarketState(address asset) external view returns (uint8);

    function getLiquidityScore(address asset) external view returns (uint8);

    function getRecommendedActions(address asset) external view returns (uint8 actions, uint16 ltvHaircutBps);

    function getPolicyPrices(address asset)
        external
        view
        returns (uint256 borrowPrice, uint256 liquidationPrice, uint8 actions, uint16 ltvHaircutBps);

    function getReopeningRisk(address asset)
        external
        view
        returns (int32 expectedGapBps, uint32 sigmaBps, int32 downsideP99Bps, uint64 secondsToReopen);
}
