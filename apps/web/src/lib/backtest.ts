import { capFor, computeRiskReport, DEFAULT_PARAMS, getAsset, getSession, type DivergencePoint, type MarketState } from '@clobell/sdk';
import type { GapHistory, WeekendGap } from '@clobell/sdk/onchain';
import raw from '@/data/gaps.json';

/**
 * Historical replay: the Clobell engine run over real, archived weekends.
 *
 * Inputs per sample are what Base mainnet returned at that block: the frozen
 * Chainlink reference and the pool's TWAP and ±2% depth. Spot was not
 * sampled, so spot/TWAP manipulation checks cannot fire in a replay; liquidity
 * withdrawal uses the sample from ~6h earlier as its baseline.
 */

export interface GapDataset {
  generatedAt: number;
  sampleEveryHours: number;
  histories: GapHistory[];
  failures: Array<{ symbol: string; error: string }>;
}

export const GAPS = raw as unknown as GapDataset;

export interface ReplayPoint {
  t: number;
  block: string;
  dex: number | null;
  depth: number | null;
  estimate: number | null;
  lower: number | null;
  upper: number | null;
  capLo: number;
  capHi: number;
  state: MarketState | null;
  confidence: number | null;
  flags: string[];
}

export interface WeekendReplay {
  key: string;
  symbol: string;
  ticker: string;
  friday: string;
  closedAt: number;
  reopenAt: number;
  regularClose: WeekendGap['regularClose'];
  frozen: WeekendGap['frozen'];
  reopenPrint: WeekendGap['reopenPrint'];
  mondayOpen: WeekendGap['mondayOpen'];
  points: ReplayPoint[];
  inProgress: boolean;
  complete: boolean;
  holiday: boolean;
  /** Signed errors vs the reopen print, bps. */
  dexErrBps: number | null;
  clobellErrBps: number | null;
  frozenErrBps: number | null;
  reopenGapBps: number | null;
  mondayGapBps: number | null;
  maxDexDevBps: number | null;
  maxClobellDevBps: number | null;
  avgDepthUsd: number | null;
  stateCounts: Record<MarketState, number>;
}

export interface AssetReplay {
  symbol: string;
  ticker: string;
  pool: GapHistory['pool'];
  feed: string;
  headBlock: string;
  generatedAt: number;
  notes: string[];
  weekends: WeekendReplay[];
  summary: {
    complete: number;
    meanAbsDexErrBps: number | null;
    meanAbsClobellErrBps: number | null;
    meanAbsFrozenErrBps: number | null;
    worstDexDev: { bps: number; friday: string } | null;
    clobellBetterCount: number;
  };
}

const bps = (a: number | null | undefined, b: number | null | undefined) => (a && b ? Math.round((a / b - 1) * 10_000) : null);
const mean = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);

