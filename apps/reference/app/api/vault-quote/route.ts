import {
  createPublicClient, createWalletClient, formatUnits, getAddress, http, isAddress, isHex,
  keccak256, parseAbi, stringToHex, type Hex,
} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {BorrowingEvidenceUnavailable, collectOperationalBorrowingEvidence} from '@/lib/borrowing-preview';
import {ADDRESSES} from '@/lib/market';
import {readVaultConfiguration} from '@/lib/vault-configuration';
import {quoteIntent, tokenAbi, tokenAmount, vaultAbi, vaultChain, type VaultQuote} from '@/lib/vault';

export const runtime='nodejs';
const registryAbi=parseAbi([
  'function publishers(address account) view returns (bool)',
  'function emergency() view returns (bool)',
  'function latestReport(address asset) view returns ((uint64 sequence,uint64 observedAt,uint64 validUntil,uint64 sourceBlock,uint64 sourceChainId,uint16 maxBorrowBps,uint16 haircutBps,uint8 state,bytes32 evidenceHash))',
  'function publish(address asset,(uint64 sequence,uint64 observedAt,uint64 validUntil,uint64 sourceBlock,uint64 sourceChainId,uint16 maxBorrowBps,uint16 haircutBps,uint8 state,bytes32 evidenceHash) report)',
  'function publishPosition(address asset,bytes32 commitment,uint64 observedAt,uint64 validUntil,uint64 sourceBlock)',
]);
const guardAbi=parseAbi([
  'function registry() view returns (address)',
  'function positionEvidenceHash(address vault,(address borrower,address asset,uint128 collateralUnits,uint128 collateralValue,uint128 debt,uint16 ltvBps,bytes32 configuration) position,uint128 cap,bytes32 marketHash) view returns (bytes32)',
]);
const transport=()=>http(process.env.BASE_SEPOLIA_RPC_URL,{timeout:6_000,retryCount:1});
const response=(status:number,error:string)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
const now=()=>Math.floor(Date.now()/1_000);
const intents=new Map<string,number>();
let publishing=false;

async function readPublicationReceipts(hashes: readonly Hex[], validUntil: number) {
  const reader = createPublicClient({chain:vaultChain,transport:http(process.env.BASE_SEPOLIA_RPC_URL,{timeout:2_000,retryCount:0})});
  const receipts = new Map<Hex, Awaited<ReturnType<typeof reader.getTransactionReceipt>>>();
  while (now() < validUntil - 8) {
    await Promise.all(hashes.filter(hash => !receipts.has(hash)).map(async hash => {
      const receipt = await reader.getTransactionReceipt({hash}).catch(() => undefined);
      if (receipt) receipts.set(hash, receipt);
    }));
    if (receipts.size === hashes.length) return [...receipts.values()];
    await new Promise<void>(resolve => setTimeout(resolve, 350));
  }
  return null;
}

