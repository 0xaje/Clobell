import type { Address, PublicClient } from 'viem';
import { BASE_CONTRACTS, BASE_MAINNET, type AssetConfig } from '../assets';
import { getSession } from '../calendar';
import { computeReopeningRisk, computeRiskReport, DEFAULT_PARAMS } from '../engine';
import type { DexObservation, DivergencePoint, ReopeningRisk, RiskReport, SessionInfo } from '../types';
import { clPoolAbi } from './abi';
import { blockAtTimestamp } from './blocks';
import {
  discoverPools,
  quoteSlipstreamSell,
  readFeed,
  readPool,
  readSequencer,
  readToken,
  type ExecutableQuote,
  type PoolRef,
  type SequencerSnapshot,
} from './reader';

/** JSON-safe live snapshot of one asset, with provenance for every input. */
export interface LiveVenue {
  address: string;
  venue: string;
  kind: string;
  param: number;
  spot: number;
  twap: number | null;
  twapWindowSec: number;
  liquidityUsd: number;
  baselineLiquidityUsd: number | null;
  observationCardinality: number;
  included: boolean;
  excludedReason?: string;
  quote?: ExecutableQuote;
}

export interface LiveFeed {
  address: string;
  description: string;
  price: number;
  updatedAt: number;
  roundId: string;
  decimals: number;
}

export interface LiveAssetSnapshot {
  symbol: string;
  name: string;
  ticker: string;
  chainId: number;
  blockNumber: string;
  blockTimestamp: number;
  retrievedAt: number;
  token: {
    address: string;
    name: string;
    symbol: string;
    decimals: number;
    totalSupply: string;
    uiMultiplier: string | null;
    oraclePaused: boolean | null;
  } | null;
  reference: LiveFeed | null;
  smoothed: LiveFeed | null;
  venues: LiveVenue[];
  sequencer: SequencerSnapshot | null;
  usdcUsd: number | null;
  session: SessionInfo;
  report: RiskReport;
  reopening: ReopeningRisk;
  history: DivergencePoint[];
  errors: string[];
}

const poolCache = new Map<string, { at: number; pools: PoolRef[] }>();

async function cachedPools(client: PublicClient, token: Address): Promise<PoolRef[]> {
  const hit = poolCache.get(token);
  if (hit && Date.now() - hit.at < 3_600_000) return hit.pools;
  const pools = await discoverPools(client, token);
  poolCache.set(token, { at: Date.now(), pools });
  return pools;
}

const toFeed = (f: Awaited<ReturnType<typeof readFeed>>): LiveFeed => ({
  address: f.address,
  description: f.description,
  price: f.price,
  updatedAt: f.updatedAt,
  roundId: f.roundId.toString(),
  decimals: f.decimals,
});

async function settle<T>(p: Promise<T>, errors: string[], label: string): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    errors.push(`${label}: ${(e as Error).message.split('\n')[0].slice(0, 160)}`);
    return null;
  }
}

export interface SnapshotOptions {
  /** Sample past checkpoints for persistence analysis (extra RPC calls). */
  history?: boolean;
  quoteNotionalUsd?: number;
  now?: number;
  /** Blocks behind the tip to read at (default 10, about 2 seconds on Base). */
  lagBlocks?: number;
}

