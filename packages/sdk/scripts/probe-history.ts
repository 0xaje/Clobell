/** Checks whether the RPC can serve historical pool state (for the weekend gap lab) and measures block time. */
import { createBaseClient } from '../src/onchain/reader';
import { slipstreamSlot0Abi } from '../src/onchain/abi';

const client = createBaseClient(process.env.BASE_RPC_URL);
const pool = '0x469337fDcc5E8f38e2E4B670B04F57865D13a7BB' as const; // TSLAc/USDC Slipstream

async function main() {
  const head = await client.getBlock();
  for (const back of [1_000_000n, 5_000_000n, 20_000_000n, 40_000_000n]) {
    try {
      const b = await client.getBlock({ blockNumber: head.number - back });
      const rate = Number(head.timestamp - b.timestamp) / Number(back);
      const s = await client.readContract({ address: pool, abi: slipstreamSlot0Abi, functionName: 'slot0', blockNumber: head.number - back });
      console.log(`${back} back → ${new Date(Number(b.timestamp) * 1000).toISOString()} (avg ${rate.toFixed(3)}s/block) slot0 ok ${s[0] > 0n}`);
    } catch (e) {
      console.log(`${back} back: FAIL ${(e as Error).message.split('\n')[0]}`);
    }
  }
}
main();
