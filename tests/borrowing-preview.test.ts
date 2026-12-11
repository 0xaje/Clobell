import { describe, expect, it } from 'vitest';
import { borrowingRejections, collectOperationalBorrowingEvidence } from '../lib/borrowing-preview';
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
});

it('rejects invalid operational amounts before querying market data', async () => {
  await expect(collectOperationalBorrowingEvidence(0n, 0n, ['2'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['0'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['1.0000001'])).rejects.toThrow('Invalid position');
  await expect(collectOperationalBorrowingEvidence(1n, 0n, ['9'.repeat(33)])).rejects.toThrow('Invalid position');
});
