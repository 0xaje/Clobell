import { createPublicClient, formatUnits, http, parseAbi, parseUnits, type Address } from 'viem';
import { base } from 'viem/chains';
import type { SourceObservation, MarketSnapshot, FeedData, TokenData, PoolData, QuoteData } from './market-types';

export const ADDRESSES = {
  token: '0xb20000000000000000000078ee7ce2fE4908108C',
  usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  pool: '0x853F5f1B92b16714Fe6CDA67CAad0856B83C7ab9',
  factory: '0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef',
  quoter: '0x514c8B5f54112481E28028F1166Bd78501089259',
  reference: '0x04689a41629776563E6822F76f2e57D148d28513',
  usdcFeed: '0x7e860098F58bBFC8648a4311b374B1D669a2bc6B',
  registry: '0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD',
  sequencer: '0xBCF85224fc0756B9Fa45aA7892530B47e10b6433',
} as const;
const tokenAbi = parseAbi(['function name() view returns (string)','function symbol() view returns (string)','function decimals() view returns (uint8)','function totalSupply() view returns (uint256)','function uiMultiplier() view returns (uint256)']);
const feedAbi = parseAbi(['function decimals() view returns (uint8)','function description() view returns (string)','function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)']);
const poolAbi = parseAbi(['function token0() view returns (address)','function token1() view returns (address)','function factory() view returns (address)','function tickSpacing() view returns (int24)','function fee() view returns (uint24)','function liquidity() view returns (uint128)','function slot0() view returns (uint160,int24,uint16,uint16,uint16,bool)']);
const quoterAbi = parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,int24 tickSpacing,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)']);
const registryAbi = parseAbi(['function getOracleParams(address) view returns (uint256,bool)']);
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const iso=(seconds:bigint)=>new Date(Number(seconds)*1000).toISOString();
export function validateAmount(amount:string):bigint {
  if (!/^(?:0|[1-9]\d{0,4})(?:\.\d{1,8})?$/.test(amount)) throw new Error('Enter a decimal token amount with at most eight decimal places.');
  const raw=parseUnits(amount,8);
  if(raw<1n || raw>10000n*100000000n) throw new Error('Amount must be between 0.00000001 and 10000 NVDAc.');
  return raw;
}
export async function getMarketSnapshot(
  amount = '1', pinnedBlock?: bigint, { includeIssuerMetadata = true, allowPublicFailover = false } = {},
): Promise<MarketSnapshot> {
  const primary = process.env.BASE_RPC_URL || base.rpcUrls.default.http[0];
  const snapshot = await readMarketSnapshot(amount, pinnedBlock, includeIssuerMetadata, primary, 'Base mainnet RPC', allowPublicFailover);
  if (!allowPublicFailover) return snapshot;
  const sources = [snapshot.network, snapshot.token, snapshot.reference, snapshot.usdc, snapshot.pool, snapshot.sequencer, snapshot.quote];
  if (snapshot.network.status === 'available' && !sources.some(source => source.status === 'unavailable')) return snapshot;

  const alternate = 'https://base.drpc.org';
  if (primary === alternate) return snapshot;
  return readMarketSnapshot(amount, pinnedBlock, includeIssuerMetadata, alternate, 'dRPC Base mainnet', true);
}

