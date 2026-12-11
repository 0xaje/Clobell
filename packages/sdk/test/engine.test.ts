import { describe, expect, it } from 'vitest';
import { daysFromCivil, etWallToUtc, getSession } from '../src/calendar';
import { canLiquidate, capFor, computeReopeningRisk, computeRiskReport, DEFAULT_PARAMS, gapExposure } from '../src/engine';
import type { DexObservation, DivergencePoint } from '../src/types';

const et = (y: number, m: number, d: number, hh: number, mm = 0) => etWallToUtc(daysFromCivil(y, m, d), hh * 60 + mm);
const FRI_CLOSE = et(2026, 12, 11, 20, 0);
const SAT_NOON = et(2026, 12, 12, 12, 0);
const WED = et(2026, 12, 9, 11, 0);

const deep = (price: number, over: Partial<DexObservation> = {}): DexObservation[] => [
  { id: 'a', venue: 'A', twap: price, spot: price, liquidityUsd: 300_000, ...over },
  { id: 'b', venue: 'B', twap: price * 1.001, spot: price * 1.001, liquidityUsd: 150_000 },
];

describe('live reference', () => {
  it('uses the authoritative price with a tight band', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: WED, session: getSession(WED), reference: { price: 350, updatedAt: WED - 600 }, dex: deep(349) });
    expect(r.mode).toBe('LIVE_REFERENCE');
    expect(r.state).toBe('NORMAL');
    expect(r.estimatedPrice).toBe(350);
    expect(r.bandBps).toBe(DEFAULT_PARAMS.liveBandBps);
    expect(r.actions.liquidationMode).toBe('STANDARD');
    expect(r.actions.allowNewBorrows).toBe(true);
  });

  it('flags a stale reference during a live session', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: WED, session: getSession(WED), reference: { price: 350, updatedAt: WED - 2 * 86_400 }, dex: deep(350) });
    expect(r.flags).toContain('STALE_REFERENCE');
    expect(r.state).toBe('PROTECTION');
  });
});

describe('frozen reference: guarded blend', () => {
  it('blends deep weekend venues and stays NORMAL with band-gated liquidations', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE - 60 }, dex: deep(353) });
    expect(r.mode).toBe('GUARDED_BLEND');
    expect(r.estimatedPrice!).toBeGreaterThan(350);
    expect(r.capped).toBe(false);
    expect(r.state).toBe('NORMAL');
    expect(r.actions.liquidationMode).toBe('BAND_GATED');
    expect(r.lowerBound!).toBeLessThan(r.estimatedPrice!);
    expect(r.upperBound!).toBeGreaterThan(r.estimatedPrice!);
  });

  it('caps the estimate to what elapsed time can explain', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE - 60 }, dex: deep(280) });
    const cap = capFor(DEFAULT_PARAMS, (SAT_NOON - FRI_CLOSE + 60) / 3600);
    expect(r.capped).toBe(true);
    expect(r.flags).toContain('CAP_BINDING');
    expect(r.estimatedPrice!).toBeCloseTo(350 * (1 - cap / 10_000), 6);
    expect(r.flags).toContain('MANIPULATION_SUSPECTED');
    expect(r.state).toBe('PROTECTION');
    expect(r.actions.pauseLiquidations).toBe(true);
  });

  it('raises the pause signal on thin liquidity', () => {
    const dex: DexObservation[] = [{ id: 'a', venue: 'A', twap: 349, spot: 349, liquidityUsd: 900 }];
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE }, dex });
    expect(r.flags).toContain('THIN_LIQUIDITY');
    expect(r.state).toBe('PROTECTION');
    expect(r.actions.pauseLiquidations).toBe(true);
    expect(r.actions.allowNewBorrows).toBe(false);
  });

  it('detects spot/TWAP deviation and liquidity withdrawal as manipulation evidence', () => {
    const dex = deep(350, { spot: 300, liquidityUsd: 60_000, baselineLiquidityUsd: 300_000 });
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE }, dex });
    expect(r.flags).toEqual(expect.arrayContaining(['SPOT_TWAP_DEVIATION', 'LIQUIDITY_WITHDRAWAL', 'MANIPULATION_SUSPECTED']));
    expect(r.manipulationEvidence).toBe(true);
    expect(r.state).toBe('PROTECTION');
  });

  it('treats a persistent, deep, consistent divergence as credible and widens the cap', () => {
    const history: DivergencePoint[] = [];
    for (let h = 5; h >= 1; h--) history.push({ t: SAT_NOON - h * 3600, divergenceBps: -1500, liquidityUsd: 400_000, manipulation: false });
    const base = { symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE }, dex: deep(297.5) };
    const without = computeRiskReport(base);
    const withHistory = computeRiskReport({ ...base, history });
    expect(without.state).toBe('PROTECTION');
    expect(withHistory.flags).toContain('SUSTAINED_DIVERGENCE');
    expect(withHistory.flags).not.toContain('MANIPULATION_SUSPECTED');
    expect(withHistory.state).toBe('CAUTION');
    expect(withHistory.capBps).toBeGreaterThan(without.capBps);
    expect(withHistory.estimatedPrice!).toBeLessThan(without.estimatedPrice!);
    expect(withHistory.actions.liquidationMode).toBe('BAND_GATED');
  });

  it('only liquidates positions underwater at the upper bound', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 100, updatedAt: FRI_CLOSE }, dex: deep(98) });
    const upper = r.upperBound!;
    const atEdge = { id: 'x', collateral: 1, debt: 0.8 * upper * 0.999 }; // healthy at upper
    const under = { id: 'y', collateral: 1, debt: 0.8 * upper * 1.01 };
    expect(canLiquidate(r, atEdge, 0.8)).toBe(false);
    expect(canLiquidate(r, under, 0.8)).toBe(true);
  });
});

describe('reopening', () => {
  it('enters REOPENING right after coverage resumes', () => {
    const t = et(2026, 12, 13, 20, 20);
    const r = computeRiskReport({ symbol: 'TSLAc', now: t, session: getSession(t), reference: { price: 340, updatedAt: t - 300 }, dex: deep(340) });
    expect(r.state).toBe('REOPENING');
    expect(r.actions.allowNewBorrows).toBe(false);
  });

  it('prices the gap distribution and exposure ahead of the open', () => {
    const r = computeRiskReport({ symbol: 'TSLAc', now: SAT_NOON, session: getSession(SAT_NOON), reference: { price: 350, updatedAt: FRI_CLOSE }, dex: deep(343) });
    const rr = computeReopeningRisk(r, getSession(SAT_NOON), { annualVolBps: 6000 });
    expect(rr.hoursToReopen).toBeCloseTo(32, 0);
    expect(rr.expectedGapBps).toBeLessThan(0);
    expect(rr.downsideP99Bps).toBeLessThan(rr.downsideP95Bps);
    const rows = gapExposure([{ id: '1', collateral: 10, debt: 2700 }], 350, [0, -1000, -2500], 0.8);
    expect(rows[0].liquidatable).toBe(0);
    expect(rows[1].liquidatable).toBe(1);
    expect(rows[2].badDebt).toBeGreaterThan(0);
  });
});
