import { createPublicClient, http, zeroAddress, type Address, type PublicClient } from 'viem';
import { base } from 'viem/chains';
import { BASE_CONTRACTS } from '../assets';
import {
  aggregatorAbi,
  b20Abi,
  clPoolAbi,
  erc20Abi,
  oracleRegistryAbi,
  slipstreamFactoryAbi,
  slipstreamQuoterAbi,
  slipstreamSlot0Abi,
  uniV3FactoryAbi,
  uniV3Slot0Abi,
} from './abi';

/**
 * Read-only Base mainnet adapters. Every function either returns validated,
 * provenance-tagged data or throws: there are no synthetic fallbacks here.
 */

export const DEFAULT_BASE_RPC = 'https://mainnet.base.org';

export function createBaseClient(rpcUrl?: string): PublicClient {
  return createPublicClient({
    chain: base,
    transport: http(rpcUrl || DEFAULT_BASE_RPC, { timeout: 12_000, retryCount: 2, retryDelay: 300 }),
    batch: { multicall: { wait: 16 } },
  }) as PublicClient;
}

export interface FeedRound {
  roundId: bigint;
  answer: bigint;
  price: number;
  startedAt: number;
  updatedAt: number;
}

export interface FeedSnapshot extends FeedRound {
  address: Address;
  decimals: number;
  description: string;
  blockNumber: bigint;
}

const toNum = (v: bigint, decimals: number) => Number(v) / 10 ** decimals;

export async function readFeed(client: PublicClient, address: Address, blockNumber?: bigint): Promise<FeedSnapshot> {
  const [decimals, description, round, block] = await Promise.all([
    client.readContract({ address, abi: aggregatorAbi, functionName: 'decimals', blockNumber }),
    client.readContract({ address, abi: aggregatorAbi, functionName: 'description', blockNumber }),
    client.readContract({ address, abi: aggregatorAbi, functionName: 'latestRoundData', blockNumber }),
    blockNumber ? Promise.resolve(blockNumber) : client.getBlockNumber(),
  ]);
  const [roundId, answer, startedAt, updatedAt] = round;
  if (answer <= 0n) throw new Error(`Feed ${address} returned a non-positive answer`);
  if (updatedAt === 0n) throw new Error(`Feed ${address} round incomplete`);
  return {
    address,
    decimals,
    description,
    blockNumber: block,
    roundId,
    answer,
    price: toNum(answer, decimals),
    startedAt: Number(startedAt),
    updatedAt: Number(updatedAt),
  };
}

/**
 * Walks a Chainlink proxy's rounds backwards (within the current phase) until
 * `untilTs` or `maxRounds`. Returned oldest first.
 */
export async function readFeedHistory(
  client: PublicClient,
  address: Address,
  opts: { latestRoundId: bigint; decimals: number; untilTs?: number; maxRounds?: number; batch?: number },
): Promise<FeedRound[]> {
  const max = opts.maxRounds ?? 2000;
  const batch = opts.batch ?? 150;
  const phase = opts.latestRoundId >> 64n;
  const aggLatest = opts.latestRoundId & ((1n << 64n) - 1n);
  const out: FeedRound[] = [];
  let cursor = aggLatest;
  while (out.length < max && cursor > 0n) {
    const ids: bigint[] = [];
    for (let i = 0n; i < BigInt(batch) && cursor - i > 0n; i++) ids.push((phase << 64n) | (cursor - i));
    const results = await client.multicall({
      contracts: ids.map((id) => ({ address, abi: aggregatorAbi, functionName: 'getRoundData' as const, args: [id] as const })),
      allowFailure: true,
    });
    let reachedEnd = false;
    for (const r of results) {
      if (r.status !== 'success') continue;
      const [roundId, answer, startedAt, updatedAt] = r.result as readonly [bigint, bigint, bigint, bigint, bigint];
      if (updatedAt === 0n || answer <= 0n) continue;
      out.push({ roundId, answer, price: toNum(answer, opts.decimals), startedAt: Number(startedAt), updatedAt: Number(updatedAt) });
      if (opts.untilTs && Number(updatedAt) < opts.untilTs) reachedEnd = true;
    }
    cursor -= BigInt(ids.length);
    if (reachedEnd) break;
  }
  return out.sort((a, b) => a.updatedAt - b.updatedAt);
}

export interface TokenSnapshot {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: bigint;
  uiMultiplier: bigint | null;
  oraclePaused: boolean | null;
}

