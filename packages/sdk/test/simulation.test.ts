import { describe, expect, it } from 'vitest';
import { compareStrategies, SCENARIOS } from '../src/simulation';

/**
 * Mechanism tests on controlled scenario inputs. These verify that the policy
 * behaves as designed; they are not evidence about real markets.
 */
describe('scenario lab', () => {
  const results = Object.fromEntries(SCENARIOS.map((s) => [s.id, compareStrategies(s.id)]));

  it('normal trading: Clobell does not block legitimate borrowing or liquidate incorrectly', () => {
    const { outcomes } = results['normal'];
    expect(outcomes.clobell.incorrectLiquidations).toBe(0);
    expect(outcomes.clobell.blockedLegitBorrows).toBe(0);
  });

  it('thin weekend: naive vault liquidates on noise, Clobell does not', () => {
    const { outcomes } = results['thin-weekend'];
    expect(outcomes.naive.incorrectLiquidations).toBeGreaterThan(0);
    expect(outcomes.clobell.incorrectLiquidations).toBe(0);
  });

  it('manipulation: Clobell detects within minutes and makes no incorrect liquidations', () => {
    const { outcomes, steps, run } = results['manipulation'];
    expect(outcomes.naive.incorrectLiquidations).toBeGreaterThan(0);
    expect(outcomes.clobell.incorrectLiquidations).toBe(0);
    expect(outcomes.clobell.detectionMinutes).not.toBeNull();
    expect(outcomes.clobell.detectionMinutes!).toBeLessThanOrEqual(10);
    expect(steps[run.eventIndex! + 1].pauseLiquidations).toBe(true);
  });

  it('genuine crash: Clobell carries less bad debt than a frozen oracle', () => {
    const { outcomes } = results['crash'];
    expect(outcomes.frozen.badDebt).toBeGreaterThan(outcomes.clobell.badDebt);
    expect(outcomes.clobell.correctLiquidations).toBeGreaterThan(0);
  });

  it('reopening gap: Clobell grants fewer unsafe borrows than the frozen oracle', () => {
    const { outcomes } = results['monday-gap'];
    expect(outcomes.clobell.unsafeBorrows).toBeLessThanOrEqual(outcomes.frozen.unsafeBorrows);
    expect(outcomes.clobell.incorrectLiquidations).toBe(0);
  });

  it('is deterministic for a given seed', () => {
    const a = compareStrategies('manipulation', { seed: 11 });
    const b = compareStrategies('manipulation', { seed: 11 });
    expect(a.steps.map((s) => s.estimate)).toEqual(b.steps.map((s) => s.estimate));
  });
});
