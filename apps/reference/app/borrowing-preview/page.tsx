import Link from 'next/link';
import { keccak256, stringToHex } from 'viem';
import {borrowingEvidence as evidence, historicalBorrowingPolicy as policy, borrowingDifference as difference, formatUsdc as usdc, policyPercent as pct} from '@/lib/borrowing-evidence';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';


export default async function BorrowingPreview() {
  const local = await readFile(join(process.cwd(), "../../evidence/test-results/borrowing-preview-local.json"), "utf8")
    .then(text => JSON.parse(text) as {marketHash:string;cases:{result:string}[]}).catch(() => null);
  const {market, scenario, candidates} = evidence;
  const localMatches = local?.marketHash === keccak256(stringToHex(JSON.stringify(evidence,null,2)+'\n'));
  return <main id="main" className="container">
    <div className="page-title"><div>
      <h1>Borrowing preview</h1>
      <p>Two requests against the same NVDAc position. No wallet required.</p>
    </div><Link href="/risk" className="source-link">Open risk terminal</Link></div>
    <p className="preview-banner">Historical snapshot on Base mainnet. These results cannot authorize borrowing.</p>
    <dl className="preview-columns">
      <div className="metric"><dt>Conventional limit</dt><dd>{usdc(evidence.conventionalRaw)} USDC</dd><small>Additional borrowing at the configured {pct(scenario.ltvBps)} LTV</small></div>
      <div className="metric"><dt>Liquidity-adjusted cap</dt><dd>{usdc(evidence.capRaw)} USDC</dd><small>Largest verified passing candidate</small></div>
      <div className="metric"><dt>Difference between tested limits</dt><dd>{usdc(difference)} USDC</dd></div>
    </dl>
    <section className="section">
      <h2>Compare the requests</h2>
      <p>Illustrative position: {scenario.collateral} NVDAc collateral and {scenario.debt} USDC existing debt. Market quotes are real.</p>
      <div className="preview-cases">{candidates.map((candidate, index) => {
        const noSale = candidate.saleAmount === '0';
        return <article className="preview-case" id={`request-${candidate.amountRaw}`} key={candidate.request}>
        <h3>{candidate.request} USDC requested</h3>
        <dl>
          <div className="policy-detail"><dt>Liquidity check</dt><dd className={candidate.passes?'preview-pass':'preview-reject'}>{candidate.passes?'Passed':'Failed'}</dd></div>
          <div className="policy-detail"><dt>Full policy at snapshot</dt><dd className={policy.borrowingAllowed?'preview-pass':'preview-reject'}>{policy.state}. {policy.borrowingAllowed?'Borrowing permitted by asset policy':'Borrowing blocked'}</dd></div>
          <div className="policy-detail"><dt>Conventional collateral check</dt><dd>{BigInt(candidate.amountRaw)<=BigInt(evidence.conventionalRaw)?"Pass":"Fail"}</dd></div>
          <div className="policy-detail"><dt>Debt after borrowing</dt><dd>{candidate.postDebt} USDC</dd></div>
          <div className="policy-detail"><dt>Required stressed sale</dt><dd>{noSale?'No sale required':`${candidate.saleAmount} NVDAc`}</dd></div>
          <div className="policy-detail"><dt>Quoted proceeds</dt><dd>{noSale?'Not applicable':candidate.quote?.data?`${candidate.quote.data.amountOutUsdc} USDC`:'Unavailable'}</dd></div>
          <div className="policy-detail"><dt>Execution discount to pool spot</dt><dd>{noSale?'Not applicable':candidate.discount===null?'Unavailable':pct(candidate.discount)}</dd></div>
        </dl>
        <p>{candidate.passes?(noSale?'This stress scenario requires no collateral sale.':'The quote covers stressed debt repayment within the discount limit.'):candidate.reasons.join(' ')}</p>
        {localMatches&&<p className="muted">Local EVM guard test with a permissive test policy. {local?.cases[index]?.result}.</p>}
      </article>;
      })}</div>
      {!policy.borrowingAllowed&&<p>{policy.reasons.join(' ')}</p>}
    </section>
    <section className="section prose" id="stress-assumptions">
      <h2>Stress assumptions and source</h2>
      <p>{pct(scenario.declineBps)} reference price decline, {pct(scenario.liquidationThresholdBps)} liquidation threshold, {pct(scenario.bonusBps)} bonus and {pct(scenario.closeFactorBps)} close factor. The estimated sale must cover stressed repayment and the execution discount to pool spot must stay at or below {pct(scenario.maxExecutionDiscountBps)}. Quote proceeds include the pool fee and price impact. Gas and MEV are excluded.</p>
      <p>Chain ID {market.chainId}. <a className="source-link" href={'https://basescan.org/block/'+market.network.blockNumber}>Base block {market.network.blockNumber}</a> at {market.network.data?.blockTimestamp}. <a className="source-link" href={'https://basescan.org/address/'+market.pool.address}>Aerodrome NVDAc/USDC pool</a>. Evidence generated {evidence.generatedAt}. Operational authorization is unavailable for this snapshot.</p>
      <p>Clobell trusts an authorized offchain publisher to collect market evidence. The guard checks the published commitment and position binding. A single route and snapshot cannot guarantee future or aggregate liquidation capacity. The comparisons above were verified with read-only Anvil calls.</p>
      <p><a className="source-link" href="/api/borrowing-evidence">Download pinned market evidence</a></p>
      <p><Link className="source-link" href="/policy#execution-evidence">Verify Base Sepolia execution</Link></p>
    </section>
  </main>;
}



