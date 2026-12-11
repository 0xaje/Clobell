import {NextResponse} from 'next/server';
import evidence from '@/evidence/market-data/borrowing-preview.json';

export function GET() {
  return new NextResponse(JSON.stringify(evidence,null,2)+'\n',{
    headers:{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="clobell-borrowing-snapshot.json"'},
  });
}
