import { etWallToUtc, getSession, daysFromCivil } from '../calendar';
import type { DexObservation, ReferenceObservation, SessionInfo } from '../types';

/**
 * Scenario Lab: controlled, reproducible market paths used to compare lending
 * policies. These are synthetic inputs for demonstrating mechanism behaviour.
 * They are NOT market data and must never be presented as such.
 */

export type ScenarioId = 'normal' | 'thin-weekend' | 'manipulation' | 'crash' | 'monday-gap';

export interface ScenarioConfig {
  seed: number;
  basePrice: number;
  annualVolBps: number;
  /** Two-sided ±2% depth per venue on a healthy weekday. */
  venueLiquidityUsd: number;
  /** Fraction of weekday depth left on weekends. */
  weekendLiquidityFactor: number;
  /** Manipulation: size of the forced spot move. */
  attackBps: number;
  attackMinutes: number;
  /** Crash: size of the genuine move. */
  crashBps: number;
  /** Monday gap: size of the reopening gap. */
  gapBps: number;
}

export interface ScenarioMeta {
  id: ScenarioId;
  index: number;
  title: string;
  short: string;
  question: string;
  description: string;
  expectation: string;
  defaults: Partial<ScenarioConfig>;
}

export const SCENARIOS: ScenarioMeta[] = [
  {
    id: 'normal',
    index: 1,
    title: 'Normal trading',
    short: 'Weekday, live reference',
    question: 'Does protection get in the way when nothing is wrong?',
    description: 'Wednesday to Thursday: the reference feed is live, pools are deep and arbitraged, prices move with ordinary volatility.',
    expectation: 'All three vaults behave the same. Clobell must not block legitimate borrowing.',
    defaults: { venueLiquidityUsd: 400_000 },
  },
  {
    id: 'thin-weekend',
    index: 2,
    title: 'Thin weekend',
    short: 'Liquidity dries up',
    question: 'What happens when only a few thousand dollars of depth sets the price?',
    description: 'The reference freezes Friday night. Weekend depth collapses and small trades push pool prices around by several percent with no change in fundamentals.',
    expectation: 'A vault reading raw pool prices liquidates healthy borrowers on noise. Clobell raises the pause signal.',
    defaults: { weekendLiquidityFactor: 0.04 },
  },
  {
    id: 'manipulation',
    index: 3,
    title: 'Manipulated pool',
    short: 'Attacker dumps spot',
    question: 'Can someone cheaply trigger liquidations at 3am on a Saturday?',
    description: 'An attacker withdraws liquidity from the main pool, then dumps the spot price while a second venue stays put. The fundamentals have not changed.',
    expectation: 'Spot/TWAP gap, liquidity withdrawal and venue disagreement are detected. The cap holds the estimate and liquidations pause.',
    defaults: { attackBps: -1800, attackMinutes: 50 },
  },
  {
    id: 'crash',
    index: 4,
    title: 'Genuine crash',
    short: 'Real weekend news',
    question: 'Does protection become a liability when the move is real?',
    description: 'Saturday-morning news sends the stock down sharply across every venue. Depth holds up and the move persists for hours.',
    expectation: 'A frozen oracle sits on Friday’s price and runs up bad debt. Clobell classifies the move as sustained, widens its cap and liquidates against the band.',
    defaults: { crashBps: -2600 },
  },
  {
    id: 'monday-gap',
    index: 5,
    title: 'Reopening gap',
    short: 'The Monday open',
    question: 'Can a protocol see the gap coming before the feed reopens?',
    description: 'Fundamentals deteriorate over the weekend while thin pools only partly reflect it. The reference reopens Sunday night with a large gap.',
    expectation: 'Clobell’s reopening engine prices the gap in advance, stops risky new borrows against stale value and reconciles at the open.',
    defaults: { gapBps: -2200 },
  },
];

export const DEFAULT_CONFIG: ScenarioConfig = {
  seed: 7,
  basePrice: 340,
  annualVolBps: 5000,
  venueLiquidityUsd: 300_000,
  weekendLiquidityFactor: 0.45,
  attackBps: -1800,
  attackMinutes: 50,
  crashBps: -2600,
  gapBps: -2200,
};