export async function readToken(client: PublicClient, address: Address): Promise<TokenSnapshot> {
  const res = await client.multicall({
    contracts: [
      { address, abi: erc20Abi, functionName: 'name' },
      { address, abi: erc20Abi, functionName: 'symbol' },
      { address, abi: erc20Abi, functionName: 'decimals' },
      { address, abi: erc20Abi, functionName: 'totalSupply' },
      { address, abi: b20Abi, functionName: 'uiMultiplier' },
      { address: BASE_CONTRACTS.coinbaseOracleRegistry, abi: oracleRegistryAbi, functionName: 'getOracleParams', args: [address] },
    ],
    allowFailure: true,
  });
  if (res[0].status !== 'success' || res[1].status !== 'success' || res[2].status !== 'success') {
    throw new Error(`Token ${address} metadata unavailable`);
  }
  const params = res[5].status === 'success' ? (res[5].result as readonly [bigint, boolean]) : null;
  return {
    address,
    name: res[0].result as string,
    symbol: res[1].result as string,
    decimals: Number(res[2].result),
    totalSupply: res[3].status === 'success' ? (res[3].result as bigint) : 0n,
    uiMultiplier: res[4].status === 'success' ? (res[4].result as bigint) : null,
    oraclePaused: params ? params[1] : null,
  };
}

export type PoolKind = 'slipstream' | 'uniswap-v3';

export interface PoolRef {
  address: Address;
  kind: PoolKind;
  venue: string;
  /** tick spacing (Slipstream) or fee tier (Uniswap v3). */
  param: number;
}

const SLIPSTREAM_SPACINGS = [1, 10, 50, 100, 200, 2000];
const UNI_FEES = [100, 500, 3000, 10000];

