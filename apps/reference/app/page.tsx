import Link from 'next/link';
import StockOrbit from './stock-orbit';
import StockIcon from './stock-icon';
import ExecutionEvidence from './execution-evidence';
import {stocks,stockSource} from '@/lib/stocks';
import {borrowingEvidence as evidence,borrowingDifference,formatUsdc,policyPercent} from '@/lib/borrowing-evidence';
import './landing.css';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <main id="main" className="landing">
    <section className="landing-hero">
      <StockOrbit/>
      <div className="landing-intro container">
        <h1>The market closes.<br/>Risk doesn’t.</h1>
        <p>See what market liquidity lets you borrow.</p>
        <div className="landing-actions">
          <Link className="button landing-primary" href="/borrowing-preview">Try Clobell</Link>
          <a className="button quiet" href="#proof">Verify the evidence</a>
        </div>
        <small>No wallet needed</small>
      </div>
    </section>

    <section className="landing-dial" aria-labelledby="close-title">
      <div className="dial-rings" aria-hidden="true"/>
      <div className="container dial-copy">
        <h2 id="close-title">What changes after the close?</h2>
        <p>A position can pass the collateral check while the market lacks the liquidity to exit it within policy.</p>
      </div>
    </section>

    <section className="landing-demo" id="comparison" aria-labelledby="demo-title">
      <div className="liquidity-depth" aria-hidden="true"/>
      <div className="container">
        <h2 id="demo-title">Would this borrow pass?</h2>
        <div className="prompt-choice">
          {evidence.candidates.map(candidate=> <Link key={candidate.amountRaw} href={`/borrowing-preview#request-${candidate.amountRaw}`}>
            Try {Number(candidate.request).toFixed(2)} USDC <span>View decision</span>
          </Link>)}
        </div>
        <p className="muted">Historical NVDAc snapshot. No wallet needed.</p>
      </div>
    </section>

    <section className="landing-proof container" aria-labelledby="proof-title">
      <h2 id="proof-title">Where the borrowing limit changes</h2>
      <p>Both requests fit the conventional limit. The smaller request passes the liquidity check. The full risk policy blocked new borrowing at this snapshot.</p>
      <dl className="preview-columns">
        <div className="metric"><dt>Conventional limit</dt><dd>{formatUsdc(evidence.conventionalRaw)} USDC</dd></div>
        <div className="metric"><dt>Liquidity-adjusted cap</dt><dd>{formatUsdc(evidence.capRaw)} USDC</dd></div>
        <div className="metric"><dt>Difference</dt><dd>{formatUsdc(borrowingDifference)} USDC</dd></div>
      </dl>
      <div className="landing-evidence">
        <p>Historical Base block {evidence.market.network.blockNumber}. Execution discount limit {policyPercent(evidence.scenario.maxExecutionDiscountBps)}.</p>
        <Link href="/borrowing-preview#stress-assumptions">Inspect evidence and assumptions</Link>
      </div>
    </section>

    <ExecutionEvidence/>

    <section id="stocks" className="landing-proof container" aria-labelledby="stocks-title">
      <h2 id="stocks-title">Explore stocks on Base</h2>
      <p>Only NVDAc is enabled in Clobell’s risk terminal. Browse the other listed assets for contract details.</p>
      <ul className="catalog-links">
        {stocks.map(stock=><li key={stock.symbol}><Link href={`/stocks/${stock.symbol}`}>
          <StockIcon symbol={stock.symbol}/><span>{stock.symbol}</span><small>{stock.name}</small>
        </Link></li>)}
      </ul>
      <a href={stockSource}>View Base’s verified asset list</a>
    </section>

    <section className="landing-proof landing-resources container" aria-labelledby="resources-title">
      <h2 id="resources-title">Explore Clobell</h2>
      <div>
        <Link href="/risk"><strong>Risk terminal</strong><span>Request a fresh NVDAc quote and inspect its inputs.</span></Link>
        <Link href="/policy"><strong>Onchain policy</strong><span>See what the guard checks and whether a report is published.</span></Link>
        <Link href="/methodology"><strong>How the cap is calculated</strong><span>Follow the reference price, stress assumptions, and execution check.</span></Link>
        <Link href="/developers"><strong>Developers</strong><span>Read market and evidence payloads.</span></Link>
      </div>
    </section>
  </main>;
}
