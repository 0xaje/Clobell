import {readSepoliaEvidence} from '@/lib/sepolia-evidence';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await readSepoliaEvidence(), {
    headers: {'Cache-Control': 'no-store'},
  });
}
