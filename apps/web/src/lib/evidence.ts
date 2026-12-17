import { createPublicClient, erc20Abi, http, parseAbi, type Address, type Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
// Records in the repo-root evidence/ folder. They are written by the scripts that
// produced each transaction or check, and are imported here unchanged.
import vaultRecord from '../../../../evidence/transactions/base-sepolia-vault.json';
import firstReport from '../../../../evidence/transactions/base-sepolia-first-risk-report.json';
import registryDeployment from '../../../../evidence/deployments/base-sepolia-registry-consumer.json';
import bytecode from '../../../../evidence/source-verification/sepolia-bytecode-match.json';
import borrowingPreview from '../../../../evidence/market-data/borrowing-preview.json';
import lifecycleVerification from '../../../../evidence/test-results/sepolia-vault-live-lifecycle.json';
import walletTest from '../../../../evidence/test-results/sepolia-wallet-test-2026-12-16.json';

export const SEPOLIA_SCAN = 'https://sepolia.basescan.org';
export const BASE_SCAN = 'https://basescan.org';

export const txUrl = (hash: string) => `${SEPOLIA_SCAN}/tx/${hash}`;
export const addressUrl = (a: string) => `${SEPOLIA_SCAN}/address/${a}`;
export const blockUrl = (b: number | string) => `${SEPOLIA_SCAN}/block/${b}`;
export const mainnetBlockUrl = (b: number | string) => `${BASE_SCAN}/block/${b}`;
export const mainnetAddressUrl = (a: string) => `${BASE_SCAN}/address/${a}`;

const d = vaultRecord.deployment;

/** USDC-style fixed point: 6 decimals. CLNVDT: 8 decimals. */
export const usdc = (raw: string | bigint) => Number(raw) / 1e6;
export const clnvdt = (raw: string | bigint) => Number(raw) / 1e8;

export type Contract = { name: string; role: string; address: Address; kind: 'clobell' | 'token' };

export const CONTRACTS: Contract[] = [
  { name: 'ClobellPolicyRegistry', role: 'Stores publisher-signed risk reports and returns the effective policy after expiry, emergency and revocation checks.', address: d.registry as Address, kind: 'clobell' },
  { name: 'ClobellPolicyConsumer', role: 'Borrowing guard. Applies the haircut once, then the borrow cap; reverts a risk-increasing action the policy does not allow.', address: d.consumer as Address, kind: 'clobell' },
  { name: 'ClobellReferenceVault', role: 'Test lending vault. Every borrow passes through the guard with a liquidity-checked cap.', address: d.vault as Address, kind: 'clobell' },
  { name: 'ClobellSepoliaDemo', role: 'Single-operator contract that publishes the report and borrows in one transaction, so both revert together.', address: d.actor as Address, kind: 'clobell' },
  { name: 'CLNVDT', role: 'Project-issued B20 test collateral, 8 decimals, capped at one unit. No equity claim.', address: d.collateral as Address, kind: 'token' },
  { name: 'Test USDC', role: 'Circle’s Base Sepolia test USDC, used as the vault’s borrowable reserve.', address: d.settlement as Address, kind: 'token' },
];

export type Step = {
  key: string;
  title: string;
  detail: string;
  hash: Hex;
  block: number;
};

const label: Record<string, { title: string; detail: string }> = {
  'registry-deployment': { title: 'Policy registry deployed', detail: 'Owner and publisher roles are separate; reports are sequence-checked and expire.' },
  'publisher-authorization': { title: 'Publisher authorized', detail: 'Only an authorized publisher can write reports for an asset.' },
  'asset-authorization': { title: 'NVDAc enabled', detail: `Base mainnet NVDAc (${short(d.sourceAsset)}) used as the asset identifier on Sepolia.` },
  'consumer-deployment': { title: 'Borrowing guard deployed', detail: 'Bound to the registry; checks every risk-increasing action against the effective policy.' },
};

export const LIFECYCLE: Step[] = [
  ...registryDeployment.transactions.map((t) => ({ key: t.label, ...label[t.label], hash: t.hash as Hex, block: t.block })),
  {
    key: 'first-report',
    title: `First report: ${firstReport.publishedState}`,
    detail: `From Base mainnet block ${firstReport.market.block.toLocaleString('en-US')}: a 1 NVDAc sale quoted ${Number(firstReport.market.executableQuoteUsdc).toFixed(2)} USDC against a $${Number(firstReport.market.referencePriceUsdPerToken).toFixed(2)} reference (${(firstReport.market.executionDiscountToNavBps / 100).toFixed(2)}% below). Borrowing set to 0%.`,
    hash: firstReport.publicationTransaction as Hex,
    block: firstReport.publicationBlock,
  },
  {
    key: 'collateral',
    title: 'CLNVDT test collateral issued',
    detail: 'One capped unit through the Base B20 factory. Stands in for NVDAc; no conversion or redemption.',
    hash: vaultRecord.testCollateral.transactionHash as Hex,
    block: vaultRecord.testCollateral.blockNumber,
  },
  {
    key: 'vault',
    title: 'Reference vault deployed',
    detail: 'One transaction deploys the operator contract, whose constructor deploys the vault wired to the guard.',
    hash: d.transactionHash as Hex,
    block: d.blockNumber,
  },
  {
    key: 'deposit',
    title: `Deposit ${clnvdt(vaultRecord.deposit.amountRaw)} CLNVDT`,
    detail: `Position collateral 0 → ${clnvdt(vaultRecord.deposit.after.collateral)} CLNVDT.`,
    hash: vaultRecord.deposit.transactionHash as Hex,
    block: vaultRecord.deposit.blockNumber,
  },
  {
    key: 'borrow',
    title: `Borrow ${usdc(vaultRecord.borrow.requestedRaw)} test USDC`,
    detail: `The conventional limit was ${usdc(vaultRecord.borrow.conventionalRaw).toFixed(6)} USDC; the published cap allowed ${usdc(vaultRecord.borrow.adjustedRaw)} USDC. Mined five seconds before the quote expired.`,
    hash: vaultRecord.borrow.transactionHash as Hex,
    block: vaultRecord.borrow.blockNumber,
  },
  {
    key: 'repay',
    title: `Repay ${usdc(vaultRecord.borrow.requestedRaw)} test USDC`,
    detail: `Debt back to ${usdc(vaultRecord.repay.after.debt)}; the reserve is restored to ${usdc(vaultRecord.repay.after.reserveUsdc)} test USDC.`,
    hash: vaultRecord.repay.transactionHash as Hex,
    block: vaultRecord.repay.blockNumber,
  },
];

export const REJECTION = {
  block: vaultRecord.borrow.rejected.blockNumber,
  amount: usdc(vaultRecord.borrow.rejected.amountRaw),
  error: vaultRecord.borrow.rejected.error,
  selector: vaultRecord.borrow.rejected.errorData,
  cap: usdc(vaultRecord.borrow.adjustedRaw),
};

export const FIRST_REPORT = firstReport;
export const VAULT_RECORD = vaultRecord;
export const BYTECODE = bytecode;
export const PREVIEW = borrowingPreview;
export const WALLET_TEST_FINAL = walletTest.finalState;
export const WALLET_TEST_STEPS = [
  { key: 'deposit', title: 'Deposit 0.05 CLNVDT' },
  { key: 'borrow', title: 'Borrow 0.25 test USDC' },
  { key: 'repay', title: 'Repay 0.25 test USDC' },
  { key: 'withdraw', title: 'Withdraw 0.05 CLNVDT' },
].map(({ key, title }) => ({ title, ...walletTest.steps[key as 'deposit' | 'borrow' | 'repay' | 'withdraw'].receipt }));

export const RECORD_FILES = [
  { name: 'base-sepolia-vault.json', what: 'Vault deployment, deposit, borrow, repay and the read-only rejection, with before/after state', data: vaultRecord },
  { name: 'base-sepolia-first-risk-report.json', what: 'First published report and the mainnet market inputs behind it', data: firstReport },
  { name: 'base-sepolia-registry-consumer.json', what: 'Registry and guard deployment receipts and role checks', data: registryDeployment },
  { name: 'sepolia-bytecode-match.json', what: 'Deployed runtime bytecode compared with a fresh local compile', data: bytecode },
  { name: 'borrowing-preview.json', what: 'Pinned Base mainnet observations and quotes for the borrowing preview', data: borrowingPreview },
  { name: 'sepolia-vault-live-lifecycle.json', what: 'Independent re-check of the lifecycle receipts and balances', data: lifecycleVerification },
  { name: 'sepolia-wallet-test-2026-12-16.json', what: 'December 16 browser-wallet test receipts, publisher authorization and final balances', data: walletTest },
];

export const evidenceRecordUrl = (name: string) => `/evidence/records/${name}`;

export function short(a: string, n = 4) {
  return `${a.slice(0, 2 + n)}…${a.slice(-n)}`;
}

// ---------------------------------------------------------------------------
// Live read of the deployed registry and vault reserve on Base Sepolia.
// ---------------------------------------------------------------------------

const registryAbi = parseAbi([
  'function effectivePolicy(address asset) view returns (uint8 state, uint16 maxBorrowBps, uint16 haircutBps, bool valid, uint64 sequence)',
  'function latestReport(address asset) view returns ((uint64 sequence,uint64 observedAt,uint64 validUntil,uint64 sourceBlock,uint64 sourceChainId,uint16 maxBorrowBps,uint16 haircutBps,uint8 state,bytes32 evidenceHash))',
  'function emergency() view returns (bool)',
  'function publishers(address) view returns (bool)',
]);

export const POLICY_STATES = ['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING', 'UNAVAILABLE'] as const;
export type PolicyState = (typeof POLICY_STATES)[number];

export type LiveRegistry =
  | {
      ok: true;
      block: number;
      blockTime: number;
      effective: { state: PolicyState; maxBorrowBps: number; haircutBps: number; valid: boolean; sequence: number };
      latest: { sequence: number; observedAt: number; validUntil: number; sourceBlock: number; sourceChainId: number; maxBorrowBps: number; haircutBps: number; state: PolicyState; evidenceHash: Hex };
      emergency: boolean;
      operatorIsPublisher: boolean;
      reserveUsdc: number;
      vaultCollateral: number;
      readAt: string;
    }
  | { ok: false; error: string; readAt: string };

export async function readRegistry(): Promise<LiveRegistry> {
  const readAt = new Date().toISOString();
  try {
    const client = createPublicClient({
      chain: baseSepolia,
      transport: http(process.env.BASE_SEPOLIA_RPC_URL || 'https://sepolia.base.org', { timeout: 8_000, retryCount: 1 }),
    });
    const head = await client.getBlock({ blockTag: 'latest' });
    // Read a few blocks behind the head: public load-balanced RPCs can lag the tip.
    const blockNumber = head.number - 5n;
    const registry = d.registry as Address;
    const asset = d.sourceAsset as Address;
    const [observedBlock, eff, latest, emergency, operatorIsPublisher, reserve, collateral] = await Promise.all([
      client.getBlock({ blockNumber }),
      client.readContract({ address: registry, abi: registryAbi, functionName: 'effectivePolicy', args: [asset], blockNumber }),
      client.readContract({ address: registry, abi: registryAbi, functionName: 'latestReport', args: [asset], blockNumber }),
      client.readContract({ address: registry, abi: registryAbi, functionName: 'emergency', blockNumber }),
      client.readContract({ address: registry, abi: registryAbi, functionName: 'publishers', args: [d.actor as Address], blockNumber }),
      client.readContract({ address: d.settlement as Address, abi: erc20Abi, functionName: 'balanceOf', args: [d.vault as Address], blockNumber }),
      client.readContract({ address: d.collateral as Address, abi: erc20Abi, functionName: 'balanceOf', args: [d.vault as Address], blockNumber }),
    ]);
    return {
      ok: true,
      block: Number(blockNumber),
      blockTime: Number(observedBlock.timestamp),
      effective: { state: POLICY_STATES[eff[0]] ?? 'UNAVAILABLE', maxBorrowBps: eff[1], haircutBps: eff[2], valid: eff[3], sequence: Number(eff[4]) },
      latest: {
        sequence: Number(latest.sequence),
        observedAt: Number(latest.observedAt),
        validUntil: Number(latest.validUntil),
        sourceBlock: Number(latest.sourceBlock),
        sourceChainId: Number(latest.sourceChainId),
        maxBorrowBps: latest.maxBorrowBps,
        haircutBps: latest.haircutBps,
        state: POLICY_STATES[latest.state] ?? 'UNAVAILABLE',
        evidenceHash: latest.evidenceHash,
      },
      emergency,
      operatorIsPublisher,
      reserveUsdc: usdc(reserve),
      vaultCollateral: clnvdt(collateral),
      readAt,
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message.split('\n')[0].slice(0, 160), readAt };
  }
}
