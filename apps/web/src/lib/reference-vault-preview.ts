import { getAddress, isAddress } from 'viem';

export function referenceVaultPreviewEnabled() {
  return process.env.VERCEL_ENV === 'preview' && process.env.CLOBELL_REFERENCE_VAULT_PREVIEW === '1';
}

export function referenceQuoteReady() {
  const borrower = process.env.CLOBELL_PREVIEW_BORROWER;
  return referenceVaultPreviewEnabled() && !!borrower && isAddress(borrower)
    && /^0x[\da-f]{64}$/i.test(process.env.CLOBELL_VAULT_PUBLISHER_KEY ?? '')
    && !!(process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL)?.startsWith('https://')
    && !!(process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN);
}

export function referencePreviewBorrower() {
  const account = process.env.CLOBELL_PREVIEW_BORROWER;
  return account && isAddress(account) ? getAddress(account) : null;
}
