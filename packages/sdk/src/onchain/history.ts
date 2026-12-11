import type { Address, PublicClient } from 'viem';
import type { AssetConfig } from '../assets';
import { dayStatus, etOffsetSec, etWallToUtc, SESSION_TIMES, weekdayOfDays } from '../calendar';
import { aggregatorAbi } from './abi';
import { blockAtTimestamp } from './blocks';
import { readFeedHistory, readPool, type FeedRound, type PoolRef } from './reader';

/**
 * Weekend Gap Lab: real, reconstructed weekends.
 *
 * For each closure we take, from Base mainnet:
 *  - the reference feed's last print at Friday's regular close and at the
 *    24/5 coverage end (Chainlink rounds, walked back by round id);
 *  - DEX TWAP samples across the closure (archive eth_call at the block
 *    nearest each sample time);
 *  - the reference's first print after coverage resumes, and the first print
 *    after the Monday 09:30 open.
 * Everything carries block numbers / round ids. Samples that the chain cannot
 * serve (pool not deployed yet, RPC failure) are marked unavailable.
 */

export interface GapSample {
  t: number;
  block: string;
  twap: number | null;
  depthUsd: number | null;
}

export interface WeekendGap {
  /** Friday (ET) date of the closure, YYYY-MM-DD. */
  friday: string;
  closedAt: number;
  reopenAt: number;
  regularClose: { price: number; updatedAt: number; roundId: string } | null;
  frozen: { price: number; updatedAt: number; roundId: string } | null;
  reopenPrint: { price: number; updatedAt: number; roundId: string } | null;
  mondayOpen: { price: number; updatedAt: number; roundId: string } | null;
  samples: GapSample[];
  /** Last DEX TWAP before the reference reopened, vs frozen reference. */
  weekendDexBps: number | null;
  /** Largest |DEX − frozen| during the closure. */
  maxDeviationBps: number | null;
  /** Reference reopen vs frozen reference. */
  reopenGapBps: number | null;
  /** Monday open print vs Friday regular close. */
  mondayGapBps: number | null;
  /** How well the weekend DEX anticipated the reopen (reopen gap − DEX drift). */
  dexErrorBps: number | null;
  inProgress: boolean;
}

export interface GapHistory {
  symbol: string;
  pool: { address: string; venue: string } | null;
  feed: string;
  generatedAt: number;
  headBlock: string;
  weekends: WeekendGap[];
  notes: string[];
}

const DAY = 86_400;

/** Fridays (ET day index) of the last `count` closures, most recent first, including an in-progress one. */
export function recentClosures(now: number, count: number): Array<{ lastTradingDay: number; nextTradingDay: number }> {
  const out: Array<{ lastTradingDay: number; nextTradingDay: number }> = [];
  const today = Math.floor((now + etOffsetSec(now)) / DAY);
  let d = today;
  for (let guard = 0; guard < 200 && out.length < count; guard++, d--) {
    const s = dayStatus(d);
    if (!s.trading) continue;
    const next = dayStatus(d + 1);
    // Closures spanning a weekend (or a weekday holiday) that have started.
    if (next.trading && weekdayOfDays(d) !== 5) continue;
    const closedAt = etWallToUtc(d, s.early ? SESSION_TIMES.earlyPostMarketEnd : SESSION_TIMES.postMarketEnd);
    if (closedAt > now) continue;
    let n = d + 1;
    while (!dayStatus(n).trading && n - d < 10) n++;
    out.push({ lastTradingDay: d, nextTradingDay: n });
  }
  return out;
}

function lastAtOrBefore(rounds: FeedRound[], ts: number) {
  let best: FeedRound | null = null;
  for (const r of rounds) if (r.updatedAt <= ts) best = r;
  return best;
}
function firstAtOrAfter(rounds: FeedRound[], ts: number, within = 6 * 3600) {
  for (const r of rounds) if (r.updatedAt >= ts && r.updatedAt <= ts + within) return r;
  return null;
}
const pick = (r: FeedRound | null) => (r ? { price: r.price, updatedAt: r.updatedAt, roundId: r.roundId.toString() } : null);
const bpsOf = (a: number | null | undefined, b: number | null | undefined) => (a && b ? Math.round((a / b - 1) * 10_000) : null);

