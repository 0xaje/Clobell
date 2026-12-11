/**
 * Deploys the Clobell demo stack.
 *
 *   npx hardhat run scripts/deploy.ts                       # local simulated chain
 *   npx hardhat run scripts/deploy.ts --network baseSepolia # Base Sepolia (needs keystore key + gas)
 *
 * On testnet the reference feed and DEX venues are operator-driven scenario
 * contracts (Base Sepolia has no Coinbase stock feeds). They are seeded from
 * the live Base mainnet values at deploy time and can be kept in sync with
 * scripts/keeper.ts (mirror mode) or driven through Scenario Lab paths with
 * scripts/replay.ts. Addresses are written to deployments/<chainId>.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { network } from 'hardhat';
import { getAsset } from '../../packages/sdk/src/assets.ts';
import { createBaseClient, readFeed } from '../../packages/sdk/src/onchain/reader.ts';
import { calendarArgs, DEFAULT_ONCHAIN_PARAMS, e8, usd, WAD } from '../test/helpers.ts';

const { viem } = await network.getOrCreate();
const publicClient = await viem.getPublicClient();
const [deployer] = await viem.getWalletClients();
const me = deployer.account.address;
const chainId = await publicClient.getChainId();
console.log(`Deploying Clobell demo stack to chain ${chainId} from ${me}`);

// Seed with the real Coinbase TSLA reference (read-only mainnet call), falling back to a round number.
let seedPrice = 350;
let seedNote = 'default seed';
try {
  const tsla = getAsset('TSLAc')!;
  const f = await readFeed(createBaseClient(process.env.BASE_RPC_URL), tsla.referenceFeed!);
  seedPrice = f.price;
  seedNote = `Base mainnet ${f.description} round ${f.roundId} @ block ${f.blockNumber}`;
} catch (e) {
  console.warn('Could not read mainnet seed price:', (e as Error).message);
}
console.log(`Seed price $${seedPrice.toFixed(2)} (${seedNote})`);

const stock = await viem.deployContract('DemoToken', ['Clobell Demo Tesla (testnet)', 'demoTSLA', 8, 10n * 10n ** 8n, me]);
const usdc = await viem.deployContract('DemoToken', ['Clobell Demo Dollar (testnet)', 'demoUSD', 6, 5_000n * 10n ** 6n, me]);
const feed = await viem.deployContract('ScenarioAggregator', [8, 'Scenario TSLA / USD (testnet)', me]);
const poolA = await viem.deployContract('ScenarioPriceSource', ['Scenario Pool A', me]);
const poolB = await viem.deployContract('ScenarioPriceSource', ['Scenario Pool B', me]);
const engine = await viem.deployContract('ClobellRiskEngine', [me]);

const block = await publicClient.getBlock();
await feed.write.setAnswer([e8(seedPrice), block.timestamp]);
await poolA.write.set([usd(seedPrice), usd(seedPrice), usd(300_000), 0n]);
await poolB.write.set([usd(seedPrice * 1.0005), usd(seedPrice * 1.0005), usd(150_000), 0n]);

const [days, statuses] = calendarArgs();
await engine.write.setCalendar([days, statuses]);
await engine.write.configureAsset([stock.address, feed.address, [poolA.address, poolB.address], DEFAULT_ONCHAIN_PARAMS]);

const lltv = (80n * WAD) / 100n;
const maxLtv = (70n * WAD) / 100n;
const bonus = (5n * WAD) / 100n;
const mk = (mode: number) =>
  viem.deployContract('ClobellLendingVault', [stock.address, usdc.address, mode, engine.address, poolA.address, feed.address, lltv, maxLtv, bonus]);
const naive = await mk(0);
const frozen = await mk(1);
const protectedVault = await mk(2);
for (const v of [naive, frozen, protectedVault]) await usdc.write.mint([v.address, 2_000_000n * 10n ** 6n]);

const adapter = await viem.deployContract('ClobellAggregatorAdapter', [engine.address, stock.address, 1, 'Clobell demoTSLA / USD (lower bound)']);
const morpho = await viem.deployContract('ClobellMorphoOracle', [engine.address, stock.address, 8, 6]);

await engine.write.checkpoint([stock.address]);

const out = {
  chainId,
  deployedAt: new Date().toISOString(),
  deployer: me,
  seed: { price: seedPrice, source: seedNote },
  contracts: {
    engine: engine.address,
    collateral: stock.address,
    debtToken: usdc.address,
    referenceFeed: feed.address,
    poolA: poolA.address,
    poolB: poolB.address,
    vaultNaive: naive.address,
    vaultFrozen: frozen.address,
    vaultProtected: protectedVault.address,
    aggregatorAdapter: adapter.address,
    morphoOracle: morpho.address,
  },
};
mkdirSync('deployments', { recursive: true });
writeFileSync(`deployments/${chainId}.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log('\nWeb env (apps/web/.env.local):');
console.log(`NEXT_PUBLIC_CLOBELL_CHAIN_ID=${chainId}`);
console.log(`NEXT_PUBLIC_CLOBELL_ENGINE=${engine.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_COLLATERAL=${stock.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_DEBT_TOKEN=${usdc.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_VAULT_PROTECTED=${protectedVault.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_VAULT_NAIVE=${naive.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_VAULT_FROZEN=${frozen.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_SCENARIO_FEED=${feed.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_POOL_A=${poolA.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_POOL_B=${poolB.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_AGGREGATOR_ADAPTER=${adapter.address}`);
console.log(`NEXT_PUBLIC_CLOBELL_MORPHO_ORACLE=${morpho.address}`);
