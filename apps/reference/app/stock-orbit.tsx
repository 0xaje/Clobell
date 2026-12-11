'use client';

import type {CSSProperties} from 'react';
import {useState,useSyncExternalStore} from 'react';
import Link from 'next/link';
import {stocks} from '@/lib/stocks';
import StockIcon from './stock-icon';

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

export default function StockOrbit() {
  const [paused,setPaused]=useState(false);
  const ready=useSyncExternalStore(subscribe,browserSnapshot,serverSnapshot);
  return <div className="orbit" data-ready={ready} data-paused={paused} aria-label="Tokenized stocks in the Base catalog">
    <div className="orbit-track"/>
    <ul className="orbit-list">
      {stocks.map((stock,index)=> <li className="orbit-node" key={stock.symbol} style={{'--orbit-delay':`-${index*6}s`} as CSSProperties}>
        <Link href={`/stocks/${stock.symbol}`} aria-label={`${stock.symbol} (${stock.name})`}>
          <StockIcon symbol={stock.symbol}/><span>{stock.symbol}</span>
        </Link>
      </li>)}
    </ul>
    {ready&&<button type="button" className="orbit-pause" onClick={()=>setPaused(value=>!value)}>{paused?'Resume orbit':'Pause orbit'}</button>}
  </div>;
}

