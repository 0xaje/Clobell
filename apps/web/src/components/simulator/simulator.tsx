'use client';

import { fmtBps, fmtUsd } from '@clobell/sdk';
import {
  compareStrategies,
  DEFAULT_CONFIG,
  DEFAULT_VAULT,
  SCENARIOS,
  STRATEGIES,
  type ComparisonResult,
  type ScenarioConfig,
  type ScenarioId,
  type StepSnapshot,
  type StrategyId,
} from '@clobell/sdk/simulation';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { Pause, Play, RotateCcw, Shuffle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { STATE_COLOR, StatePill, Tag } from '@/components/ui';
import { cn } from '@/lib/cn';
import { fmtEtTime } from '@/lib/format';

const TONE: Record<StrategyId, string> = { naive: 'var(--protection)', frozen: 'var(--caution)', clobell: 'var(--normal)' };

interface Knob {
  key: keyof ScenarioConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  only?: ScenarioId[];
}

const KNOBS: Knob[] = [
  { key: 'attackBps', label: 'Attack size (spot dump)', min: -4000, max: -300, step: 100, fmt: (v) => fmtBps(v, { dp: 0 }), only: ['manipulation'] },
  { key: 'attackMinutes', label: 'Attack duration', min: 10, max: 240, step: 10, fmt: (v) => `${v} min`, only: ['manipulation'] },
  { key: 'crashBps', label: 'Crash size', min: -5000, max: -500, step: 100, fmt: (v) => fmtBps(v, { dp: 0 }), only: ['crash'] },
  { key: 'gapBps', label: 'Reopening gap', min: -4000, max: 2000, step: 100, fmt: (v) => fmtBps(v, { sign: true, dp: 0 }), only: ['monday-gap'] },
  { key: 'weekendLiquidityFactor', label: 'Weekend depth (share of weekday)', min: 0.01, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'venueLiquidityUsd', label: 'Weekday depth per venue', min: 20_000, max: 1_000_000, step: 10_000, fmt: (v) => fmtUsd(v, { compact: true }) },
  { key: 'annualVolBps', label: 'Annualised volatility', min: 1500, max: 9000, step: 100, fmt: (v) => fmtBps(v, { dp: 0 }) },
];

const W = 1000;
const H = 340;
const M = { t: 16, r: 16, b: 10, l: 16 };

export function Simulator() {
  const [id, setId] = useState<ScenarioId>('manipulation');
  const meta = SCENARIOS.find((s) => s.id === id)!;
  const [overrides, setOverrides] = useState<Partial<ScenarioConfig>>({});
  const cfg: ScenarioConfig = { ...DEFAULT_CONFIG, ...meta.defaults, ...overrides };
  const deferred = useDeferredValue(cfg);
  const key = JSON.stringify([id, deferred]);
  const res = useMemo<ComparisonResult>(() => compareStrategies(id, deferred, {}, DEFAULT_VAULT), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);
  const n = res.steps.length;

  useEffect(() => {
    setCursor(null);
    setPlaying(false);
  }, [id]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (now - last > 28) {
        last = now;
        setCursor((c) => {
          const next = (c ?? 0) + 1;
          if (next >= n) {
            setPlaying(false);
            return n - 1;
          }
          return next;
        });
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [playing, n]);

  const at = cursor ?? n - 1;
  const step = res.steps[at];
  const upTo = cursor ?? n - 1;

  return (
    <div>
      {/* Scenario picker */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {SCENARIOS.map((s) => {
          const on = s.id === id;
          return (
            <button
              key={s.id}
              onClick={() => {
                setId(s.id);
                setOverrides({});
              }}
              className={cn('relative rounded-2xl border p-4 text-left transition-colors', on ? 'border-ember/50' : 'border-line hover:border-line-strong')}
            >
              {on && <motion.span layoutId="scenario-on" className="absolute inset-0 rounded-2xl bg-ember/[0.07]" />}
              <span className="relative block font-mono text-[10.5px] tracking-[0.14em] text-ember">0{s.index}</span>
              <span className="relative mt-2 block text-[15px] font-semibold tracking-tight">{s.title}</span>
              <span className="relative mt-0.5 block text-[12px] text-muted">{s.short}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_340px]">
        {/* Chart panel */}
        <div className="panel-solid overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-6 py-5">
            <div className="max-w-2xl">
              <AnimatePresence mode="wait">
                <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
                  <h2 className="font-display text-[24px] font-semibold tracking-tight">{meta.question}</h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{meta.description}</p>
                </motion.div>
              </AnimatePresence>
            </div>
            <Tag tone="warn">Synthetic inputs</Tag>
          </div>

          <div className="px-4 pt-4 sm:px-6">
            <Chart res={res} cursor={cursor} upTo={upTo} onScrub={setCursor} />
          </div>

          {/* Playback */}
          <div className="flex flex-wrap items-center gap-3 border-t border-line px-6 py-4">
            <button
              onClick={() => {
                if (!playing && (cursor === null || cursor >= n - 1)) setCursor(0);
                setPlaying((p) => !p);
              }}
              className="grid size-10 place-items-center rounded-full bg-ember text-ember-ink transition-transform hover:scale-105 active:scale-95"
              aria-label={playing ? 'Pause replay' : 'Play replay'}
            >
              {playing ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4" />}
            </button>
            <button onClick={() => { setPlaying(false); setCursor(null); }} className="grid size-10 place-items-center rounded-full border border-line text-muted hover:text-fg" aria-label="Show full run">
              <RotateCcw className="size-4" />
            </button>
            <input
              type="range"
              min={0}
              max={n - 1}
              value={at}
              onChange={(e) => {
                setPlaying(false);
                setCursor(Number(e.target.value));
              }}
              className="min-w-40 flex-1 accent-[var(--ember)]"
              aria-label="Scrub through the scenario"
            />
            <span className="num w-44 text-right text-[12px] text-muted">{fmtEtTime(step.t, { date: true })} ET</span>
          </div>

          {/* Step readout */}
          <div className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
            <Read label="State" value={<StatePill state={step.state} size="sm" pulse={false} />} />
            <Read label="Fundamental (hidden)" value={fmtUsd(step.truePrice)} />
            <Read label="Pool spot (naive)" value={fmtUsd(step.spotBlend)} tone={Math.abs(step.spotBlend / step.truePrice - 1) > 0.05 ? 'var(--protection)' : undefined} />
            <Read label="Clobell estimate" value={fmtUsd(step.estimate)} />
            <Read label="Confidence" value={String(Math.round(step.confidence))} />
            <Read label="Liquidations" value={step.pauseLiquidations ? 'Paused' : 'Allowed'} tone={step.pauseLiquidations ? 'var(--protection)' : 'var(--normal)'} />
          </div>
        </div>

        {/* Controls */}
        <div className="panel-solid p-6">
          <div className="flex items-center justify-between">
            <h3 className="eyebrow">Controls</h3>
            <div className="flex gap-1.5">
              <button
                onClick={() => setOverrides((o) => ({ ...o, seed: Math.floor(Math.random() * 10_000) }))}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] text-fg-2 hover:border-line-strong"
              >
                <Shuffle className="size-3.5" /> Seed {cfg.seed}
              </button>
              <button onClick={() => setOverrides({})} className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[12px] text-fg-2 hover:border-line-strong">
                Reset
              </button>
            </div>
          </div>
          <div className="mt-6 space-y-5">
            {KNOBS.filter((k) => !k.only || k.only.includes(id)).map((k) => (
              <label key={k.key} className="block">
                <span className="flex items-center justify-between text-[13px]">
                  <span className="text-muted">{k.label}</span>
                  <span className="num text-fg">{k.fmt(cfg[k.key] as number)}</span>
                </span>
                <input
                  type="range"
                  min={k.min}
                  max={k.max}
                  step={k.step}
                  value={cfg[k.key] as number}
                  onChange={(e) => setOverrides((o) => ({ ...o, [k.key]: Number(e.target.value) }))}
                  className="mt-2 w-full accent-[var(--ember)]"
                />
              </label>
            ))}
          </div>
          <div className="mt-7 rounded-2xl border border-line bg-bg/40 p-4 text-[12.5px] leading-relaxed text-muted">
            <span className="font-medium text-fg">What should happen. </span>
            {meta.expectation}
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-faint">
            {DEFAULT_VAULT.positions} borrowers · LLTV {DEFAULT_VAULT.lltv * 100}% · max LTV {DEFAULT_VAULT.maxLtv * 100}% · 10-minute steps. Outcomes are scored against the
            hidden fundamental, which no vault can see.
          </p>
        </div>
      </div>

      {/* Outcomes */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {STRATEGIES.map((s) => (
          <Outcome key={s.id} res={res} id={s.id} name={s.name} blurb={s.blurb} upTo={upTo} />
        ))}
      </div>
    </div>
  );
}

function Read({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="bg-bg-2 px-4 py-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="num mt-1 flex min-h-6 items-center text-[15px]" style={{ color: tone }}>
        {value}
      </div>
    </div>
  );
}

function Chart({ res, cursor, upTo, onScrub }: { res: ComparisonResult; cursor: number | null; upTo: number; onScrub: (i: number) => void }) {
  const steps = res.steps;
  const g = useMemo(() => {
    const vals = steps.flatMap((s) => [s.truePrice, s.spotBlend, s.reference, s.lower ?? s.truePrice, s.upper ?? s.truePrice]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.08;
    const x = scaleLinear().domain([0, steps.length - 1]).range([M.l, W - M.r]);
    const y = scaleLinear().domain([lo - pad, hi + pad]).range([H - M.b, M.t]);
    const mk = (f: (s: StepSnapshot) => number | null) =>
      line<StepSnapshot>()
        .defined((s) => f(s) !== null && Number.isFinite(f(s)!))
        .x((s) => x(s.i))
        .y((s) => y(f(s)!))
        .curve(curveMonotoneX);
    const band = area<StepSnapshot>()
      .defined((s) => s.lower !== null && s.upper !== null)
      .x((s) => x(s.i))
      .y0((s) => y(s.lower!))
      .y1((s) => y(s.upper!))
      .curve(curveMonotoneX);
    const closed: Array<[number, number]> = [];
    steps.forEach((s, i) => {
      if (s.session !== 'WEEKEND' && s.session !== 'HOLIDAY') return;
      const last = closed[closed.length - 1];
      if (last && last[1] === i - 1) last[1] = i;
      else closed.push([i, i]);
    });
    return { x, y, mk, band, closed };
  }, [steps]);

  const shown = steps.slice(0, upTo + 1);
  const { x, y } = g;
  const rows: StrategyId[] = ['naive', 'frozen', 'clobell'];
  const stripY = H + 14;

  return (
    <svg
      viewBox={`0 0 ${W} ${H + 112}`}
      className="w-full touch-none"
      onPointerMove={(e) => {
        if (e.buttons !== 1) return;
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onScrub(Math.max(0, Math.min(steps.length - 1, Math.round(x.invert(((e.clientX - r.left) / r.width) * W)))));
      }}
      onPointerDown={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onScrub(Math.max(0, Math.min(steps.length - 1, Math.round(x.invert(((e.clientX - r.left) / r.width) * W)))));
      }}
      role="img"
      aria-label="Scenario price paths and vault liquidations"
    >
      {/* closed-session shading, one rect per contiguous closure */}
      {g.closed.map(([a, b]) => (
        <rect key={a} x={x(a)} y={M.t} width={x(b + 1) - x(a)} height={H - M.t - M.b} className="fill-fg/[0.035]" />
      ))}
      {/* events: labels stacked so neighbours never collide */}
      {res.run.events.map((ev, k) => (
        <g key={`${ev.i}-${ev.label}`}>
          <line x1={x(ev.i)} x2={x(ev.i)} y1={M.t} y2={H + 100} stroke="var(--fg)" strokeOpacity="0.18" strokeDasharray="3 4" />
          <text
            x={x(ev.i) > W * 0.7 ? x(ev.i) - 5 : x(ev.i) + 5}
            y={M.t + 11 + (k % 4) * 13}
            textAnchor={x(ev.i) > W * 0.7 ? 'end' : 'start'}
            className="fill-muted font-mono"
            fontSize="10"
          >
            {ev.label}
          </text>
        </g>
      ))}

      <path d={g.band(shown) ?? ''} fill="var(--ember)" fillOpacity="0.13" />
      <path d={g.mk((s) => s.truePrice)(shown) ?? ''} fill="none" stroke="var(--fg)" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="2 3" />
      <path d={g.mk((s) => s.reference)(shown) ?? ''} fill="none" stroke="var(--caution)" strokeWidth="1.6" />
      <path d={g.mk((s) => s.spotBlend)(shown) ?? ''} fill="none" stroke="var(--chain)" strokeWidth="1.4" strokeOpacity="0.9" />
      <path d={g.mk((s) => s.estimate)(shown) ?? ''} fill="none" stroke="var(--ember)" strokeWidth="2.4" />

      {/* state strip */}
      <text x={M.l} y={stripY - 3} className="fill-faint font-mono" fontSize="9" letterSpacing="1">
        CLOBELL STATE
      </text>
      {shown.map((s) => (
        <rect key={s.i} x={x(s.i)} y={stripY} width={Math.max(1, x(1) - x(0) + 0.4)} height={8} fill={STATE_COLOR[s.state]} />
      ))}

      {/* liquidation rows */}
      {rows.map((r, k) => {
        const ry = stripY + 26 + k * 22;
        return (
          <g key={r}>
            <line x1={M.l} x2={W - M.r} y1={ry} y2={ry} stroke="var(--line)" />
            <text x={M.l} y={ry - 5} className="fill-faint font-mono" fontSize="9" letterSpacing="1">
              {r.toUpperCase()}
            </text>
            {groupLiquidations(res.outcomes[r].liquidations.filter((l) => l.i <= upTo)).map((gp) => (
              <g key={`${gp.i}-${gp.correct}`}>
                <circle cx={x(gp.i)} cy={ry} r={3.5 + Math.sqrt(gp.n) * 1.6} fill={gp.correct ? 'var(--normal)' : 'var(--protection)'} stroke="var(--bg)" strokeWidth="1" />
                {gp.n > 1 && (
                  <text x={x(gp.i) + 7 + Math.sqrt(gp.n) * 1.6} y={ry + 3.5} fontSize="9.5" className="font-mono" fill={gp.correct ? 'var(--normal)' : 'var(--protection)'}>
                    ×{gp.n}
                  </text>
                )}
              </g>
            ))}
          </g>
        );
      })}

      {cursor !== null && <line x1={x(cursor)} x2={x(cursor)} y1={M.t} y2={H + 100} stroke="var(--ember)" strokeWidth="1.5" />}
    </svg>
  );
}

function groupLiquidations(ls: Array<{ i: number; correct: boolean }>) {
  const m = new Map<string, { i: number; correct: boolean; n: number }>();
  for (const l of ls) {
    // Bucket into ~1-hour clusters so a cascade reads as one mark with a count.
    const b = Math.floor(l.i / 6) * 6;
    const k = `${b}-${l.correct}`;
    const cur = m.get(k);
    if (cur) cur.n++;
    else m.set(k, { i: l.i, correct: l.correct, n: 1 });
  }
  return [...m.values()];
}

function Outcome({ res, id, name, blurb, upTo }: { res: ComparisonResult; id: StrategyId; name: string; blurb: string; upTo: number }) {
  const o = res.outcomes[id];
  const liq = o.liquidations.filter((l) => l.i <= upTo);
  const wrong = liq.filter((l) => !l.correct);
  const right = liq.filter((l) => l.correct);
  const loss = wrong.reduce((s, l) => s + l.borrowerLoss, 0);
  const bad = liq.reduce((s, l) => s + l.badDebt, 0);
  const partial = upTo < res.steps.length - 1;
  return (
    <div className={cn('panel-solid p-6', id === 'clobell' && 'ring-1 ring-normal/30')}>
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[15px] font-semibold">{name}</div>
          <div className="text-[12px] text-muted">{blurb}</div>
        </div>
        <span className="size-2.5 rounded-full" style={{ background: TONE[id] }} />
      </div>
      <div className="mt-6 grid grid-cols-3 gap-4">
        <Big label="Wrongful liquidations" v={String(wrong.length)} danger={wrong.length > 0} />
        <Big label="Borrower losses" v={fmtUsd(loss, { compact: loss >= 10_000, dp: 0 })} danger={loss > 0} />
        <Big label="Bad debt" v={fmtUsd(bad, { compact: bad >= 10_000, dp: 0 })} danger={bad > 1} />
      </div>
      <dl className="mt-5 space-y-1.5 border-t border-line pt-4 text-[12.5px]">
        <Row k="Correct liquidations" v={String(right.length)} />
        <Row k="Missed liquidations" v={partial ? '—' : String(o.missedLiquidations)} />
        <Row k="Blocked legitimate borrows" v={partial ? '—' : String(o.blockedLegitBorrows)} />
        <Row k="Unsafe borrows granted" v={partial ? '—' : String(o.unsafeBorrows)} />
        <Row k="Peak liquidations in one step" v={partial ? '—' : String(o.peakLiquidations)} />
        {id === 'clobell' && <Row k="Time to leave NORMAL" v={o.detectionMinutes === null ? '—' : `${o.detectionMinutes} min`} />}
      </dl>
    </div>
  );
}

function Big({ label, v, danger }: { label: string; v: string; danger?: boolean }) {
  return (
    <div>
      <div className="text-[11px] leading-tight text-muted">{label}</div>
      <div className={cn('num mt-2 text-[24px] font-medium leading-none tracking-tight', danger && 'text-protection')}>{v}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  );
}
