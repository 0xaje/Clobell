import { POST as publishQuote } from '../../../../../reference/app/api/vault-quote/route';
import { referenceQuoteReady } from '@/lib/reference-vault-preview';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!referenceQuoteReady()) {
    return Response.json({ error: 'Live borrowing authorization is unavailable.' }, {
      status: 404, headers: { 'Cache-Control': 'no-store' },
    });
  }
  const previewHost = process.env.VERCEL_URL;
  if (!previewHost || request.headers.get('origin') !== `https://${previewHost}`) {
    return Response.json({ error: 'Use the restricted preview to request a quote.' }, {
      status: 403, headers: { 'Cache-Control': 'no-store' },
    });
  }
  return publishQuote(request);
}
