import { CORE_ASSETS } from '@clobell/sdk';
import { buildLiveSnapshot, createBaseClient, DEFAULT_BASE_RPC, type LiveAssetSnapshot } from '@clobell/sdk/onchain';

/**
 * Server-side live snapshot cache. Every number in a snapshot is read from
 * Base mainnet at a specific block; nothing here is invented. The cache keeps
 * public RPC load sane and de-duplicates concurrent requests.
 */

export interface SnapshotBundle {
  generatedAt: number;
  cachedForSec: number;
  rpcHost: string;
  assets: LiveAssetSnapshot[];
  failures: Array<{ symbol: string; error: string }>;
}

const TTL_MS = 45_000;
const rpcUrl = process.env.BASE_RPC_URL || DEFAULT_BASE_RPC;

let cache: { at: number; data: SnapshotBundle } | null = null;
let inflight: Promise<SnapshotBundle> | null = null;

async function build(): Promise<SnapshotBundle> {
  const client = createBaseClient(rpcUrl);
  const failures: SnapshotBundle['failures'] = [];
  const results = await Promise.all(
    CORE_ASSETS.map(async (asset) => {
      try {
        let snap = await buildLiveSnapshot(client, asset, { history: true });
        // One retry if a transient RPC error cost us the reference read.
        if (!snap.reference && asset.referenceFeed) snap = await buildLiveSnapshot(client, asset, { history: true, lagBlocks: 30 });
        return snap;
      } catch (e) {
        failures.push({ symbol: asset.symbol, error: (e as Error).message.split('\n')[0].slice(0, 200) });
        return null;
      }
    }),
  );
  return {
    generatedAt: Math.floor(Date.now() / 1000),
    cachedForSec: TTL_MS / 1000,
    rpcHost: new URL(rpcUrl).host,
    assets: results.filter((x): x is LiveAssetSnapshot => x !== null),
    failures,
  };
}

export async function getSnapshots(): Promise<SnapshotBundle> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.data;
  if (!inflight) {
    inflight = build()
      .then((data) => {
        if (data.assets.length) cache = { at: Date.now(), data };
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  }
  // Serve stale data while a refresh is in flight rather than blocking.
  if (cache) return cache.data;
  return inflight;
}
