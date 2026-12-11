import {createPublicClient,http,isAddress,parseAbi} from 'viem';
import {ADDRESSES} from './market';
const abi=parseAbi(['function effectivePolicy(address asset) view returns (uint8 state,uint16 maxBorrowBps,uint16 haircutBps,bool valid,uint64 sequence)','function latestReport(address asset) view returns ((uint64 sequence,uint64 observedAt,uint64 validUntil,uint64 sourceBlock,uint64 sourceChainId,uint16 maxBorrowBps,uint16 haircutBps,uint8 state,bytes32 evidenceHash))']);
export async function readPublishedPolicy(){
 const address=process.env.CLOBELL_POLICY_ADDRESS;
 if(!address)return {status:'not-configured' as const,message:'No public deployment is configured. Local contract tests are not Base transactions.'};
 if(!isAddress(address))return {status:'unavailable' as const,message:'Deployment address configuration is invalid.'};
 try{
 const client=createPublicClient({transport:http(process.env.BASE_SEPOLIA_RPC_URL??'https://sepolia.base.org',{timeout:8000,retryCount:1})});
 if(await client.getChainId()!==84532)throw new Error('Wrong chain');
 const block=await client.getBlock();const bytecode=await client.getCode({address,blockNumber:block.number});if(!bytecode||bytecode==='0x')throw new Error('No deployed code');
 const [effective,report]=await Promise.all([client.readContract({address,abi,functionName:'effectivePolicy',args:[ADDRESSES.token],blockNumber:block.number}),client.readContract({address,abi,functionName:'latestReport',args:[ADDRESSES.token],blockNumber:block.number})]);
 return {status:'available' as const,address,chainId:84532,blockNumber:block.number.toString(),blockTimestamp:new Date(Number(block.timestamp)*1000).toISOString(),state:['NORMAL','CAUTION','PROTECTION','REOPENING','UNAVAILABLE'][effective[0]]??'UNAVAILABLE',valid:effective[3],maxBorrowBps:effective[1],haircutBps:effective[2],sequence:effective[4].toString(),report:JSON.parse(JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v)),retrievedAt:new Date().toISOString()};
 }catch{return {status:'unavailable' as const,message:'Configured Base Sepolia policy could not be verified. No substitute report is shown.'};}
}
