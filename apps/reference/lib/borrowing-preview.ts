import { formatUnits, parseUnits } from 'viem';
import { getMarketSnapshot } from './market';
import { assessSnapshot } from './assessment';
import { SCALE, SETTINGS, executionDiscountBps } from './risk';

export const scenario = {
  collateral: '0.22', debt: '0.50', requests: ['9.5', '12'],
  ltvBps: SETTINGS.baseLtvBps, declineBps: 5000, liquidationThresholdBps: 7000,
  bonusBps: 1000, closeFactorBps: 10000, maxExecutionDiscountBps: 2000,
} as const;
const BPS = 10000n;
const ceil = (numerator: bigint, denominator: bigint) => (numerator + denominator - 1n) / denominator;

type PositionScenario = Pick<typeof scenario, 'ltvBps' | 'declineBps' | 'liquidationThresholdBps' |
  'bonusBps' | 'closeFactorBps' | 'maxExecutionDiscountBps'> & {
  collateral: string;
  debt: string;
  requests: readonly string[];
};

export class BorrowingEvidenceUnavailable extends Error {}

async function collectBorrowingCases(settings: PositionScenario, block?: bigint, allowPublicFailover = false) {
  const marketOptions = { includeIssuerMetadata: false, allowPublicFailover };
  const market = await getMarketSnapshot(settings.collateral, block, marketOptions);
  const {network, token, reference, usdc, pool, sequencer} = market;
  if (reference.ageSeconds != null && reference.ageSeconds > SETTINGS.maxAgeSeconds) {
    throw new BorrowingEvidenceUnavailable(`The NVDAc reference is older than the ${SETTINGS.maxAgeSeconds / 60}-minute borrowing limit. Last update ${reference.observedAt}.`);
  }
  const failed = Object.entries({ 'Base block': network, 'NVDAc token': token, 'NVDAc reference': reference,
    'USDC reference': usdc, 'Aerodrome pool': pool, 'Base sequencer': sequencer })
    .filter(([, source]) => source.status !== 'available').map(([name, source]) => `${name} (${source.status})`);
  if (failed.length) throw new BorrowingEvidenceUnavailable(`Market observations could not be verified for ${failed.join(', ')}.`);
  if (
      token.data?.decimals !== 8 || !reference.data || !usdc.data || !pool.data || !network.data ||
      !sequencer.data?.up || reference.ageSeconds == null || reference.ageSeconds > SETTINGS.maxAgeSeconds ||
      Date.parse(network.data.blockTimestamp) / 1000 - Number(sequencer.data.recoveryAtSeconds) < 3600) {
    throw new BorrowingEvidenceUnavailable('Required market observations did not satisfy the source checks.');
  }

  if (!network.blockNumber) throw new Error('Required source block is unavailable.');
  const quoteBlock = BigInt(network.blockNumber);
  const collateral = parseUnits(settings.collateral, 8);
  const debt = parseUnits(settings.debt, 6);
  const referenceUsdc = BigInt(reference.data.answerRaw) * 10n**18n / BigInt(usdc.data.answerRaw);
  const stressedUsdc = referenceUsdc * BigInt(10000 - settings.declineBps) / BPS;
  const toUsdc = (quantity: bigint, price: bigint) => quantity * price * 10n**6n / (SCALE * 10n**18n);
  const collateralValue = toUsdc(collateral, referenceUsdc);
  const conventional = collateralValue * BigInt(settings.ltvBps) / BPS - debt;
  const stressedCollateral = toUsdc(collateral, stressedUsdc);
  const assessCandidate = async (request: string) => {
    const amount = parseUnits(request, 6);
    const postDebt = debt + amount;
    const stressedLiquidatable = postDebt * BPS > stressedCollateral * BigInt(settings.liquidationThresholdBps);
    // The live policy still requires a valid full-collateral quote. If the scenario does
    // not trigger liquidation for this request, it has no stressed sale to quote.
    if (!stressedLiquidatable) {
      const noSale = {stressedLiquidatable, sale:0n, collateral, output:null, repayment:0n, discount:null};
      const reasons = borrowingRejections({amount, conventional, ...noSale});
      return {request, amountRaw:amount.toString(), postDebt:formatUnits(postDebt,6), saleAmount:'0',
        repayment:'0', quote:null, discount:null, reasons, passes:reasons.length===0,
        scenarioResult:'No liquidation under the configured stress.'};
    }
    const repayment = ceil(postDebt * BigInt(settings.closeFactorBps), BPS);
    const sale = ceil(repayment * BigInt(10000 + settings.bonusBps) * SCALE * 10n**18n,
      BPS * stressedUsdc * 10n**6n);
    const saleAmount = formatUnits(sale, 8);
    const quote = sale > collateral ? null :
      sale === collateral ? market.quote : (await getMarketSnapshot(saleAmount, quoteBlock, marketOptions)).quote;
    const output = quote?.status === 'available' && quote.blockHash === network.blockHash &&
      quote.data?.amountInRaw === sale.toString() ? BigInt(quote.data.amountOutRaw) : null;
    const spotUsdc = parseUnits(pool.data!.spotUsdcPerToken, 18);
    const spotValue = toUsdc(sale, spotUsdc);
    const discount = output===null || spotValue<=0n ? null : Number(executionDiscountBps(output, spotValue));
    const reasons = borrowingRejections({amount,conventional,stressedLiquidatable,sale,collateral,output,repayment,discount});
    return {request, amountRaw:amount.toString(), postDebt:formatUnits(postDebt,6), saleAmount,
      repayment:formatUnits(repayment,6), quote, discount, reasons, passes:reasons.length===0};
  };
  const candidates = [];
  for (const request of settings.requests) candidates.push(await assessCandidate(request));
  const cap = candidates.reduce((largest,c) => c.passes && BigInt(c.amountRaw)>largest ? BigInt(c.amountRaw) : largest,0n);
  return {scenario:settings,market,candidates,collateralValueRaw:collateralValue.toString(), conventionalRaw:conventional.toString(),
    capRaw:cap.toString()};
}



