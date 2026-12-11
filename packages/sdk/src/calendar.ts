import type { SessionInfo, SessionKind } from './types';

/**
 * US equity session engine.
 *
 * Coinbase tokenized-stock reference feeds on Base are "24/5": they publish
 * through the overnight, pre-market, regular and post-market sessions from
 * Sunday 20:00 ET to Friday 20:00 ET and hold their last value through
 * weekends and exchange holidays. This module models that schedule
 * deterministically (no Intl/timezone database), using the US daylight
 * saving rule, so the identical logic can run on-chain in MarketCalendar.sol.
 */

const DAY = 86_400;
const HOUR = 3_600;
const MIN = 60;

export const SESSION_TIMES = {
  overnightStart: 20 * 60, // 20:00 ET (previous calendar day)
  preMarketStart: 4 * 60, // 04:00 ET
  regularOpen: 9 * 60 + 30, // 09:30 ET
  regularClose: 16 * 60, // 16:00 ET
  earlyClose: 13 * 60, // 13:00 ET on half days
  postMarketEnd: 20 * 60, // 20:00 ET
  earlyPostMarketEnd: 17 * 60, // 17:00 ET on half days
} as const;

/** Day status codes, shared with the on-chain calendar. */
export const DAY_STATUS = { TRADING: 0, HOLIDAY: 1, EARLY_CLOSE: 2 } as const;

/** NYSE holidays and early closes, 2025–2027 (source: NYSE holiday calendar). */
export const NYSE_CALENDAR: Record<string, { status: 1 | 2; name: string }> = {
  // 2025
  '2025-01-01': { status: 1, name: "New Year's Day" },
  '2025-01-09': { status: 1, name: 'National Day of Mourning' },
  '2025-01-20': { status: 1, name: 'Martin Luther King Jr. Day' },
  '2025-02-17': { status: 1, name: "Washington's Birthday" },
  '2025-04-18': { status: 1, name: 'Good Friday' },
  '2025-05-26': { status: 1, name: 'Memorial Day' },
  '2025-06-19': { status: 1, name: 'Juneteenth' },
  '2025-07-03': { status: 2, name: 'Independence Day (early close)' },
  '2025-07-04': { status: 1, name: 'Independence Day' },
  '2025-09-01': { status: 1, name: 'Labor Day' },
  '2025-11-27': { status: 1, name: 'Thanksgiving Day' },
  '2025-11-28': { status: 2, name: 'Day after Thanksgiving (early close)' },
  '2025-12-24': { status: 2, name: 'Christmas Eve (early close)' },
  '2025-12-25': { status: 1, name: 'Christmas Day' },
  // 2026
  '2026-01-01': { status: 1, name: "New Year's Day" },
  '2026-01-19': { status: 1, name: 'Martin Luther King Jr. Day' },
  '2026-02-16': { status: 1, name: "Washington's Birthday" },
  '2026-04-03': { status: 1, name: 'Good Friday' },
  '2026-05-25': { status: 1, name: 'Memorial Day' },
  '2026-06-19': { status: 1, name: 'Juneteenth' },
  '2026-07-03': { status: 1, name: 'Independence Day (observed)' },
  '2026-09-07': { status: 1, name: 'Labor Day' },
  '2026-11-26': { status: 1, name: 'Thanksgiving Day' },
  '2026-11-27': { status: 2, name: 'Day after Thanksgiving (early close)' },
  '2026-12-24': { status: 2, name: 'Christmas Eve (early close)' },
  '2026-12-25': { status: 1, name: 'Christmas Day' },
  // 2027
  '2027-01-01': { status: 1, name: "New Year's Day" },
  '2027-01-18': { status: 1, name: 'Martin Luther King Jr. Day' },
  '2027-02-15': { status: 1, name: "Washington's Birthday" },
  '2027-03-26': { status: 1, name: 'Good Friday' },
  '2027-05-31': { status: 1, name: 'Memorial Day' },
  '2027-06-18': { status: 1, name: 'Juneteenth (observed)' },
  '2027-07-05': { status: 1, name: 'Independence Day (observed)' },
  '2027-09-06': { status: 1, name: 'Labor Day' },
  '2027-11-25': { status: 1, name: 'Thanksgiving Day' },
  '2027-11-26': { status: 2, name: 'Day after Thanksgiving (early close)' },
  '2027-12-24': { status: 1, name: 'Christmas Day (observed)' },
};

// ── civil date arithmetic (Howard Hinnant's algorithms) ────────────────────

