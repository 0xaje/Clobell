// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IPriceSource} from "../interfaces/IPriceSource.sol";
import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";

interface ICLPool {
    function token0() external view returns (address);
    function token1() external view returns (address);
    function liquidity() external view returns (uint128);
    function observe(uint32[] calldata secondsAgos)
        external
        view
        returns (int56[] memory tickCumulatives, uint160[] memory secondsPerLiquidityCumulativeX128s);
}

/// @title ConcentratedLiquiditySource
/// @notice Reads a stock/USDC concentrated-liquidity pool (Aerodrome Slipstream or
///         Uniswap v3 on Base) and reports TWAP, spot and approximate depth in USD.
/// @dev Depth is an active-liquidity approximation for a +/-2% move; real depth can
///      be lower if liquidity runs out inside that range. The 1.0001^tick math uses
///      constants 1.0001^(2^i) in WAD computed independently (see packages/sdk).
contract ConcentratedLiquiditySource is IPriceSource {
    ICLPool public immutable pool;
    address public immutable stock;
    bool public immutable stockIsToken0;
    uint8 public immutable stockDecimals;
    uint8 public immutable usdcDecimals;
    uint32 public immutable twapWindow;
    AggregatorV3Interface public immutable usdcUsdFeed;
    string internal _venue;

    /// @notice Exponential moving average of active liquidity (raw L), for withdrawal detection.
    uint256 public baselineLiquidity;
    uint64 public baselineUpdatedAt;

    uint256 internal constant WAD = 1e18;
    uint256 internal constant Q96 = 2 ** 96;
    // sqrt(1.02) - 1 and 1/sqrt(0.98) - 1, in WAD
    uint256 internal constant UP_2PCT = 9_950_493_836_207_795;
    uint256 internal constant DOWN_2PCT = 10_152_544_552_210_800;

    error TickOutOfRange();
    error NotStockUsdcPool();

    constructor(
        ICLPool pool_,
        address stock_,
        address usdc_,
        uint8 stockDecimals_,
        uint8 usdcDecimals_,
        uint32 twapWindow_,
        AggregatorV3Interface usdcUsdFeed_,
        string memory venue_
    ) {
        address t0 = pool_.token0();
        address t1 = pool_.token1();
        if (!((t0 == stock_ && t1 == usdc_) || (t1 == stock_ && t0 == usdc_))) revert NotStockUsdcPool();
        pool = pool_;
        stock = stock_;
        stockIsToken0 = t0 == stock_;
        stockDecimals = stockDecimals_;
        usdcDecimals = usdcDecimals_;
        twapWindow = twapWindow_;
        usdcUsdFeed = usdcUsdFeed_;
        _venue = venue_;
        baselineLiquidity = pool_.liquidity();
        baselineUpdatedAt = uint64(block.timestamp);
    }

    function venue() external view returns (string memory) {
        return _venue;
    }

    /// @notice Folds current liquidity into the baseline. Permissionless, at most hourly.
    function updateBaseline() external {
        require(block.timestamp >= baselineUpdatedAt + 1 hours, "too soon");
        uint256 l = pool.liquidity();
        baselineLiquidity = (baselineLiquidity * 7 + l) / 8;
        baselineUpdatedAt = uint64(block.timestamp);
    }

    function observe() external view returns (Observation memory o) {
        uint256 usdc = _usdcUsd();

        uint32[] memory ago = new uint32[](2);
        ago[0] = twapWindow;
        ago[1] = 0;
        (int56[] memory cumulatives,) = pool.observe(ago);
        int256 delta = int256(cumulatives[1]) - int256(cumulatives[0]);
        int256 avgTick = delta / int256(uint256(twapWindow));
        if (delta < 0 && delta % int256(uint256(twapWindow)) != 0) avgTick--;
        o.twap = _stockUsd(_rawPriceWadFromTick(avgTick), usdc);

        uint160 sqrtP = _sqrtPriceX96();
        uint256 rawSpot = Math.mulDiv(Math.mulDiv(uint256(sqrtP), uint256(sqrtP), Q96), WAD, Q96);
        o.spot = _stockUsd(rawSpot, usdc);

        uint256 L = pool.liquidity();
        o.liquidityUsd = _depthUsd(L, sqrtP, o.spot, usdc);
        if (baselineLiquidity > 0 && L > 0) o.baselineLiquidityUsd = Math.mulDiv(o.liquidityUsd, baselineLiquidity, L);
    }

    function _sqrtPriceX96() internal view returns (uint160) {
        // slot0 differs between Slipstream and Uniswap v3, but both begin with sqrtPriceX96.
        (bool ok, bytes memory data) = address(pool).staticcall(abi.encodeWithSignature("slot0()"));
        require(ok && data.length >= 32, "slot0");
        return uint160(uint256(bytes32(data)));
    }

    function _usdcUsd() internal view returns (uint256) {
        if (address(usdcUsdFeed) == address(0)) return WAD;
        (, int256 answer,, uint256 updatedAt,) = usdcUsdFeed.latestRoundData();
        if (answer <= 0 || updatedAt == 0) return WAD;
        return uint256(answer) * 10 ** (18 - usdcUsdFeed.decimals());
    }

    /// @dev rawWad = token1 raw units per token0 raw unit, in WAD. Returns USD per whole stock token.
    function _stockUsd(uint256 rawWad, uint256 usdcUsd) internal view returns (uint256) {
        uint256 usdcPerStockWad;
        if (stockIsToken0) {
            usdcPerStockWad = Math.mulDiv(rawWad, 10 ** stockDecimals, 10 ** usdcDecimals);
        } else {
            if (rawWad == 0) return 0;
            usdcPerStockWad = Math.mulDiv(WAD * WAD / rawWad, 10 ** stockDecimals, 10 ** usdcDecimals);
        }
        return Math.mulDiv(usdcPerStockWad, usdcUsd, WAD);
    }

    function _depthUsd(uint256 L, uint160 sqrtP, uint256 stockUsd, uint256 usdcUsd) internal view returns (uint256) {
        if (L == 0 || sqrtP == 0) return 0;
        uint256 d1 = Math.mulDiv(Math.mulDiv(L, sqrtP, Q96), UP_2PCT, WAD); // raw token1 to move +2%
        uint256 d0 = Math.mulDiv(Math.mulDiv(L, Q96, sqrtP), DOWN_2PCT, WAD); // raw token0 to move -2%
        (uint8 dec0, uint8 dec1) = stockIsToken0 ? (stockDecimals, usdcDecimals) : (usdcDecimals, stockDecimals);
        (uint256 px0, uint256 px1) = stockIsToken0 ? (stockUsd, usdcUsd) : (usdcUsd, stockUsd);
        return Math.mulDiv(d0, px0, 10 ** dec0) + Math.mulDiv(d1, px1, 10 ** dec1);
    }

    /// @notice 1.0001^tick in WAD for |tick| < 2^19.
    function _rawPriceWadFromTick(int256 tick) internal pure returns (uint256) {
        uint256 absTick = tick < 0 ? uint256(-tick) : uint256(tick);
        if (absTick >= 1 << 19) revert TickOutOfRange();
        uint256 r = WAD;
        if (absTick & 0x1 != 0) r = Math.mulDiv(r, 1000100000000000000, WAD);
        if (absTick & 0x2 != 0) r = Math.mulDiv(r, 1000200010000000000, WAD);
        if (absTick & 0x4 != 0) r = Math.mulDiv(r, 1000400060004000100, WAD);
        if (absTick & 0x8 != 0) r = Math.mulDiv(r, 1000800280056007000, WAD);
        if (absTick & 0x10 != 0) r = Math.mulDiv(r, 1001601200560182043, WAD);
        if (absTick & 0x20 != 0) r = Math.mulDiv(r, 1003204964963598014, WAD);
        if (absTick & 0x40 != 0) r = Math.mulDiv(r, 1006420201727613920, WAD);
        if (absTick & 0x80 != 0) r = Math.mulDiv(r, 1012881622445451097, WAD);
        if (absTick & 0x100 != 0) r = Math.mulDiv(r, 1025929181087729343, WAD);
        if (absTick & 0x200 != 0) r = Math.mulDiv(r, 1052530684607338948, WAD);
        if (absTick & 0x400 != 0) r = Math.mulDiv(r, 1107820842039993613, WAD);
        if (absTick & 0x800 != 0) r = Math.mulDiv(r, 1227267018058200482, WAD);
        if (absTick & 0x1000 != 0) r = Math.mulDiv(r, 1506184333613467388, WAD);
        if (absTick & 0x2000 != 0) r = Math.mulDiv(r, 2268591246822644826, WAD);
        if (absTick & 0x4000 != 0) r = Math.mulDiv(r, 5146506245160322222, WAD);
        if (absTick & 0x8000 != 0) r = Math.mulDiv(r, 26486526531474198664, WAD);
        if (absTick & 0x10000 != 0) r = Math.mulDiv(r, 701536087702486644953, WAD);
        if (absTick & 0x20000 != 0) r = Math.mulDiv(r, 492152882348911033633683, WAD);
        if (absTick & 0x40000 != 0) r = Math.mulDiv(r, 242214459604341065650571799093, WAD);
        return tick < 0 ? WAD * WAD / r : r;
    }
}
