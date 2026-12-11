import type {
  DexObservation,
  DivergencePoint,
  EngineParams,
  GapExposureRow,
  MarketState,
  PolicyActions,
  Position,
  ReferenceObservation,
  ReopeningRisk,
  RiskFlag,
  RiskReport,
  SequencerStatus,
  SessionInfo,
  SourceBreakdown,
  ValuationMode,
} from './types';

/**
 * The Clobell risk engine.
 *
 * Live reference  â†’ use the authoritative feed; tight band.
 * Frozen reference â†’ liquidity-weighted DEX TWAP blend, clamped to a
 *   volatility-scaled cap around the last reference, with a confidence band
 *   that widens with elapsed time, venue disagreement and thin liquidity.
 * Policy           â†’ borrow against the lower bound, liquidate only below the
 *   upper bound, pause liquidations only when the evidence is unreliable.
 *
 * The same rules are implemented in fixed point in ClobellRiskEngine.sol.
 */

export const DEFAULT_PARAMS: EngineParams = {
  annualVolBps: 5000,
  capSigmaMultiple: 2.5,
  minCapBps: 150,
  maxCapBps: 2500,
  liveBandBps: 30,
  targetLiquidityUsd: 250_000,
  minLiquidityUsd: 25_000,
  minSourceLiquidityUsd: 100,
  spotTwapAlertBps: 250,
  dispersionAlertBps: 200,
  liquidityDropAlertBps: 5000,
  sustainedDivergenceBps: 300,
  sustainedWindowSec: 4 * 3600,
  sustainedCapExpansion: 3,
  reopeningWindowSec: 3600,
  regularOpenWindowSec: 1800,
  heartbeatSec: 86_400,
  heartbeatGraceSec: 1800,
  cautionConfidence: 70,
  protectionConfidence: 45,
  cautionHaircutBps: 500,
  sequencerGraceSec: 3600,
};

export interface EngineInput {
  symbol: string;
  now: number;
  session: SessionInfo;
  reference: ReferenceObservation | null;
  dex: DexObservation[];
  sequencer?: SequencerStatus | null;
  /** Prior checkpoints (oldest first) for persistence analysis. */
  history?: DivergencePoint[];
  params?: Partial<EngineParams>;
}

const HARD_FLAGS: RiskFlag[] = ['REFERENCE_UNAVAILABLE', 'STALE_REFERENCE', 'SEQUENCER_DOWN', 'SEQUENCER_GRACE'];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const bps = (ratio: number) => ratio * 10_000;
const round = (x: number, dp = 2) => Math.round(x * 10 ** dp) / 10 ** dp;

/** Ïƒ of the price over `hours` of calendar time, as a ratio. */
export function sigmaOverHours(annualVolBps: number, hours: number): number {
  return (annualVolBps / 10_000) * Math.sqrt(Math.max(0, hours) / 8760);
}

/** The maximum move (bps) the guarded blend may take away from the last reference. */
export function capFor(params: EngineParams, hoursSinceReference: number): number {
  const sigma = sigmaOverHours(params.annualVolBps, hoursSinceReference);
  return clamp(bps(sigma) * params.capSigmaMultiple, params.minCapBps, params.maxCapBps);
}

