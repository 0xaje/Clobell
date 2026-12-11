import { computeRiskReport, DEFAULT_PARAMS, healthFactor } from '../engine';
import type { DivergencePoint, EngineParams, MarketState, Position, RiskReport } from '../types';
import { mulberry32, runScenario, type ScenarioConfig, type ScenarioId, type ScenarioRun } from './scenarios';

/**
 * Three lending vaults face the same scenario:
 *  - naive:   values collateral at the live DEX spot (trusts weekend pools)
 *  - frozen:  values collateral at the reference feed only (stops at the close)
 *  - clobell: consumes Clobell's report: band-gated liquidations, lower-bound
 *             borrowing, pause signal.
 * Outcomes are scored against the scenario's hidden fundamental price.
 */

export type StrategyId = 'naive' | 'frozen' | 'clobell';

export const STRATEGIES: Array<{ id: StrategyId; name: string; blurb: string }> = [
  { id: 'naive', name: 'Naive DEX vault', blurb: 'Reads the pool spot price around the clock.' },
  { id: 'frozen', name: 'Frozen-oracle vault', blurb: 'Uses the official feed only, frozen all weekend.' },
  { id: 'clobell', name: 'Clobell vault', blurb: 'Consumes Clobell risk states and bands.' },
];

export interface VaultParams {
  lltv: number;
  maxLtv: number;
  liquidationBonus: number;
  positions: number;
}

export const DEFAULT_VAULT: VaultParams = { lltv: 0.8, maxLtv: 0.7, liquidationBonus: 0.05, positions: 48 };

export interface LiquidationEvent {
  i: number;
  positionId: string;
  oraclePrice: number;
  truePrice: number;
  correct: boolean;
  borrowerLoss: number;
  badDebt: number;
}

export interface BorrowEvent {
  i: number;
  positionId: string;
  requested: number;
  granted: number;
  legit: boolean;
  unsafe: boolean;
}

export interface StrategyOutcome {
  id: StrategyId;
  liquidations: LiquidationEvent[];
  borrows: BorrowEvent[];
  incorrectLiquidations: number;
  correctLiquidations: number;
  borrowerLoss: number;
  badDebt: number;
  missedLiquidations: number;
  blockedLegitBorrows: number;
  unsafeBorrows: number;
  detectionMinutes: number | null;
  /** Largest number of liquidations in a single step (cascade risk). */
  peakLiquidations: number;
  /** Price the vault used at each step. */
  prices: number[];
}

export interface StepSnapshot {
  i: number;
  t: number;
  truePrice: number;
  spotBlend: number;
  reference: number;
  estimate: number | null;
  lower: number | null;
  upper: number | null;
  state: MarketState;
  confidence: number;
  liquidityUsd: number;
  capBps: number;
  pauseLiquidations: boolean;
  flags: string[];
  session: string;
}

export interface ComparisonResult {
  run: ScenarioRun;
  vault: VaultParams;
  steps: StepSnapshot[];
  reports: RiskReport[];
  outcomes: Record<StrategyId, StrategyOutcome>;
}

function buildBook(seed: number, price: number, vault: VaultParams): Position[] {
  const rand = mulberry32(seed * 31 + 17);
  const book: Position[] = [];
  for (let k = 0; k < vault.positions; k++) {
    const r = rand();
    // A realistic spread: a quarter of borrowers run close to the edge.
    const hf = r < 0.25 ? 1.03 + rand() * 0.09 : r < 0.65 ? 1.12 + rand() * 0.2 : 1.32 + rand() * 0.7;
    const collateral = Math.round((5 + rand() * 195) * 100) / 100;
    const debt = (collateral * price * vault.lltv) / hf;
    book.push({ id: `#${String(k + 1).padStart(2, '0')}`, collateral, debt });
  }
  return book;
}