export interface ScenarioTick {
  i: number;
  t: number;
  session: SessionInfo;
  /** Unobservable fundamental value, used only to score outcomes. */
  truePrice: number;
  reference: ReferenceObservation;
  venues: DexObservation[];
  /** Liquidity-weighted spot across venues (what a naive vault reads). */
  spotBlend: number;
  event?: string;
}

export interface ScenarioRun {
  id: ScenarioId;
  meta: ScenarioMeta;
  config: ScenarioConfig;
  stepSec: number;
  ticks: ScenarioTick[];
  /** Index of the scenario's key event (attack, crash, reopen), if any. */
  eventIndex: number | null;
  events: Array<{ i: number; label: string }>;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const STEP = 600; // 10 minutes
const TWAP_STEPS = 3; // 30-minute TWAP

/** ET wall time → unix seconds. */
function et(y: number, m: number, d: number, hh: number, mm = 0) {
  return etWallToUtc(daysFromCivil(y, m, d), hh * 60 + mm);
}

export function runScenario(id: ScenarioId, overrides: Partial<ScenarioConfig> = {}): ScenarioRun {
  const meta = SCENARIOS.find((s) => s.id === id)!;
  const cfg: ScenarioConfig = { ...DEFAULT_CONFIG, ...meta.defaults, ...overrides };
  const rand = mulberry32(cfg.seed * 7919 + meta.index);

  // Timeline: weekday window for "normal", Friday noon → Monday 11:00 ET otherwise.
  const start = id === 'normal' ? et(2026, 12, 2, 9, 30) : et(2026, 12, 4, 12, 0);
  const end = id === 'normal' ? et(2026, 12, 3, 16, 0) : et(2026, 12, 7, 11, 0);
  const steps = Math.floor((end - start) / STEP) + 1;

  const sigmaStep = (cfg.annualVolBps / 10_000) * Math.sqrt(STEP / (365 * 86_400));
  const events: Array<{ i: number; label: string }> = [];

  // Key times
  const attackAt = et(2026, 12, 5, 3, 0); // Sat 03:00 ET
  const crashAt = et(2026, 12, 5, 9, 0); // Sat 09:00 ET
  const crashDuration = 6 * 3600;
  const gapDriftFrom = et(2026, 12, 5, 6, 0);
  const reopenAt = et(2026, 12, 6, 20, 0); // Sun 20:00 ET

  let truePrice = cfg.basePrice;
  let reference: ReferenceObservation = { price: cfg.basePrice, updatedAt: start - 300 };
  const spotsA: number[] = [];
  const spotsB: number[] = [];
  const noiseA = { x: 0 };
  const noiseB = { x: 0 };
  const ticks: ScenarioTick[] = [];
  let eventIndex: number | null = null;

  for (let i = 0; i < steps; i++) {
    const t = start + i * STEP;
    const session = getSession(t);
    const closed = !session.referenceLive;

    // ── fundamental path ────────────────────────────────────────────────
    const weekendVolScale = closed ? 0.35 : 1;
    let drift = 0;
    if (id === 'crash' && t > crashAt && t <= crashAt + crashDuration) {
      drift = Math.log(1 + cfg.crashBps / 10_000) / (crashDuration / STEP);
    }
    if (id === 'monday-gap' && t > gapDriftFrom && t <= reopenAt) {
      drift = Math.log(1 + cfg.gapBps / 10_000) / ((reopenAt - gapDriftFrom) / STEP);
    }
    if (i > 0) truePrice *= Math.exp(drift + sigmaStep * weekendVolScale * gaussian(rand) * (id === 'thin-weekend' && closed ? 0.3 : 1));

    // ── reference feed (24/5, 0.5% deviation / 24h heartbeat) ──────────
    if (!closed) {
      const dev = Math.abs(truePrice / reference.price - 1);
      const resumed = session.coverageStartedAt !== null && reference.updatedAt < session.coverageStartedAt;
      if (dev > 0.005 || t - reference.updatedAt > 86_400 || resumed) {
        reference = { price: truePrice, updatedAt: t, source: 'Scenario reference (24/5)' };
      }
    }

    // ── venue liquidity ──────────────────────────────────────────────────
    let liqA = cfg.venueLiquidityUsd * (closed ? cfg.weekendLiquidityFactor : 1);
    let liqB = cfg.venueLiquidityUsd * 0.45 * (closed ? cfg.weekendLiquidityFactor : 1);
    const baseA = liqA;
    const baseB = liqB;
    if (id === 'crash' && t > crashAt) {
      // hedgers and arbitrageurs keep depth healthy during a real move
      liqA *= 1.15;
      liqB *= 1.15;
    }

    // ── venue noise: mean-reverting, scaled by thinness ─────────────────
    const thin = (l: number) => Math.min(6, Math.sqrt(150_000 / Math.max(l, 1_000)));
    const noiseStep = closed ? 0.0016 : 0.0004;
    noiseA.x = noiseA.x * 0.86 + noiseStep * thin(liqA) * gaussian(rand);
    noiseB.x = noiseB.x * 0.86 + noiseStep * thin(liqB) * gaussian(rand);

    // Weekend pools only partly track fundamentals when there is no arbitrage.
    let poolAnchor = truePrice;
    if (id === 'monday-gap' && closed) {
      const fridayRef = reference.price;
      poolAnchor = fridayRef + (truePrice - fridayRef) * 0.45;
    }
    let spotA = poolAnchor * (1 + noiseA.x);
    const spotB = poolAnchor * (1 + noiseB.x);

    let event: string | undefined;
    if (id === 'manipulation') {
      const since = t - attackAt;
      if (since >= -1800 && since < 0) {
        liqA *= 0.25; // attacker pulls liquidity first
        if (since === -1800) event = 'Liquidity pulled from Pool A';
      }
      if (since >= 0 && since < cfg.attackMinutes * 60) {
        liqA *= 0.25;
        const ramp = Math.min(1, (since + STEP) / (2 * STEP));
        spotA = poolAnchor * (1 + (cfg.attackBps / 10_000) * ramp);
        if (since === 0) {
          event = `Spot dumped ${(cfg.attackBps / 100).toFixed(0)}% on Pool A`;
          eventIndex = i;
        }
      }
      if (since === cfg.attackMinutes * 60) event = 'Attacker exits, arbitrage restores price';
    }
    if (id === 'crash' && t === crashAt + STEP) {
      event = `News breaks: real ${(cfg.crashBps / 100).toFixed(0)}% repricing`;
      eventIndex = i;
    }
    if (id === 'monday-gap') {
      if (t === gapDriftFrom + STEP) event = 'Fundamentals start to slide';
      if (t === reopenAt) {
        event = 'Reference reopens with a gap';
        eventIndex = i;
      }
    }
    if (id === 'thin-weekend' && session.kind === 'WEEKEND' && eventIndex === null) {
      event = 'Reference freezes, weekend depth collapses';
      eventIndex = i;
    }
    if (id !== 'normal' && id !== 'thin-weekend' && session.kind === 'WEEKEND' && ticks.length && ticks[ticks.length - 1].session.kind !== 'WEEKEND') {
      events.push({ i, label: 'Reference freezes (Fri 20:00 ET)' });
    }
    if (id !== 'normal' && t === reopenAt && id !== 'monday-gap') events.push({ i, label: 'Reference reopens (Sun 20:00 ET)' });
    if (id !== 'normal' && t === et(2026, 12, 7, 9, 30)) events.push({ i, label: 'Opening bell (Mon 09:30 ET)' });
    if (event) events.push({ i, label: event });

    spotsA.push(spotA);
    spotsB.push(spotB);
    const twap = (arr: number[]) => {
      const w = arr.slice(-TWAP_STEPS);
      return w.reduce((a, b) => a + b, 0) / w.length;
    };
    const venues: DexObservation[] = [
      { id: 'pool-a', venue: 'Pool A', spot: spotA, twap: twap(spotsA), liquidityUsd: liqA, baselineLiquidityUsd: baseA },
      { id: 'pool-b', venue: 'Pool B', spot: spotB, twap: twap(spotsB), liquidityUsd: liqB, baselineLiquidityUsd: baseB },
    ];
    const spotBlend = (spotA * liqA + spotB * liqB) / (liqA + liqB);
    ticks.push({ i, t, session, truePrice, reference: { ...reference }, venues, spotBlend, event });
  }

  if (id === 'normal') eventIndex = null;
  return { id, meta, config: cfg, stepSec: STEP, ticks, eventIndex, events: dedupe(events) };
}

function dedupe(events: Array<{ i: number; label: string }>) {
  const seen = new Set<string>();
  return events.filter((e) => {
    const k = `${e.i}:${e.label}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