export function computeRiskReport(input: EngineInput): RiskReport {
  const p: EngineParams = { ...DEFAULT_PARAMS, ...(input.params ?? {}) };
  const { now, session, reference } = input;
  const flags = new Set<RiskFlag>();
  const reasons: string[] = [];

  // â”€â”€ system health â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (input.sequencer) {
    if (!input.sequencer.up) {
      flags.add('SEQUENCER_DOWN');
      reasons.push('Base sequencer is reported down: on-chain prices cannot be trusted.');
    } else if (now - input.sequencer.statusSince < p.sequencerGraceSec) {
      flags.add('SEQUENCER_GRACE');
      reasons.push('Sequencer recently recovered: grace period before liquidations resume.');
    }
  }

  // â”€â”€ venues â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const sources: SourceBreakdown[] = input.dex.map((d) => {
    const spotTwapBps = d.twap > 0 ? Math.abs(bps(d.spot / d.twap - 1)) : 0;
    const usable = d.twap > 0 && d.liquidityUsd >= p.minSourceLiquidityUsd;
    return {
      id: d.id,
      venue: d.venue,
      twap: d.twap,
      spot: d.spot,
      liquidityUsd: d.liquidityUsd,
      weight: 0,
      included: usable,
      spotTwapBps,
      note: usable ? undefined : d.twap > 0 ? 'Depth below dust threshold' : 'No price',
    };
  });
  const included = sources.filter((s) => s.included);
  const totalLiquidityUsd = included.reduce((a, s) => a + s.liquidityUsd, 0);
  let blendPrice: number | null = null;
  if (included.length && totalLiquidityUsd > 0) {
    blendPrice = included.reduce((a, s) => a + s.twap * s.liquidityUsd, 0) / totalLiquidityUsd;
    for (const s of included) s.weight = s.liquidityUsd / totalLiquidityUsd;
  }
  let dispersionBps = 0;
  if (blendPrice && included.length > 1) {
    dispersionBps = Math.max(...included.map((s) => Math.abs(bps(s.twap / blendPrice! - 1))));
  }

  if (!included.length) flags.add('NO_DEX_DATA');
  if (included.length === 1) flags.add('SINGLE_VENUE');
  if (included.some((s) => s.spotTwapBps > p.spotTwapAlertBps)) {
    flags.add('SPOT_TWAP_DEVIATION');
    const worst = Math.max(...included.map((s) => s.spotTwapBps));
    reasons.push(`Spot price is ${round(worst / 100, 1)}% away from its TWAP: a fast, possibly forced move.`);
  }
  if (dispersionBps > p.dispersionAlertBps) {
    flags.add('CROSS_VENUE_DISPERSION');
    reasons.push(`Venues disagree by ${round(dispersionBps / 100, 1)}%.`);
  }
  for (const d of input.dex) {
    if (d.baselineLiquidityUsd && d.liquidityUsd < d.baselineLiquidityUsd * (1 - p.liquidityDropAlertBps / 10_000)) {
      flags.add('LIQUIDITY_WITHDRAWAL');
      reasons.push(`${d.venue} depth fell ${round((1 - d.liquidityUsd / d.baselineLiquidityUsd) * 100, 0)}% below its baseline.`);
    }
  }
  const liquidityFactor = clamp(totalLiquidityUsd / p.targetLiquidityUsd, 0, 1);
  const liquidityScore = Math.round(Math.sqrt(liquidityFactor) * 100);

  // â”€â”€ reference â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (!reference || !(reference.price > 0)) {
    flags.add('REFERENCE_UNAVAILABLE');
    reasons.push('Authoritative reference feed is unavailable.');
    return finalize({
      symbol: input.symbol, now, mode: 'UNAVAILABLE', estimate: blendPrice, bandBps: 0, reference: null, blendPrice,
      capBps: 0, capped: false, divergenceBps: 0, dispersionBps, confidence: 0, liquidityScore, totalLiquidityUsd,
      flags, reasons, sources, session, params: p, sustained: false, manipulation: false, evidence: false, referenceFresh: false,
    });
  }

  const ageSec = Math.max(0, now - reference.updatedAt);
  const hours = ageSec / 3600;
  const publishedSinceResume = session.coverageStartedAt === null || reference.updatedAt >= session.coverageStartedAt;
  const resumeAge = session.coverageStartedAt === null ? Infinity : now - session.coverageStartedAt;
  const withinHeartbeat = ageSec <= p.heartbeatSec + p.heartbeatGraceSec;
  const referenceFresh = session.referenceLive && withinHeartbeat && (publishedSinceResume || resumeAge > p.reopeningWindowSec);

  if (session.referenceLive && !withinHeartbeat) {
    flags.add('STALE_REFERENCE');
    reasons.push(`Reference has missed its heartbeat during a live session (${round(hours, 1)}h old).`);
  }
  if (!session.referenceLive) {
    flags.add('MARKET_CLOSED');
    reasons.push(`${session.label}: the reference feed is holding its last value from ${round(hours, 1)}h ago.`);
  }
  if (session.reopening) {
    flags.add('REOPENING_WINDOW');
  }

  const rawDivergence = blendPrice ? blendPrice / reference.price - 1 : 0;
  const divergenceBps = bps(rawDivergence);

  // â”€â”€ live reference path â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (referenceFresh) {
    let confidence = 97;
    if (Math.abs(divergenceBps) > 2 * p.dispersionAlertBps && blendPrice) {
      flags.add('DEX_DISLOCATION');
      reasons.push(`On-chain pools trade ${round(divergenceBps / 100, 1)}% away from the live reference; the reference wins.`);
      confidence -= 4;
    }
    if (flags.has('SPOT_TWAP_DEVIATION')) confidence -= 3;
    if (flags.has('SEQUENCER_GRACE') || flags.has('SEQUENCER_DOWN')) confidence -= 40;
    return finalize({
      symbol: input.symbol, now, mode: 'LIVE_REFERENCE', estimate: reference.price, bandBps: p.liveBandBps, reference,
      blendPrice, capBps: 0, capped: false, divergenceBps, dispersionBps, confidence, liquidityScore, totalLiquidityUsd,
      flags, reasons, sources, session, params: p, sustained: false, manipulation: false, evidence: false, referenceFresh: true,
    });
  }

  // â”€â”€ frozen reference: guarded blend â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (blendPrice && totalLiquidityUsd < p.minLiquidityUsd) {
    flags.add('THIN_LIQUIDITY');
    reasons.push(`Only $${Math.round(totalLiquidityUsd).toLocaleString('en-US')} of depth within Â±2%: too thin to trust.`);
  }

  // Hard evidence of manipulation: fast spot moves, liquidity pulled, or thin
  // venues disagreeing. This is what gets recorded in checkpoint history.
  const evidence =
    flags.has('SPOT_TWAP_DEVIATION') ||
    flags.has('LIQUIDITY_WITHDRAWAL') ||
    (flags.has('CROSS_VENUE_DISPERSION') && flags.has('THIN_LIQUIDITY'));

  // Persistence: a divergence that has held, in one direction, with real depth,
  // and without manipulation evidence is treated as a credible market move,
  // and the cap progressively widens to let the estimate follow it.
  const sustained = !evidence && isSustained(input.history ?? [], divergenceBps, totalLiquidityUsd, now, p);
  if (sustained) {
    flags.add('SUSTAINED_DIVERGENCE');
    reasons.push(`Divergence has persisted ${round(p.sustainedWindowSec / 3600, 0)}h+ with consistent depth: treated as a credible move.`);
  }

  const sigma = sigmaOverHours(p.annualVolBps, hours);
  const capBps = sustained ? Math.min(p.maxCapBps, capFor(p, hours) * p.sustainedCapExpansion) : capFor(p, hours);
  let estimate = reference.price;
  let capped = false;
  let mode: ValuationMode = 'STALE_HOLD';
  if (blendPrice) {
    mode = 'GUARDED_BLEND';
    const capRatio = capBps / 10_000;
    const clamped = clamp(rawDivergence, -capRatio, capRatio);
    capped = Math.abs(rawDivergence) > capRatio;
    estimate = reference.price * (1 + clamped);
    if (capped) {
      flags.add('CAP_BINDING');
      reasons.push(`DEX blend wants ${round(divergenceBps / 100, 1)}%; the cap allows Â±${round(capBps / 100, 1)}% after ${round(hours, 1)}h.`);
    }
  } else {
    reasons.push('No usable DEX venue: holding the last reference with a time-widened band.');
  }

  const manipulation = evidence || (capped && Math.abs(divergenceBps) > 2 * capBps && !sustained);
  if (manipulation) {
    flags.add('MANIPULATION_SUSPECTED');
    if (!evidence) reasons.push('Move is far outside what elapsed time can explain and has not persisted: treated as unreliable.');
  }

  const excess = capped ? (Math.abs(rawDivergence) - capBps / 10_000) / 2 : 0;
  const band = Math.sqrt(sigma ** 2 + (dispersionBps / 10_000) ** 2 + ((1 - liquidityFactor) * 0.05) ** 2 + excess ** 2);
  const bandBps = Math.max(p.liveBandBps, bps(band));

  const freshness = 1 / (1 + hours / 72);
  const agreement = clamp(1 - dispersionBps / (2 * p.dispersionAlertBps), 0, 1);
  let confidence =
    100 *
    (0.35 + 0.65 * freshness) *
    (0.3 + 0.7 * Math.sqrt(liquidityFactor)) *
    (0.4 + 0.6 * agreement) *
    (capped ? (sustained ? 0.85 : 0.6) : 1) *
    (blendPrice ? 1 : 0.75);
  if (manipulation) confidence *= 0.6;
  if (flags.has('SEQUENCER_DOWN')) confidence = Math.min(confidence, 10);

  return finalize({
    symbol: input.symbol, now, mode, estimate, bandBps, reference, blendPrice, capBps, capped, divergenceBps,
    dispersionBps, confidence, liquidityScore, totalLiquidityUsd, flags, reasons, sources, session, params: p,
    sustained, manipulation, evidence, referenceFresh: false,
  });
}

