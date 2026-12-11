import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
export const metadata: Metadata={title:'Clobell | Closing Bell',description:'Verifiable tokenized-equity risk observations and programmable policy research on Base.'};
export default function Layout({children}:{children:React.ReactNode}) {
 return <html lang="en"><body>
  <a className="skip-link" href="#main">Skip to content</a>
  <header className="masthead container"><Link href="/" className="wordmark" aria-label="Clobell home">Clobell</Link>
   <nav aria-label="Main navigation">
    <Link href="/risk">Risk terminal</Link>
    <Link href="/borrowing-preview">Borrowing preview</Link>
    <Link href="/vault">Vault</Link>
    <Link href="/policy">Onchain policy</Link>
    <Link href="/#stocks">Stocks</Link>
    <Link href="/developers">Developers</Link>
   </nav>
  </header>{children}
  <footer className="container footer">
   <span>Closing Bell. Experimental risk research.</span>
   <nav aria-label="Footer navigation"><Link href="/policy">Onchain policy</Link><Link href="/methodology">How it works</Link></nav>
  </footer>
 </body></html>;
}

