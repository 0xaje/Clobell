import { parseAbi } from 'viem';

export const aggregatorAbi = parseAbi([
  'function decimals() view returns (uint8)',
  'function description() view returns (string)',
  'function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
  'function getRoundData(uint80 roundId) view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)',
]);

export const erc20Abi = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
]);

export const b20Abi = parseAbi(['function uiMultiplier() view returns (uint256)']);

export const oracleRegistryAbi = parseAbi(['function getOracleParams(address token) view returns (uint256 multiplier, bool paused)']);

export const slipstreamFactoryAbi = parseAbi(['function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)']);

export const uniV3FactoryAbi = parseAbi(['function getPool(address tokenA, address tokenB, uint24 fee) view returns (address)']);

/** Shared by Slipstream and Uniswap v3 pools (slot0 differs in field count). */
export const clPoolAbi = parseAbi([
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function liquidity() view returns (uint128)',
  'function observe(uint32[] secondsAgos) view returns (int56[] tickCumulatives, uint160[] secondsPerLiquidityCumulativeX128s)',
]);

export const slipstreamSlot0Abi = parseAbi([
  'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, bool unlocked)',
  'function tickSpacing() view returns (int24)',
  'function fee() view returns (uint24)',
]);

export const uniV3Slot0Abi = parseAbi([
  'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
  'function fee() view returns (uint24)',
]);

export const slipstreamQuoterAbi = parseAbi([
  'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, int24 tickSpacing, uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)',
]);

export const swapEventAbi = parseAbi([
  'event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)',
]);

/** ABI of the deployed ClobellRiskEngine (subset used by the SDK client). */
export const clobellEngineAbi = [
  {
    type: 'function',
    name: 'getRiskReport',
    stateMutability: 'view',
    inputs: [{ name: 'asset', type: 'address' }],
    outputs: [
      {
        name: 'report',
        type: 'tuple',
        components: [
          { name: 'estimatedPrice', type: 'uint256' },
          { name: 'lowerBound', type: 'uint256' },
          { name: 'upperBound', type: 'uint256' },
          { name: 'referencePrice', type: 'uint256' },
          { name: 'blendPrice', type: 'uint256' },
          { name: 'referenceUpdatedAt', type: 'uint64' },
          { name: 'timestamp', type: 'uint64' },
          { name: 'bandBps', type: 'uint32' },
          { name: 'capBps', type: 'uint32' },
          { name: 'divergenceBps', type: 'int32' },
          { name: 'dispersionBps', type: 'uint32' },
          { name: 'confidence', type: 'uint8' },
          { name: 'liquidityScore', type: 'uint8' },
          { name: 'riskScore', type: 'uint8' },
          { name: 'state', type: 'uint8' },
          { name: 'mode', type: 'uint8' },
          { name: 'flags', type: 'uint32' },
          { name: 'actions', type: 'uint8' },
          { name: 'ltvHaircutBps', type: 'uint16' },
          { name: 'totalLiquidityUsd', type: 'uint256' },
        ],
      },
    ],
  },
  { type: 'function', name: 'getEstimatedPrice', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'price', type: 'uint256' }, { name: 'updatedAt', type: 'uint256' }] },
  { type: 'function', name: 'getConfidenceBand', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'lower', type: 'uint256' }, { name: 'estimate', type: 'uint256' }, { name: 'upper', type: 'uint256' }, { name: 'confidence', type: 'uint8' }] },
  { type: 'function', name: 'getRiskScore', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'score', type: 'uint8' }] },
  { type: 'function', name: 'getMarketState', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'state', type: 'uint8' }] },
  { type: 'function', name: 'getLiquidityScore', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'score', type: 'uint8' }] },
  { type: 'function', name: 'getRecommendedActions', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'actions', type: 'uint8' }, { name: 'ltvHaircutBps', type: 'uint16' }] },
  { type: 'function', name: 'getReopeningRisk', stateMutability: 'view', inputs: [{ name: 'asset', type: 'address' }], outputs: [{ name: 'expectedGapBps', type: 'int32' }, { name: 'sigmaBps', type: 'uint32' }, { name: 'downsideP99Bps', type: 'int32' }, { name: 'secondsToReopen', type: 'uint64' }] },
  { type: 'function', name: 'getSession', stateMutability: 'view', inputs: [], outputs: [{ name: 'kind', type: 'uint8' }, { name: 'referenceLive', type: 'bool' }, { name: 'reopening', type: 'bool' }, { name: 'coverageStartedAt', type: 'uint64' }, { name: 'nextCoverageStartAt', type: 'uint64' }] },
  { type: 'function', name: 'listAssets', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address[]' }] },
  { type: 'function', name: 'checkpoint', stateMutability: 'nonpayable', inputs: [{ name: 'asset', type: 'address' }], outputs: [] },
  {
    type: 'event',
    name: 'StateChanged',
    inputs: [
      { name: 'asset', type: 'address', indexed: true },
      { name: 'from', type: 'uint8', indexed: false },
      { name: 'to', type: 'uint8', indexed: false },
      { name: 'flags', type: 'uint32', indexed: false },
      { name: 'estimatedPrice', type: 'uint256', indexed: false },
    ],
  },
] as const;
