import type { EngineParams } from './types';

/**
 * Verified asset registry for Coinbase tokenized stocks (B20) on Base mainnet.
 *
 * Provenance:
 *  - Token addresses: https://www.base.org/assets (Base verified asset list).
 *  - Reference feeds: Chainlink reference data directory for Base
 *    (https://reference-data-directory.vercel.app/feeds-ethereum-mainnet-base-1.json),
 *    "Coinbase <TICKER>" feeds, market hours us_equities_24/5, 8 decimals,
 *    86400 s heartbeat, 0.5% deviation threshold. The feeds report total-return
 *    value per token (issuer multiplier already applied: never apply it twice).
 *  - The 24/7 smoothed feeds are listed for comparison only. Chainlink asks
 *    integrators to contact them before consuming those feeds.
 *  - Pools are discovered on-chain from the factories below and validated
 *    (token ordering, factory, tick spacing) before use; the NVDAc/USDC
 *    Slipstream pool was independently verified on 2026-12-10.
 *
 * Volatility parameters are model inputs (annualized, configurable), not
 * market data.
 */

export const BASE_MAINNET = 8453;
export const BASE_SEPOLIA = 84532;

export const BASE_CONTRACTS = {
  usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  usdcUsdFeed: '0x7e860098F58bBFC8648a4311b374B1D669a2bc6B',
  sequencerUptimeFeed: '0xBCF85224fc0756B9Fa45aA7892530B47e10b6433',
  coinbaseOracleRegistry: '0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD',
  /** Aerodrome Slipstream (Gauges V3) factory + quoter. */
  slipstreamFactory: '0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef',
  slipstreamQuoter: '0x514c8B5f54112481E28028F1166Bd78501089259',
  /** Original Aerodrome Slipstream factory. */
  slipstreamFactoryV1: '0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A',
  /** Uniswap v3 factory on Base. */
  uniswapV3Factory: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
} as const;

export interface AssetConfig {
  symbol: string;
  ticker: string;
  name: string;
  token: `0x${string}`;
  /** Chainlink "Coinbase <TICKER>" 24/5 reference feed proxy. */
  referenceFeed: `0x${string}` | null;
  /** Chainlink 24/7 smoothed feed proxy, for comparison only. */
  smoothedFeed?: `0x${string}`;
  /** Pools verified ahead of time (others are discovered at runtime). */
  knownPools?: Array<{ address: `0x${string}`; venue: string; kind: 'slipstream' | 'uniswap-v3' }>;
  /** Brand color used for charts. */
  color: string;
  /** Whether Clobell's MVP risk engine covers this asset. */
  core: boolean;
  params: Partial<EngineParams>;
}

export const ASSETS: AssetConfig[] = [
  {
    symbol: 'TSLAc',
    ticker: 'TSLA',
    name: 'Tesla',
    token: '0xb2000000000000000000001e800a7f5189430cD0',
    referenceFeed: '0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4',
    smoothedFeed: '0xa5Ccd0315346b9A8A1D0AFEcD7Cc4e820e405e96',
    color: '#E82127',
    core: true,
    params: { annualVolBps: 6000 },
  },
  {
    symbol: 'NVDAc',
    ticker: 'NVDA',
    name: 'NVIDIA',
    token: '0xb20000000000000000000078ee7ce2fE4908108C',
    referenceFeed: '0x04689a41629776563E6822F76f2e57D148d28513',
    smoothedFeed: '0x48D9731AF6cc55b879FE76a4Bd1A6c2C0bDaf944',
    knownPools: [{ address: '0x853F5f1B92b16714Fe6CDA67CAad0856B83C7ab9', venue: 'Aerodrome Slipstream', kind: 'slipstream' }],
    color: '#76B900',
    core: true,
    params: { annualVolBps: 5000 },
  },
  {
    symbol: 'AAPLc',
    ticker: 'AAPL',
    name: 'Apple',
    token: '0xb200000000000000000000C2e324d24d7eEcd1fb',
    referenceFeed: '0x787f13dEa48Db0897CbCDD985de77809D837F988',
    color: '#A2AAAD',
    core: true,
    params: { annualVolBps: 2800 },
  },
  {
    symbol: 'MSFTc',
    ticker: 'MSFT',
    name: 'Microsoft',
    token: '0xB200000000000000000000Ab99cFa739E253872B',
    referenceFeed: '0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c',
    color: '#00A4EF',
    core: false,
    params: { annualVolBps: 2500 },
  },
  {
    symbol: 'GOOGLc',
    ticker: 'GOOGL',
    name: 'Alphabet',
    token: '0xb2000000000000000000002D0BA3164cc74f58B7',
    referenceFeed: '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2',
    smoothedFeed: '0xdD9b9EC942477AA672a15adF91AC5089BD86cD85',
    color: '#4285F4',
    core: false,
    params: { annualVolBps: 3000 },
  },
  {
    symbol: 'AMZNc',
    ticker: 'AMZN',
    name: 'Amazon',
    token: '0xb200000000000000000000d9192b6B456483C2E8',
    referenceFeed: '0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295',
    color: '#FF9900',
    core: false,
    params: { annualVolBps: 3200 },
  },
  {
    symbol: 'METAc',
    ticker: 'META',
    name: 'Meta',
    token: '0xb2000000000000000000008bC8786B856E61707C',
    referenceFeed: '0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D',
    color: '#0866FF',
    core: false,
    params: { annualVolBps: 3800 },
  },
  {
    symbol: 'MSTRc',
    ticker: 'MSTR',
    name: 'Strategy',
    token: '0xb2000000000000000000004884b426556b92883d',
    referenceFeed: '0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a',
    color: '#D9232E',
    core: false,
    params: { annualVolBps: 8500 },
  },
  {
    symbol: 'SNDKc',
    ticker: 'SNDK',
    name: 'SanDisk',
    token: '0xb200000000000000000000397293Cb8cda9a10c5',
    referenceFeed: '0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA',
    color: '#E4002B',
    core: false,
    params: { annualVolBps: 6000 },
  },
  {
    symbol: 'SPCXc',
    ticker: 'SPCX',
    name: 'SpaceX',
    token: '0xb2000000000000000000007b9fcbd005511aCBd5',
    referenceFeed: '0x6A634B235903C4ad6376892180d6fF8612e3Fa68',
    color: '#A7A9AC',
    core: false,
    params: { annualVolBps: 5000 },
  },
];

export const CORE_ASSETS = ASSETS.filter((a) => a.core);

export function getAsset(symbol: string): AssetConfig | undefined {
  const s = symbol.toLowerCase();
  return ASSETS.find((a) => a.symbol.toLowerCase() === s || a.ticker.toLowerCase() === s);
}

export const EXPLORERS = {
  [BASE_MAINNET]: 'https://basescan.org',
  [BASE_SEPOLIA]: 'https://sepolia.basescan.org',
} as const;

export function explorerAddress(address: string, chainId: number = BASE_MAINNET) {
  return `${EXPLORERS[chainId as keyof typeof EXPLORERS] ?? EXPLORERS[BASE_MAINNET]}/address/${address}`;
}
