export type Availability = 'available' | 'stale' | 'unavailable';
export interface SourceObservation<T> {
  status: Availability; source: string; address?: string; chainId: number;
  blockNumber?: string; blockHash?: string; observedAt?: string; retrievedAt: string;
  ageSeconds?: number; maxAgeSeconds: number; data: T | null; error?: string;
}
export interface TokenData { name: string; symbol: string; decimals: number; totalSupplyRaw: string; multiplierWad: string; registryMultiplierWad: string; oraclePaused: boolean; }
export interface FeedData { answerRaw: string; decimals: number; price: string; denomination: 'USD/token' | 'USD/USDC'; roundId: string; updatedAtSeconds: string; description: string; }
export interface PoolData { token0: string; token1: string; tickSpacing: number; feeMillionths: number; liquidityRaw: string; sqrtPriceX96: string; spotUsdcPerToken: string; }
export interface QuoteData { amountInRaw: string; amountIn: string; amountOutRaw: string; amountOutUsdc: string; ticksCrossed: number; gasEstimate: string; sqrtPriceAfterX96: string; execution: 'read-only quotation; no trade executed'; }
export interface MarketSnapshot {
  asset: 'NVDAc'; chainId: 8453; requestedAmount: string; retrievedAt: string;
  network: SourceObservation<{ blockNumber: string; blockHash: string; blockTimestamp: string }>;
  token: SourceObservation<TokenData>; reference: SourceObservation<FeedData>;
  usdc: SourceObservation<FeedData>; pool: SourceObservation<PoolData>;
  quote: SourceObservation<QuoteData>; issuerApi: SourceObservation<Record<string, unknown>>;
  sequencer: SourceObservation<{ up: boolean; recoveryAtSeconds: string; updatedAtSeconds: string; roundId: string }>;
  session: { state: 'UNKNOWN'; reason: string };
  limitations: string[];
}
