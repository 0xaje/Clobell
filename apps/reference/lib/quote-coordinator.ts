import { randomUUID } from 'node:crypto';

const beginScript = `
if redis.call('EXISTS', KEYS[2]) == 1 then return 2 end
if redis.call('EXISTS', KEYS[1]) == 1 then return 3 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', 90)
redis.call('SET', KEYS[2], '1', 'EX', 181)
return 1
`;

const prepareScript = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= 24 then return 0 end
if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
if redis.call('INCR', KEYS[2]) == 1 then redis.call('EXPIRE', KEYS[2], 86400) end
redis.call('SET', KEYS[3], '1', 'EX', 20)
redis.call('PERSIST', KEYS[1])
return 1
`;

const releaseScript = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('DEL', KEYS[2])
  return redis.call('DEL', KEYS[1])
end
return 0
`;

const rememberScript = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[2], ARGV[2], 'EX', 86400)
return 1
`;

export function quoteCoordinator(publisher: string, borrower: string, intentHash: string) {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!endpoint?.startsWith('https://') || !token) throw new Error('Quote coordinator is unavailable.');
  const signer = `clobell:sepolia:${publisher.toLowerCase()}`;
  const lock = `${signer}:lock`;
  const publicationKey = `${signer}:publication`;
  const owner = randomUUID();

  async function command(parts: Array<string | number>) {
    const response = await fetch(endpoint!, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(parts),
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('Quote coordinator request failed.');
    const { result, error } = await response.json() as { result: unknown; error?: string };
    if (error) throw new Error('Quote coordinator response was invalid.');
    return result;
  }

  async function evalScript(script: string, keys: string[], ...args: string[]) {
    const result = await command(['EVAL', script, keys.length, ...keys, ...args]);
    if (typeof result !== 'number') throw new Error('Quote coordinator response was invalid.');
    return result;
  }

  return {
    begin: () => evalScript(beginScript, [lock, `${signer}:intent:${intentHash}`], owner),
    prepare: () => evalScript(prepareScript, [lock, `${signer}:budget`, `${signer}:cooldown:${borrower.toLowerCase()}`], owner),
    remember: (hashes: readonly string[], expiresAt: number) => evalScript(rememberScript, [lock, publicationKey], owner, JSON.stringify({ owner, hashes, expiresAt })),
    release: () => evalScript(releaseScript, [lock, publicationKey], owner),
    async recover(settled: (hashes: readonly string[]) => Promise<boolean>) {
      const raw = await command(['GET', publicationKey]);
      if (typeof raw !== 'string') return false;
      const record = JSON.parse(raw) as { owner?: string; hashes?: string[]; expiresAt?: number };
      if (!record.owner || !Array.isArray(record.hashes) || record.hashes.length !== 2 ||
          record.hashes[0] === record.hashes[1] || record.hashes.some(hash => !/^0x[0-9a-f]{64}$/i.test(hash)) ||
          typeof record.expiresAt !== 'number' || !Number.isSafeInteger(record.expiresAt) || record.expiresAt > Date.now() / 1000) return false;
      if (!await settled(record.hashes)) return false;
      return (await evalScript(releaseScript, [lock, publicationKey], record.owner)) === 1;
    },
  };
}
