import { mkdir, writeFile } from 'node:fs/promises';
import { getHistoricalSwaps } from '../lib/history';
async function main(){
  const result=await getHistoricalSwaps();
  await mkdir('../../evidence/historical-data',{recursive:true});
  await writeFile('../../evidence/historical-data/recent-swaps.json',JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({status:result.status,retrievedAt:result.retrievedAt,coverage:result.coverage,error:result.error},null,2));
  if(result.status==='unavailable')process.exitCode=1;
}
main().catch(()=>{console.error('Historical evidence verification failed.');process.exitCode=1;});
