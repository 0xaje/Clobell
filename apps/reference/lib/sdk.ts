import type {MarketResponse} from './service';
export async function fetchClobell(baseUrl:string,amount:string,signal?:AbortSignal):Promise<MarketResponse>{
 const url=new URL('/api/market',baseUrl);url.searchParams.set('amount',amount);
 const r=await fetch(url,{signal:signal??AbortSignal.timeout(30000)});
 if(!r.ok)throw new Error(`Clobell HTTP ${r.status}`);
 const data=await r.json() as MarketResponse;
 if(!data.snapshot||!data.assessment||typeof data.evidenceHash!=='string')throw new Error('Invalid Clobell response');
 return data;
}
