/** Fixed-point financial arithmetic. Experimental thresholds, not calibrated probabilities. */
export const SCALE = 100_000_000n;
export const SETTINGS = Object.freeze({maxAgeSeconds: 3600, usdcMaxAgeSeconds:86400, maxBlockAgeSeconds: 120, cautionBps: 200, protectionBps: 1000, baseLtvBps: 5000, cautionLtvBps: 2500, ttlSeconds: 300});
export type PolicyState = 'NORMAL'|'CAUTION'|'PROTECTION'|'REOPENING'|'UNAVAILABLE';
export type RiskInput = {
  amount: bigint; referenceUsd: bigint|null; spotUsdc: bigint|null; proceedsUsdc: bigint|null;
  usdcUsd: bigint|null; observedAt: number|null; usdcObservedAt:number|null; blockTimestamp: number|null;
  sequencerUp: boolean|null; sequencerRecoveryAt: number|null;
  denominationVerified: boolean; session: string; now: number;
};
export type Assessment = {state:PolicyState; borrowingAllowed:boolean; maxLtvBps:number; haircutBps:number;
  divergenceBps:number|null; executionDiscountBps:number|null; referenceValueUsd:string|null;
  proceedsUsd:string|null; reasons:string[]; expiresAt:number; methodology:'experimental-v1';};
const abs = (n:bigint) => n < 0n ? -n : n;
const ceilDiv = (n:bigint,d:bigint) => (n+d-1n)/d;
export function executionDiscountBps(proceeds: bigint, benchmark: bigint): bigint {
  if (proceeds < 0n || benchmark <= 0n) throw new RangeError("Invalid execution discount inputs");
  return proceeds >= benchmark ? 0n : ceilDiv((benchmark-proceeds)*10000n, benchmark);
}
export function assess(input: RiskInput): Assessment {
  const {amount, referenceUsd, spotUsdc, proceedsUsdc, usdcUsd, now} = input;
  const result:Assessment = {state:'UNAVAILABLE',borrowingAllowed:false,maxLtvBps:0,haircutBps:10000,
    divergenceBps:null,executionDiscountBps:null,referenceValueUsd:null,proceedsUsd:null,reasons:[],
    expiresAt:now+SETTINGS.ttlSeconds,methodology:'experimental-v1'};
  if (amount<=0n) result.reasons.push('Collateral quantity must be positive.');
  if (!input.denominationVerified) result.reasons.push('Reference denomination or corporate-action conversion is not verified.');
  if (!referenceUsd || referenceUsd<=0n) result.reasons.push('A valid token-denominated USD reference is unavailable.');
  if (!spotUsdc || spotUsdc<=0n) result.reasons.push('A valid DEX spot observation is unavailable.');
  if (proceedsUsdc===null || proceedsUsdc<=0n) result.reasons.push('A positive executable quotation is unavailable.');
  if (!usdcUsd || usdcUsd<=0n) result.reasons.push('USDC/USD conversion is unavailable.');
  if (!input.observedAt || input.observedAt>now || now-input.observedAt>SETTINGS.maxAgeSeconds) result.reasons.push('Reference feed is stale, missing, or future-dated.');
  if (!input.usdcObservedAt || input.usdcObservedAt>now || now-input.usdcObservedAt>SETTINGS.usdcMaxAgeSeconds) result.reasons.push('USDC/USD feed is stale, missing, or future-dated.');
  if (!input.blockTimestamp || input.blockTimestamp>now+30 || now-input.blockTimestamp>SETTINGS.maxBlockAgeSeconds) result.reasons.push('Base block freshness cannot be established.');
  if (input.sequencerUp!==true) result.reasons.push('Sequencer uptime is unavailable or reports downtime.');
  if (!input.sequencerRecoveryAt || input.sequencerRecoveryAt>now || now-input.sequencerRecoveryAt<3600) result.reasons.push('Sequencer recovery grace period is not satisfied.');
  if (result.reasons.length) return result;
  const refValue = amount*referenceUsd!/SCALE;
  if (refValue<=0n) {result.reasons.push('Reference value is below supported precision.');return result;}
  const spotUsd = spotUsdc!*usdcUsd!/SCALE;
  const proceedsUsd = proceedsUsdc!*usdcUsd!/SCALE;
  const divergence = ceilDiv(abs(spotUsd-referenceUsd!)*10000n,referenceUsd!);
  const discount = executionDiscountBps(proceedsUsd,refValue);
  result.referenceValueUsd=refValue.toString(); result.proceedsUsd=proceedsUsd.toString();
  result.divergenceBps=Number(divergence>1000000000n?1000000000n:divergence);
  result.executionDiscountBps=Number(discount);
  result.haircutBps=Number(discount);
  const depeg = ceilDiv(abs(usdcUsd!-SCALE)*10000n,SCALE);
  if (divergence>=BigInt(SETTINGS.protectionBps)||discount>=BigInt(SETTINGS.protectionBps)||depeg>=200n) {
    result.state='PROTECTION';result.reasons.push('Price divergence, execution discount, or USDC deviation exceeds an experimental protection threshold.');
  } else if (input.session==='REOPENING') {
    result.state='REOPENING';result.reasons.push('Verified reopening window; additional confirmation required.');
  } else if (divergence>=BigInt(SETTINGS.cautionBps)||discount>=BigInt(SETTINGS.cautionBps)||depeg>=50n||input.session!=='REGULAR') {
    result.state='CAUTION';result.maxLtvBps=SETTINGS.cautionLtvBps;result.borrowingAllowed=true;
    result.reasons.push(input.session==='UNKNOWN'?'Exchange schedule not verified; conservative caution applies.':'Experimental caution threshold or non-regular session.');
  } else { result.state='NORMAL';result.maxLtvBps=SETTINGS.baseLtvBps;result.borrowingAllowed=true;result.reasons.push('Verified inputs fall within experimental normal bounds.'); }
  if (!result.borrowingAllowed) result.haircutBps=10000;
  result.expiresAt=Math.min(result.expiresAt,input.observedAt!+SETTINGS.maxAgeSeconds,input.usdcObservedAt!+SETTINGS.usdcMaxAgeSeconds,input.blockTimestamp!+SETTINGS.maxBlockAgeSeconds);
  return result;
}

