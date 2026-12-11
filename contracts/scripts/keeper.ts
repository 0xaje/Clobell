/**
 * Mirror keeper: copies live Base mainnet observations for TSLAc (Coinbase
 * TSLA 24/5 reference + the deepest real pools) into the testnet scenario
 * contracts, then checkpoints the engine. Run on a schedule:
 *
 *   npx hardhat run scripts/keeper.ts --network baseSepolia
 *
 * Every write is a real testnet transaction; every value comes from a
 * mainnet read with a recorded block number.
 */
import { readFileSync } from 'node:fs';
import { network } from 'hardhat';
import { getAsset } from '../../packages/sdk/src/assets.ts';
import { buildLiveSnapshot } from '../../packages/sdk/src/onchain/market.ts';
import { createBaseClient } from '../../packages/sdk/src/onchain/reader.ts';
import { e8, usd } from '../test/helpers.ts';

const { viem } = await network.getOrCreate();
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();
const d = JSON.parse(readFileSync(`deployments/${chainId}.json`, 'utf8'));

const snap = await buildLiveSnapshot(createBaseClient(process.env.BASE_RPC_URL), getAsset('TSLAc')!, { history: false });
if (!snap.reference) throw new Error('Mainnet reference unavailable: refusing to publish a substitute.');
const venues = snap.venues.filter((v) => v.included && v.twap !== null).slice(0, 2);
console.log(`mainnet block ${snap.blockNumber}: ref $${snap.reference.price} @ ${new Date(snap.reference.updatedAt * 1000).toISOString()}, ${venues.length} venues`);

const feed = await viem.getContractAt('ScenarioAggregator', d.contracts.referenceFeed);
const pools = [await viem.getContractAt('ScenarioPriceSource', d.contracts.poolA), await viem.getContractAt('ScenarioPriceSource', d.contracts.poolB)];
const engine = await viem.getContractAt('ClobellRiskEngine', d.contracts.engine);

const latest = await feed.read.latestRoundData();
if (Number(latest[3]) !== snap.reference.updatedAt) {
  // testnet clocks can lag mainnet by a few seconds: never publish a future timestamp
  const now = Number((await publicClient.getBlock()).timestamp);
  await feed.write.setAnswer([e8(snap.reference.price), BigInt(Math.min(snap.reference.updatedAt, now))]);
}
for (let i = 0; i < pools.length; i++) {
  const v = venues[i];
  if (!v) await pools[i].write.set([0n, 0n, 0n, 0n]);
  else await pools[i].write.set([usd(v.twap!), usd(v.spot), usd(v.liquidityUsd), v.baselineLiquidityUsd ? usd(v.baselineLiquidityUsd) : 0n]);
}
try {
  await engine.write.checkpoint([d.contracts.collateral]);
} catch (e) {
  console.log('checkpoint skipped:', (e as Error).message.split('\n')[0]);
}
const r = await engine.read.getRiskReport([d.contracts.collateral]);
console.log(`testnet engine state=${['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'][r.state]} estimate=$${(Number(r.estimatedPrice) / 1e18).toFixed(2)} confidence=${r.confidence}`);