export async function POST(request:Request) {
  const deployment=await readVaultConfiguration();
  const key=process.env.CLOBELL_VAULT_PUBLISHER_KEY;
  if (!deployment||!key||!/^0x[0-9a-fA-F]{64}$/.test(key)) return response(503,'Live borrowing authorization is unavailable.');
  if (Number(request.headers.get('Content-Length'))>2_048) return response(400,'Quote request exceeds the supported size.');
  const text=await request.text();
  if (text.length>2_048) return response(400,'Quote request exceeds the supported size.');
  let input:Record<string,unknown>;
  let amount:bigint;
  try {
    input=JSON.parse(text);
    if (!input||typeof input.amount!=='string') throw new Error();
    amount=tokenAmount(input.amount,6);
  } catch {return response(400,'Enter a valid test USDC amount.');}
  if (typeof input.account!=='string'||!isAddress(input.account)||typeof input.timestamp!=='number'||
      !Number.isSafeInteger(input.timestamp)||Math.abs(now()-input.timestamp)>90||
      typeof input.signature!=='string'||!isHex(input.signature)||input.signature.length>1_500)
    return response(400,'A fresh wallet signature is required for this quote.');

  if (publishing) return response(429,'Another quote is publishing. Try again in a moment.');
  const borrower=getAddress(input.account);
  const intent=quoteIntent(deployment.vault,borrower,amount.toString(),input.timestamp);
  const intentHash=keccak256(stringToHex(intent));
  for (const [hash,until] of intents) if(until<=now()) intents.delete(hash);
  if (intents.has(intentHash)) return response(409,'This request was already used. Sign a new quote request.');

  const publisher=privateKeyToAccount(key as Hex);
  const client=createPublicClient({chain:vaultChain,transport:transport()});
  publishing=true;
  try {
    if (await client.getChainId()!==vaultChain.id) return response(503,'The publisher RPC could not verify Base Sepolia.');
    if (!await client.verifyMessage({address:borrower,message:intent,signature:input.signature}).catch(()=>false))
      return response(401,'The signature does not match this wallet and quote request.');
    intents.set(intentHash,input.timestamp+91);

    const [asset,ltv,positionState,reserve,registry,allowed,emergency,active,nonce] = await Promise.all([
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'sourceAsset'}),
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'LTV_BPS'}),
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'balances',args:[borrower]}),
      client.readContract({address:deployment.settlement,abi:tokenAbi,functionName:'balanceOf',args:[deployment.vault]}),
      client.readContract({address:deployment.consumer,abi:guardAbi,functionName:'registry'}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'publishers',args:[publisher.address]}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'emergency'}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'latestReport',args:[ADDRESSES.token]}),
      client.getTransactionCount({address:publisher.address,blockTag:'pending'}),
    ]);
    if (asset.toLowerCase()!==ADDRESSES.token.toLowerCase()||ltv!==5000||registry!==deployment.registry||!allowed||emergency)
      return response(503,'Live borrowing authorization is unavailable under the current vault policy.');
    const [collateral,debt,revision]=positionState;
    if(collateral===0n||reserve<amount) return response(409,'Not enough collateral or vault liquidity for this request.');
    const observed=await collectOperationalBorrowingEvidence(collateral,debt,[formatUnits(amount,6)]);
    const value=BigInt(observed.collateralValueRaw);
    const cap=BigInt(observed.capRaw);
    const sourceBlock=BigInt(observed.market.network.blockNumber!);
    const marketEvidence=JSON.stringify(observed,(_,v)=>typeof v==='bigint'?v.toString():v);
    const report={
      sequence:active.sequence+1n,observedAt:BigInt(observed.observedAt),validUntil:BigInt(observed.operationalExpiry),
      sourceBlock,sourceChainId:8453n,maxBorrowBps:observed.assessment.maxLtvBps,
      haircutBps:observed.assessment.haircutBps,state:observed.assessment.state==='NORMAL'?0:1,
      evidenceHash:keccak256(stringToHex(marketEvidence)),
    };
    const [[,,currentRevision],position,fees,destinationBlock]=await Promise.all([
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'balances',args:[borrower]}),
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'position',args:[borrower,value]}),
      client.estimateFeesPerGas(),
      client.getBlock(),
    ]);
    if (currentRevision!==revision||position.collateralUnits!==collateral||position.debt!==debt)
      return response(409,'Your position changed during the quote. Try again.');
    if (report.observedAt>destinationBlock.timestamp||observed.operationalExpiry-now()<17)
      return response(409,'The quote is too close to expiry. Request a fresh quote.');
    const commitment=await client.readContract({address:deployment.consumer,abi:guardAbi,functionName:'positionEvidenceHash',
      args:[deployment.vault,position,cap,report.evidenceHash]});
    const wallet=createWalletClient({account:publisher,chain:vaultChain,transport:transport()});
    const config={address:deployment.registry,abi:registryAbi,gas:240_000n,...fees};
    const publication=await wallet.writeContract({...config,functionName:'publish',args:[asset,report],nonce});
    const authorization=await wallet.writeContract({...config,functionName:'publishPosition',
      args:[asset,commitment,report.observedAt,report.validUntil,sourceBlock],nonce:nonce+1});
    const receipts=await readPublicationReceipts([publication,authorization],observed.operationalExpiry);
    if (!receipts) {
      console.warn('Clobell quote receipts unavailable before deadline', {publication,authorization});
      return response(409,'The publisher receipts could not be confirmed before the quote expired.');
    }
    if (receipts.some(receipt=>receipt.status!=='success')||observed.operationalExpiry-now()<6)
      return response(409,'The authorization failed or expired before confirmation. Request a new quote.');
    const result:VaultQuote={amountRaw:amount.toString(),collateralValueRaw:value.toString(),
      conventionalRaw:observed.conventionalRaw,capRaw:observed.capRaw,marketHash:report.evidenceHash,
      observedAt:observed.observedAt,validUntil:observed.operationalExpiry,sourceBlock:sourceBlock.toString(),
      publicationTransaction:publication,authorizationTransaction:authorization,marketEvidence};
    return Response.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch(error) {
    if (error instanceof BorrowingEvidenceUnavailable) return response(409,error.message);
    return response(503,'A fresh quote could not be verified and published from the current market. Try again.');
  } finally {
    publishing=false;
  }
}
