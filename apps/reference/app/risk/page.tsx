import {Suspense} from 'react';
import Terminal from '../terminal';

export default function RiskTerminalPage() {
 return <main id="main" className="container">
   <Suspense fallback={<p className="empty">Loading the risk terminal…</p>}><Terminal/></Suspense>
   <noscript><p><a href="/api/market?amount=1">Read the market JSON response</a>.</p></noscript>
 </main>;
}