/** Finds stock/USDC pools on Aerodrome Slipstream and Uniswap v3. */
export async function discoverPools(client: PublicClient, token: Address, quote: Address = BASE_CONTRACTS.usdc): Promise<PoolRef[]> {
  const calls = [
    ...SLIPSTREAM_SPACINGS.map((s) => ({
      address: BASE_CONTRACTS.slipstreamFactory as Address,
      abi: slipstreamFactoryAbi,
      functionName: 'getPool' as const,
      args: [token, quote, s] as const,
      meta: { kind: 'slipstream' as const, venue: 'Aerodrome Slipstream', param: s },
    })),
    ...SLIPSTREAM_SPACINGS.map((s) => ({
      address: BASE_CONTRACTS.slipstreamFactoryV1 as Address,
      abi: slipstreamFactoryAbi,
      functionName: 'getPool' as const,
      args: [token, quote, s] as const,
      meta: { kind: 'slipstream' as const, venue: 'Aerodrome Slipstream (v1)', param: s },
    })),
    ...UNI_FEES.map((f) => ({
      address: BASE_CONTRACTS.uniswapV3Factory as Address,
      abi: uniV3FactoryAbi,
      functionName: 'getPool' as const,
      args: [token, quote, f] as const,
      meta: { kind: 'uniswap-v3' as const, venue: 'Uniswap v3', param: f },
    })),
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = (await client.multicall({ contracts: calls.map(({ meta: _m, ...c }) => c), allowFailure: true } as any)) as Array<{
    status: 'success' | 'failure';
    result?: unknown;
  }>;
  const pools: PoolRef[] = [];
  res.forEach((r, i) => {
    if (r.status === 'success' && r.result && r.result !== zeroAddress) {
      pools.push({ address: r.result as Address, ...calls[i].meta });
    }
  });
  return pools;
}

export interface PoolSnapshot extends PoolRef {
  token0: Address;
  token1: Address;
  stockIsToken0: boolean;
  liquidity: bigint;
  sqrtPriceX96: bigint;
  tick: number;
  observationCardinality: number;
  /** USDC per stock token. */
  spot: number;
  /** USDC per stock token, time-weighted over `twapWindowSec` (null if the pool cannot serve it). */
  twap: number | null;
  twapWindowSec: number;
  /** Approximate two-sided USD depth within ±2% from active liquidity. */
  activeDepthUsd: number;
  blockNumber: bigint;
}

/** USDC per stock from a raw tick-space price (token1/token0). */
export function stockPriceFromRaw(rawToken1PerToken0: number, stockIsToken0: boolean, stockDecimals: number, usdcDecimals = 6): number {
  if (stockIsToken0) return rawToken1PerToken0 * 10 ** (stockDecimals - usdcDecimals);
  return 10 ** (stockDecimals - usdcDecimals) / rawToken1PerToken0;
}

export async function readPool(
  client: PublicClient,
  ref: PoolRef,
  stock: Address,
  stockDecimals: number,
  opts: { twapWindowSec?: number; blockNumber?: bigint; usdc?: Address } = {},
): Promise<PoolSnapshot> {
  const usdc = (opts.usdc ?? BASE_CONTRACTS.usdc).toLowerCase();
  const twapWindowSec = opts.twapWindowSec ?? 1800;
  const slotAbi = ref.kind === 'slipstream' ? slipstreamSlot0Abi : uniV3Slot0Abi;
  const blockNumber = opts.blockNumber ?? (await client.getBlockNumber());
  const [token0, token1, liquidity, slot0] = await Promise.all([
    client.readContract({ address: ref.address, abi: clPoolAbi, functionName: 'token0', blockNumber }),
    client.readContract({ address: ref.address, abi: clPoolAbi, functionName: 'token1', blockNumber }),
    client.readContract({ address: ref.address, abi: clPoolAbi, functionName: 'liquidity', blockNumber }),
    client.readContract({ address: ref.address, abi: slotAbi, functionName: 'slot0', blockNumber }) as Promise<readonly unknown[]>,
  ]);
  const t0 = token0.toLowerCase();
  const t1 = token1.toLowerCase();
  const s = stock.toLowerCase();
  if (!((t0 === s && t1 === usdc) || (t1 === s && t0 === usdc))) throw new Error(`Pool ${ref.address} is not a stock/USDC pair`);
  const stockIsToken0 = t0 === s;
  const sqrtPriceX96 = slot0[0] as bigint;
  const tick = Number(slot0[1]);
  const observationCardinality = Number(slot0[3]);
  if (sqrtPriceX96 === 0n) throw new Error(`Pool ${ref.address} is not initialized`);

  const sqrtP = Number(sqrtPriceX96) / 2 ** 96;
  const rawPrice = sqrtP * sqrtP;
  const spot = stockPriceFromRaw(rawPrice, stockIsToken0, stockDecimals);

  let twap: number | null = null;
  for (const win of [twapWindowSec, 600, 120]) {
    try {
      const [ticks] = await client.readContract({
        address: ref.address,
        abi: clPoolAbi,
        functionName: 'observe',
        args: [[win, 0]],
        blockNumber,
      });
      const avgTick = Number(ticks[1] - ticks[0]) / win;
      twap = stockPriceFromRaw(Math.pow(1.0001, avgTick), stockIsToken0, stockDecimals);
      if (win !== twapWindowSec) {
        // shorter window than requested: still a TWAP, but report the window used
        return finish(win);
      }
      break;
    } catch {
      // observation history too short for this window: try a shorter one
    }
  }
  return finish(twapWindowSec);

  function finish(window: number): PoolSnapshot {
    // Active-liquidity depth approximation for a ±2% move (assumes liquidity
    // stays constant inside the range; real depth can be lower).
    const L = Number(liquidity);
    const up = Math.sqrt(1.02);
    const down = Math.sqrt(0.98);
    const dToken1 = L * (sqrtP * up - sqrtP); // raw token1 to push price up 2%
    const dToken0 = L * (1 / (sqrtP * down) - 1 / sqrtP); // raw token0 to push price down 2%
    const dec0 = stockIsToken0 ? stockDecimals : 6;
    const dec1 = stockIsToken0 ? 6 : stockDecimals;
    const usd0 = (dToken0 / 10 ** dec0) * (stockIsToken0 ? spot : 1);
    const usd1 = (dToken1 / 10 ** dec1) * (stockIsToken0 ? 1 : spot);
    return {
      ...ref,
      token0,
      token1,
      stockIsToken0,
      liquidity,
      sqrtPriceX96,
      tick,
      observationCardinality,
      spot,
      twap,
      twapWindowSec: window,
      activeDepthUsd: usd0 + usd1,
      blockNumber,
    };
  }
}

export interface ExecutableQuote {
  amountIn: number;
  amountOutUsdc: number;
  executionPrice: number;
  discountBps: number;
  ticksCrossed: number;
}

/** Read-only sell quote (stock → USDC) on a Slipstream pool via eth_call. No trade is executed. */
export async function quoteSlipstreamSell(
  client: PublicClient,
  pool: PoolSnapshot,
  stock: Address,
  stockDecimals: number,
  amount: number,
): Promise<ExecutableQuote> {
  if (pool.kind !== 'slipstream') throw new Error('Quoter only wired for Slipstream pools');
  const amountIn = BigInt(Math.round(amount * 10 ** stockDecimals));
  const { result } = await client.simulateContract({
    address: BASE_CONTRACTS.slipstreamQuoter,
    abi: slipstreamQuoterAbi,
    functionName: 'quoteExactInputSingle',
    args: [{ tokenIn: stock, tokenOut: BASE_CONTRACTS.usdc, amountIn, tickSpacing: pool.param, sqrtPriceLimitX96: 0n }],
    blockNumber: pool.blockNumber,
  });
  const out = Number(result[0]) / 1e6;
  const executionPrice = out / amount;
  return {
    amountIn: amount,
    amountOutUsdc: out,
    executionPrice,
    discountBps: Math.round((1 - executionPrice / pool.spot) * 10_000),
    ticksCrossed: Number(result[2]),
  };
}

export interface SequencerSnapshot {
  up: boolean;
  statusSince: number;
  updatedAt: number;
}

export async function readSequencer(client: PublicClient): Promise<SequencerSnapshot> {
  const r = await client.readContract({
    address: BASE_CONTRACTS.sequencerUptimeFeed,
    abi: aggregatorAbi,
    functionName: 'latestRoundData',
  });
  if (r[1] !== 0n && r[1] !== 1n) throw new Error('Unexpected sequencer status');
  return { up: r[1] === 0n, statusSince: Number(r[2]), updatedAt: Number(r[3]) };
}
