import { createHash } from 'node:crypto';
import { getMarketSnapshot,validateAmount } from './market';
import {assessSnapshot} from './assessment';
import type {MarketSnapshot} from './market-types';
const cache=new Map<string,{at:number;value:MarketSnapshot}>();
const inFlight=new Map<string,Promise<MarketSnapshot>>();
export async function marketResponse(amount:string) {
 validateAmount(amount);
 const now=Date.now();const prior=cache.get(amount);
 let snapshot:MarketSnapshot;let cached=false;
 if(prior&&now-prior.at<10000){snapshot=prior.value;cached=true;}
 else {
  let task=inFlight.get(amount);
  if(!task){if(inFlight.size>=4)throw new Error('BUSY');task=getMarketSnapshot(amount);inFlight.set(amount,task);}
  try{snapshot=await task;if(cache.size>=50)cache.delete(cache.keys().next().value!);cache.set(amount,{at:Date.now(),value:snapshot});}
  finally{inFlight.delete(amount);}
 }
 const assessment=assessSnapshot(snapshot);
 const evidenceHash=`0x${createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')}`;
 return {snapshot,assessment,evidenceHash,cached,servedAt:new Date().toISOString()};
}
export type MarketResponse=Awaited<ReturnType<typeof marketResponse>>;
