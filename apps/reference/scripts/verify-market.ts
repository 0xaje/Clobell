import { mkdir, writeFile } from 'node:fs/promises';
import { getMarketSnapshot } from '../lib/market';
async function main() {
const snapshot=await getMarketSnapshot(process.argv[2] || '1');
await mkdir('../../evidence/source-verification',{recursive:true});
await writeFile('../../evidence/source-verification/market-rpc-snapshot.json',JSON.stringify(snapshot,null,2)+'\n');
console.log(JSON.stringify(snapshot,null,2));
if([snapshot.network,snapshot.token,snapshot.reference,snapshot.usdc,snapshot.pool,snapshot.quote].some(s=>s.status!=='available'))process.exitCode=1;
}
main().catch(()=>{console.error('Market verification failed.');process.exitCode=1;});