function replayWeekend(h: GapHistory, w: WeekendGap): WeekendReplay {
  const asset = getAsset(h.symbol)!;
  const params = { ...DEFAULT_PARAMS, ...asset.params };
  const history: DivergencePoint[] = [];
  const points: ReplayPoint[] = [];
  const stateCounts: Record<MarketState, number> = { NORMAL: 0, CAUTION: 0, PROTECTION: 0, REOPENING: 0 };

  w.samples.forEach((s, i) => {
    const hours = w.frozen ? Math.max(0, (s.t - w.frozen.updatedAt) / 3600) : 0;
    const cap = capFor(params, hours) / 10_000;
    const ref = w.frozen?.price ?? 0;
    const base: ReplayPoint = {
      t: s.t,
      block: s.block,
      dex: s.twap,
      depth: s.depthUsd,
      estimate: null,
      lower: null,
      upper: null,
      capLo: ref * (1 - cap),
      capHi: ref * (1 + cap),
      state: null,
      confidence: null,
      flags: [],
    };
    if (!w.frozen || s.twap === null || s.depthUsd === null) {
      points.push(base);
      return;
    }
    const prior = w.samples[i - 2];
    const report = computeRiskReport({
      symbol: h.symbol,
      now: s.t,
      session: getSession(s.t, { reopeningWindowSec: params.reopeningWindowSec, regularOpenWindowSec: params.regularOpenWindowSec }),
      reference: { price: w.frozen.price, updatedAt: w.frozen.updatedAt, roundId: w.frozen.roundId },
      dex: [
        {
          id: h.pool?.address ?? 'pool',
          venue: h.pool?.venue ?? 'pool',
          twap: s.twap,
          spot: s.twap,
          liquidityUsd: s.depthUsd,
          baselineLiquidityUsd: prior?.depthUsd ?? undefined,
        },
      ],
      history: [...history],
      params,
    });
    history.push({ t: s.t, divergenceBps: report.divergenceBps, liquidityUsd: s.depthUsd, manipulation: report.manipulationEvidence });
    stateCounts[report.state]++;
    points.push({
      ...base,
      estimate: report.estimatedPrice,
      lower: report.lowerBound,
      upper: report.upperBound,
      capLo: ref * (1 - report.capBps / 10_000),
      capHi: ref * (1 + report.capBps / 10_000),
      state: report.state,
      confidence: report.confidence,
      flags: report.flags,
    });
  });

  const valid = points.filter((p) => p.dex !== null);
  const last = valid[valid.length - 1];
  const reopen = w.reopenPrint?.price;
  const depths = valid.map((p) => p.depth!).filter((d) => d > 0);
  const weekdayFri = new Date(`${w.friday}T12:00:00Z`).getUTCDay() === 5;
  return {
    key: `${h.symbol}-${w.friday}`,
    symbol: h.symbol,
    ticker: asset.ticker,
    friday: w.friday,
    closedAt: w.closedAt,
    reopenAt: w.reopenAt,
    regularClose: w.regularClose,
    frozen: w.frozen,
    reopenPrint: w.reopenPrint,
    mondayOpen: w.mondayOpen,
    points,
    inProgress: w.inProgress,
    complete: !w.inProgress && valid.length > 0 && !!reopen,
    holiday: !weekdayFri,
    dexErrBps: last && reopen ? bps(last.dex, reopen) : null,
    clobellErrBps: last && reopen ? bps(last.estimate, reopen) : null,
    frozenErrBps: reopen ? bps(w.frozen?.price, reopen) : null,
    reopenGapBps: w.reopenGapBps,
    mondayGapBps: w.mondayGapBps,
    maxDexDevBps: valid.length && w.frozen ? Math.max(...valid.map((p) => Math.abs(bps(p.dex, w.frozen!.price) ?? 0))) : null,
    maxClobellDevBps: valid.length && w.frozen ? Math.max(...valid.map((p) => Math.abs(bps(p.estimate, w.frozen!.price) ?? 0))) : null,
    avgDepthUsd: depths.length ? depths.reduce((a, b) => a + b, 0) / depths.length : null,
    stateCounts,
  };
}

export function replayAll(): AssetReplay[] {
  return GAPS.histories.map((h) => {
    const weekends = h.weekends.map((w) => replayWeekend(h, w));
    const done = weekends.filter((w) => w.complete && w.dexErrBps !== null && w.clobellErrBps !== null);
    let worst: { bps: number; friday: string } | null = null;
    for (const w of weekends) if (w.maxDexDevBps !== null && (!worst || w.maxDexDevBps > worst.bps)) worst = { bps: w.maxDexDevBps, friday: w.friday };
    return {
      symbol: h.symbol,
      ticker: getAsset(h.symbol)?.ticker ?? h.symbol,
      pool: h.pool,
      feed: h.feed,
      headBlock: h.headBlock,
      generatedAt: h.generatedAt,
      notes: h.notes,
      weekends,
      summary: {
        complete: done.length,
        meanAbsDexErrBps: mean(done.map((w) => Math.abs(w.dexErrBps!))),
        meanAbsClobellErrBps: mean(done.map((w) => Math.abs(w.clobellErrBps!))),
        meanAbsFrozenErrBps: mean(done.map((w) => Math.abs(w.frozenErrBps ?? 0))),
        worstDexDev: worst,
        clobellBetterCount: done.filter((w) => Math.abs(w.clobellErrBps!) <= Math.abs(w.dexErrBps!)).length,
      },
    };
  });
}
