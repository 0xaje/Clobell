import { ACTION_BITS, type PolicyActions } from '@clobell/sdk';

export function actionBits(a: PolicyActions): number {
  let b = 0;
  if (a.allowNewBorrows) b |= ACTION_BITS.ALLOW_BORROW;
  if (a.allowWithdrawals) b |= ACTION_BITS.ALLOW_WITHDRAW;
  if (a.liquidationMode === 'STANDARD') b |= ACTION_BITS.LIQUIDATE_STANDARD;
  if (a.liquidationMode === 'BAND_GATED') b |= ACTION_BITS.LIQUIDATE_BAND_GATED;
  if (a.pauseLiquidations) b |= ACTION_BITS.PAUSE_LIQUIDATIONS;
  return b;
}

export const bin5 = (n: number) => `0b${n.toString(2).padStart(5, '0')}`;

export function fmtEtTime(unix: number, opts: { date?: boolean; seconds?: boolean } = {}) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: opts.date ? 'short' : undefined,
    month: opts.date ? 'short' : undefined,
    day: opts.date ? 'numeric' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    second: opts.seconds ? '2-digit' : undefined,
    hourCycle: 'h23',
  }).format(new Date(unix * 1000));
}

export function fmtDateShort(unix: number) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' }).format(new Date(unix * 1000));
}

export const fmtNum = (v: number | null | undefined, dp = 0) =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
