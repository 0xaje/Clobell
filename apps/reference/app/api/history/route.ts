import { NextResponse } from 'next/server';
import { getHistoricalSwaps } from '@/lib/history';
export const dynamic='force-dynamic';
export async function GET(){
  const result=await getHistoricalSwaps();
  return NextResponse.json(result,{status:result.status==='unavailable'?503:200,headers:{'Cache-Control':'no-store'}});
}
