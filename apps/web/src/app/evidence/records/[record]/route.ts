import { RECORD_FILES } from '@/lib/evidence';

export function generateStaticParams() {
  return RECORD_FILES.map(({ name }) => ({ record: name }));
}

export const dynamicParams = false;

export async function GET(_request: Request, { params }: { params: Promise<{ record: string }> }) {
  const { record } = await params;
  const file = RECORD_FILES.find(({ name }) => name === record);
  if (!file) return new Response(null, { status: 404 });

  return new Response(JSON.stringify(file.data, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
