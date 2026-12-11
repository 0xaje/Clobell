import {NextRequest,NextResponse} from 'next/server';
import {marketResponse} from '@/lib/service';
import {validateAmount} from '@/lib/market';
export const dynamic='force-dynamic';
export async function GET(request:NextRequest){
 const amount=request.nextUrl.searchParams.get('amount')??'1';
 try{validateAmount(amount);}catch{return NextResponse.json({error:'INVALID_AMOUNT',message:'Use 0.00000001 to 10000 NVDAc, with at most eight decimal places.'},{status:400});}
 try{return NextResponse.json(await marketResponse(amount),{headers:{'Cache-Control':'no-store'}});}
 catch(e){const busy=e instanceof Error&&e.message==='BUSY';return NextResponse.json({error:busy?'BUSY':'UNAVAILABLE',message:busy?'Observation capacity reached. Retry shortly.':'Observation retrieval failed. No substitute data is available.'},{status:busy?429:503,headers:{'Retry-After':'10','Cache-Control':'no-store'}});}
}
