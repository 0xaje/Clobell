import { describe, expect, it, vi } from 'vitest';
import { analyzeBorrowingPosition, borrowingRejections, collectBorrowingEvidence, collectOperationalBorrowingEvidence } from '../lib/borrowing-preview';
import { borrowingEvidence, historicalBorrowingPolicy } from '../lib/borrowing-evidence';
import * as market from '../lib/market';
import type { MarketSnapshot } from '../lib/market-types';
const input = {
  amount:100n,conventional:120n,stressedLiquidatable:true,sale:100n,collateral:100n,
  output:101n,repayment:100n,discount:2000,
};
describe('stressed borrowing quote acceptance (engineering inputs)',()=>{
  it('allows repayment at the configured discount boundary',()=>expect(borrowingRejections(input)).toEqual([]));
  it('rejects an invalid quote',()=>expect(borrowingRejections({...input,output:null,discount:null})).toContain('No valid pinned quotation.'));
  it('rejects insufficient proceeds',()=>expect(borrowingRejections({...input,output:99n})).toContain('Quoted proceeds cannot cover stressed debt repayment.'));
  it('rejects one basis point beyond the discount boundary',()=>expect(borrowingRejections({...input,discount:2001})).toHaveLength(1));
  it('rejects sale requirements exceeding the position',()=>expect(borrowingRejections({...input,sale:101n})).toHaveLength(1));
  it('requires no quotation when the position does not require a stressed sale',()=>{
    const noSale={...input,stressedLiquidatable:false,sale:0n,repayment:0n,output:null,discount:null};
    expect(borrowingRejections(noSale)).toEqual([]);
    expect(borrowingRejections({...noSale,amount:121n})).toEqual(['Exceeds the conventional collateral limit.']);
    expect(borrowingRejections({...noSale,amount:0n})).toEqual(['Exceeds the conventional collateral limit.']);
  });
  it('keeps the full policy blocked independently of a no-sale liquidity pass',()=>{
    expect(borrowingRejections({...input,stressedLiquidatable:false,sale:0n,repayment:0n,output:null,discount:null})).toEqual([]);
    expect(historicalBorrowingPolicy).toMatchObject({state:'PROTECTION',borrowingAllowed:false});
  });
});

it('skips the stressed-sale RPC quote when pinned candidates require no sale', async () => {
  const snapshot = structuredClone(borrowingEvidence.market) as MarketSnapshot;
  // Controlled engineering input to make both candidates safe under the chosen stress.
  snapshot.reference.data!.answerRaw = '30000000000';
  const fetchSnapshot = vi.spyOn(market,'getMarketSnapshot').mockResolvedValue(snapshot);
  try {
    const block = BigInt(snapshot.network.blockNumber!);
    const result = await collectBorrowingEvidence(block);
    expect(fetchSnapshot).toHaveBeenCalledExactlyOnceWith('0.22', block, { includeIssuerMetadata: false, allowPublicFailover: false });
    expect(result.candidates).toHaveLength(2);
    for (const candidate of result.candidates) {
      expect(candidate).toMatchObject({passes:true,saleAmount:'0',quote:null,discount:null});
    }
    expect(result.operationalExpiry).toBeNull();
  } finally {
    fetchSnapshot.mockRestore();
  }
});

it('rejects a sale greater than the collateral without making an out-of-range quote request', async () => {
  const snapshot = structuredClone(borrowingEvidence.market) as MarketSnapshot;
  const fetchSnapshot = vi.spyOn(market, 'getMarketSnapshot').mockResolvedValue(snapshot);
  try {
    const result = await analyzeBorrowingPosition(5000000n, 0n, ['1000000']);
    expect(fetchSnapshot).toHaveBeenCalledExactlyOnceWith('0.05', undefined, { includeIssuerMetadata: false, allowPublicFailover: false });
    expect(result.candidates[0]).toMatchObject({ passes: false, quote: null });
    expect(result.capRaw).toBe('0');
  } finally {
    fetchSnapshot.mockRestore();
  }
});

it('rejects invalid operational amounts before querying market data', async () => {
  await expect(collectOperationalBorrowingEvidence(0n, 0n, ['2'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['0'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['1.0000001'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['9'.repeat(33)])).rejects.toThrow('Invalid position');
});
