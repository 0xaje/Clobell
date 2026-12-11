/**
 * Core types shared by the Clobell engine, the on-chain contracts' mirror
 * implementation, the web terminal and the scenario lab.
 *
 * Units: prices are USD per token (floating point, already including the
 * issuer's total-return multiplier for Coinbase B20 stocks), times are unix
 * seconds, ratios are basis points (1 bps = 0.01%) unless stated otherwise.
 */

/** The four programmable protection states exposed on-chain. */
export type MarketState = 'NORMAL' | 'CAUTION' | 'PROTECTION' | 'REOPENING';

export const MARKET_STATES: readonly MarketState[] = ['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'] as const;

/** Where we are in the US equity week, as seen by a 24/5 reference feed. */
export type SessionKind =
  | 'REGULAR'
  | 'PRE_MARKET'
  | 'POST_MARKET'
  | 'OVERNIGHT'
  | 'WEEKEND'
  | 'HOLIDAY';

export interface SessionInfo {
  /** Evaluation time (unix seconds). */
  now: number;
  kind: SessionKind;
  /** True when a 24/5 reference feed is expected to publish. */
  referenceLive: boolean;
  /** True during the 09:30–16:00 ET regular session (13:00 on half days). */
  regularOpen: boolean;
  /** Human label such as "Weekend close" or "Regular session". */
  label: string;
  /** Wall-clock in New York, e.g. "Fri 16:04 ET". */
  etLabel: string;
  /** When the current continuous 24/5 coverage block started (null if closed). */
  coverageStartedAt: number | null;
  /** When the most recent coverage block ended (feed froze). */
  lastCoverageEndedAt: number | null;
  /** When coverage resumes next (equal to coverageStartedAt when live). */
  nextCoverageStartAt: number;
  /** Next 09:30 ET regular open (today's if still ahead). */
  nextRegularOpenAt: number;
  /** Close of the current/next regular session. */
  nextRegularCloseAt: number;
  /** True inside the reopening windows after a closure. */
  reopening: boolean;
  /** Set when today is an exchange holiday or half-day. */
  holidayName?: string;
  earlyClose?: boolean;
}

/** Latest round of an authoritative (NAV / reference) price feed. */
export interface ReferenceObservation {
  price: number;
  updatedAt: number;
  roundId?: string;
  source?: string;
  address?: string;
}

/** One DEX venue observation for the asset, quoted in USD per token. */
export interface DexObservation {
  id: string;
  venue: string;
  /** Time-weighted average price over the venue's TWAP window. */
  twap: number;
  /** Instantaneous pool price. */
  spot: number;
  /** Approximate two-sided depth (USD) executable within ±2% of spot. */
  liquidityUsd: number;
  /** Trailing baseline for liquidity, used to detect withdrawals. */
  baselineLiquidityUsd?: number;
  /** Optional executable sell quote for a reference size. */
  executablePrice?: number;
  address?: string;
}

/** A past engine checkpoint, oldest first. Used for persistence checks. */
export interface DivergencePoint {
  t: number;
  divergenceBps: number;
  liquidityUsd: number;
  manipulation: boolean;
}

export interface SequencerStatus {
  up: boolean;
  /** When the current status began (Chainlink `startedAt`). */
  statusSince: number;
}

export interface EngineParams {
  /** Annualized volatility used to size caps and bands, in bps (6000 = 60%). */
  annualVolBps: number;
  /** How many σ of elapsed-time volatility the blend may move from the last reference. */
  capSigmaMultiple: number;
  minCapBps: number;
  maxCapBps: number;
  /** Half-width of the band while the reference is live. */
  liveBandBps: number;
  /** Depth that earns a full liquidity score. */
  targetLiquidityUsd: number;
  /** Below this total depth the market is "thin" (pause signal). */
  minLiquidityUsd: number;
  /** Venues with less depth than this are ignored as dust. */
  minSourceLiquidityUsd: number;
  spotTwapAlertBps: number;
  dispersionAlertBps: number;
  /** Liquidity falling this much below baseline counts as a withdrawal. */
  liquidityDropAlertBps: number;
  /** Divergence that, if it persists, is treated as a credible move. */
  sustainedDivergenceBps: number;
  sustainedWindowSec: number;
  /** Factor by which the cap widens once a divergence is proven sustained. */
  sustainedCapExpansion: number;
  /** REOPENING window after 24/5 coverage resumes. */
  reopeningWindowSec: number;
  /** REOPENING window after the first regular open following a closure. */
  regularOpenWindowSec: number;
  heartbeatSec: number;
  heartbeatGraceSec: number;
  cautionConfidence: number;
  protectionConfidence: number;
  cautionHaircutBps: number;
  /** Grace period after the L2 sequencer comes back up. */
  sequencerGraceSec: number;
}