export function compareStrategies(
  id: ScenarioId,
  overrides: Partial<ScenarioConfig> = {},
  engineParams: Partial<EngineParams> = {},
  vault: VaultParams = DEFAULT_VAULT,
): ComparisonResult {
  const run = runScenario(id, overrides);
  const params: Partial<EngineParams> = { ...engineParams, annualVolBps: run.config.annualVolBps };
  const p0 = run.ticks[0].truePrice;
  const baseBook = buildBook(run.config.seed, p0, vault);
  const books: Record<StrategyId, Position[]> = {
    naive: baseBook.map((x) => ({ ...x })),
    frozen: baseBook.map((x) => ({ ...x })),
    clobell: baseBook.map((x) => ({ ...x })),
  };
  const closedIds: Record<StrategyId, Set<string>> = { naive: new Set(), frozen: new Set(), clobell: new Set() };
  const outcomes: Record<StrategyId, StrategyOutcome> = {
    naive: emptyOutcome('naive'),
    frozen: emptyOutcome('frozen'),
    clobell: emptyOutcome('clobell'),
  };

  const history: DivergencePoint[] = [];
  const reports: RiskReport[] = [];
  const steps: StepSnapshot[] = [];
  const borrowRand = mulberry32(run.config.seed * 97 + 5);

  for (const tick of run.ticks) {
    const report = computeRiskReport({
      symbol: 'SIMc',
      now: tick.t,
      session: tick.session,
      reference: tick.reference,
      dex: tick.venues,
      history,
      params,
    });
    reports.push(report);
    history.push({ t: tick.t, divergenceBps: report.divergenceBps, liquidityUsd: report.totalLiquidityUsd, manipulation: report.manipulationEvidence });
    if (history.length > 80) history.shift();

    steps.push({
      i: tick.i,
      t: tick.t,
      truePrice: tick.truePrice,
      spotBlend: tick.spotBlend,
      reference: tick.reference.price,
      estimate: report.estimatedPrice,
      lower: report.lowerBound,
      upper: report.upperBound,
      state: report.state,
      confidence: report.confidence,
      liquidityUsd: report.totalLiquidityUsd,
      capBps: report.capBps,
      pauseLiquidations: report.actions.pauseLiquidations,
      flags: report.flags,
      session: tick.session.kind,
    });

    const views: Record<StrategyId, number | null> = {
      naive: tick.spotBlend,
      frozen: tick.reference.price,
      clobell: report.estimatedPrice,
    };

    for (const s of ['naive', 'frozen', 'clobell'] as StrategyId[]) {
      const out = outcomes[s];
      const px = views[s];
      out.prices.push(px ?? NaN);
      if (px === null) continue;

      // â”€â”€ liquidations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      for (const pos of books[s]) {
        if (closedIds[s].has(pos.id) || pos.debt <= 0) continue;
        let liquidate: boolean;
        if (s === 'clobell') {
          const a = report.actions;
          liquidate = a.liquidationMode !== 'PAUSED' && a.liquidationPrice !== null && healthFactor(pos, a.liquidationPrice, vault.lltv) < 1;
        } else {
          liquidate = healthFactor(pos, px, vault.lltv) < 1;
        }
        if (!liquidate) continue;
        const trueHf = healthFactor(pos, tick.truePrice, vault.lltv);
        const seized = Math.min(pos.collateral, (pos.debt * (1 + vault.liquidationBonus)) / px);
        const seizedTrueValue = seized * tick.truePrice;
        const collateralTrueValue = pos.collateral * tick.truePrice;
        const badDebt = Math.max(0, pos.debt - collateralTrueValue);
        const borrowerLoss = trueHf >= 1 ? Math.max(0, seizedTrueValue - pos.debt) : 0;
        out.liquidations.push({ i: tick.i, positionId: pos.id, oraclePrice: px, truePrice: tick.truePrice, correct: trueHf < 1, borrowerLoss, badDebt });
        closedIds[s].add(pos.id);
      }

      // â”€â”€ detection (clobell only) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
      if (s === 'clobell' && run.eventIndex !== null && out.detectionMinutes === null && tick.i >= run.eventIndex && report.state !== 'NORMAL') {
        out.detectionMinutes = ((tick.i - run.eventIndex) * run.stepSec) / 60;
      }
    }

    // â”€â”€ borrow requests (same requests for every vault) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    if (tick.i > 0 && tick.i % 9 === 0) {
      const k = Math.floor(borrowRand() * baseBook.length);
      const targetLtv = 0.5 + borrowRand() * 0.18;
      for (const s of ['naive', 'frozen', 'clobell'] as StrategyId[]) {
        const pos = books[s][k];
        if (closedIds[s].has(pos.id)) continue;
        const px = views[s];
        if (px === null) continue;
        const requested = Math.max(0, pos.collateral * px * targetLtv - pos.debt);
        if (requested <= 0) continue;
        let granted: number;
        if (s === 'clobell') {
          const a = report.actions;
          const cap = a.allowNewBorrows && a.borrowPrice ? Math.max(0, pos.collateral * a.borrowPrice * vault.maxLtv * (1 - a.ltvHaircutBps / 10_000) - pos.debt) : 0;
          granted = Math.min(requested, cap);
        } else {
          const cap = Math.max(0, pos.collateral * px * vault.maxLtv - pos.debt);
          granted = Math.min(requested, cap);
        }
        // Legit if the request is within max LTV at the true price.
        const trueRequestedLtv = (pos.debt + requested) / (pos.collateral * tick.truePrice);
        const legit = trueRequestedLtv <= vault.maxLtv;
        const trueGrantedLtv = (pos.debt + granted) / (pos.collateral * tick.truePrice);
        const unsafe = granted > 0 && trueGrantedLtv > vault.lltv;
        outcomes[s].borrows.push({ i: tick.i, positionId: pos.id, requested, granted, legit, unsafe });
        pos.debt += granted;
      }
    }
  }

  // â”€â”€ final reckoning at the true price â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const last = run.ticks[run.ticks.length - 1];
  for (const s of ['naive', 'frozen', 'clobell'] as StrategyId[]) {
    const out = outcomes[s];
    for (const pos of books[s]) {
      if (closedIds[s].has(pos.id)) continue;
      if (healthFactor(pos, last.truePrice, vault.lltv) < 1) {
        out.missedLiquidations += 1;
        out.badDebt += Math.max(0, pos.debt - pos.collateral * last.truePrice);
      }
    }
    out.correctLiquidations = out.liquidations.filter((l) => l.correct).length;
    out.incorrectLiquidations = out.liquidations.filter((l) => !l.correct).length;
    out.borrowerLoss = out.liquidations.reduce((a, l) => a + l.borrowerLoss, 0);
    out.badDebt += out.liquidations.reduce((a, l) => a + l.badDebt, 0);
    out.blockedLegitBorrows = out.borrows.filter((b) => b.legit && b.granted + 1e-9 < b.requested && b.granted < b.requested * 0.5).length;
    out.unsafeBorrows = out.borrows.filter((b) => b.unsafe).length;
    const perStep = new Map<number, number>();
    for (const l of out.liquidations) perStep.set(l.i, (perStep.get(l.i) ?? 0) + 1);
    out.peakLiquidations = Math.max(0, ...perStep.values());
  }

  return { run, vault, steps, reports, outcomes };
}

function emptyOutcome(id: StrategyId): StrategyOutcome {
  return {
    id,
    liquidations: [],
    borrows: [],
    incorrectLiquidations: 0,
    correctLiquidations: 0,
    borrowerLoss: 0,
    badDebt: 0,
    missedLiquidations: 0,
    blockedLegitBorrows: 0,
    unsafeBorrows: 0,
    detectionMinutes: null,
    peakLiquidations: 0,
    prices: [],
  };
}

export { DEFAULT_PARAMS };
