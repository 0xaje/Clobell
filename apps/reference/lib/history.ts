import { createPublicClient, formatUnits, http, parseAbi, parseAbiItem } from 'viem';
import { ADDRESSES } from './market';

export interface HistoricalSwap {
  transactionHash: string; blockNumber: string; blockHash: string; logIndex: number;
  timestamp: string; amount0Raw: string; amount1Raw: string;
  amount0Usdc: string; amount1Nvdac: string; sqrtPriceX96: string;
  spotUsdcPerToken: string; liquidityRaw: string; tick: number;
}
export interface HistoryResult {
  status: 'available' | 'empty' | 'unavailable'; chainId: 8453; poolAddress: string;
  retrievedAt: string; source: string; eventAbiSource: string;
  coverage: { fromBlock: string | null; toBlock: string | null; toBlockHash: string | null; fromTimestamp: string | null; toTimestamp: string | null; requestedBlocks: number; totalLogs: number; returnedLogs: number; truncated: boolean; finalized: false };
  records: HistoricalSwap[]; error?: string; limitations: string[];
}
const event=parseAbiItem('event Swap(address indexed sender,address indexed recipient,int256 amount0,int256 amount1,uint160 sqrtPriceX96,uint128 liquidity,int24 tick)');
const identityAbi=parseAbi(['function token0() view returns (address)','function token1() view returns (address)','function factory() view returns (address)']);
const SPAN=2000n;
const MAX_RECORDS=40;
const iso=(n:bigint)=>new Date(Number(n)*1000).toISOString();
let cached:HistoryResult|undefined;
let running:Promise<HistoryResult>|undefined;

/** Recent genuine Swap logs, never a synthetic series or a reference-price comparison. */
export async function getHistoricalSwaps():Promise<HistoryResult> {
  if(cached && Date.now()-Date.parse(cached.retrievedAt)<30000)return cached;
  if(running)return running;
  running=readHistory().then(result=>{if(result.status!=='unavailable')cached=result;return result;}).finally(()=>{running=undefined;});
  return running;
}
async function readHistory():Promise<HistoryResult> {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),18000);
  const client=createPublicClient({transport:http(process.env.BASE_RPC_URL||'https://mainnet.base.org',{timeout:6000,retryCount:0,fetchOptions:{signal:controller.signal}})});
  const result:HistoryResult={status:'unavailable',chainId:8453,poolAddress:ADDRESSES.pool,retrievedAt:new Date().toISOString(),source:'Base mainnet RPC eth_getLogs; verified Aerodrome Slipstream Swap events',eventAbiSource:'https://github.com/aerodrome-finance/slipstream/blob/main/contracts/core/interfaces/pool/ICLPoolEvents.sol',coverage:{fromBlock:null,toBlock:null,toBlockHash:null,fromTimestamp:null,toTimestamp:null,requestedBlocks:Number(SPAN),totalLogs:0,returnedLogs:0,truncated:false,finalized:false},records:[],limitations:['One pool and a bounded recent 2000-block window only; not complete market history.','Newest 40 events returned. Signed amounts are changes to pool balances, not wallet balances.','Price is the post-swap pool spot in USDC per raw NVDAc token, not a USD reference price or guaranteed execution price.','No historical Clobell action, prevented loss, liquidation or oracle divergence is implied.','Recent blocks are not finalized and can reorganize. Results may be cached for 30 seconds with their original retrieval timestamp.']};
  try {
    if(await client.getChainId()!==8453)throw new Error('Wrong network');
    const head=await client.getBlock();
    const start=head.number>=SPAN-1n?head.number-SPAN+1n:0n;
    const [token0,token1,factory,first]=await Promise.all([
      client.readContract({address:ADDRESSES.pool,abi:identityAbi,functionName:'token0',blockNumber:head.number}),
      client.readContract({address:ADDRESSES.pool,abi:identityAbi,functionName:'token1',blockNumber:head.number}),
      client.readContract({address:ADDRESSES.pool,abi:identityAbi,functionName:'factory',blockNumber:head.number}),
      client.getBlock({blockNumber:start})]);
    if(token0.toLowerCase()!==ADDRESSES.usdc.toLowerCase()||token1.toLowerCase()!==ADDRESSES.token.toLowerCase()||factory.toLowerCase()!==ADDRESSES.factory.toLowerCase())throw new Error('Pool identity mismatch');
    result.coverage={...result.coverage,fromBlock:start.toString(),toBlock:head.number.toString(),toBlockHash:head.hash,fromTimestamp:iso(first.timestamp),toTimestamp:iso(head.timestamp)};
    const ranges=[];
    for(let from=start;from<=head.number;from+=500n)ranges.push({fromBlock:from,toBlock:from+499n<head.number?from+499n:head.number});
    const batches=await Promise.all(ranges.map(range=>client.getLogs({address:ADDRESSES.pool,event,...range,strict:true})));
    const logs=batches.flat().filter(log=>!log.removed);
    if(logs.length>20000)throw new Error('Unexpected log volume');
    logs.sort((a,b)=>a.blockNumber===b.blockNumber?b.logIndex-a.logIndex:a.blockNumber>b.blockNumber?-1:1);
    const selected=logs.slice(0,MAX_RECORDS);
    const blocks=new Map<string,{hash:string;timestamp:bigint}>();
    blocks.set(head.number.toString(),{hash:head.hash,timestamp:head.timestamp});
    const needed=[...new Set(selected.map(log=>log.blockNumber.toString()))].filter(n=>!blocks.has(n));
    // At most four concurrent block lookups, bounded to the selected records.
    for(let i=0;i<needed.length;i+=4){
      if(controller.signal.aborted)throw new Error('Deadline');
      await Promise.all(needed.slice(i,i+4).map(async number=>{const b=await client.getBlock({blockNumber:BigInt(number)});blocks.set(number,{hash:b.hash,timestamp:b.timestamp});}));
    }
    const records=selected.map(log=>{
      const block=blocks.get(log.blockNumber.toString())!;
      if(block.hash!==log.blockHash||log.args.sqrtPriceX96<=0n)throw new Error('Reorganized or invalid event');
      const args=log.args;
      return {transactionHash:log.transactionHash,blockNumber:log.blockNumber.toString(),blockHash:log.blockHash,logIndex:log.logIndex,timestamp:iso(block.timestamp),amount0Raw:args.amount0.toString(),amount1Raw:args.amount1.toString(),amount0Usdc:formatUnits(args.amount0,6),amount1Nvdac:formatUnits(args.amount1,8),sqrtPriceX96:args.sqrtPriceX96.toString(),spotUsdcPerToken:formatUnits((2n**192n)*100n*(10n**18n)/(args.sqrtPriceX96*args.sqrtPriceX96),18),liquidityRaw:args.liquidity.toString(),tick:args.tick};
    });
    // Verify the pinned head still has the same hash before returning its historical window.
    if((await client.getBlock({blockNumber:head.number})).hash!==head.hash)throw new Error('Reorganized head');
    result.records=records;result.status=records.length?'available':'empty';
    result.coverage.totalLogs=logs.length;result.coverage.returnedLogs=records.length;result.coverage.truncated=logs.length>records.length;
    result.retrievedAt=new Date().toISOString();
    return result;
  }catch{
    result.records=[];result.status='unavailable';result.error=controller.signal.aborted?'Historical retrieval exceeded its 18-second deadline. No substitute records were used.':'Historical RPC retrieval or identity validation failed. No substitute records were used.';
    return result;
  }finally{clearTimeout(timer);}
}
