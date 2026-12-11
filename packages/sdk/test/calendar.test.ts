import { describe, expect, it } from 'vitest';
import { daysFromCivil, etWallToUtc, getSession, isUsDst, lastRegularClose } from '../src/calendar';

const et = (y: number, m: number, d: number, hh: number, mm = 0) => etWallToUtc(daysFromCivil(y, m, d), hh * 60 + mm);
const utc = (iso: string) => Math.floor(Date.parse(iso) / 1000);

describe('US daylight saving', () => {
  it('switches on the second Sunday of March and first Sunday of November', () => {
    expect(isUsDst(utc('2026-03-08T06:59:59Z'))).toBe(false);
    expect(isUsDst(utc('2026-03-08T07:00:00Z'))).toBe(true);
    expect(isUsDst(utc('2026-11-01T05:59:59Z'))).toBe(true);
    expect(isUsDst(utc('2026-11-01T06:00:00Z'))).toBe(false);
  });

  it('maps ET wall clock to UTC in both seasons', () => {
    expect(et(2026, 7, 10, 9, 30)).toBe(utc('2026-07-10T13:30:00Z')); // EDT
    expect(et(2026, 12, 11, 9, 30)).toBe(utc('2026-12-11T14:30:00Z')); // EST
  });
});

describe('24/5 session model', () => {
  it('classifies a regular weekday session', () => {
    const s = getSession(et(2026, 12, 9, 11, 0));
    expect(s.kind).toBe('REGULAR');
    expect(s.referenceLive).toBe(true);
    expect(s.regularOpen).toBe(true);
    expect(s.nextRegularCloseAt).toBe(et(2026, 12, 9, 16, 0));
  });

  it('keeps the reference live through post-market and overnight', () => {
    expect(getSession(et(2026, 12, 9, 17, 0)).kind).toBe('POST_MARKET');
    expect(getSession(et(2026, 12, 9, 22, 0)).kind).toBe('OVERNIGHT');
    expect(getSession(et(2026, 12, 10, 3, 0)).kind).toBe('OVERNIGHT');
    expect(getSession(et(2026, 12, 10, 5, 0)).kind).toBe('PRE_MARKET');
  });

  it('freezes from Friday 20:00 ET to Sunday 20:00 ET', () => {
    expect(getSession(et(2026, 12, 11, 19, 59)).referenceLive).toBe(true);
    const sat = getSession(et(2026, 12, 12, 12, 0));
    expect(sat.kind).toBe('WEEKEND');
    expect(sat.referenceLive).toBe(false);
    expect(sat.lastCoverageEndedAt).toBe(et(2026, 12, 11, 20, 0));
    expect(sat.nextCoverageStartAt).toBe(et(2026, 12, 13, 20, 0));
    expect(sat.nextRegularOpenAt).toBe(et(2026, 12, 14, 9, 30));
    expect(getSession(et(2026, 12, 11, 20, 0)).referenceLive).toBe(false);
    expect(getSession(et(2026, 12, 13, 20, 0)).referenceLive).toBe(true);
  });

  it('flags the reopening windows after a closure', () => {
    expect(getSession(et(2026, 12, 13, 20, 30)).reopening).toBe(true);
    expect(getSession(et(2026, 12, 13, 21, 30)).reopening).toBe(false);
    expect(getSession(et(2026, 12, 14, 9, 45)).reopening).toBe(true);
    expect(getSession(et(2026, 12, 15, 9, 45)).reopening).toBe(false);
  });

  it('treats exchange holidays as closures', () => {
    // Christmas 2026 is a Friday; Dec 24 is an early close.
    const xmasEve = getSession(et(2026, 12, 24, 12, 0));
    expect(xmasEve.kind).toBe('REGULAR');
    expect(xmasEve.earlyClose).toBe(true);
    expect(getSession(et(2026, 12, 24, 14, 0)).kind).toBe('POST_MARKET');
    expect(getSession(et(2026, 12, 24, 18, 0)).referenceLive).toBe(false);
    const xmas = getSession(et(2026, 12, 25, 12, 0));
    expect(xmas.kind).toBe('HOLIDAY');
    expect(xmas.holidayName).toBe('Christmas Day');
    expect(xmas.nextCoverageStartAt).toBe(et(2026, 12, 27, 20, 0));
  });

  it('finds the last regular close', () => {
    expect(lastRegularClose(et(2026, 12, 12, 12, 0))).toBe(et(2026, 12, 11, 16, 0));
    expect(lastRegularClose(et(2026, 11, 28, 12, 0))).toBe(et(2026, 11, 27, 13, 0));
  });
});
