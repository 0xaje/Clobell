// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IPriceSource
/// @notice A DEX venue observed by Clobell. All values are USD-denominated with 18 decimals.
interface IPriceSource {
    struct Observation {
        uint256 twap; // time-weighted average price, USD per token (1e18)
        uint256 spot; // instantaneous price, USD per token (1e18)
        uint256 liquidityUsd; // approx. two-sided depth within +/-2% (1e18)
        uint256 baselineLiquidityUsd; // trailing baseline depth, 0 if unknown (1e18)
    }

    /// @notice Latest observation. Reverts or returns zero prices when unusable.
    function observe() external view returns (Observation memory);

    /// @notice Human-readable venue name.
    function venue() external view returns (string memory);
}