export function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor((yy >= 0 ? yy : yy - 399) / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(z: number): { y: number; m: number; d: number } {
  const zz = z + 719468;
  const era = Math.floor((zz >= 0 ? zz : zz - 146096) / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: m <= 2 ? y + 1 : y, m, d };
}

/** 0 = Sunday … 6 = Saturday. 1970-01-01 was a Thursday. */
export function weekdayOfDays(days: number): number {
  return (((days + 4) % 7) + 7) % 7;
}

function nthSunday(y: number, m: number, n: number): number {
  const first = daysFromCivil(y, m, 1);
  const offset = (7 - weekdayOfDays(first)) % 7;
  return first + offset + (n - 1) * 7;
}

/** US DST: second Sunday of March 02:00 local → first Sunday of November 02:00 local. */
export function isUsDst(utc: number): boolean {
  const { y } = civilFromDays(Math.floor(utc / DAY));
  const start = nthSunday(y, 3, 2) * DAY + 7 * HOUR; // 02:00 EST = 07:00 UTC
  const end = nthSunday(y, 11, 1) * DAY + 6 * HOUR; // 02:00 EDT = 06:00 UTC
  return utc >= start && utc < end;
}

export function etOffsetSec(utc: number): number {
  return isUsDst(utc) ? -4 * HOUR : -5 * HOUR;
}

/** Converts a New York wall-clock (days index + minute of day) to UTC seconds. */
export function etWallToUtc(localDays: number, minuteOfDay: number): number {
  const local = localDays * DAY + minuteOfDay * MIN;
  const tryEdt = local + 4 * HOUR;
  if (isUsDst(tryEdt)) return tryEdt;
  return local + 5 * HOUR;
}

export function isoDay(days: number): string {
  const { y, m, d } = civilFromDays(days);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export type CalendarOverride = Record<string, { status: 1 | 2; name: string }>;

export function dayStatus(days: number, calendar: CalendarOverride = NYSE_CALENDAR): { trading: boolean; early: boolean; name?: string } {
  const wd = weekdayOfDays(days);
  if (wd === 0 || wd === 6) return { trading: false, early: false };
  const entry = calendar[isoDay(days)];
  if (!entry) return { trading: true, early: false };
  if (entry.status === 1) return { trading: false, early: false, name: entry.name };
  return { trading: true, early: true, name: entry.name };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function etLabel(utc: number): string {
  const local = utc + etOffsetSec(utc);
  const days = Math.floor(local / DAY);
  const mins = Math.floor((local - days * DAY) / MIN);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${WEEKDAYS[weekdayOfDays(days)]} ${hh}:${mm} ET`;
}

function postEnd(early: boolean) {
  return early ? SESSION_TIMES.earlyPostMarketEnd : SESSION_TIMES.postMarketEnd;
}

function regularClose(early: boolean) {
  return early ? SESSION_TIMES.earlyClose : SESSION_TIMES.regularClose;
}

export interface SessionOptions {
  calendar?: CalendarOverride;
  reopeningWindowSec?: number;
  regularOpenWindowSec?: number;
}

/**
 * Classifies `now` against the 24/5 schedule and computes the surrounding
 * bell times. All boundaries are inclusive at the start and exclusive at the end.
 */
export function getSession(now: number, opts: SessionOptions = {}): SessionInfo {
  const calendar = opts.calendar ?? NYSE_CALENDAR;
  const reopenWin = opts.reopeningWindowSec ?? 3600;
  const regularWin = opts.regularOpenWindowSec ?? 1800;

  const local = now + etOffsetSec(now);
  const today = Math.floor(local / DAY);
  const minute = Math.floor((local - today * DAY) / MIN);
  const st = dayStatus(today, calendar);

  // Which trading day does this instant belong to?
  let kind: SessionKind;
  let tradingDay: number | null = null;
  if (minute >= SESSION_TIMES.overnightStart || (st.trading && minute >= postEnd(st.early))) {
    // After 20:00 (or after the post-market on a half day): belongs to tomorrow's overnight.
    const tomorrow = dayStatus(today + 1, calendar);
    if (minute >= SESSION_TIMES.overnightStart && tomorrow.trading) {
      kind = 'OVERNIGHT';
      tradingDay = today + 1;
    } else {
      kind = closedKind(today + (minute >= SESSION_TIMES.overnightStart ? 1 : 0), calendar);
    }
  } else if (st.trading) {
    tradingDay = today;
    if (minute < SESSION_TIMES.preMarketStart) kind = 'OVERNIGHT';
    else if (minute < SESSION_TIMES.regularOpen) kind = 'PRE_MARKET';
    else if (minute < regularClose(st.early)) kind = 'REGULAR';
    else kind = 'POST_MARKET';
  } else {
    kind = closedKind(today, calendar);
  }

  const referenceLive = tradingDay !== null;

  // Start of the continuous coverage block: walk back over consecutive full trading days.
  let coverageStartedAt: number | null = null;
  if (tradingDay !== null) {
    let first = tradingDay;
    for (let i = 0; i < 30; i++) {
      const prev = dayStatus(first - 1, calendar);
      if (!prev.trading || prev.early) break;
      first -= 1;
    }
    coverageStartedAt = etWallToUtc(first - 1, SESSION_TIMES.overnightStart);
  }

  // Most recent coverage end at or before now: the post-market end of a trading
  // day that is followed by a closure (or is itself a half day).
  let lastCoverageEndedAt: number | null = null;
  for (let d = today; d > today - 30; d--) {
    const s = dayStatus(d, calendar);
    if (!s.trading) continue;
    if (dayStatus(d + 1, calendar).trading && !s.early) continue;
    const end = etWallToUtc(d, postEnd(s.early));
    if (end <= now) {
      lastCoverageEndedAt = end;
      break;
    }
  }

  // Next coverage start.
  let nextCoverageStartAt: number;
  if (coverageStartedAt !== null) nextCoverageStartAt = coverageStartedAt;
  else {
    let d = today + 1;
    for (let i = 0; i < 30 && !dayStatus(d, calendar).trading; i++) d += 1;
    nextCoverageStartAt = etWallToUtc(d - 1, SESSION_TIMES.overnightStart);
  }

  // Next regular open / close.
  let openDay = today;
  for (let i = 0; i < 30; i++) {
    const s = dayStatus(openDay, calendar);
    if (s.trading) {
      const closeUtc = etWallToUtc(openDay, regularClose(s.early));
      if (closeUtc > now) break;
    }
    openDay += 1;
  }
  const openStatus = dayStatus(openDay, calendar);
  const nextRegularOpenAt = etWallToUtc(openDay, SESSION_TIMES.regularOpen);
  const nextRegularCloseAt = etWallToUtc(openDay, regularClose(openStatus.early));
  const regularOpen = kind === 'REGULAR';

  // Reopening windows: right after coverage resumes, and right after the first
  // regular open of a coverage block that followed a closure.
  let reopening = false;
  if (coverageStartedAt !== null) {
    if (now - coverageStartedAt < reopenWin) reopening = true;
    const firstDay = dayFromUtc(coverageStartedAt) + 1;
    const firstOpen = etWallToUtc(firstDay, SESSION_TIMES.regularOpen);
    if (now >= firstOpen && now - firstOpen < regularWin) reopening = true;
  }

  return {
    now,
    kind,
    referenceLive,
    regularOpen,
    label: LABELS[kind],
    etLabel: etLabel(now),
    coverageStartedAt,
    lastCoverageEndedAt,
    nextCoverageStartAt,
    nextRegularOpenAt: regularOpen ? etWallToUtc(today, SESSION_TIMES.regularOpen) : nextRegularOpenAt,
    nextRegularCloseAt,
    reopening,
    holidayName: st.name,
    earlyClose: st.early || undefined,
  };
}

function dayFromUtc(utc: number) {
  return Math.floor((utc + etOffsetSec(utc)) / DAY);
}

function closedKind(day: number, _calendar: CalendarOverride): SessionKind {
  const wd = weekdayOfDays(day);
  return wd === 0 || wd === 6 ? 'WEEKEND' : 'HOLIDAY';
}

const LABELS: Record<SessionKind, string> = {
  REGULAR: 'Regular session',
  PRE_MARKET: 'Pre-market',
  POST_MARKET: 'After hours',
  OVERNIGHT: 'Overnight session',
  WEEKEND: 'Weekend close',
  HOLIDAY: 'Exchange holiday',
};

/** Seconds until the next "bell": regular close if open, else the next open. */
export function nextBell(s: SessionInfo): { at: number; kind: 'OPEN' | 'CLOSE' } {
  return s.regularOpen ? { at: s.nextRegularCloseAt, kind: 'CLOSE' } : { at: s.nextRegularOpenAt, kind: 'OPEN' };
}

/** Most recent regular-session close strictly before `now` (Friday's close on a weekend). */
export function lastRegularClose(now: number, calendar: CalendarOverride = NYSE_CALENDAR): number {
  const local = now + etOffsetSec(now);
  let d = Math.floor(local / DAY);
  for (let i = 0; i < 30; i++) {
    const s = dayStatus(d, calendar);
    if (s.trading) {
      const close = etWallToUtc(d, regularClose(s.early));
      if (close <= now) return close;
    }
    d -= 1;
  }
  return now;
}

/** Splits [from, to] into closed intervals (weekends/holidays) for chart shading. */
export function closedIntervals(from: number, to: number, calendar: CalendarOverride = NYSE_CALENDAR): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let t = from;
  let guard = 0;
  while (t < to && guard++ < 400) {
    const s = getSession(t, { calendar });
    if (s.referenceLive) {
      // jump to the end of this coverage block
      const end = nextCoverageEnd(t, calendar);
      t = Math.max(end, t + MIN);
    } else {
      const start = t;
      const resume = s.nextCoverageStartAt;
      out.push([start, Math.min(resume, to)]);
      t = resume;
    }
  }
  return out;
}

function nextCoverageEnd(now: number, calendar: CalendarOverride): number {
  const local = now + etOffsetSec(now);
  let d = Math.floor(local / DAY);
  const minute = Math.floor((local - d * DAY) / MIN);
  if (minute >= SESSION_TIMES.overnightStart) d += 1;
  for (let i = 0; i < 30; i++) {
    const s = dayStatus(d, calendar);
    const nextS = dayStatus(d + 1, calendar);
    if (s.trading && !nextS.trading) return etWallToUtc(d, postEnd(s.early));
    if (s.trading && s.early) return etWallToUtc(d, postEnd(true));
    d += 1;
  }
  return now + 7 * DAY;
}
