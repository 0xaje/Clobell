import { formatUnits, parseUnits } from 'viem';
import { analyzeBorrowingPosition, BorrowingEvidenceUnavailable } from '../../../../../reference/lib/borrowing-preview';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function readAmount(input: string | null, decimals: number) {
  const pattern = new RegExp(`^(?:0|[1-9][0-9]{0,6})(?:\\.[0-9]{1,${decimals}})?$`);
  return input && pattern.test(input) ? parseUnits(input, decimals) : null;
}

const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const collateral = readAmount(params.get('collateral'), 8);
  const debt = readAmount(params.get('debt'), 6);
  const borrow = readAmount(params.get('borrow'), 6);
  if (collateral === null || collateral === 0n || collateral > parseUnits('10000', 8) || debt === null || borrow === null || borrow === 0n) {
    return Response.json({ error: 'Enter up to 10,000 NVDAc in collateral, a positive borrow amount, and debt of zero or more.' }, { status: 400, headers });
  }
  try {
    const result = await analyzeBorrowingPosition(collateral, debt, [formatUnits(borrow, 6)], { allowPublicFailover: true });
    const [candidate] = result.candidates;
    return Response.json({
      block: result.market.network.blockNumber,
      source: result.market.network.source,
      observedAt: result.observedAt,
      expiresAt: result.operationalExpiry,
      observationsCurrent: result.observationsCurrent,
      conventional: formatUnits(BigInt(result.conventionalRaw) > 0n ? BigInt(result.conventionalRaw) : 0n, 6),
      policyHeadroom: formatUnits(BigInt(result.policyHeadroom), 6),
      liquidityPassed: candidate.passes,
      stressedSale: candidate.saleAmount,
      executionDiscountBps: candidate.discount,
      liquidityReasons: candidate.reasons,
      policy: result.assessment.state,
      policyReasons: result.assessment.reasons,
      allowed: result.capRaw !== '0',
    }, { headers });
  } catch (error) {
    const message = error instanceof BorrowingEvidenceUnavailable ? error.message : 'Market sources are temporarily unavailable.';
    return Response.json({ error: message }, { status: 503, headers });
  }
}
