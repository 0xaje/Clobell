import type { PublicClient } from 'viem';

/**
 * Finds the latest block at or before `ts`. Base currently produces a block
 * every 200 ms; we estimate from the head and correct with a few lookups so
 * the result stays right across block-time upgrades.
 */
export async function blockAtTimestamp(
  client: PublicClient,
  ts: number,
  head?: { number: bigint; timestamp: bigint },
): Promise<bigint> {
  const h = head ?? (await client.getBlock());
  if (ts >= Number(h.timestamp)) return h.number;
  let rate = 0.2;
  let guess = h.number - BigInt(Math.floor((Number(h.timestamp) - ts) / rate));
  for (let i = 0; i < 6; i++) {
    if (guess < 1n) guess = 1n;
    const b = await client.getBlock({ blockNumber: guess });
    const diff = Number(b.timestamp) - ts;
    if (diff <= 0 && diff > -2) return guess;
    // re-estimate the local block rate between head and this block
    const span = Number(h.number - b.number);
    if (span > 0) rate = (Number(h.timestamp) - Number(b.timestamp)) / span;
    const step = BigInt(Math.ceil(Math.abs(diff) / Math.max(rate, 0.05)));
    guess = diff > 0 ? guess - step : guess + (diff <= -2 ? step - 1n : 0n);
  }
  return guess;
}
