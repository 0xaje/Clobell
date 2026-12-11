import {writeFile,mkdir} from 'node:fs/promises';
import {collectBorrowingEvidence} from '../lib/borrowing-preview';

async function main(){
 const evidence=await collectBorrowingEvidence(BigInt(process.argv[2]??'68760210'));
 if(evidence.candidates.some(candidate => !candidate.quote?.data)) throw new Error('A pinned quote is unavailable. Existing historical evidence is preserved.');
 const folder='../../evidence/market-data';
 await mkdir(folder,{recursive:true});
 await writeFile(folder+'/borrowing-preview.json',JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({ conventional:evidence.conventionalRaw, cap:evidence.capRaw,
   candidates:evidence.candidates.map(({request,saleAmount,passes,reasons,discount,quote})=>({request,saleAmount,passes,reasons,discount,output:quote?.data?.amountOutUsdc}))},null,2));
 if(!evidence.candidates[0]?.passes || evidence.candidates[1]?.passes) process.exitCode=1;
}
void main().catch(error=>{console.error(error);process.exitCode=1;});

