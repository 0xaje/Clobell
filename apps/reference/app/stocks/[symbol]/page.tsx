import Link from 'next/link';
import {notFound} from 'next/navigation';
import {stocks,stockSource} from '@/lib/stocks';
import StockIcon from '../../stock-icon';

export const dynamicParams=false;
export function generateStaticParams(){return stocks.map(({symbol})=>({symbol}));}

export default async function StockPage({params}:{params:Promise<{symbol:string}>}){
 const {symbol}=await params;
 const stock=stocks.find(item=>item.symbol===symbol);
 if(!stock)notFound();
 return <main id="main" className="container">
  <div className="page-title"><div><h1>{stock.symbol}</h1><p>{stock.name} on Base</p></div><StockIcon symbol={stock.symbol}/></div>
  <section className="section prose">
    <h2>{stock.preview?'Explore NVDAc in Clobell':'Base catalog listing'}</h2>
    <p>{stock.preview?'Open the historical borrowing preview or request a fresh market quote.':'Clobell does not calculate borrowing limits or execution quotes for this stock.'}</p>
    {stock.preview&&<p><Link className="button" href="/borrowing-preview">Try Clobell</Link></p>}
    <p><a className="source-link" href={`https://basescan.org/token/${stock.address}`}>Verify the token on BaseScan</a></p>
    <p className="measure">{stock.address}</p>
    <p><a className="source-link" href={stockSource}>Source: Base verified asset list</a></p>
  </section>
  <p><Link href="/#stocks">Browse all listed stocks</Link></p>
 </main>;
}