function isSustained(history: DivergencePoint[], currentBps: number, liquidity: number, now: number, p: EngineParams) {
  if (Math.abs(currentBps) < p.sustainedDivergenceBps || liquidity < p.minLiquidityUsd) return false;
  const sign = Math.sign(currentBps);
  const windowStart = now - p.sustainedWindowSec;
  const relevant = history.filter((h) => h.t >= windowStart - 1 && h.t <= now);
  if (!relevant.length || relevant[0].t > windowStart + 0.25 * p.sustainedWindowSec) return false;
  return relevant.every(
    (h) => Math.sign(h.divergenceBps) === sign && Math.abs(h.divergenceBps) >= p.sustainedDivergenceBps * 0.66 && h.liquidityUsd >= p.minLiquidityUsd && !h.manipulation,
  );
}

interface FinalizeArgs {
  symbol: string;
  now: number;
  mode: ValuationMode;
  estimate: number | null;
  bandBps: number;
  reference: ReferenceObservation | null;
  blendPrice: number | null;
  capBps: number;
  capped: boolean;
  divergenceBps: number;
  dispersionBps: number;
  confidence: number;
  liquidityScore: number;
  totalLiquidityUsd: number;
  flags: Set<RiskFlag>;
  reasons: string[];
  sources: SourceBreakdown[];
  session: SessionInfo;
  params: EngineParams;
  sustained: boolean;
  manipulation: boolean;
  evidence: boolean;
  referenceFresh: boolean;
}

