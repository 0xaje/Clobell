'use client';

import {useState} from 'react';
import Image from 'next/image';
import {stockIcon} from '@/lib/stocks';

export default function StockIcon({symbol}:{symbol:string}) {
  const [failed,setFailed]=useState(false);
  return <span className="stock-icon" aria-hidden="true">
    {failed ? <span className="stock-initial">{symbol.slice(0,1)}</span> :
      <Image unoptimized src={stockIcon(symbol)} alt="" width={22} height={22} onError={()=>setFailed(true)}/>}
  </span>;
}
