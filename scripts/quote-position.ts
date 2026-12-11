import { createPublicClient, getAddress, http, parseAbi } from 'viem';
import { collectOperationalBorrowingEvidence } from '../lib/borrowing-preview';
import { ADDRESSES } from '../lib/market';

const vaultAbi = parseAbi([
  'function sourceAsset() view returns (address)',
  'function LTV_BPS() view returns (uint16)',
  'function balances(address borrower) view returns (uint128 collateral, uint128 debt, uint64 revision)',
  'function position(address borrower, uint128 collateralValue) view returns ((address borrower, address asset, uint128 collateralUnits, uint128 collateralValue, uint128 debt, uint16 ltvBps, bytes32 configuration))',
]);

async function main() {
  const [vaultArg, borrowerArg, ...requests] = process.argv.slice(2);
  if (!vaultArg || !borrowerArg || requests.length === 0) {
    throw new Error('Usage: tsx scripts/quote-position.ts VAULT BORROWER REQUEST_USDC [REQUEST_USDC ...]');
  }
  const vault = getAddress(vaultArg);
  const borrower = getAddress(borrowerArg);
  const client = createPublicClient({
    transport: http(process.env.BASE_SEPOLIA_RPC_URL || 'https://sepolia.base.org', { timeout: 8000 }),
  });
  if (await client.getChainId() !== 84532) throw new Error('The vault must be on Base Sepolia.');
  const [asset, ltv, balances] = await Promise.all([
    client.readContract({ address: vault, abi: vaultAbi, functionName: 'sourceAsset' }),
    client.readContract({ address: vault, abi: vaultAbi, functionName: 'LTV_BPS' }),
    client.readContract({ address: vault, abi: vaultAbi, functionName: 'balances', args: [borrower] }),
  ]);
  if (asset.toLowerCase() !== ADDRESSES.token.toLowerCase() || ltv !== 5000) {
    throw new Error('Vault asset or collateral policy differs from the verified NVDAc configuration.');
  }
  const [collateral, debt, revision] = balances;
  const evidence = await collectOperationalBorrowingEvidence(collateral, debt, requests);
  const [position, currentBalances] = await Promise.all([
    client.readContract({
      address: vault, abi: vaultAbi, functionName: 'position',
      args: [borrower, BigInt(evidence.collateralValueRaw)],
    }),
    client.readContract({ address: vault, abi: vaultAbi, functionName: 'balances', args: [borrower] }),
  ]);
  if (position.collateralUnits !== collateral || position.debt !== debt || currentBalances[2] !== revision ||
      evidence.operationalExpiry <= Math.floor(Date.now() / 1000)) {
    throw new Error('The position changed or the market evidence expired. Request a fresh quote.');
  }
  const policy = evidence.assessment;
  const report = {
    observedAt: evidence.observedAt, validUntil: evidence.operationalExpiry,
    sourceBlock: evidence.market.network.blockNumber, sourceChainId: evidence.market.chainId,
    maxBorrowBps: policy.maxLtvBps, haircutBps: policy.haircutBps,
    state: policy.state === 'NORMAL' ? 0 : 1,
  };
  console.log(JSON.stringify({
    asset, vault, borrower, destinationChainId: 84532, configuration: position.configuration,
    report, observations: evidence,
  }, (_, field) => typeof field === 'bigint' ? field.toString() : field, 2));
}
main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