export type RiskFlag =
  | 'MARKET_CLOSED'
  | 'REFERENCE_UNAVAILABLE'
  | 'STALE_REFERENCE'
  | 'NO_DEX_DATA'
  | 'SINGLE_VENUE'
  | 'THIN_LIQUIDITY'
  | 'LIQUIDITY_WITHDRAWAL'
  | 'SPOT_TWAP_DEVIATION'
  | 'CROSS_VENUE_DISPERSION'
  | 'CAP_BINDING'
  | 'SUSTAINED_DIVERGENCE'
  | 'DEX_DISLOCATION'
  | 'SEQUENCER_DOWN'
  | 'SEQUENCER_GRACE'
  | 'REOPENING_WINDOW'
  | 'MANIPULATION_SUSPECTED';

export type ValuationMode = 'LIVE_REFERENCE' | 'GUARDED_BLEND' | 'STALE_HOLD' | 'UNAVAILABLE';

export type LiquidationMode = 'STANDARD' | 'BAND_GATED' | 'PAUSED';

export interface PolicyActions {
  allowNewBorrows: boolean;
  /** Collateral withdrawals that reduce health. */
  allowWithdrawals: boolean;
  liquidationMode: LiquidationMode;
  /** The headline "pause liquidations" signal. */
  pauseLiquidations: boolean;
  /** Extra LTV haircut applied to new borrows. */
  ltvHaircutBps: number;
  /** Price at which collateral is valued for borrows/withdrawals (conservative). */
  borrowPrice: number | null;
  /** Price a position must be underwater at before it may be liquidated. */
  liquidationPrice: number | null;
}

export interface SourceBreakdown {
  id: string;
  venue: string;
  twap: number;
  spot: number;
  liquidityUsd: number;
  weight: number;
  included: boolean;
  spotTwapBps: number;
  note?: string;
}

export interface RiskReport {
  symbol: string;
  timestamp: number;
  mode: ValuationMode;
  state: MarketState;
  estimatedPrice: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  /** Half-width of the confidence band, bps of the estimate. */
  bandBps: number;
  referencePrice: number | null;
  referenceUpdatedAt: number | null;
  referenceAgeSec: number | null;
  /** Liquidity-weighted DEX TWAP before guarding. */
  blendPrice: number | null;
  /** Maximum move allowed away from the last reference. */
  capBps: number;
  capped: boolean;
  /** (blend − reference) / reference. */
  divergenceBps: number;
  /** Max venue disagreement around the blend. */
  dispersionBps: number;
  confidence: number;
  liquidityScore: number;
  riskScore: number;
  totalLiquidityUsd: number;
  flags: RiskFlag[];
  /** Hard manipulation evidence (spot/TWAP gap, liquidity pulled, thin disagreement). */
  manipulationEvidence: boolean;
  actions: PolicyActions;
  sources: SourceBreakdown[];
  reasons: string[];
}

export interface ReopeningRisk {
  hoursToReopen: number;
  horizonHours: number;
  expectedGapBps: number;
  sigmaBps: number;
  downsideP95Bps: number;
  downsideP99Bps: number;
  upsideP95Bps: number;
}

export interface Position {
  id: string;
  collateral: number;
  debt: number;
}

export interface GapExposureRow {
  gapBps: number;
  price: number;
  liquidatable: number;
  liquidatableDebt: number;
  badDebt: number;
}
