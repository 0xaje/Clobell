// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IClobellRiskEngine} from "../interfaces/IClobellRiskEngine.sol";

/// @notice Morpho Blue oracle interface.
interface IOracle {
    /// @notice Price of 1 collateral asset (raw units) quoted in loan asset (raw units), scaled by 1e36.
    function price() external view returns (uint256);
}

/// @title ClobellMorphoOracle
/// @notice Morpho Blue compatible oracle backed by Clobell.
/// @dev Morpho uses a single price for both borrowing and liquidation. This adapter
///      publishes the guarded estimate; markets that want Clobell's asymmetric
///      band policy should pair it with a pre-liquidation guard that reads
///      `IClobellRiskEngine.getPolicyPrices`. Reverts while Clobell reports the
///      reference unavailable, so liquidations cannot run on an empty price.
contract ClobellMorphoOracle is IOracle {
    IClobellRiskEngine public immutable engine;
    address public immutable collateral;
    uint256 public immutable scale;

    error PriceUnavailable();

    constructor(IClobellRiskEngine engine_, address collateral_, uint8 collateralDecimals, uint8 loanDecimals) {
        engine = engine_;
        collateral = collateral_;
        // price1e18 * 10^(36 - 18 + loanDecimals - collateralDecimals)
        scale = 10 ** (18 + uint256(loanDecimals) - uint256(collateralDecimals));
    }

    function price() external view returns (uint256) {
        IClobellRiskEngine.RiskReport memory r = engine.getRiskReport(collateral);
        if (r.mode == 3 || r.estimatedPrice == 0) revert PriceUnavailable();
        return r.estimatedPrice * scale;
    }
}
