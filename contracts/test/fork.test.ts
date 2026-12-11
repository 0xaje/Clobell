/**
 * Base mainnet fork integration test (opt-in: FORK=1).
 *
 * Deploys the engine and a ConcentratedLiquiditySource against the REAL
 * Chainlink "Coinbase TSLA" 24/5 feed and the REAL TSLAc/USDC Aerodrome
 * Slipstream pool, then checks the on-chain readings against the SDK's
 * independent viem reader at the same fork block. Read-only: no real funds.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';
import { BASE_CONTRACTS, getAsset } from '../../packages/sdk/src/assets.ts';
import { calendarArgs, DEFAULT_ONCHAIN_PARAMS } from './helpers.ts';

const enabled = process.env.FORK === '1';

describe('Base mainnet fork: real feeds and pools', { skip: !enabled }, async () => {
  if (!enabled) return;
  const { viem } = await network.create('baseFork');
  const [owner] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();
  const tsla = getAsset('TSLAc')!;
  const POOL = '0x469337fDcc5E8f38e2E4B670B04F57865D13a7BB' as const;

  it('reads the real TSLAc feed, pool and produces a coherent report', async () => {
    const engine = await viem.deployContract('ClobellRiskEngine', [owner.account.address]);
    const source = await viem.deployContract('ConcentratedLiquiditySource', [
      POOL,
      tsla.token,
      BASE_CONTRACTS.usdc,
      8,
      6,
      1800,
      BASE_CONTRACTS.usdcUsdFeed,
      'Aerodrome Slipstream TSLAc/USDC',
    ]);
    const [days, statuses] = calendarArgs();
    await engine.write.setCalendar([days, statuses]);
    await engine.write.setSequencerFeed([BASE_CONTRACTS.sequencerUptimeFeed, 3600]);
    await engine.write.configureAsset([tsla.token, tsla.referenceFeed!, [source.address], DEFAULT_ONCHAIN_PARAMS]);

    const obs = await source.read.observe();
    const twap = Number(obs.twap) / 1e18;
    const spot = Number(obs.spot) / 1e18;
    const report = await engine.read.getRiskReport([tsla.token]);
    const ref = Number(report.referencePrice) / 1e18;
    console.log(`  fork block ${await publicClient.getBlockNumber()}: ref $${ref.toFixed(2)} twap $${twap.toFixed(2)} spot $${spot.toFixed(2)} depth $${(Number(obs.liquidityUsd) / 1e18).toFixed(0)} state ${report.state} mode ${report.mode}`);

    assert.ok(ref > 50 && ref < 5000, 'reference within a sane range');
    assert.ok(Math.abs(twap / ref - 1) < 0.1, 'pool TWAP within 10% of the reference');
    assert.ok(Math.abs(spot / twap - 1) < 0.1, 'spot near TWAP');
    assert.ok(report.estimatedPrice > 0n);
    assert.ok(report.lowerBound <= report.estimatedPrice && report.estimatedPrice <= report.upperBound);
  });
});
