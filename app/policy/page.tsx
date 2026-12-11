import Link from 'next/link';
import {readPublishedPolicy} from '@/lib/policy';
import {readSepoliaEvidence, sepoliaTransactionUrl as tx} from '@/lib/sepolia-evidence';
import {formatUsdc} from '@/lib/borrowing-evidence';
export const dynamic='force-dynamic';
export default async function Policy() {
  const [result, {firstPolicy, demo}] = await Promise.all([readPublishedPolicy(), readSepoliaEvidence()]);
  return <main id="main" className="container">
    <div className="page-title">
      <div><h1>Onchain policy</h1><p>Read the current policy and verify past executions on Base Sepolia.</p></div>
      <Link className="button quiet" href="/policy">Read again</Link>
    </div>
    {result.status==='available'?<section className="section">
      <h2>{result.state}</h2>
      <p>Base Sepolia, chain 84532. {result.valid?'Report valid at the queried block.':'Report invalid or expired at the queried block.'}</p>
      <p><a className="source-link" href={`https://sepolia.basescan.org/address/${result.address}`}>{result.address}</a></p>
      <p>Queried block {result.blockNumber} at {result.blockTimestamp}. Report validity must be checked again at execution time.</p>
      <details><summary>View report fields</summary><pre>{JSON.stringify(result,null,2)}</pre></details>
    </section>:<section className="empty">
      <h2>{result.status==='not-configured'?'No public deployment configured':'Policy unavailable'}</h2><p>{result.message}</p>
    </section>}
    <section className="section prose" id="execution-evidence">
      <h2>Base Sepolia execution evidence</h2>
      {firstPolicy&&<p><a className="source-link" href={tx(firstPolicy.publicationTransaction)}>First risk report publication</a>, confirmed at block {firstPolicy.publicationBlock}.</p>}
      {demo?.deployment&&<p><a className="source-link" href={tx(demo.deployment.transactionHash)}>Reference vault deployment</a>. CLNVDT is project-issued test collateral with no equity claim. Its risk inputs use verified Base mainnet NVDAc observations.</p>}
      {demo?.borrow&&<>
        <p><a className="source-link" href={tx(demo.borrow.transactionHash)}>Confirmed borrow</a> of {formatUsdc(demo.borrow.requestedRaw)} test USDC. The conventional limit was {formatUsdc(demo.borrow.conventionalRaw)} USDC and the liquidity-adjusted cap was {formatUsdc(demo.borrow.adjustedRaw)} USDC.</p>
        <p>A read-only call for {formatUsdc(demo.borrow.rejected.amountRaw)} USDC returned <code>{demo.borrow.rejected.error}</code>.</p>
      </>}
      {demo?.repay&&<p><a className="source-link" href={tx(demo.repay.transactionHash)}>Confirmed repayment</a>. Remaining vault debt was {formatUsdc(demo.repay.after.debt)} USDC at block {demo.repay.blockNumber}.</p>}
      {(!demo?.borrow||!demo?.repay)&&<p>Confirmed vault lifecycle evidence is unavailable for {(!demo?.borrow&&!demo?.repay)?'borrowing and repayment':!demo?.borrow?'borrowing':'repayment'}.</p>}
      <p><a className="source-link" href="/api/sepolia-evidence">Read execution evidence JSON</a></p>
    </section>
    <section className="section prose">
      <h2>What the contracts enforce</h2>
      <p>The registry checks publisher authorization, report sequence, bounded parameters, evidence commitment, expiry, and emergency status. The consumer checks effective policy before permitting a risk-increasing action. Repayment and collateral additions remain permitted by the policy interface.</p>
      <p>The experimental vault uses test assets and a prefunded reserve. An authorized publisher supplies offchain observations. The hash binds those observations to the transaction.</p>
      <Link href="/developers" className="source-link">Read the integration interface</Link>
    </section>
  </main>;
}