function finalize(a: FinalizeArgs): RiskReport {
  const p = a.params;
  const confidence = Math.round(clamp(a.confidence, 0, 100));
  const hard = HARD_FLAGS.some((f) => a.flags.has(f));

  // â”€â”€ state machine â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let state: MarketState;
  if (a.mode === 'UNAVAILABLE' || a.flags.has('SEQUENCER_DOWN')) state = 'PROTECTION';
  else if (a.session.reopening && !a.flags.has('STALE_REFERENCE')) state = 'REOPENING';
  else if (a.referenceFresh) state = hard ? 'PROTECTION' : 'NORMAL';
  else if (hard || a.manipulation || a.flags.has('THIN_LIQUIDITY') || confidence < p.protectionConfidence) {
    state = a.sustained && !a.manipulation && !a.flags.has('THIN_LIQUIDITY') && !hard ? 'CAUTION' : 'PROTECTION';
  } else if (
    confidence < p.cautionConfidence ||
    a.flags.has('CAP_BINDING') ||
    a.flags.has('CROSS_VENUE_DISPERSION') ||
    a.sustained ||
    (a.mode === 'GUARDED_BLEND' && Math.abs(a.divergenceBps) > 0.5 * a.capBps)
  ) {
    state = 'CAUTION';
  } else state = 'NORMAL';

  const est = a.estimate;
  const half = a.bandBps / 10_000;
  const lower = est !== null ? est * (1 - half) : null;
  const upper = est !== null ? est * (1 + half) : null;

  // â”€â”€ policy â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let actions: PolicyActions;
  switch (state) {
    case 'NORMAL':
      actions = {
        allowNewBorrows: true,
        allowWithdrawals: true,
        liquidationMode: a.referenceFresh ? 'STANDARD' : 'BAND_GATED',
        pauseLiquidations: false,
        ltvHaircutBps: 0,
        borrowPrice: a.referenceFresh ? est : lower,
        liquidationPrice: a.referenceFresh ? est : upper,
      };
      break;
    case 'CAUTION':
      actions = {
        allowNewBorrows: true,
        allowWithdrawals: true,
        liquidationMode: 'BAND_GATED',
        pauseLiquidations: false,
        ltvHaircutBps: p.cautionHaircutBps,
        borrowPrice: lower,
        liquidationPrice: upper,
      };
      break;
    case 'PROTECTION': {
      const gated = a.sustained && !a.manipulation && !a.flags.has('SEQUENCER_DOWN') && a.mode !== 'UNAVAILABLE';
      actions = {
        allowNewBorrows: false,
        allowWithdrawals: false,
        liquidationMode: gated ? 'BAND_GATED' : 'PAUSED',
        pauseLiquidations: !gated,
        ltvHaircutBps: p.cautionHaircutBps * 2,
        borrowPrice: lower,
        liquidationPrice: gated ? upper : null,
      };
      break;
    }
    case 'REOPENING':
      actions = {
        allowNewBorrows: false,
        allowWithdrawals: false,
        liquidationMode: a.referenceFresh ? 'BAND_GATED' : 'PAUSED',
        pauseLiquidations: !a.referenceFresh,
        ltvHaircutBps: p.cautionHaircutBps,
        borrowPrice: lower,
        liquidationPrice: a.referenceFresh ? upper : null,
      };
      break;
  }

  const stateFloor: Record<MarketState, number> = { NORMAL: 0, CAUTION: 35, PROTECTION: 65, REOPENING: 50 };
  const riskScore = Math.round(clamp(Math.max(100 - confidence, stateFloor[state]), 0, 100));

  if (state === 'NORMAL' && a.referenceFresh) a.reasons.unshift('Authoritative reference is live: standard operations.');
  if (state === 'REOPENING') a.reasons.unshift('Market is reopening: reconciling off-hours estimates with the fresh reference.');

  return {
    symbol: a.symbol,
    timestamp: a.now,
    mode: a.mode,
    state,
    estimatedPrice: est,
    lowerBound: lower,
    upperBound: upper,
    bandBps: Math.round(a.bandBps),
    referencePrice: a.reference?.price ?? null,
    referenceUpdatedAt: a.reference?.updatedAt ?? null,
    referenceAgeSec: a.reference ? Math.max(0, a.now - a.reference.updatedAt) : null,
    blendPrice: a.blendPrice,
    capBps: Math.round(a.capBps),
    capped: a.capped,
    divergenceBps: Math.round(a.divergenceBps),
    dispersionBps: Math.round(a.dispersionBps),
    confidence,
    liquidityScore: a.liquidityScore,
    riskScore,
    totalLiquidityUsd: a.totalLiquidityUsd,
    flags: [...a.flags],
    manipulationEvidence: a.evidence,
    actions,
    sources: a.sources,
    reasons: a.reasons,
  };
}

