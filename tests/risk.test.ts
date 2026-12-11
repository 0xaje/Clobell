import { describe,it,expect } from 'vitest';
import {assess,SCALE, type RiskInput} from '../lib/risk';
const input=():RiskInput=>({amount:SCALE,referenceUsd:100n*SCALE,spotUsdc:100n*SCALE,proceedsUsdc:99n*SCALE,usdcUsd:SCALE,observedAt:10000,usdcObservedAt:10000,blockTimestamp:10000,sequencerUp:true,sequencerRecoveryAt:1000,denominationVerified:true,session:'REGULAR',now:10010});
describe('experimental policy arithmetic (controlled engineering inputs)',()=>{
 it('calculates discount separately from base LTV to avoid double discount',()=>{const r=assess(input());expect(r.state).toBe('NORMAL');expect(r.executionDiscountBps).toBe(100);expect(r.maxLtvBps).toBe(5000);expect(r.haircutBps).toBe(100);});
 it.each(['referenceUsd','spotUsdc','proceedsUsdc','usdcUsd','observedAt','blockTimestamp','sequencerUp','sequencerRecoveryAt'] as const)('fails closed with missing %s',key=>{expect(assess({...input(),[key]:null}).state).toBe('UNAVAILABLE');});
 it('rejects unverified denomination',()=>expect(assess({...input(),denominationVerified:false}).borrowingAllowed).toBe(false));
 it('fails closed for stale and future references',()=>{for(const observedAt of [1,10011])expect(assess({...input(),observedAt}).state).toBe('UNAVAILABLE');});
 it('enforces recovery grace',()=>expect(assess({...input(),sequencerRecoveryAt:9999}).state).toBe('UNAVAILABLE'));
 it('does not call off-hours divergence manipulation',()=>{const r=assess({...input(),spotUsdc:120n*SCALE});expect(r.state).toBe('PROTECTION');expect(r.borrowingAllowed).toBe(false);});
 it('deducts no fee twice: proceeds already include fees',()=>expect(assess(input()).executionDiscountBps).toBe(100));
 it('uses USDC denomination rather than assuming parity',()=>expect(assess({...input(),usdcUsd:95n*SCALE/100n}).state).toBe('PROTECTION'));
 it('unknown exchange calendar cannot yield normal',()=>expect(assess({...input(),session:'UNKNOWN'}).state).toBe('CAUTION'));
 it('bounds expiry by the oldest input validity',()=>expect(assess(input()).expiresAt).toBe(10120));
 it('fails closed on dust and zero amounts',()=>{expect(assess({...input(),amount:0n}).state).toBe('UNAVAILABLE');expect(assess({...input(),amount:1n,referenceUsd:1n}).state).toBe('UNAVAILABLE');});
 it('clamps favorable execution discount to zero',()=>expect(assess({...input(),proceedsUsdc:101n*SCALE}).executionDiscountBps).toBe(0));
 it('handles large integer quantities without float arithmetic',()=>{const r=assess({...input(),amount:10000n*SCALE,proceedsUsdc:990000n*SCALE});expect(r.referenceValueUsd).toBe((1000000n*SCALE).toString());expect(r.executionDiscountBps).toBe(100);});
});
