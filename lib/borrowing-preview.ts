import { formatUnits, parseUnits } from 'viem';
import { getMarketSnapshot } from './market';
import { SCALE, SETTINGS, executionDiscountBps } from './risk';

export const scenario = {
  collateral: '0.22', debt: '0.50', requests: ['9.5', '12'],
  ltvBps: SETTINGS.baseLtvBps, declineBps: 5000, liquidationThresholdBps: 7000,
  bonusBps: 1000, closeFactorBps: 10000, maxExecutionDiscountBps: 2000,
} as const;
const BPS = 10000n;
const ceil = (numerator: bigint, denominator: bigint) => (numerator + denominator - 1n) / denominator;

export async function collectBorrowingEvidence(block: bigint) {
  const market = await getMarketSnapshot(scenario.collateral, block);
  const {network, token, reference, usdc, pool, sequencer} = market;
  if ([network, token, reference, usdc, pool, sequencer].some(source => source.status !== 'available') ||
      token.data?.decimals !== 8 || !reference.data || !usdc.data || !pool.data || !network.data ||
      !sequencer.data?.up || reference.ageSeconds == null || reference.ageSeconds > SETTINGS.maxAgeSeconds ||
      Date.parse(network.data.blockTimestamp) / 1000 - Number(sequencer.data.recoveryAtSeconds) < 3600) {
    throw new Error('Required pinned observations did not satisfy source checks.');
  }

  const collateral = parseUnits(scenario.collateral, 8);
  const debt = parseUnits(scenario.debt, 6);
  const referenceUsdc = BigInt(reference.data.answerRaw) * 10n**18n / BigInt(usdc.data.answerRaw);
  const stressedUsdc = referenceUsdc * BigInt(10000 - scenario.declineBps) / BPS;
  const toUsdc = (quantity: bigint, price: bigint) => quantity * price * 10n**6n / (SCALE * 10n**18n);
  const collateralValue = toUsdc(collateral, referenceUsdc);
  const conventional = collateralValue * BigInt(scenario.ltvBps) / BPS - debt;
  const stressedCollateral = toUsdc(collateral, stressedUsdc);
  const assessCandidate = async (request: string) => {
    const amount = parseUnits(request, 6);
    const postDebt = debt + amount;
    const stressedLiquidatable = postDebt * BPS > stressedCollateral * BigInt(scenario.liquidationThresholdBps);
    const repayment = ceil(postDebt * BigInt(scenario.closeFactorBps), BPS);
    const sale = ceil(repayment * BigInt(10000 + scenario.bonusBps) * SCALE * 10n**18n,
      BPS * stressedUsdc * 10n**6n);
    const saleAmount = formatUnits(sale, 8);
    const quote = (await getMarketSnapshot(saleAmount, block)).quote;
    const output = quote.status === 'available' && quote.blockHash === network.blockHash &&
      quote.data?.amountInRaw === sale.toString() ? BigInt(quote.data.amountOutRaw) : null;
    const spotUsdc = parseUnits(pool.data!.spotUsdcPerToken, 18);
    const spotValue = toUsdc(sale, spotUsdc);
    const discount = output===null || spotValue<=0n ? null : Number(executionDiscountBps(output, spotValue));
    const reasons = borrowingRejections({amount,conventional,stressedLiquidatable,sale,collateral,output,repayment,discount});
    return {request, amountRaw:amount.toString(), postDebt:formatUnits(postDebt,6), saleAmount,
      repayment:formatUnits(repayment,6), quote, discount, reasons, passes:reasons.length===0};
  };
  const candidates = [];
  for (const request of scenario.requests) candidates.push(await assessCandidate(request));
  const cap = candidates.reduce((largest,c) => c.passes && BigInt(c.amountRaw)>largest ? BigInt(c.amountRaw) : largest,0n);
  return {scenario,market,candidates,collateralValueRaw:collateralValue.toString(), conventionalRaw:conventional.toString(),
    capRaw:cap.toString(), generatedAt:new Date().toISOString(), operationalExpiry:null, scope:'historical-snapshot' as const};
}



export function borrowingRejections(input: {
  amount: bigint; conventional: bigint; stressedLiquidatable: boolean; sale: bigint;
  collateral: bigint; output: bigint | null; repayment: bigint; discount: number | null;
}): string[] {
  const reasons: string[] = [];
  if (input.amount > input.conventional) reasons.push('Exceeds the conventional collateral limit.');
  if (!input.stressedLiquidatable) reasons.push('The request does not trigger the configured liquidation scenario.');
  if (input.sale > input.collateral) reasons.push('Stressed liquidation requires more collateral than the position holds.');
  if (input.output === null || input.output <= 0n || input.discount === null) {
    reasons.push('No valid pinned quotation.');
  } else {
    if (input.output < input.repayment) reasons.push('Quoted proceeds cannot cover stressed debt repayment.');
    if (input.discount > scenario.maxExecutionDiscountBps) reasons.push('Execution discount exceeds the configured 20% limit.');
  }
  return reasons;
}