// â”€â”€ Monday gap engine â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export function computeReopeningRisk(report: RiskReport, session: SessionInfo, params?: Partial<EngineParams>): ReopeningRisk {
  const p = { ...DEFAULT_PARAMS, ...(params ?? {}) };
  const hoursToReopen = session.referenceLive ? 0 : Math.max(0, (session.nextCoverageStartAt - session.now) / 3600);
  const sinceRef = (report.referenceAgeSec ?? 0) / 3600;
  const horizonHours = sinceRef + hoursToReopen;
  const sigmaBps = bps(sigmaOverHours(p.annualVolBps, horizonHours));
  // Expected gap: the guarded estimate's divergence from the frozen reference.
  const expectedGapBps =
    report.estimatedPrice && report.referencePrice ? bps(report.estimatedPrice / report.referencePrice - 1) : 0;
  return {
    hoursToReopen: round(hoursToReopen, 2),
    horizonHours: round(horizonHours, 2),
    expectedGapBps: Math.round(expectedGapBps),
    sigmaBps: Math.round(sigmaBps),
    downsideP95Bps: Math.round(expectedGapBps - 1.645 * sigmaBps),
    downsideP99Bps: Math.round(expectedGapBps - 2.326 * sigmaBps),
    upsideP95Bps: Math.round(expectedGapBps + 1.645 * sigmaBps),
  };
}

/**
 * Liquidation and bad-debt exposure for a book of positions if the reference
 * reopens at each gap. `lltv` is the liquidation loan-to-value (e.g. 0.8).
 */
export function gapExposure(positions: Position[], referencePrice: number, gapsBps: number[], lltv: number): GapExposureRow[] {
  return gapsBps.map((g) => {
    const price = referencePrice * (1 + g / 10_000);
    let liquidatable = 0;
    let liquidatableDebt = 0;
    let badDebt = 0;
    for (const pos of positions) {
      const value = pos.collateral * price;
      if (value * lltv < pos.debt) {
        liquidatable += 1;
        liquidatableDebt += pos.debt;
        if (value < pos.debt) badDebt += pos.debt - value;
      }
    }
    return { gapBps: g, price, liquidatable, liquidatableDebt, badDebt };
  });
}

/** Health factor of a position at a price. */
export function healthFactor(pos: Position, price: number, lltv: number): number {
  if (pos.debt <= 0) return Infinity;
  return (pos.collateral * price * lltv) / pos.debt;
}

/** Whether a policy permits liquidating a position right now. */
export function canLiquidate(report: RiskReport, pos: Position, lltv: number): boolean {
  const a = report.actions;
  if (a.liquidationMode === 'PAUSED' || a.liquidationPrice === null) return false;
  return healthFactor(pos, a.liquidationPrice, lltv) < 1;
}

/** Maximum additional debt a position may take under the policy. */
export function borrowCapacity(report: RiskReport, pos: Position, maxLtv: number): number {
  const a = report.actions;
  if (!a.allowNewBorrows || a.borrowPrice === null) return 0;
  const ltv = maxLtv * (1 - a.ltvHaircutBps / 10_000);
  return Math.max(0, pos.collateral * a.borrowPrice * ltv - pos.debt);
}