async function readMarketSnapshot(
  amount: string, pinnedBlock: bigint | undefined, includeIssuerMetadata: boolean,
  rpcUrl: string, provider: string, bounded: boolean,
): Promise<MarketSnapshot> {
  const amountRaw=validateAmount(amount);
  const retrievedAt=new Date().toISOString();
  const client=createPublicClient({
    chain: base,
    // These reads target the same block. Aggregate them before sending to the RPC.
    batch: { multicall: true },
    transport: http(rpcUrl, {
      timeout: 4500, retryCount: bounded ? 0 : 1, retryDelay: 250,
      fetchOptions: bounded ? { signal: AbortSignal.timeout(5000) } : undefined,
    }),
  });
  let blockNumber:bigint|undefined; let blockHash:string|undefined; let blockTime:bigint|undefined;
  const source=`${provider} (eth_call pinned to block)`;
  const empty=<T>(name:string,address?:string,maxAgeSeconds=120):SourceObservation<T>=>({status:'unavailable',source:name,address,chainId:8453,retrievedAt,maxAgeSeconds,data:null});
  const result:MarketSnapshot={asset:'NVDAc',chainId:8453,requestedAmount:formatUnits(amountRaw,8),retrievedAt,network:empty(source),token:empty(source,ADDRESSES.token),reference:empty('Chainlink Coinbase NVDA 24/5',ADDRESSES.reference,86400),usdc:empty('Chainlink USDC / USD',ADDRESSES.usdcFeed,86400),pool:empty('Aerodrome Slipstream Gauges V3',ADDRESSES.pool),quote:empty('Aerodrome Slipstream V3 Quoter eth_call',ADDRESSES.quoter,30),issuerApi:empty('https://api.coinbase.com/v1/tokenized-stocks?page_size=500',undefined,86400),sequencer:empty('Chainlink Base sequencer uptime',ADDRESSES.sequencer),session:{state:'UNKNOWN',reason:'An authoritative exchange calendar is not yet integrated. No calendar-based healthy state is inferred.'},limitations:['Single verified pool, not an aggregate best-execution route.','Quote includes pool trading fee and price impact, excludes gas and MEV, and is not guaranteed execution.','24/5 NAV already includes the issuer multiplier; do not multiply it again.','Read-only public data does not establish a partnership or issuer creditworthiness.','Authoritative market-session calendar is not yet verified; session remains UNKNOWN.']};
  function fill<T>(obs:SourceObservation<T>,data:T,observed=blockTime):SourceObservation<T>{
    const age=observed===undefined?undefined:(pinnedBlock===undefined ? Math.floor(Date.now()/1000) : Number(blockTime))-Number(observed);
    return {...obs,data,blockNumber:blockNumber?.toString(),blockHash,observedAt:observed===undefined?undefined:iso(observed),ageSeconds:age,status:age===undefined||age < -5?'unavailable':age>obs.maxAgeSeconds?'stale':'available'};
  }
  const safe=async<T>(obs:SourceObservation<T>,fn:()=>Promise<SourceObservation<T>>):Promise<SourceObservation<T>>=>{try{return await fn();}catch{return {...obs,error:'Source query or validation failed; no substitute data used.'};}};
  const issuerTask=pinnedBlock!==undefined || !includeIssuerMetadata
    ? Promise.resolve({...result.issuerApi,error:pinnedBlock!==undefined ? 'HTTP metadata is not historically pinned.' : 'Issuer HTTP metadata was skipped for the policy calculation.'})
    : safe(result.issuerApi,async()=>{
    const response=await fetch(result.issuerApi.source,{signal:AbortSignal.timeout(6000),cache:'no-store'});
    if(!response.ok)throw new Error('Issuer API unavailable');
    const json=await response.json() as {tokens?:Record<string,unknown>[]};
    const token=json.tokens?.find(t=>typeof t.contract_address==='string'&&same(t.contract_address,ADDRESSES.token));
    if(!token)throw new Error('Token not in issuer response');
    return {...result.issuerApi,status:'available',data:token,observedAt:typeof token.nav_price_updated_at==='string'?token.nav_price_updated_at:undefined};
  });
  try {
    if(await client.getChainId()!==8453)throw new Error('Wrong chain');
    let block=await client.getBlock(pinnedBlock===undefined ? {blockTag:'latest'} : {blockNumber:pinnedBlock});
    if (bounded && pinnedBlock === undefined) {
      const now = BigInt(Math.floor(Date.now() / 1000));
      // Some Base RPC heads are slightly ahead of the request clock.
      // Read an earlier block rather than treating future-dated evidence as current.
      if (block.timestamp > now && block.timestamp <= now + 5n && block.number > 30n) {
        block = await client.getBlock({ blockNumber: block.number - 30n });
      }
      if (block.timestamp > BigInt(Math.floor(Date.now() / 1000))) throw new Error('Base head is ahead of the request clock.');
    }
    blockNumber=block.number;blockHash=block.hash;blockTime=block.timestamp;
    result.network=fill(result.network,{blockNumber:block.number.toString(),blockHash:block.hash,blockTimestamp:iso(block.timestamp)});
  }catch{result.network.error='Base chain identity or block query unavailable.';result.issuerApi=await issuerTask;return result;}
  const readFeed=async(address:Address,expected:string,obs:SourceObservation<FeedData>,denomination:FeedData['denomination'])=>safe(obs,async()=>{
    const [decimals,description,round]=await Promise.all([client.readContract({address,abi:feedAbi,functionName:'decimals',blockNumber}),client.readContract({address,abi:feedAbi,functionName:'description',blockNumber}),client.readContract({address,abi:feedAbi,functionName:'latestRoundData',blockNumber})]);
    if(decimals!==8||description!==expected||round[1]<=0n||round[3]===0n||round[3]>blockTime!||round[4]<round[0])throw new Error('Invalid feed');
    return fill(obs,{answerRaw:round[1].toString(),decimals,price:formatUnits(round[1],decimals),denomination,roundId:round[0].toString(),updatedAtSeconds:round[3].toString(),description},round[3]);
  });
  const tokenTask=safe<TokenData>(result.token,async()=>{
    const address=ADDRESSES.token;
    const [name,symbol,decimals,totalSupply,multiplier,params,usdcDecimals]=await Promise.all([
      client.readContract({address,abi:tokenAbi,functionName:'name',blockNumber}),client.readContract({address,abi:tokenAbi,functionName:'symbol',blockNumber}),client.readContract({address,abi:tokenAbi,functionName:'decimals',blockNumber}),client.readContract({address,abi:tokenAbi,functionName:'totalSupply',blockNumber}),client.readContract({address,abi:tokenAbi,functionName:'uiMultiplier',blockNumber}),client.readContract({address:ADDRESSES.registry,abi:registryAbi,functionName:'getOracleParams',args:[address],blockNumber}),client.readContract({address:ADDRESSES.usdc,abi:tokenAbi,functionName:'decimals',blockNumber})]);
    if(name!=='NVIDIA Corporation'||symbol!=='NVDAc'||decimals!==8||usdcDecimals!==6||totalSupply<=0n||multiplier<=0n||params[0]!==multiplier)throw new Error('Token validation failed');
    return fill(result.token,{name,symbol,decimals,totalSupplyRaw:totalSupply.toString(),multiplierWad:multiplier.toString(),registryMultiplierWad:params[0].toString(),oraclePaused:params[1]});
  });
  const poolTask=safe<PoolData>(result.pool,async()=>{
    const address=ADDRESSES.pool;
    const [token0,token1,factory,tickSpacing,fee,liquidity,slot]=await Promise.all([
      client.readContract({address,abi:poolAbi,functionName:'token0',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'token1',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'factory',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'tickSpacing',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'fee',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'liquidity',blockNumber}),client.readContract({address,abi:poolAbi,functionName:'slot0',blockNumber})]);
    if(!same(token0,ADDRESSES.usdc)||!same(token1,ADDRESSES.token)||!same(factory,ADDRESSES.factory)||tickSpacing!==10||slot[0]<=0n||liquidity<=0n||!slot[5])throw new Error('Pool validation failed');
    const spotWad=(2n**192n)*100n*(10n**18n)/(slot[0]*slot[0]);
    return fill(result.pool,{token0,token1,tickSpacing,feeMillionths:fee,liquidityRaw:liquidity.toString(),sqrtPriceX96:slot[0].toString(),spotUsdcPerToken:formatUnits(spotWad,18)});
  });
  const sequencerTask=safe(result.sequencer,async()=>{
    const r=await client.readContract({address:ADDRESSES.sequencer,abi:feedAbi,functionName:'latestRoundData',blockNumber});
    if((r[1]!==0n&&r[1]!==1n)||r[2]===0n||r[2]>blockTime!||r[3]>blockTime!)throw new Error('Invalid sequencer status');
    // Status feeds change on transitions; old startedAt is not a missed price heartbeat.
    return fill(result.sequencer,{up:r[1]===0n,recoveryAtSeconds:r[2].toString(),updatedAtSeconds:r[3].toString(),roundId:r[0].toString()});
  });
  [result.token,result.pool,result.reference,result.usdc,result.issuerApi,result.sequencer]=await Promise.all([tokenTask,poolTask,readFeed(ADDRESSES.reference,'Coinbase NVDA',result.reference,'USD/token'),readFeed(ADDRESSES.usdcFeed,'USDC / USD',result.usdc,'USD/USDC'),issuerTask,sequencerTask]);
  if(result.token.status==='available'&&result.pool.status==='available') result.quote=await safe<QuoteData>(result.quote,async()=>{
    const {result:q}=await client.simulateContract({address:ADDRESSES.quoter,abi:quoterAbi,functionName:'quoteExactInputSingle',args:[{tokenIn:ADDRESSES.token,tokenOut:ADDRESSES.usdc,amountIn:amountRaw,tickSpacing:result.pool.data!.tickSpacing,sqrtPriceLimitX96:0n}],blockNumber});
    if(q[0]<=0n)throw new Error('Empty quote');
    return fill(result.quote,{amountInRaw:amountRaw.toString(),amountIn:formatUnits(amountRaw,8),amountOutRaw:q[0].toString(),amountOutUsdc:formatUnits(q[0],6),ticksCrossed:q[2],gasEstimate:q[3].toString(),sqrtPriceAfterX96:q[1].toString(),execution:'read-only quotation; no trade executed'});
  });
  if(result.token.data?.oraclePaused){result.reference.status='unavailable';result.reference.error='Issuer oracle registry is paused.';}
  return result;
}