export async function buildGapHistory(
  client: PublicClient,
  asset: AssetConfig,
  opts: { weekends?: number; sampleEveryHours?: number; pool?: PoolRef | null; stockDecimals?: number } = {},
): Promise<GapHistory> {
  const notes: string[] = [];
  const head = await client.getBlock();
  const now = Number(head.timestamp);
  const feed = asset.referenceFeed!;
  const [decimals, latest] = await Promise.all([
    client.readContract({ address: feed, abi: aggregatorAbi, functionName: 'decimals' }),
    client.readContract({ address: feed, abi: aggregatorAbi, functionName: 'latestRoundData' }),
  ]);
  const closures = recentClosures(now, opts.weekends ?? 8);
  const oldest = closures.length ? etWallToUtc(closures[closures.length - 1].lastTradingDay, 15 * 60) : now - 7 * DAY;
  const rounds = await readFeedHistory(client, feed, { latestRoundId: latest[0], decimals, untilTs: oldest - DAY, maxRounds: 20_000 });
  notes.push(`${rounds.length} reference rounds read from ${feed} (phase ${(latest[0] >> 64n).toString()}).`);

  const every = (opts.sampleEveryHours ?? 4) * 3600;
  const weekends: WeekendGap[] = [];
  for (const c of closures) {
    const s = dayStatus(c.lastTradingDay);
    const regularCloseAt = etWallToUtc(c.lastTradingDay, s.early ? SESSION_TIMES.earlyClose : SESSION_TIMES.regularClose);
    const closedAt = etWallToUtc(c.lastTradingDay, s.early ? SESSION_TIMES.earlyPostMarketEnd : SESSION_TIMES.postMarketEnd);
    const reopenAt = etWallToUtc(c.nextTradingDay - 1, SESSION_TIMES.overnightStart);
    const mondayOpenAt = etWallToUtc(c.nextTradingDay, SESSION_TIMES.regularOpen);
    const inProgress = now < reopenAt;

    const samples: GapSample[] = [];
    if (opts.pool) {
      const end = Math.min(reopenAt, now);
      for (let t = closedAt + every / 2; t < end; t += every) {
        const block = await blockAtTimestamp(client, t, head).catch(() => null);
        if (!block) {
          samples.push({ t, block: '', twap: null, depthUsd: null });
          continue;
        }
        try {
          const p = await readPool(client, opts.pool, asset.token as Address, opts.stockDecimals ?? 8, { blockNumber: block });
          samples.push({ t, block: block.toString(), twap: p.liquidity > 0n ? p.twap : null, depthUsd: p.activeDepthUsd });
        } catch {
          samples.push({ t, block: block.toString(), twap: null, depthUsd: null });
        }
      }
    }

    const regularClose = pick(lastAtOrBefore(rounds, regularCloseAt));
    const frozen = pick(lastAtOrBefore(rounds, closedAt));
    const reopenPrint = inProgress ? null : pick(firstAtOrAfter(rounds, reopenAt));
    const mondayOpen = now < mondayOpenAt ? null : pick(firstAtOrAfter(rounds, mondayOpenAt, 3 * 3600));
    const valid = samples.filter((x) => x.twap !== null);
    const lastDex = valid.length ? valid[valid.length - 1].twap : null;
    const weekendDexBps = bpsOf(lastDex, frozen?.price);
    const maxDeviationBps = valid.length && frozen ? Math.max(...valid.map((x) => Math.abs(bpsOf(x.twap, frozen.price) ?? 0))) : null;
    const reopenGapBps = bpsOf(reopenPrint?.price, frozen?.price);
    weekends.push({
      friday: isoFromDays(c.lastTradingDay),
      closedAt,
      reopenAt,
      regularClose,
      frozen,
      reopenPrint,
      mondayOpen,
      samples,
      weekendDexBps,
      maxDeviationBps,
      reopenGapBps,
      mondayGapBps: bpsOf(mondayOpen?.price, regularClose?.price),
      dexErrorBps: reopenGapBps !== null && weekendDexBps !== null ? reopenGapBps - weekendDexBps : null,
      inProgress,
    });
  }

  return {
    symbol: asset.symbol,
    pool: opts.pool ? { address: opts.pool.address, venue: opts.pool.venue } : null,
    feed,
    generatedAt: now,
    headBlock: head.number.toString(),
    weekends,
    notes,
  };
}

function isoFromDays(days: number) {
  const d = new Date(days * DAY * 1000);
  return d.toISOString().slice(0, 10);
}
