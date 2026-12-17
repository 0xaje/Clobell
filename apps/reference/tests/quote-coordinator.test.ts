import { afterEach, describe, expect, it, vi } from 'vitest';
import { quoteCoordinator } from '../lib/quote-coordinator';

const owner = 'orphaned-lock-owner';
const hashes = [`0x${'1'.repeat(64)}`, `0x${'2'.repeat(64)}`];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function mockRedis(expiresAt: number) {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'unit-test-token');
  const record = JSON.stringify({ owner, hashes, expiresAt });
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ result: record }));
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, coordinator: quoteCoordinator('publisher', 'borrower', 'intent') };
}

describe('quote publisher lock recovery', () => {
  it('keeps an unexpired authorization intact', async () => {
    const { fetchMock, coordinator } = mockRedis(Math.floor(Date.now() / 1000) + 60);
    const settled = vi.fn();
    expect(await coordinator.recover(settled)).toBe(false);
    expect(settled).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a lock when settlement cannot be verified', async () => {
    const { fetchMock, coordinator } = mockRedis(Math.floor(Date.now() / 1000) - 1);
    expect(await coordinator.recover(async () => false)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears an expired and fully settled lock using its original owner token', async () => {
    const { fetchMock, coordinator } = mockRedis(Math.floor(Date.now() / 1000) - 1);
    fetchMock.mockResolvedValueOnce(Response.json({ result: 1 }));
    const settled = vi.fn(async () => true);
    expect(await coordinator.recover(settled)).toBe(true);
    expect(settled).toHaveBeenCalledExactlyOnceWith(hashes);
    const request = fetchMock.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(request.body)).at(-1)).toBe(owner);
  });
});
