import type { Address, PublicClient } from 'viem';
import { ACTION_BITS, decodeFlags, STATE_BY_CODE } from '../format';
import type { MarketState, RiskFlag } from '../types';
import { clobellEngineAbi } from './abi';

const WAD = 1e18;

export interface OnchainRiskReport {
  estimatedPrice: number;
  lowerBound: number;
  upperBound: number;
  referencePrice: number;
  blendPrice: number;
  referenceUpdatedAt: number;
  timestamp: number;
  bandBps: number;
  capBps: number;
  divergenceBps: number;
  dispersionBps: number;
  confidence: number;
  liquidityScore: number;
  riskScore: number;
  state: MarketState;
  mode: number;
  flags: RiskFlag[];
  actions: {
    allowBorrow: boolean;
    allowWithdraw: boolean;
    liquidateStandard: boolean;
    liquidateBandGated: boolean;
    pauseLiquidations: boolean;
  };
  ltvHaircutBps: number;
  totalLiquidityUsd: number;
}

/**
 * Typed client for a deployed ClobellRiskEngine.
 *
 *   const clobell = new ClobellClient(publicClient, ENGINE);
 *   const { state, actions } = await clobell.getRiskReport(TSLAc);
 */
export class ClobellClient {
  constructor(
    readonly client: PublicClient,
    readonly engine: Address,
  ) {}

  private read<T>(functionName: string, args: readonly unknown[] = []): Promise<T> {
    return this.client.readContract({ address: this.engine, abi: clobellEngineAbi, functionName: functionName as never, args: args as never }) as Promise<T>;
  }

  async getRiskReport(asset: Address): Promise<OnchainRiskReport> {
    const r = await this.read<Record<string, bigint | number>>('getRiskReport', [asset]);
    const actions = Number(r.actions);
    return {
      estimatedPrice: Number(r.estimatedPrice) / WAD,
      lowerBound: Number(r.lowerBound) / WAD,
      upperBound: Number(r.upperBound) / WAD,
      referencePrice: Number(r.referencePrice) / WAD,
      blendPrice: Number(r.blendPrice) / WAD,
      referenceUpdatedAt: Number(r.referenceUpdatedAt),
      timestamp: Number(r.timestamp),
      bandBps: Number(r.bandBps),
      capBps: Number(r.capBps),
      divergenceBps: Number(r.divergenceBps),
      dispersionBps: Number(r.dispersionBps),
      confidence: Number(r.confidence),
      liquidityScore: Number(r.liquidityScore),
      riskScore: Number(r.riskScore),
      state: STATE_BY_CODE[Number(r.state)] ?? 'PROTECTION',
      mode: Number(r.mode),
      flags: decodeFlags(Number(r.flags)),
      actions: {
        allowBorrow: (actions & ACTION_BITS.ALLOW_BORROW) !== 0,
        allowWithdraw: (actions & ACTION_BITS.ALLOW_WITHDRAW) !== 0,
        liquidateStandard: (actions & ACTION_BITS.LIQUIDATE_STANDARD) !== 0,
        liquidateBandGated: (actions & ACTION_BITS.LIQUIDATE_BAND_GATED) !== 0,
        pauseLiquidations: (actions & ACTION_BITS.PAUSE_LIQUIDATIONS) !== 0,
      },
      ltvHaircutBps: Number(r.ltvHaircutBps),
      totalLiquidityUsd: Number(r.totalLiquidityUsd) / WAD,
    };
  }

  async getEstimatedPrice(asset: Address) {
    const [price, updatedAt] = await this.read<readonly [bigint, bigint]>('getEstimatedPrice', [asset]);
    return { price: Number(price) / WAD, updatedAt: Number(updatedAt) };
  }

  async getConfidenceBand(asset: Address) {
    const [lower, estimate, upper, confidence] = await this.read<readonly [bigint, bigint, bigint, number]>('getConfidenceBand', [asset]);
    return { lower: Number(lower) / WAD, estimate: Number(estimate) / WAD, upper: Number(upper) / WAD, confidence: Number(confidence) };
  }

  async getRiskScore(asset: Address) {
    return Number(await this.read<number>('getRiskScore', [asset]));
  }

  async getMarketState(asset: Address): Promise<MarketState> {
    return STATE_BY_CODE[Number(await this.read<number>('getMarketState', [asset]))];
  }

  async getLiquidityScore(asset: Address) {
    return Number(await this.read<number>('getLiquidityScore', [asset]));
  }

  async getRecommendedActions(asset: Address) {
    const [actions, haircut] = await this.read<readonly [number, number]>('getRecommendedActions', [asset]);
    const a = Number(actions);
    return {
      allowBorrow: (a & ACTION_BITS.ALLOW_BORROW) !== 0,
      allowWithdraw: (a & ACTION_BITS.ALLOW_WITHDRAW) !== 0,
      liquidateStandard: (a & ACTION_BITS.LIQUIDATE_STANDARD) !== 0,
      liquidateBandGated: (a & ACTION_BITS.LIQUIDATE_BAND_GATED) !== 0,
      pauseLiquidations: (a & ACTION_BITS.PAUSE_LIQUIDATIONS) !== 0,
      ltvHaircutBps: Number(haircut),
    };
  }

  async getReopeningRisk(asset: Address) {
    const [expectedGapBps, sigmaBps, downsideP99Bps, secondsToReopen] = await this.read<readonly [number, number, number, bigint]>('getReopeningRisk', [asset]);
    return { expectedGapBps: Number(expectedGapBps), sigmaBps: Number(sigmaBps), downsideP99Bps: Number(downsideP99Bps), secondsToReopen: Number(secondsToReopen) };
  }
}
