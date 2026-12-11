import { getSnapshots } from '@/lib/snapshot';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/snapshot: live Clobell risk reports for the core assets, computed
 * from Base mainnet reads (Chainlink 24/5 reference, Aerodrome Slipstream and
 * Uniswap v3 TWAPs, sequencer uptime). Read-only; no keys required.
 */
export async function GET() {
  try {
    const data = await getSnapshots();
    return Response.json(data, {
      headers: { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=60', 'Access-Control-Allow-Origin': '*' },
    });
  } catch (e) {
    return Response.json({ error: 'Live data unavailable', detail: (e as Error).message.slice(0, 200) }, { status: 503 });
  }
}
