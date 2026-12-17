import {
  createPublicClient, createWalletClient, formatUnits, getAddress, http, isAddress, isHex,
  keccak256, parseAbi, stringToHex, type Hex,
} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {BorrowingEvidenceUnavailable, collectOperationalBorrowingEvidence} from '../../../lib/borrowing-preview';
import {ADDRESSES} from '../../../lib/market';
import {readVaultConfiguration} from '../../../lib/vault-configuration';
import {quoteIntent, tokenAbi, tokenAmount, vaultAbi, vaultChain, type VaultQuote} from '../../../lib/vault';
import { quoteCoordinator } from '../../../lib/quote-coordinator';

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
const gasLimit = 240_000n;
const maxFeePerGas = 1_000_000_000n;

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
  if (process.env.VERCEL_ENV !== 'preview' || process.env.CLOBELL_REFERENCE_VAULT_PREVIEW !== '1')
    return response(404, 'Live borrowing authorization is unavailable.');
  const deployment=await readVaultConfiguration();
  const key=process.env.CLOBELL_VAULT_PUBLISHER_KEY;
  if (!deployment||!key||!/^0x[0-9a-fA-F]{64}$/.test(key)) return response(503,'Live borrowing authorization is unavailable.');
  if (Number(request.headers.get('Content-Length'))>2_048) return response(400,'Quote request exceeds the supported size.');
  const reader = request.body?.getReader();
  if (!reader) return response(400, 'Quote request body is required.');
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 2048) {
      await reader.cancel();
      return response(400, 'Quote request exceeds the supported size.');
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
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

  const borrower=getAddress(input.account);
  const allowedBorrower = process.env.CLOBELL_PREVIEW_BORROWER;
  if (!allowedBorrower || !isAddress(allowedBorrower) || borrower !== getAddress(allowedBorrower))
    return response(403, 'This wallet is outside the restricted preview.');
  if (amount > 250_000n) return response(400, 'The restricted preview supports up to 0.25 test USDC per request.');
  const intent=quoteIntent(deployment.vault,borrower,amount.toString(),input.timestamp);
  const intentHash=keccak256(stringToHex(intent));
  let coordinator: ReturnType<typeof quoteCoordinator> | undefined;
  let reserved = false;
  let mayHaveBroadcast = false;
  let publicationSettled = false;
  let phase = 'publisher checks';
  try {
    const publisher=privateKeyToAccount(key as Hex);
    const client=createPublicClient({chain:vaultChain,transport:transport()});
    if (await client.getChainId()!==vaultChain.id) return response(503,'The publisher RPC could not verify Base Sepolia.');
    if (!await client.verifyMessage({address:borrower,message:intent,signature:input.signature}).catch(()=>false))
      return response(401,'The signature does not match this wallet and quote request.');
    if (Math.abs(now()-input.timestamp)>90) return response(400, 'The signed request expired.');
    coordinator = quoteCoordinator(publisher.address, borrower, intentHash);
    phase = 'coordinator admission';
    let admission = await coordinator.begin();
    if (admission === 3 && await coordinator.recover(async hashes => {
      const receipts = await Promise.all(hashes.map(hash => client.getTransactionReceipt({hash: hash as Hex}).catch(() => null)));
      return receipts.every(receipt => receipt?.from.toLowerCase() === publisher.address.toLowerCase() &&
        receipt.to?.toLowerCase() === deployment.registry.toLowerCase());
    })) admission = await coordinator.begin();
    if (admission === 2) return response(409, 'This request was already used. Sign a new quote request.');
    if (admission !== 1) return response(429, 'A quote publication is pending. Try again later.');
    reserved = true;

    phase = 'position and market checks';
    const [asset,ltv,positionState,reserve,registry,allowed,emergency,active,nonce,confirmedNonce,gasBalance] = await Promise.all([
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'sourceAsset'}),
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'LTV_BPS'}),
      client.readContract({address:deployment.vault,abi:vaultAbi,functionName:'balances',args:[borrower]}),
      client.readContract({address:deployment.settlement,abi:tokenAbi,functionName:'balanceOf',args:[deployment.vault]}),
      client.readContract({address:deployment.consumer,abi:guardAbi,functionName:'registry'}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'publishers',args:[publisher.address]}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'emergency'}),
      client.readContract({address:deployment.registry,abi:registryAbi,functionName:'latestReport',args:[ADDRESSES.token]}),
      client.getTransactionCount({address:publisher.address,blockTag:'pending'}),
      client.getTransactionCount({address:publisher.address,blockTag:'latest'}),
      client.getBalance({address:publisher.address}),
    ]);
    if (asset.toLowerCase()!==ADDRESSES.token.toLowerCase()||ltv!==5000||registry!==deployment.registry||!allowed||emergency)
      return response(503,'Live borrowing authorization is unavailable under the current vault policy.');
    if (nonce !== confirmedNonce) return response(429, 'The publisher has a pending transaction.');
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
    if (report.observedAt>destinationBlock.timestamp||observed.operationalExpiry-now()<20)
      return response(409,'The quote is too close to expiry. Request a fresh quote.');
    const commitment=await client.readContract({address:deployment.consumer,abi:guardAbi,functionName:'positionEvidenceHash',
      args:[deployment.vault,position,cap,report.evidenceHash]});
    const wallet=createWalletClient({account:publisher,chain:vaultChain,transport:transport()});
    if (fees.maxFeePerGas > maxFeePerGas || gasBalance < 4n * gasLimit * fees.maxFeePerGas)
      return response(503, 'Publisher gas limits prevent this quote.');
    const config={address:deployment.registry,abi:registryAbi,gas:gasLimit,...fees};
    if (await coordinator.prepare() !== 1) return response(429, 'The preview publication budget or cooldown was reached.');
    // Keep the durable lock on ambiguous sends. Verify both nonces on-chain before recovery.
    mayHaveBroadcast = true;
    phase = 'report submission';
    const publication=await wallet.writeContract({...config,functionName:'publish',args:[asset,report],nonce});
    phase = 'position authorization submission';
    const authorization=await wallet.writeContract({...config,functionName:'publishPosition',
      args:[asset,commitment,report.observedAt,report.validUntil,sourceBlock],nonce:nonce+1});
    // Persist both transaction hashes for safe recovery if their receipts are delayed.
    await coordinator.remember([publication,authorization], observed.operationalExpiry).catch(() => undefined);
    phase = 'publication receipt confirmation';
    const receipts=await readPublicationReceipts([publication,authorization],observed.operationalExpiry);
    if (!receipts) {
      console.warn('Clobell quote receipts unavailable before deadline', {publication,authorization});
      return response(409,'The publisher receipts could not be confirmed before the quote expired.');
    }
    publicationSettled = true;
    if (receipts.some(receipt=>receipt.status!=='success')||observed.operationalExpiry-now()<12)
      return response(409,'The authorization failed or expired before confirmation. Request a new quote.');
    const result:VaultQuote={amountRaw:amount.toString(),collateralValueRaw:value.toString(),
      conventionalRaw:observed.conventionalRaw,capRaw:observed.capRaw,marketHash:report.evidenceHash,
      observedAt:observed.observedAt,validUntil:observed.operationalExpiry,sourceBlock:sourceBlock.toString(),
      publicationTransaction:publication,authorizationTransaction:authorization,marketEvidence};
    return Response.json(result,{headers:{'Cache-Control':'no-store'}});
  } catch(error) {
    if (error instanceof BorrowingEvidenceUnavailable) return response(409,error.message);
    console.warn('Clobell private quote failed', {phase,errorType:error instanceof Error ? error.name : 'UnknownError'});
    return response(503,'A fresh quote could not be verified and published from the current market. Try again.');
  } finally {
    if (reserved && (!mayHaveBroadcast || publicationSettled)) await coordinator?.release().catch(() => undefined);
  }
}