export async function buildLiveSnapshot(client: PublicClient, asset: AssetConfig, opts: SnapshotOptions = {}): Promise<LiveAssetSnapshot> {
  const errors: string[] = [];
  const retrievedAt = Math.floor(Date.now() / 1000);
  const tip = await client.getBlock();
  // Read a few blocks behind the tip: public RPCs are load-balanced and a
  // lagging node answers "resource not found" for a block it hasn't seen yet.
  const lag = BigInt(opts.lagBlocks ?? 10);
  const head = tip.number > lag ? await client.getBlock({ blockNumber: tip.number - lag }) : tip;
  const blockNumber = head.number;
  const now = opts.now ?? Number(head.timestamp);
  const params = { ...DEFAULT_PARAMS, ...asset.params };
  const session = getSession(now, { reopeningWindowSec: params.reopeningWindowSec, regularOpenWindowSec: params.regularOpenWindowSec });

  const [token, reference, smoothed, sequencer, usdc, pools] = await Promise.all([
    settle(readToken(client, asset.token), errors, 'token'),
    asset.referenceFeed ? settle(readFeed(client, asset.referenceFeed, blockNumber), errors, 'reference feed') : Promise.resolve(null),
    asset.smoothedFeed ? settle(readFeed(client, asset.smoothedFeed, blockNumber), errors, '24/7 feed') : Promise.resolve(null),
    settle(readSequencer(client), errors, 'sequencer'),
    settle(readFeed(client, BASE_CONTRACTS.usdcUsdFeed, blockNumber), errors, 'USDC/USD'),
    settle(cachedPools(client, asset.token), errors, 'pool discovery'),
  ]);

  if (token?.oraclePaused) errors.push('Issuer oracle registry reports the token oracle paused.');
  const usdcUsd = usdc?.price ?? null;
  const decimals = token?.decimals ?? 8;
  const baselineBlock = await settle(blockAtTimestamp(client, now - 6 * 3600, head), errors, 'baseline block');

  const venues: LiveVenue[] = [];
  await Promise.all(
    (pools ?? []).map(async (ref) => {
      const snap = await settle(readPool(client, ref, asset.token, decimals, { blockNumber }), errors, `pool ${ref.address.slice(0, 8)}`);
      if (!snap) return;
      const v: LiveVenue = {
        address: ref.address,
        venue: ref.venue,
        kind: ref.kind,
        param: ref.param,
        spot: snap.spot * (usdcUsd ?? 1),
        twap: snap.twap === null ? null : snap.twap * (usdcUsd ?? 1),
        twapWindowSec: snap.twapWindowSec,
        liquidityUsd: snap.activeDepthUsd,
        baselineLiquidityUsd: null,
        observationCardinality: snap.observationCardinality,
        included: true,
      };
      if (snap.liquidity === 0n) {
        v.included = false;
        v.excludedReason = 'No active liquidity in range';
      } else if (reference && Math.abs(v.spot / reference.price - 1) > 0.5) {
        v.included = false;
        v.excludedReason = 'Price >50% from reference: stale or mispriced pool';
      } else if (v.twap === null) {
        v.included = false;
        v.excludedReason = 'Pool cannot serve a TWAP (observation history too short)';
      }
      if (v.included && baselineBlock) {
        const baseL = await settle(
          client.readContract({ address: ref.address, abi: clPoolAbi, functionName: 'liquidity', blockNumber: baselineBlock }),
          errors,
          'baseline liquidity',
        );
        if (baseL !== null && snap.liquidity > 0n) v.baselineLiquidityUsd = snap.activeDepthUsd * (Number(baseL) / Number(snap.liquidity));
      }
      if (v.included && ref.kind === 'slipstream' && ref.venue === 'Aerodrome Slipstream' && snap.spot > 0) {
        const notional = opts.quoteNotionalUsd ?? 1000;
        const q = await settle(quoteSlipstreamSell(client, snap, asset.token, decimals, notional / snap.spot), errors, 'quote');
        if (q) v.quote = q;
      }
      venues.push(v);
    }),
  );
  venues.sort((a, b) => b.liquidityUsd - a.liquidityUsd);

  const dex: DexObservation[] = venues
    .filter((v) => v.included && v.twap !== null)
    .map((v) => ({
      id: v.address,
      venue: `${v.venue} ${v.kind === 'uniswap-v3' ? `${v.param / 10_000}%` : `ts${v.param}`}`,
      twap: v.twap!,
      spot: v.spot,
      liquidityUsd: v.liquidityUsd,
      baselineLiquidityUsd: v.baselineLiquidityUsd ?? undefined,
      executablePrice: v.quote?.executionPrice,
      address: v.address,
    }));

  // Persistence history: the same blend computed at 1–4 hours ago.
  const history: DivergencePoint[] = [];
  if (opts.history !== false && reference && dex.length) {
    for (const hoursAgo of [4, 3, 2, 1]) {
      const t = now - hoursAgo * 3600;
      const b = await settle(blockAtTimestamp(client, t, head), errors, 'history block');
      if (!b) continue;
      const ref = await settle(readFeed(client, asset.referenceFeed!, b), errors, 'history reference');
      if (!ref) continue;
      let num = 0;
      let den = 0;
      for (const v of venues.filter((x) => x.included)) {
        const ps = await settle(readPool(client, { address: v.address as Address, kind: v.kind as PoolRef['kind'], venue: v.venue, param: v.param }, asset.token, decimals, { blockNumber: b }), [], 'history pool');
        if (ps?.twap && ps.liquidity > 0n) {
          num += ps.twap * ps.activeDepthUsd;
          den += ps.activeDepthUsd;
        }
      }
      if (den > 0) history.push({ t, divergenceBps: Math.round((num / den / ref.price - 1) * 10_000), liquidityUsd: den, manipulation: false });
    }
  }

  const sequencerStatus = sequencer ? { up: sequencer.up, statusSince: sequencer.statusSince } : null;
  const report = computeRiskReport({
    symbol: asset.symbol,
    now,
    session,
    reference: reference ? { price: reference.price, updatedAt: reference.updatedAt, roundId: reference.roundId.toString(), source: reference.description, address: reference.address } : null,
    dex,
    sequencer: sequencerStatus,
    history,
    params,
  });
  const reopening = computeReopeningRisk(report, session, params);

  return {
    symbol: asset.symbol,
    name: asset.name,
    ticker: asset.ticker,
    chainId: BASE_MAINNET,
    blockNumber: blockNumber.toString(),
    blockTimestamp: Number(head.timestamp),
    retrievedAt,
    token: token
      ? {
          address: token.address,
          name: token.name,
          symbol: token.symbol,
          decimals: token.decimals,
          totalSupply: token.totalSupply.toString(),
          uiMultiplier: token.uiMultiplier?.toString() ?? null,
          oraclePaused: token.oraclePaused,
        }
      : null,
    reference: reference ? toFeed(reference) : null,
    smoothed: smoothed ? toFeed(smoothed) : null,
    venues,
    sequencer,
    usdcUsd,
    session,
    report,
    reopening,
    history,
    errors,
  };
}
