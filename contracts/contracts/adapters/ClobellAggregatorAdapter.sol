// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";
import {IClobellRiskEngine} from "../interfaces/IClobellRiskEngine.sol";

/// @title ClobellAggregatorAdapter
/// @notice Exposes a Clobell valuation through the Chainlink AggregatorV3 interface,
///         so existing protocols can point their oracle slot at Clobell.
/// @dev `side` picks which edge of the confidence band to publish:
///      0 = estimate, 1 = lower bound (conservative collateral value), 2 = upper bound.
contract ClobellAggregatorAdapter is AggregatorV3Interface {
    IClobellRiskEngine public immutable engine;
    address public immutable asset;
    uint8 public immutable side;
    string internal _description;

    constructor(IClobellRiskEngine engine_, address asset_, uint8 side_, string memory description_) {
        require(side_ <= 2, "side");
        engine = engine_;
        asset = asset_;
        side = side_;
        _description = description_;
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function description() external view returns (string memory) {
        return _description;
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    function getRoundData(uint80)
        external
        view
        returns (uint80, int256, uint256, uint256, uint80)
    {
        return latestRoundData();
    }

    function latestRoundData()
        public
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        IClobellRiskEngine.RiskReport memory r = engine.getRiskReport(asset);
        uint256 px = side == 0 ? r.estimatedPrice : side == 1 ? r.lowerBound : r.upperBound;
        updatedAt = r.mode == 0 ? r.referenceUpdatedAt : r.timestamp;
        roundId = uint80(updatedAt);
        answer = int256(px / 1e10);
        startedAt = updatedAt;
        answeredInRound = roundId;
    }
}
