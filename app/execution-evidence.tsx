import Link from 'next/link';
import {formatUnits} from 'viem';
import {borrowingEvidence, formatUsdc} from '@/lib/borrowing-evidence';
import {readSepoliaEvidence, sepoliaTransactionUrl} from '@/lib/sepolia-evidence';

export default async function ExecutionEvidence() {
  const {firstPolicy, demo, policyDeployment} = await readSepoliaEvidence();
  const deploymentLabels = [
    ['registry-deployment', 'Policy registry deployment'],
    ['consumer-deployment', 'Borrowing guard deployment'],
  ];
  const deployments = deploymentLabels.flatMap(([key, label]) => {
    const receipt = policyDeployment?.transactions.find(item => item.label === key);
    return receipt ? [{label, transactionHash: receipt.hash, blockNumber: receipt.block}] : [];
  });
  const receipts = [
    ...deployments,
    ...(firstPolicy ? [{
      label: 'First risk report publication',
      transactionHash: firstPolicy.publicationTransaction,
      blockNumber: firstPolicy.publicationBlock,
    }] : []),
    ...(demo?.testCollateral ? [{label: `${demo.testCollateral.symbol} test collateral creation`, ...demo.testCollateral}] : []),
    ...(demo?.deployment ? [{label: 'Reference vault deployment', ...demo.deployment}] : []),
    ...(demo?.deposit ? [{label: `Deposit of ${formatUnits(BigInt(demo.deposit.amountRaw),8)} CLNVDT`, ...demo.deposit}] : []),
    ...(demo?.borrow ? [{label: `Borrow of ${formatUsdc(demo.borrow.requestedRaw)} test USDC`, ...demo.borrow}] : []),
    ...(demo?.repay ? [{label: 'Repayment', ...demo.repay}] : []),
  ];
  const pending = [
    !demo?.deployment && 'vault deployment',
    !demo?.deposit && 'collateral deposit',
    !demo?.borrow && 'borrowing',
    !demo?.repay && 'repayment',
  ].filter(Boolean).join(', ');

  return <section id="proof" className="landing-proof container" aria-labelledby="execution-title">
    <h2 id="execution-title">Verify the evidence</h2>
    <div className="execution-evidence">
      <div>
        <h3>Historical Base mainnet</h3>
        <p>NVDAc observations from block {borrowingEvidence.market.network.blockNumber}. The borrowing decisions use a read-only check against historical data.</p>
        <ul>
          <li><Link href="/borrowing-preview">Compare the borrowing decisions</Link></li>
          <li><a href="/api/borrowing-evidence">Read the pinned market data</a></li>
        </ul>
      </div>
      <div>
        <h3>Base Sepolia transactions</h3>
        {receipts.length > 0 && <ul>
          {receipts.map(({label, transactionHash, blockNumber}) => <li key={transactionHash}>
            <a href={sepoliaTransactionUrl(transactionHash)}>{label}</a>
            <small>Confirmed at block {blockNumber}</small>
          </li>)}
        </ul>}
        {demo?.borrow && <p>Read-only rejection for {formatUsdc(demo.borrow.rejected.amountRaw)} USDC. <code>{demo.borrow.rejected.error}</code>.</p>}
        {pending && <p>Confirmed evidence pending for {pending}.</p>}
        <ul>
          <li><Link href="/policy#execution-evidence">Open onchain policy and evidence</Link></li>
          <li><a href="/api/sepolia-evidence">Read the execution evidence JSON</a></li>
        </ul>
      </div>
    </div>
  </section>;
}