export async function collectBorrowingEvidence(block: bigint) {
  const result = await collectBorrowingCases(scenario, block);
  return {...result, generatedAt:new Date().toISOString(), operationalExpiry:null, scope:'historical-snapshot' as const};
}

export async function analyzeBorrowingPosition(
  collateralRaw: bigint, debtRaw: bigint, requests: readonly string[], { allowPublicFailover = false } = {},
) {
  const amountPattern = /^(?:0|[1-9][0-9]{0,31})(?:\.[0-9]{1,6})?$/;
  const max = (1n << 128n) - 1n;
  if (collateralRaw <= 0n || collateralRaw > max || debtRaw < 0n || debtRaw > max ||
      requests.length === 0 || requests.length > 8 ||
      requests.some(request => !amountPattern.test(request) || parseUnits(request, 6) <= 0n ||
        parseUnits(request, 6) > max)) throw new Error('Invalid position or requested borrowing amounts.');
  const result = await collectBorrowingCases({
    ...scenario, collateral: formatUnits(collateralRaw, 8), debt: formatUnits(debtRaw, 6), requests
  }, undefined, allowPublicFailover);
  const now = Math.floor(Date.now() / 1000);
  const assessment = assessSnapshot(result.market, now);
  const observedAt = Math.floor(Date.parse(result.market.network.data!.blockTimestamp) / 1000);
  const observationsCurrent = observedAt <= now && assessment.expiresAt > now;
  const recovery = BigInt(result.collateralValueRaw) * BigInt(10000 - assessment.haircutBps) / BPS;
  const totalPolicyLimit = recovery * BigInt(assessment.maxLtvBps) / BPS;
  const policyHeadroom = totalPolicyLimit > debtRaw ? totalPolicyLimit - debtRaw : 0n;
  const cap = result.candidates.reduce((largest, candidate) => {
    const amount = BigInt(candidate.amountRaw);
    return observationsCurrent && assessment.borrowingAllowed && candidate.passes && amount + debtRaw <= totalPolicyLimit && amount > largest ? amount : largest;
  }, 0n);
  return {...result, capRaw:cap.toString(), generatedAt:new Date().toISOString(), operationalExpiry:assessment.expiresAt,
    observedAt, observationsCurrent, policyHeadroom: policyHeadroom.toString(), assessment};
}

export async function collectOperationalBorrowingEvidence(
  collateralRaw: bigint, debtRaw: bigint, requests: readonly string[]
) {
  const result = await analyzeBorrowingPosition(collateralRaw, debtRaw, requests);
  if (!result.assessment.borrowingAllowed) throw new BorrowingEvidenceUnavailable('The current risk policy blocks new borrowing.');
  if (!result.observationsCurrent) throw new BorrowingEvidenceUnavailable('The source observations are no longer current.');
  if (result.capRaw === '0') throw new BorrowingEvidenceUnavailable('No tested request satisfied both the liquidity limit and current risk policy.');
  // Keep the evidence schema used by the operational publisher stable.
  const { observationsCurrent: _current, policyHeadroom: _headroom, ...evidence } = result;
  return {...evidence, scope:'operational-position' as const};
}

export function borrowingRejections(input: {
  amount: bigint; conventional: bigint; stressedLiquidatable: boolean; sale: bigint;
  collateral: bigint; output: bigint | null; repayment: bigint; discount: number | null;
}): string[] {
  const reasons: string[] = [];
  if (input.amount <= 0n || input.amount > input.conventional) reasons.push('Exceeds the conventional collateral limit.');
  if (!input.stressedLiquidatable) return reasons;
  if (input.sale > input.collateral) {
    reasons.push('Stressed liquidation requires more collateral than the position holds.');
    return reasons;
  }
  if (input.output === null || input.output <= 0n || input.discount === null) {
    reasons.push('No valid pinned quotation.');
  } else {
    if (input.output < input.repayment) reasons.push('Quoted proceeds cannot cover stressed debt repayment.');
    if (input.discount > scenario.maxExecutionDiscountBps) reasons.push('Execution discount exceeds the configured 20% limit.');
  }
  return reasons;
}

