import {parseUnits} from 'viem';
import type {MarketSnapshot} from './market-types';
import {assess} from './risk';
export function assessSnapshot(m:MarketSnapshot,now=Math.floor(Date.now()/1000)) {
 const good=(s:{status:string})=>s.status==='available';
 const result=assess({amount:parseUnits(m.requestedAmount,8),
  referenceUsd:good(m.reference)&&m.reference.data?BigInt(m.reference.data.answerRaw):null,
  spotUsdc:good(m.pool)&&m.pool.data?parseUnits(m.pool.data.spotUsdcPerToken.slice(0,m.pool.data.spotUsdcPerToken.indexOf('.')<0?undefined:m.pool.data.spotUsdcPerToken.indexOf('.')+9),8):null,
  proceedsUsdc:good(m.quote)&&m.quote.data?BigInt(m.quote.data.amountOutRaw)*100n:null,
  usdcUsd:good(m.usdc)&&m.usdc.data?BigInt(m.usdc.data.answerRaw):null,
  observedAt:m.reference.data?Number(m.reference.data.updatedAtSeconds):null,usdcObservedAt:m.usdc.data?Number(m.usdc.data.updatedAtSeconds):null,blockTimestamp:m.network.data?Math.floor(Date.parse(m.network.data.blockTimestamp)/1000):null,
  sequencerUp:good(m.sequencer)?m.sequencer.data?.up??null:null,
  sequencerRecoveryAt:m.sequencer.data?Number(m.sequencer.data.recoveryAtSeconds):null,
  denominationVerified:good(m.token)&&!!m.token.data&&!m.token.data.oraclePaused&&m.reference.data?.denomination==='USD/token'&&m.usdc.data?.denomination==='USD/USDC',
  session:m.session.state,now});
 // A quote is valid for at most thirty seconds, independently of price-feed freshness.
 if(m.quote.observedAt)result.expiresAt=Math.min(result.expiresAt,Math.floor(Date.parse(m.quote.observedAt)/1000)+m.quote.maxAgeSeconds);
 if(result.expiresAt<=now) return {...result,state:'UNAVAILABLE' as const,borrowingAllowed:false,maxLtvBps:0,haircutBps:10000,reasons:[...result.reasons,'Executable quotation has expired. Refresh observations.']};
 return result;
}
