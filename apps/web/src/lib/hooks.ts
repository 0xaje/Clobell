'use client';

import { getSession, nextBell, type SessionInfo } from '@clobell/sdk';
import type { LiveAssetSnapshot } from '@clobell/sdk/onchain';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** Unix seconds, ticking. Null until mounted so SSR and client agree. */
export function useNow(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now() / 1000);
    const id = setInterval(() => setNow(Date.now() / 1000), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export interface LiveSession {
  now: number;
  session: SessionInfo;
  bell: { at: number; kind: 'OPEN' | 'CLOSE' };
}

export function useLiveSession(intervalMs = 1000): LiveSession | null {
  const now = useNow(intervalMs);
  if (now === null) return null;
  const session = getSession(Math.floor(now));
  return { now, session, bell: nextBell(session) };
}

export interface SnapshotBundle {
  generatedAt: number;
  cachedForSec: number;
  rpcHost: string;
  assets: LiveAssetSnapshot[];
  failures: Array<{ symbol: string; error: string }>;
}

/** Live on-chain snapshots from /api/snapshot (server-cached, read-only RPC). */
export function useSnapshots() {
  return useQuery<SnapshotBundle>({
    queryKey: ['snapshots'],
    queryFn: async () => {
      const r = await fetch('/api/snapshot', { cache: 'no-store' });
      if (!r.ok) throw new Error(`Snapshot API returned ${r.status}`);
      return r.json();
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    setMatch(m.matches);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}
