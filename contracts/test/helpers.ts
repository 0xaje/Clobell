import { daysFromCivil, etWallToUtc, NYSE_CALENDAR } from '../../packages/sdk/src/calendar.ts';

export const WAD = 10n ** 18n;
export const usd = (x: number) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;
export const e8 = (x: number) => BigInt(Math.round(x * 1e8));

export const et = (y: number, m: number, d: number, hh: number, mm = 0) => etWallToUtc(daysFromCivil(y, m, d), hh * 60 + mm);

export function calendarArgs(): [bigint[], number[]] {
  const days: bigint[] = [];
  const statuses: number[] = [];
  for (const [iso, v] of Object.entries(NYSE_CALENDAR)) {
    const [y, m, d] = iso.split('-').map(Number);
    days.push(BigInt(daysFromCivil(y, m, d)));
    statuses.push(v.status);
  }
  return [days, statuses];
}

export const DEFAULT_ONCHAIN_PARAMS = {
  annualVolBps: 6000,
  capSigmaMultipleX100: 250,
  minCapBps: 150,
  maxCapBps: 2500,
  liveBandBps: 30,
  spotTwapAlertBps: 250,
  dispersionAlertBps: 200,
  liquidityDropAlertBps: 5000,
  sustainedDivergenceBps: 300,
  sustainedWindow: 14400,
  sustainedCapExpansionX100: 300,
  heartbeat: 86400,
  heartbeatGrace: 1800,
  cautionConfidence: 70,
  protectionConfidence: 45,
  cautionHaircutBps: 500,
  targetLiquidityUsd: usd(250_000),
  minLiquidityUsd: usd(25_000),
  minSourceLiquidityUsd: usd(100),
} as const;

/** The same parameters in SDK units. */
export const SDK_PARAMS = {
  annualVolBps: 6000,
  capSigmaMultiple: 2.5,
  minCapBps: 150,
  maxCapBps: 2500,
  liveBandBps: 30,
  spotTwapAlertBps: 250,
  dispersionAlertBps: 200,
  liquidityDropAlertBps: 5000,
  sustainedDivergenceBps: 300,
  sustainedWindowSec: 14400,
  sustainedCapExpansion: 3,
  heartbeatSec: 86400,
  heartbeatGraceSec: 1800,
  cautionConfidence: 70,
  protectionConfidence: 45,
  cautionHaircutBps: 500,
  targetLiquidityUsd: 250_000,
  minLiquidityUsd: 25_000,
  minSourceLiquidityUsd: 100,
};

export const STATES = ['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'] as const;
export const KINDS = ['REGULAR', 'PRE_MARKET', 'POST_MARKET', 'OVERNIGHT', 'WEEKEND', 'HOLIDAY'] as const;
