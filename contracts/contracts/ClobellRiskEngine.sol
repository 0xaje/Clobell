// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";
import {IPriceSource} from "./interfaces/IPriceSource.sol";
import {IClobellRiskEngine} from "./interfaces/IClobellRiskEngine.sol";
import {MarketCalendar} from "./libraries/MarketCalendar.sol";

/// @title ClobellRiskEngine
/// @notice Market-session-aware valuation and programmable risk states for tokenized stocks.
///
///  Reference live  -> authoritative feed price, tight band.
///  Reference frozen -> liquidity-weighted DEX TWAP blend, clamped to a
///                      volatility-scaled cap around the last reference, with a
///                      confidence band that widens with time, venue
///                      disagreement and thin depth.
///  Policy          -> borrow against the lower bound, liquidate only below the
///                      upper bound, pause liquidations only on unreliable evidence.
///
/// @dev Fixed-point mirror of packages/sdk/src/engine.ts. All prices are USD per
///      token with 18 decimals. Experimental software: not audited.
contract ClobellRiskEngine is IClobellRiskEngine, Ownable2Step {
    using MarketCalendar for mapping(uint256 => uint8);

    // ── flags (bit order shared with the SDK) ─────────────────────────────
    uint32 internal constant F_MARKET_CLOSED = 1 << 0;
    uint32 internal constant F_REFERENCE_UNAVAILABLE = 1 << 1;
    uint32 internal constant F_STALE_REFERENCE = 1 << 2;
    uint32 internal constant F_NO_DEX_DATA = 1 << 3;
    uint32 internal constant F_SINGLE_VENUE = 1 << 4;
    uint32 internal constant F_THIN_LIQUIDITY = 1 << 5;
    uint32 internal constant F_LIQUIDITY_WITHDRAWAL = 1 << 6;
    uint32 internal constant F_SPOT_TWAP_DEVIATION = 1 << 7;
    uint32 internal constant F_CROSS_VENUE_DISPERSION = 1 << 8;
    uint32 internal constant F_CAP_BINDING = 1 << 9;
    uint32 internal constant F_SUSTAINED_DIVERGENCE = 1 << 10;
    uint32 internal constant F_DEX_DISLOCATION = 1 << 11;
    uint32 internal constant F_SEQUENCER_DOWN = 1 << 12;
    uint32 internal constant F_SEQUENCER_GRACE = 1 << 13;
    uint32 internal constant F_REOPENING_WINDOW = 1 << 14;
    uint32 internal constant F_MANIPULATION_SUSPECTED = 1 << 15;

    uint32 internal constant HARD_FLAGS = F_REFERENCE_UNAVAILABLE | F_STALE_REFERENCE | F_SEQUENCER_DOWN | F_SEQUENCER_GRACE;

    // ── action bits ──────────────────────────────────────────────────────
    uint8 public constant ALLOW_BORROW = 1 << 0;
    uint8 public constant ALLOW_WITHDRAW = 1 << 1;
    uint8 public constant LIQUIDATE_STANDARD = 1 << 2;
    uint8 public constant LIQUIDATE_BAND_GATED = 1 << 3;
    uint8 public constant PAUSE_LIQUIDATIONS = 1 << 4;

    uint256 internal constant WAD = 1e18;
    uint256 internal constant BPS = 10_000;
    uint256 internal constant YEAR = 365 days;
    uint256 internal constant CHECKPOINTS = 16;

    struct Params {
        uint32 annualVolBps;
        uint32 capSigmaMultipleX100;
        uint32 minCapBps;
        uint32 maxCapBps;
        uint32 liveBandBps;
        uint32 spotTwapAlertBps;
        uint32 dispersionAlertBps;
        uint32 liquidityDropAlertBps;
        uint32 sustainedDivergenceBps;
        uint32 sustainedWindow;
        uint32 sustainedCapExpansionX100;
        uint32 heartbeat;
        uint32 heartbeatGrace;
        uint8 cautionConfidence;
        uint8 protectionConfidence;
        uint16 cautionHaircutBps;
        uint128 targetLiquidityUsd;
        uint128 minLiquidityUsd;
        uint128 minSourceLiquidityUsd;
    }

    struct Asset {
        AggregatorV3Interface refFeed;
        uint8 referenceDecimals;
        bool enabled;
        Params params;
        IPriceSource[] sources;
    }

    struct Checkpoint {
        uint64 t;
        int32 divergenceBps;
        uint128 liquidityUsd;
        bool evidence;
    }

    /// @dev Working state for one evaluation (kept in memory to avoid stack depth).
    struct Ctx {
        uint256 now_;
        MarketCalendar.Session s;
        uint256 refPrice;
        uint256 refUpdatedAt;
        uint256 blend;
        uint256 totalLiq;
        uint256 dispersionBps;
        uint256 included;
        uint256 liqFactor; // wad
        int256 divergenceWad;
        uint256 capBps;
        uint256 bandBps;
        uint256 estimate;
        uint256 confidence;
        uint256 sigmaBps;
        uint32 flags;
        uint8 mode;
        bool referenceFresh;
        bool evidence;
        bool sustained;
        bool manipulation;
        bool capped;
    }

    mapping(address => Asset) internal _assets;
    address[] internal _assetList;
    mapping(address => Checkpoint[CHECKPOINTS]) internal _checkpoints;
    mapping(address => uint256) internal _checkpointCount;
    mapping(address => uint8) public lastState;

    /// @notice ET day index => 1 (holiday) or 2 (early close).
    mapping(uint256 => uint8) public calendar;

    AggregatorV3Interface public sequencerFeed;
    uint32 public sequencerGrace = 3600;
    uint32 public reopeningWindow = 3600;
    uint32 public regularOpenWindow = 1800;
    uint32 public minCheckpointInterval = 15 minutes;

    event AssetConfigured(address indexed asset, address refFeed, uint256 sources);
    event CalendarUpdated(uint256 indexed day, uint8 status);
    event SequencerFeedSet(address feed, uint32 grace);
    event Checkpointed(address indexed asset, uint64 t, int32 divergenceBps, uint128 liquidityUsd, bool evidence);

    error UnknownAsset(address asset);
    error CheckpointTooSoon(uint256 nextAllowedAt);
    error InvalidParams();

    constructor(address owner_) Ownable(owner_) {}

    // ───────────────────────────── admin ─────────────────────────────

    function configureAsset(address asset, AggregatorV3Interface refFeed, IPriceSource[] calldata sources, Params calldata params)
        external
        onlyOwner
    {
        if (
            params.minCapBps > params.maxCapBps || params.maxCapBps > BPS || params.protectionConfidence > params.cautionConfidence
                || params.targetLiquidityUsd == 0 || params.heartbeat == 0
        ) revert InvalidParams();
        Asset storage a = _assets[asset];
        if (!a.enabled && address(a.refFeed) == address(0)) _assetList.push(asset);
        a.refFeed = refFeed;
        a.referenceDecimals = refFeed.decimals();
        a.enabled = true;
        a.params = params;
        delete a.sources;
        for (uint256 i = 0; i < sources.length; i++) a.sources.push(sources[i]);
        emit AssetConfigured(asset, address(refFeed), sources.length);
    }

    function setEnabled(address asset, bool enabled) external onlyOwner {
        _assets[asset].enabled = enabled;
    }

    function setCalendar(uint256[] calldata dayIndexes, uint8[] calldata statuses) external onlyOwner {
        require(dayIndexes.length == statuses.length, "length");
        for (uint256 i = 0; i < dayIndexes.length; i++) {
            require(statuses[i] <= 2, "status");
            calendar[dayIndexes[i]] = statuses[i];
            emit CalendarUpdated(dayIndexes[i], statuses[i]);
        }
    }

    function setSequencerFeed(AggregatorV3Interface feed, uint32 grace) external onlyOwner {
        sequencerFeed = feed;
        sequencerGrace = grace;
        emit SequencerFeedSet(address(feed), grace);
    }

    function setWindows(uint32 reopening, uint32 regularOpen, uint32 checkpointInterval) external onlyOwner {
        reopeningWindow = reopening;
        regularOpenWindow = regularOpen;
        minCheckpointInterval = checkpointInterval;
    }

    // ───────────────────────────── keeper ─────────────────────────────

    /// @notice Records the current evaluation so persistence can be judged later.
    /// @dev Permissionless and rate-limited. Emits StateChanged on transitions.
    function checkpoint(address asset) external {
        Asset storage a = _assets[asset];
        if (!a.enabled) revert UnknownAsset(asset);
        uint256 n = _checkpointCount[asset];
        if (n > 0) {
            Checkpoint storage last = _checkpoints[asset][(n - 1) % CHECKPOINTS];
            if (block.timestamp < last.t + minCheckpointInterval) revert CheckpointTooSoon(last.t + minCheckpointInterval);
        }
        (RiskReport memory r, Ctx memory c) = _evaluate(asset, block.timestamp);
        Checkpoint memory cp = Checkpoint({
            t: uint64(block.timestamp),
            divergenceBps: r.divergenceBps,
            liquidityUsd: uint128(c.totalLiq),
            evidence: c.evidence
        });
        _checkpoints[asset][n % CHECKPOINTS] = cp;
        _checkpointCount[asset] = n + 1;
        emit Checkpointed(asset, cp.t, cp.divergenceBps, cp.liquidityUsd, cp.evidence);
        if (r.state != lastState[asset] || n == 0) {
            emit StateChanged(asset, lastState[asset], r.state, r.flags, r.estimatedPrice);
            lastState[asset] = r.state;
        }
    }

    // ───────────────────────────── views ─────────────────────────────

    function getRiskReport(address asset) public view returns (RiskReport memory r) {
        (r,) = _evaluate(asset, block.timestamp);
    }

    function getEstimatedPrice(address asset) external view returns (uint256 price, uint256 updatedAt) {
        RiskReport memory r = getRiskReport(asset);
        return (r.estimatedPrice, r.mode == 0 ? r.referenceUpdatedAt : r.timestamp);
    }

    function getConfidenceBand(address asset)
        external
        view
        returns (uint256 lower, uint256 estimate, uint256 upper, uint8 confidence)
    {
        RiskReport memory r = getRiskReport(asset);
        return (r.lowerBound, r.estimatedPrice, r.upperBound, r.confidence);
    }

    function getRiskScore(address asset) external view returns (uint8) {
        return getRiskReport(asset).riskScore;
    }

    function getMarketState(address asset) external view returns (uint8) {
        return getRiskReport(asset).state;
    }

    function getLiquidityScore(address asset) external view returns (uint8) {
        return getRiskReport(asset).liquidityScore;
    }

    function getRecommendedActions(address asset) external view returns (uint8 actions, uint16 ltvHaircutBps) {
        RiskReport memory r = getRiskReport(asset);
        return (r.actions, r.ltvHaircutBps);
    }

    /// @notice Prices a lending protocol should use right now.
    /// @return borrowPrice value collateral at this price for borrows/withdrawals
    /// @return liquidationPrice a position must be underwater at this price to be liquidated (0 = paused)
    function getPolicyPrices(address asset)
        external
        view
        returns (uint256 borrowPrice, uint256 liquidationPrice, uint8 actions, uint16 ltvHaircutBps)
    {
        RiskReport memory r = getRiskReport(asset);
        bool standard = r.actions & LIQUIDATE_STANDARD != 0;
        bool gated = r.actions & LIQUIDATE_BAND_GATED != 0;
        borrowPrice = (standard && r.mode == 0) ? r.estimatedPrice : r.lowerBound;
        liquidationPrice = standard ? r.estimatedPrice : gated ? r.upperBound : 0;
        return (borrowPrice, liquidationPrice, r.actions, r.ltvHaircutBps);
    }

    function getReopeningRisk(address asset)
        external
        view
        returns (int32 expectedGapBps, uint32 sigmaBps, int32 downsideP99Bps, uint64 secondsToReopen)
    {
        (RiskReport memory r, Ctx memory c) = _evaluate(asset, block.timestamp);
        uint256 toReopen = c.s.referenceLive ? 0 : c.s.nextCoverageStartAt - block.timestamp;
        uint256 horizon = (block.timestamp - c.refUpdatedAt) + toReopen;
        uint256 sigma = _sigmaBps(_assets[asset].params.annualVolBps, horizon);
        int256 expected = r.referencePrice == 0 ? int256(0) : (int256(r.estimatedPrice) - int256(r.referencePrice)) * int256(BPS) / int256(r.referencePrice);
        expectedGapBps = int32(expected);
        sigmaBps = uint32(sigma);
        downsideP99Bps = int32(expected - int256(sigma * 2326 / 1000));
        secondsToReopen = uint64(toReopen);
    }

    function getSession()
        external
        view
        returns (uint8 kind, bool referenceLive, bool reopening, uint64 coverageStartedAt, uint64 nextCoverageStartAt)
    {
        MarketCalendar.Session memory s = calendar.session(block.timestamp, reopeningWindow, regularOpenWindow);
        return (uint8(s.kind), s.referenceLive, s.reopening, s.coverageStartedAt, s.nextCoverageStartAt);
    }

    function sessionAt(uint256 t)
        external
        view
        returns (uint8 kind, bool referenceLive, bool reopening, uint64 coverageStartedAt, uint64 nextCoverageStartAt)
    {
        MarketCalendar.Session memory s = calendar.session(t, reopeningWindow, regularOpenWindow);
        return (uint8(s.kind), s.referenceLive, s.reopening, s.coverageStartedAt, s.nextCoverageStartAt);
    }

    function listAssets() external view returns (address[] memory) {
        return _assetList;
    }

    function getAssetConfig(address asset)
        external
        view
        returns (address refFeed, bool enabled, Params memory params, IPriceSource[] memory sources)
    {
        Asset storage a = _assets[asset];
        return (address(a.refFeed), a.enabled, a.params, a.sources);
    }

    function getCheckpoints(address asset) external view returns (Checkpoint[] memory out) {
        uint256 n = _checkpointCount[asset];
        uint256 len = n < CHECKPOINTS ? n : CHECKPOINTS;
        out = new Checkpoint[](len);
        for (uint256 i = 0; i < len; i++) {
            out[i] = _checkpoints[asset][(n - len + i) % CHECKPOINTS];
        }
    }

    // ───────────────────────────── engine ─────────────────────────────

    function _evaluate(address asset, uint256 now_) internal view returns (RiskReport memory r, Ctx memory c) {
        Asset storage a = _assets[asset];
        if (!a.enabled) revert UnknownAsset(asset);
        Params memory p = a.params;
        c.now_ = now_;
        c.s = calendar.session(now_, reopeningWindow, regularOpenWindow);

        _readSequencer(c);
        _readSources(a, p, c);
        bool refOk = _readReference(a, c);

        if (!refOk) {
            c.flags |= F_REFERENCE_UNAVAILABLE;
            c.mode = 3;
            c.estimate = c.blend;
            return (_finalize(p, c), c);
        }

        uint256 age = now_ - c.refUpdatedAt;
        bool live = c.s.referenceLive;
        bool publishedSinceResume = c.s.coverageStartedAt == 0 || c.refUpdatedAt >= c.s.coverageStartedAt;
        bool resumedLongAgo = c.s.coverageStartedAt == 0 || now_ - c.s.coverageStartedAt > reopeningWindow;
        bool withinHeartbeat = age <= uint256(p.heartbeat) + p.heartbeatGrace;
        c.referenceFresh = live && withinHeartbeat && (publishedSinceResume || resumedLongAgo);

        if (live && !withinHeartbeat) c.flags |= F_STALE_REFERENCE;
        if (!live) c.flags |= F_MARKET_CLOSED;
        if (c.s.reopening) c.flags |= F_REOPENING_WINDOW;

        if (c.blend > 0) c.divergenceWad = (int256(c.blend) - int256(c.refPrice)) * int256(WAD) / int256(c.refPrice);

        if (c.referenceFresh) {
            c.mode = 0;
            c.estimate = c.refPrice;
            c.bandBps = p.liveBandBps;
            uint256 conf = 97;
            if (c.blend > 0 && _abs(c.divergenceWad) / 1e14 > 2 * uint256(p.dispersionAlertBps)) {
                c.flags |= F_DEX_DISLOCATION;
                conf -= 4;
            }
            if (c.flags & F_SPOT_TWAP_DEVIATION != 0) conf -= 3;
            if (c.flags & (F_SEQUENCER_DOWN | F_SEQUENCER_GRACE) != 0) conf -= 40;
            c.confidence = conf;
            return (_finalize(p, c), c);
        }

        _guardedBlend(asset, p, c, age);
        return (_finalize(p, c), c);
    }

    function _readSequencer(Ctx memory c) internal view {
        if (address(sequencerFeed) == address(0)) return;
        try sequencerFeed.latestRoundData() returns (uint80, int256 answer, uint256 startedAt, uint256, uint80) {
            if (answer != 0) c.flags |= F_SEQUENCER_DOWN;
            else if (c.now_ - startedAt < sequencerGrace) c.flags |= F_SEQUENCER_GRACE;
        } catch {
            c.flags |= F_SEQUENCER_DOWN;
        }
    }

    function _readReference(Asset storage a, Ctx memory c) internal view returns (bool) {
        try a.refFeed.latestRoundData() returns (uint80, int256 answer, uint256, uint256 updatedAt, uint80) {
            if (answer <= 0 || updatedAt == 0 || updatedAt > c.now_) return false;
            c.refPrice = uint256(answer) * 10 ** (18 - a.referenceDecimals);
            c.refUpdatedAt = updatedAt;
            return true;
        } catch {
            return false;
        }
    }

    function _readSources(Asset storage a, Params memory p, Ctx memory c) internal view {
        uint256 n = a.sources.length;
        uint256[] memory twaps = new uint256[](n);
        uint256[] memory liqs = new uint256[](n);
        uint256 weighted;
        for (uint256 i = 0; i < n; i++) {
            try a.sources[i].observe() returns (IPriceSource.Observation memory o) {
                if (o.twap == 0 || o.liquidityUsd < p.minSourceLiquidityUsd) continue;
                uint256 spotTwap = (o.spot > o.twap ? o.spot - o.twap : o.twap - o.spot) * BPS / o.twap;
                if (spotTwap > p.spotTwapAlertBps) c.flags |= F_SPOT_TWAP_DEVIATION;
                if (o.baselineLiquidityUsd > 0 && o.liquidityUsd * BPS < o.baselineLiquidityUsd * (BPS - p.liquidityDropAlertBps)) {
                    c.flags |= F_LIQUIDITY_WITHDRAWAL;
                }
                twaps[i] = o.twap;
                liqs[i] = o.liquidityUsd;
                weighted += Math.mulDiv(o.twap, o.liquidityUsd, WAD);
                c.totalLiq += o.liquidityUsd;
                c.included += 1;
            } catch {}
        }
        if (c.included == 0) {
            c.flags |= F_NO_DEX_DATA;
        } else {
            c.blend = Math.mulDiv(weighted, WAD, c.totalLiq);
            if (c.included == 1) c.flags |= F_SINGLE_VENUE;
            for (uint256 i = 0; i < n; i++) {
                if (twaps[i] == 0) continue;
                uint256 d = (twaps[i] > c.blend ? twaps[i] - c.blend : c.blend - twaps[i]) * BPS / c.blend;
                if (d > c.dispersionBps) c.dispersionBps = d;
            }
            if (c.included < 2) c.dispersionBps = 0;
            if (c.dispersionBps > p.dispersionAlertBps) c.flags |= F_CROSS_VENUE_DISPERSION;
        }
        c.liqFactor = c.totalLiq >= p.targetLiquidityUsd ? WAD : c.totalLiq * WAD / p.targetLiquidityUsd;
    }

    function _guardedBlend(address asset, Params memory p, Ctx memory c, uint256 age) internal view {
        if (c.blend > 0 && c.totalLiq < p.minLiquidityUsd) c.flags |= F_THIN_LIQUIDITY;
        c.evidence = c.flags & (F_SPOT_TWAP_DEVIATION | F_LIQUIDITY_WITHDRAWAL) != 0
            || (c.flags & F_CROSS_VENUE_DISPERSION != 0 && c.flags & F_THIN_LIQUIDITY != 0);

        int256 divBps = c.divergenceWad / 1e14;
        c.sustained = !c.evidence && _isSustained(asset, p, divBps, c.totalLiq, c.now_);
        if (c.sustained) c.flags |= F_SUSTAINED_DIVERGENCE;

        c.sigmaBps = _sigmaBps(p.annualVolBps, age);
        uint256 cap = c.sigmaBps * p.capSigmaMultipleX100 / 100;
        if (cap < p.minCapBps) cap = p.minCapBps;
        if (cap > p.maxCapBps) cap = p.maxCapBps;
        if (c.sustained) cap = Math.min(p.maxCapBps, cap * p.sustainedCapExpansionX100 / 100);
        c.capBps = cap;

        c.estimate = c.refPrice;
        uint256 absDivWad = _abs(c.divergenceWad);
        if (c.blend > 0) {
            c.mode = 1;
            uint256 capWad = cap * 1e14;
            c.capped = absDivWad > capWad;
            uint256 moveWad = c.capped ? capWad : absDivWad;
            c.estimate = c.divergenceWad >= 0
                ? Math.mulDiv(c.refPrice, WAD + moveWad, WAD)
                : Math.mulDiv(c.refPrice, WAD - moveWad, WAD);
            if (c.capped) c.flags |= F_CAP_BINDING;
        } else {
            c.mode = 2;
        }

        uint256 absDivBps = absDivWad / 1e14;
        c.manipulation = c.evidence || (c.capped && absDivBps > 2 * cap && !c.sustained);
        if (c.manipulation) c.flags |= F_MANIPULATION_SUSPECTED;

        // band = sqrt(sigma^2 + dispersion^2 + ((1 - l) * 5%)^2 + excess^2), in bps
        uint256 thinPenalty = (WAD - c.liqFactor) * 500 / WAD;
        uint256 excess = c.capped ? (absDivBps - cap) / 2 : 0;
        uint256 band = Math.sqrt(
            c.sigmaBps * c.sigmaBps + c.dispersionBps * c.dispersionBps + thinPenalty * thinPenalty + excess * excess
        );
        c.bandBps = band < p.liveBandBps ? p.liveBandBps : band;

        // confidence = 100 (0.35 + 0.65 f)(0.3 + 0.7 sqrt(l))(0.4 + 0.6 a) x adjustments
        uint256 f = 72 hours * WAD / (72 hours + age);
        uint256 sqrtL = Math.sqrt(c.liqFactor * WAD);
        uint256 twoAlert = 2 * uint256(p.dispersionAlertBps);
        uint256 agree = c.dispersionBps >= twoAlert ? 0 : WAD - c.dispersionBps * WAD / twoAlert;
        uint256 conf = 100 * WAD;
        conf = conf * (0.35e18 + 65 * f / 100) / WAD;
        conf = conf * (0.3e18 + 70 * sqrtL / 100) / WAD;
        conf = conf * (0.4e18 + 60 * agree / 100) / WAD;
        if (c.capped) conf = conf * (c.sustained ? 85 : 60) / 100;
        if (c.blend == 0) conf = conf * 75 / 100;
        if (c.manipulation) conf = conf * 60 / 100;
        c.confidence = (conf + WAD / 2) / WAD;
        if (c.flags & F_SEQUENCER_DOWN != 0 && c.confidence > 10) c.confidence = 10;
    }

    function _isSustained(address asset, Params memory p, int256 divBps, uint256 liquidity, uint256 now_)
        internal
        view
        returns (bool)
    {
        if (_absInt(divBps) < p.sustainedDivergenceBps || liquidity < p.minLiquidityUsd) return false;
        uint256 n = _checkpointCount[asset];
        if (n == 0) return false;
        uint256 windowStart = now_ > p.sustainedWindow ? now_ - p.sustainedWindow : 0;
        uint256 len = n < CHECKPOINTS ? n : CHECKPOINTS;
        uint256 earliest = type(uint256).max;
        uint256 relevant;
        uint256 threshold = uint256(p.sustainedDivergenceBps) * 66 / 100;
        for (uint256 i = 0; i < len; i++) {
            Checkpoint memory cp = _checkpoints[asset][(n - 1 - i) % CHECKPOINTS];
            if (cp.t + 1 < windowStart || cp.t > now_) continue;
            relevant++;
            if (cp.t < earliest) earliest = cp.t;
            bool sameSign = (cp.divergenceBps >= 0) == (divBps >= 0) && cp.divergenceBps != 0;
            if (!sameSign || _absInt(cp.divergenceBps) < threshold || cp.liquidityUsd < p.minLiquidityUsd || cp.evidence) {
                return false;
            }
        }
        return relevant > 0 && earliest <= windowStart + p.sustainedWindow / 4;
    }

    function _finalize(Params memory p, Ctx memory c) internal pure returns (RiskReport memory r) {
        uint256 conf = c.confidence > 100 ? 100 : c.confidence;
        bool hard = c.flags & HARD_FLAGS != 0;
        bool thin = c.flags & F_THIN_LIQUIDITY != 0;
        uint256 absDivBps = _abs(c.divergenceWad) / 1e14;

        uint8 state;
        if (c.mode == 3 || c.flags & F_SEQUENCER_DOWN != 0) {
            state = 2;
        } else if (c.s.reopening && c.flags & F_STALE_REFERENCE == 0) {
            state = 3;
        } else if (c.referenceFresh) {
            state = hard ? 2 : 0;
        } else if (hard || c.manipulation || thin || conf < p.protectionConfidence) {
            state = (c.sustained && !c.manipulation && !thin && !hard) ? 1 : 2;
        } else if (
            conf < p.cautionConfidence || c.flags & (F_CAP_BINDING | F_CROSS_VENUE_DISPERSION) != 0 || c.sustained
                || (c.mode == 1 && absDivBps * 2 > c.capBps)
        ) {
            state = 1;
        } else {
            state = 0;
        }

        uint256 half = c.bandBps;
        r.estimatedPrice = c.estimate;
        r.lowerBound = c.estimate * (BPS - (half > BPS ? BPS : half)) / BPS;
        r.upperBound = c.estimate * (BPS + half) / BPS;
        r.referencePrice = c.refPrice;
        r.blendPrice = c.blend;
        r.referenceUpdatedAt = uint64(c.refUpdatedAt);
        r.timestamp = uint64(c.now_);
        r.bandBps = uint32(c.bandBps);
        r.capBps = uint32(c.capBps);
        r.divergenceBps = int32(c.divergenceWad / 1e14);
        r.dispersionBps = uint32(c.dispersionBps);
        r.confidence = uint8(conf);
        r.liquidityScore = uint8(Math.sqrt(c.liqFactor * WAD) * 100 / WAD);
        r.state = state;
        r.mode = c.mode;
        r.flags = c.flags;
        r.totalLiquidityUsd = c.totalLiq;

        uint16 haircut = p.cautionHaircutBps;
        if (state == 0) {
            r.actions = ALLOW_BORROW | ALLOW_WITHDRAW | (c.referenceFresh ? LIQUIDATE_STANDARD : LIQUIDATE_BAND_GATED);
            r.ltvHaircutBps = 0;
        } else if (state == 1) {
            r.actions = ALLOW_BORROW | ALLOW_WITHDRAW | LIQUIDATE_BAND_GATED;
            r.ltvHaircutBps = haircut;
        } else if (state == 2) {
            bool gated = c.sustained && !c.manipulation && c.flags & F_SEQUENCER_DOWN == 0 && c.mode != 3;
            r.actions = gated ? LIQUIDATE_BAND_GATED : PAUSE_LIQUIDATIONS;
            r.ltvHaircutBps = haircut * 2;
        } else {
            r.actions = c.referenceFresh ? LIQUIDATE_BAND_GATED : PAUSE_LIQUIDATIONS;
            r.ltvHaircutBps = haircut;
        }

        uint256 floor_ = state == 0 ? 0 : state == 1 ? 35 : state == 2 ? 65 : 50;
        uint256 inv = 100 - conf;
        r.riskScore = uint8(inv > floor_ ? inv : floor_);
    }

    /// @dev sigma over `seconds_` of calendar time, in bps: vol * sqrt(t / year).
    function _sigmaBps(uint256 annualVolBps, uint256 seconds_) internal pure returns (uint256) {
        return annualVolBps * Math.sqrt(seconds_ * WAD / YEAR) / 1e9;
    }

    function _abs(int256 x) internal pure returns (uint256) {
        return x >= 0 ? uint256(x) : uint256(-x);
    }

    function _absInt(int256 x) internal pure returns (uint256) {
        return x >= 0 ? uint256(x) : uint256(-x);
    }
}
