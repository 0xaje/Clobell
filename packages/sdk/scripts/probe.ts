/**
 * Live, read-only probe of Base mainnet for the Clobell core assets.
 * Usage: npm run probe -w @clobell/sdk  (optionally BASE_RPC_URL=...)
 */
import { ASSETS } from '../src/assets';
import { createBaseClient, discoverPools, readFeed, readPool, readSequencer, readToken, quoteSlipstreamSell } from '../src/onchain/reader';

const client = createBaseClient(process.env.BASE_RPC_URL);
const only = process.argv[2];

async function main() {
  const chainId = await client.getChainId();
  const block = await client.getBlock();
  console.log(`chain ${chainId} block ${block.number} at ${new Date(Number(block.timestamp) * 1000).toISOString()}`);
  try {
    const seq = await readSequencer(client);
    console.log('sequencer', seq);
  } catch (e) {
    console.log('sequencer unavailable', (e as Error).message);
  }
  for (const a of ASSETS.filter((x) => (only ? x.symbol === only : x.core))) {
    console.log(`\n── ${a.symbol}`);
    try {
      const t = await readToken(client, a.token);
      console.log('token', t.name, t.symbol, t.decimals, 'supply', t.totalSupply.toString(), 'mult', t.uiMultiplier?.toString(), 'paused', t.oraclePaused);
      if (a.referenceFeed) {
        const f = await readFeed(client, a.referenceFeed);
        console.log('feed', f.description, f.price, 'updated', new Date(f.updatedAt * 1000).toISOString(), 'round', f.roundId.toString());
      }
      if (a.smoothedFeed) {
        const f = await readFeed(client, a.smoothedFeed);
        console.log('24/7', f.description, f.price, 'updated', new Date(f.updatedAt * 1000).toISOString());
      }
      const pools = await discoverPools(client, a.token);
      console.log('pools', pools.map((p) => `${p.venue}:${p.param}:${p.address}`));
      for (const p of pools) {
        try {
          const snap = await readPool(client, p, a.token, t.decimals);
          console.log('  pool', p.venue, p.param, 'spot', snap.spot.toFixed(4), 'twap', snap.twap?.toFixed(4), `(${snap.twapWindowSec}s)`, 'depth±2% $', snap.activeDepthUsd.toFixed(0), 'card', snap.observationCardinality, 'L', snap.liquidity.toString());
          if (p.kind === 'slipstream') {
            for (const amt of [0.01, 0.1, 1]) {
              try {
                const q = await quoteSlipstreamSell(client, snap, a.token, t.decimals, amt);
                console.log(`    sell ${amt} → $${q.amountOutUsdc.toFixed(4)} exec ${q.executionPrice.toFixed(3)} discount ${q.discountBps}bps`);
              } catch (e) {
                console.log('    quote failed', (e as Error).message.slice(0, 120));
              }
            }
          }
        } catch (e) {
          console.log('  pool read failed', p.address, (e as Error).message.slice(0, 160));
        }
      }
    } catch (e) {
      console.log('failed', (e as Error).message.slice(0, 200));
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
