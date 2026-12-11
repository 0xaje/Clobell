// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20, IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {AggregatorV3Interface} from "../interfaces/AggregatorV3Interface.sol";
import {IPriceSource} from "../interfaces/IPriceSource.sol";
import {IClobellRiskEngine} from "../interfaces/IClobellRiskEngine.sol";

/// @title ClobellLendingVault
/// @notice Minimal single-collateral lending vault used to demonstrate Clobell.
///         The same contract runs in three pricing modes so they can be compared
///         side by side on identical inputs:
///           NAIVE_DEX      - values collateral at the DEX spot price
///           FROZEN_ORACLE  - values collateral at the reference feed only
///           CLOBELL        - borrows against the lower bound, liquidates only
///                            below the upper bound, honours the pause signal
/// @dev Demonstration code for testnet. Not audited; do not use with real funds.
contract ClobellLendingVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Mode {
        NAIVE_DEX,
        FROZEN_ORACLE,
        CLOBELL
    }

    struct Position {
        uint256 collateral;
        uint256 debt;
    }

    uint256 internal constant WAD = 1e18;
    uint8 internal constant ALLOW_BORROW = 1;
    uint8 internal constant ALLOW_WITHDRAW = 2;

    IERC20 public immutable collateral;
    IERC20 public immutable debtAsset;
    uint8 public immutable collateralDecimals;
    uint8 public immutable debtDecimals;
    Mode public immutable mode;
    IClobellRiskEngine public immutable engine;
    IPriceSource public immutable dexSource;
    AggregatorV3Interface public immutable referenceFeed;
    uint256 public immutable lltv; // WAD
    uint256 public immutable maxLtv; // WAD
    uint256 public immutable liquidationBonus; // WAD

    mapping(address => Position) public positions;
    uint256 public totalCollateral;
    uint256 public totalDebt;

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount, uint256 price);
    event Repaid(address indexed user, uint256 amount);
    event Liquidated(address indexed user, address indexed liquidator, uint256 debtRepaid, uint256 collateralSeized, uint256 price);

    error BorrowingPaused();
    error WithdrawalsPaused();
    error LiquidationsPaused();
    error ExceedsLtv(uint256 maxDebt);
    error Healthy(uint256 healthFactor);
    error PriceUnavailable();

    constructor(
        IERC20 collateral_,
        IERC20 debtAsset_,
        Mode mode_,
        IClobellRiskEngine engine_,
        IPriceSource dexSource_,
        AggregatorV3Interface referenceFeed_,
        uint256 lltv_,
        uint256 maxLtv_,
        uint256 liquidationBonus_
    ) {
        require(maxLtv_ < lltv_ && lltv_ < WAD, "ltv");
        collateral = collateral_;
        debtAsset = debtAsset_;
        collateralDecimals = IERC20Metadata(address(collateral_)).decimals();
        debtDecimals = IERC20Metadata(address(debtAsset_)).decimals();
        mode = mode_;
        engine = engine_;
        dexSource = dexSource_;
        referenceFeed = referenceFeed_;
        lltv = lltv_;
        maxLtv = maxLtv_;
        liquidationBonus = liquidationBonus_;
    }

    // ───────────────────────────── pricing ─────────────────────────────

    /// @return borrowPrice     USD/token (1e18) for borrows and withdrawals
    /// @return liquidationPrice USD/token (1e18) liquidations are checked at; 0 = paused
    /// @return canBorrow       whether new borrows are allowed
    /// @return canWithdraw     whether health-reducing withdrawals are allowed
    /// @return haircutBps      extra LTV haircut for new borrows
    function quote()
        public
        view
        returns (uint256 borrowPrice, uint256 liquidationPrice, bool canBorrow, bool canWithdraw, uint16 haircutBps)
    {
        if (mode == Mode.NAIVE_DEX) {
            uint256 spot = dexSource.observe().spot;
            return (spot, spot, spot > 0, spot > 0, 0);
        }
        if (mode == Mode.FROZEN_ORACLE) {
            (, int256 answer,,,) = referenceFeed.latestRoundData();
            uint256 px = answer > 0 ? uint256(answer) * 10 ** (18 - referenceFeed.decimals()) : 0;
            return (px, px, px > 0, px > 0, 0);
        }
        uint8 actions;
        (borrowPrice, liquidationPrice, actions, haircutBps) = engine.getPolicyPrices(address(collateral));
        canBorrow = actions & ALLOW_BORROW != 0;
        canWithdraw = actions & ALLOW_WITHDRAW != 0;
    }

    /// @notice Collateral value in debt-asset units at `price`.
    function collateralValue(uint256 amount, uint256 price) public view returns (uint256) {
        return Math.mulDiv(Math.mulDiv(amount, price, 10 ** collateralDecimals), 10 ** debtDecimals, WAD);
    }

    function maxDebt(address user) public view returns (uint256) {
        (uint256 borrowPrice,, bool canBorrow,, uint16 haircut) = quote();
        if (!canBorrow) return 0;
        uint256 ltv = maxLtv * (10_000 - haircut) / 10_000;
        return Math.mulDiv(collateralValue(positions[user].collateral, borrowPrice), ltv, WAD);
    }

    /// @notice Health factor (WAD) at the liquidation price. type(uint256).max when no debt or paused.
    function healthFactor(address user) public view returns (uint256) {
        Position memory p = positions[user];
        if (p.debt == 0) return type(uint256).max;
        (, uint256 liqPrice,,,) = quote();
        if (liqPrice == 0) return type(uint256).max;
        return Math.mulDiv(Math.mulDiv(collateralValue(p.collateral, liqPrice), lltv, WAD), WAD, p.debt);
    }

    // ───────────────────────────── actions ─────────────────────────────

    function deposit(uint256 amount) external nonReentrant {
        collateral.safeTransferFrom(msg.sender, address(this), amount);
        positions[msg.sender].collateral += amount;
        totalCollateral += amount;
        emit Deposited(msg.sender, amount);
    }

    function withdraw(uint256 amount) external nonReentrant {
        Position storage p = positions[msg.sender];
        p.collateral -= amount;
        totalCollateral -= amount;
        if (p.debt > 0) {
            (uint256 borrowPrice,,, bool canWithdraw,) = quote();
            if (!canWithdraw) revert WithdrawalsPaused();
            uint256 cap = Math.mulDiv(collateralValue(p.collateral, borrowPrice), maxLtv, WAD);
            if (p.debt > cap) revert ExceedsLtv(cap);
        }
        collateral.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function borrow(uint256 amount) external nonReentrant {
        (uint256 borrowPrice,, bool canBorrow,,) = quote();
        if (!canBorrow) revert BorrowingPaused();
        if (borrowPrice == 0) revert PriceUnavailable();
        Position storage p = positions[msg.sender];
        uint256 cap = maxDebt(msg.sender);
        if (p.debt + amount > cap) revert ExceedsLtv(cap);
        p.debt += amount;
        totalDebt += amount;
        debtAsset.safeTransfer(msg.sender, amount);
        emit Borrowed(msg.sender, amount, borrowPrice);
    }

    function repay(uint256 amount) external nonReentrant {
        Position storage p = positions[msg.sender];
        uint256 pay = amount > p.debt ? p.debt : amount;
        debtAsset.safeTransferFrom(msg.sender, address(this), pay);
        p.debt -= pay;
        totalDebt -= pay;
        emit Repaid(msg.sender, pay);
    }

    /// @notice Repays a position's full debt and seizes collateral plus the bonus.
    function liquidate(address user) external nonReentrant {
        (, uint256 liqPrice,,,) = quote();
        if (liqPrice == 0) revert LiquidationsPaused();
        Position storage p = positions[user];
        uint256 hf = healthFactor(user);
        if (hf >= WAD) revert Healthy(hf);
        uint256 debt = p.debt;
        // collateral worth debt * (1 + bonus) at the liquidation price
        uint256 seizeValue = Math.mulDiv(debt, WAD + liquidationBonus, WAD);
        uint256 seize = Math.mulDiv(Math.mulDiv(seizeValue, WAD, 10 ** debtDecimals), 10 ** collateralDecimals, liqPrice);
        if (seize > p.collateral) seize = p.collateral;
        debtAsset.safeTransferFrom(msg.sender, address(this), debt);
        p.debt = 0;
        p.collateral -= seize;
        totalDebt -= debt;
        totalCollateral -= seize;
        collateral.safeTransfer(msg.sender, seize);
        emit Liquidated(user, msg.sender, debt, seize, liqPrice);
    }
}
