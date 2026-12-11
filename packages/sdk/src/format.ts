import type { MarketState, RiskFlag } from './types';

export const STATE_CODES: Record<MarketState, number> = { NORMAL: 0, CAUTION: 1, PROTECTION: 2, REOPENING: 3 };
export const STATE_BY_CODE: MarketState[] = ['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'];

/** Bit positions of risk flags in the on-chain `flags` word. Order is ABI. */
export const FLAG_BITS: RiskFlag[] = [
  'MARKET_CLOSED',
  'REFERENCE_UNAVAILABLE',
  'STALE_REFERENCE',
  'NO_DEX_DATA',
  'SINGLE_VENUE',
  'THIN_LIQUIDITY',
  'LIQUIDITY_WITHDRAWAL',
  'SPOT_TWAP_DEVIATION',
  'CROSS_VENUE_DISPERSION',
  'CAP_BINDING',
  'SUSTAINED_DIVERGENCE',
  'DEX_DISLOCATION',
  'SEQUENCER_DOWN',
  'SEQUENCER_GRACE',
  'REOPENING_WINDOW',
  'MANIPULATION_SUSPECTED',
];

export function encodeFlags(flags: RiskFlag[]): number {
  return flags.reduce((acc, f) => acc | (1 << FLAG_BITS.indexOf(f)), 0);
}

export function decodeFlags(word: number): RiskFlag[] {
  return FLAG_BITS.filter((_, i) => (word >>> i) & 1);
}

/** Bits of the on-chain `actions` byte. */
export const ACTION_BITS = {
  ALLOW_BORROW: 1 << 0,
  ALLOW_WITHDRAW: 1 << 1,
  LIQUIDATE_STANDARD: 1 << 2,
  LIQUIDATE_BAND_GATED: 1 << 3,
  PAUSE_LIQUIDATIONS: 1 << 4,
} as const;

export const FLAG_COPY: Record<RiskFlag, { label: string; tone: 'info' | 'warn' | 'danger' | 'good' }> = {
  MARKET_CLOSED: { label: 'Market closed', tone: 'info' },
  REFERENCE_UNAVAILABLE: { label: 'Reference unavailable', tone: 'danger' },
  STALE_REFERENCE: { label: 'Stale reference', tone: 'danger' },
  NO_DEX_DATA: { label: 'No DEX data', tone: 'warn' },
  SINGLE_VENUE: { label: 'Single venue', tone: 'info' },
  THIN_LIQUIDITY: { label: 'Thin liquidity', tone: 'danger' },
  LIQUIDITY_WITHDRAWAL: { label: 'Liquidity withdrawn', tone: 'danger' },
  SPOT_TWAP_DEVIATION: { label: 'Spot ≠ TWAP', tone: 'danger' },
  CROSS_VENUE_DISPERSION: { label: 'Venues disagree', tone: 'warn' },
  CAP_BINDING: { label: 'Cap binding', tone: 'warn' },
  SUSTAINED_DIVERGENCE: { label: 'Sustained move', tone: 'warn' },
  DEX_DISLOCATION: { label: 'DEX dislocated', tone: 'info' },
  SEQUENCER_DOWN: { label: 'Sequencer down', tone: 'danger' },
  SEQUENCER_GRACE: { label: 'Sequencer grace', tone: 'warn' },
  REOPENING_WINDOW: { label: 'Reopening window', tone: 'info' },
  MANIPULATION_SUSPECTED: { label: 'Manipulation suspected', tone: 'danger' },
};

export const STATE_COPY: Record<MarketState, { title: string; line: string }> = {
  NORMAL: { title: 'Normal', line: 'Reliable data, sufficient depth. Standard operations.' },
  CAUTION: { title: 'Caution', line: 'Uncertainty rising. Borrow against the lower bound, liquidate against the upper.' },
  PROTECTION: { title: 'Protection', line: 'Unreliable evidence. New borrows off, liquidations paused unless the move is proven.' },
  REOPENING: { title: 'Reopening', line: 'The bell is ringing. Reconciling off-hours estimates with the fresh reference.' },
};

export function fmtUsd(v: number | null | undefined, opts: { compact?: boolean; dp?: number } = {}): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (opts.compact && Math.abs(v) >= 1000) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v);
  }
  const dp = opts.dp ?? (Math.abs(v) >= 1000 ? 0 : 2);
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: dp, maximumFractionDigits: dp }).format(v);
}

export function fmtBps(bps: number | null | undefined, opts: { sign?: boolean; dp?: number } = {}): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return '—';
  const pct = bps / 100;
  const s = pct.toFixed(opts.dp ?? (Math.abs(pct) < 10 ? 2 : 1));
  return `${opts.sign && bps > 0 ? '+' : ''}${s}%`;
}

export function fmtDuration(sec: number): string {
  if (!Number.isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${s}s`;
}

export function fmtAgo(sec: number): string {
  return `${fmtDuration(sec)} ago`;
}

export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
