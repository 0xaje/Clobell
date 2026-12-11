/**
 * Builds src/data/gaps.json: real weekend gap histories for the core assets,
 * reconstructed from Base mainnet (Chainlink rounds + archive pool reads).
 *
 *   npm run gaps -w @clobell/web            # uses BASE_RPC_URL or mainnet.base.org
 *
 * The output records the head block and every sample's block number so each
 * figure on /gaps can be re-checked against the chain.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CORE_ASSETS } from '@clobell/sdk';
import { buildGapHistory, createBaseClient, discoverPools, readPool, type GapHistory, type PoolRef } from '@clobell/sdk/onchain';

const client = createBaseClient(process.env.BASE_RPC_URL);
const WEEKENDS = Number(process.env.GAP_WEEKENDS ?? 8);
const EVERY_H = Number(process.env.GAP_SAMPLE_HOURS ?? 3);

async function deepestPool(token: `0x${string}`): Promise<PoolRef | null> {
  const pools = await discoverPools(client, token);
  let best: { ref: PoolRef; depth: number } | null = null;
  for (const ref of pools) {
    try {
      const s = await readPool(client, ref, token, 8);
      if (s.liquidity === 0n || s.twap === null) continue;
      if (!best || s.activeDepthUsd > best.depth) best = { ref, depth: s.activeDepthUsd };
    } catch {
      /* unreadable pool: skip */
    }
  }
  return best?.ref ?? null;
}

async function main() {
  const out: { generatedAt: number; sampleEveryHours: number; histories: GapHistory[]; failures: Array<{ symbol: string; error: string }> } = {
    generatedAt: Math.floor(Date.now() / 1000),
    sampleEveryHours: EVERY_H,
    histories: [],
    failures: [],
  };
  for (const asset of CORE_ASSETS) {
    const t0 = Date.now();
    try {
      const pool = await deepestPool(asset.token);
      console.log(`${asset.symbol}: pool ${pool?.address ?? 'none'} (${pool?.venue ?? '-'})`);
      const h = await buildGapHistory(client, asset, { weekends: WEEKENDS, sampleEveryHours: EVERY_H, pool });
      out.histories.push(h);
      const ok = h.weekends.reduce((n, w) => n + w.samples.filter((s) => s.twap !== null).length, 0);
      console.log(`  ${h.weekends.length} closures, ${ok} DEX samples, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    } catch (e) {
      const error = (e as Error).message.split('\n')[0];
      out.failures.push({ symbol: asset.symbol, error });
      console.error(`  ${asset.symbol} failed: ${error}`);
    }
  }
  const dir = path.join(import.meta.dirname, '../src/data');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'gaps.json'), JSON.stringify(out, null, 1));
  console.log(`wrote ${path.join(dir, 'gaps.json')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
