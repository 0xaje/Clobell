// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";
import {IPriceSource} from "../interfaces/IPriceSource.sol";

/// @title ScenarioAggregator
/// @notice Testnet reference feed driven by an operator to replay Scenario Lab paths.
///         Clearly a controlled input: never a market data source.
contract ScenarioAggregator is AggregatorV3Interface, Ownable {
    struct Round {
        int256 answer;
        uint256 updatedAt;
    }

    uint8 public immutable override decimals;
    string internal _description;
    uint80 public latestRound;
    mapping(uint80 => Round) internal _rounds;

    event AnswerUpdated(int256 indexed current, uint256 indexed roundId, uint256 updatedAt);

    constructor(uint8 decimals_, string memory description_, address owner_) Ownable(owner_) {
        decimals = decimals_;
        _description = description_;
    }

    function description() external view returns (string memory) {
        return _description;
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    function setAnswer(int256 answer, uint256 updatedAt) external onlyOwner {
        require(updatedAt <= block.timestamp, "future");
        latestRound += 1;
        _rounds[latestRound] = Round(answer, updatedAt);
        emit AnswerUpdated(answer, latestRound, updatedAt);
    }

    function getRoundData(uint80 roundId) external view returns (uint80, int256, uint256, uint256, uint80) {
        Round memory r = _rounds[roundId];
        return (roundId, r.answer, r.updatedAt, r.updatedAt, roundId);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        Round memory r = _rounds[latestRound];
        return (latestRound, r.answer, r.updatedAt, r.updatedAt, latestRound);
    }
}

/// @title ScenarioPriceSource
/// @notice Testnet DEX venue driven by an operator to replay Scenario Lab paths.
contract ScenarioPriceSource is IPriceSource, Ownable {
    Observation internal _obs;
    string internal _venue;

    event ObservationSet(uint256 twap, uint256 spot, uint256 liquidityUsd, uint256 baselineLiquidityUsd);

    constructor(string memory venue_, address owner_) Ownable(owner_) {
        _venue = venue_;
    }

    function venue() external view returns (string memory) {
        return _venue;
    }

    function set(uint256 twap, uint256 spot, uint256 liquidityUsd, uint256 baselineLiquidityUsd) external onlyOwner {
        _obs = Observation(twap, spot, liquidityUsd, baselineLiquidityUsd);
        emit ObservationSet(twap, spot, liquidityUsd, baselineLiquidityUsd);
    }

    function observe() external view returns (Observation memory) {
        return _obs;
    }
}

/// @title ScenarioSequencerFeed
/// @notice Testnet stand-in for the L2 sequencer uptime feed (0 = up, 1 = down).
contract ScenarioSequencerFeed is Ownable {
    int256 public status;
    uint256 public startedAt;

    constructor(address owner_) Ownable(owner_) {
        startedAt = block.timestamp;
    }

    function set(int256 status_, uint256 startedAt_) external onlyOwner {
        status = status_;
        startedAt = startedAt_;
    }

    function decimals() external pure returns (uint8) {
        return 0;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, status, startedAt, startedAt, 1);
    }
}
