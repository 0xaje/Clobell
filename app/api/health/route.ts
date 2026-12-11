import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
export function GET(){return NextResponse.json({service:'Clobell',status:'responding',checkedAt:new Date().toISOString(),scope:'Application process only. Market source availability is reported by /api/market.'},{headers:{'Cache-Control':'no-store'}});}
