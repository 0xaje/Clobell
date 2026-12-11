'use client';

import { fmtUsd } from '@clobell/sdk';
import { compareStrategies, SCENARIOS, type ScenarioId } from '@clobell/sdk/simulation';
import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import { useMemo, useState } from 'react';
import { Tag } from '@/components/ui';
import { cn } from '@/lib/cn';
import { fmtEtTime } from '@/lib/format';

const LLTV = 0.8;
const W = 760;
const H = 300;

type Series = { id: 'naive' | 'frozen' | 'clobell' | 'truth'; label: string; color: string; hf: Array<number | null> };

/**
 * Your own position under three vaults, across a controlled weekend. Health is
 * computed from each vault's own pricing rule at every step; Clobell's paused
 * steps are shown as gaps (no liquidation possible).
 */
export function PositionSandbox() {
  const [scenario, setScenario] = useState<ScenarioId>('manipulation');
  const [shares, setShares] = useState(10);
  const [ltv, setLtv] = useState(0.76);

  const data = useMemo(() => {
    const res = compareStrategies(scenario);
    const p0 = res.steps[0].truePrice;
    const debt = shares * p0 * ltv;
    const hf = (price: number | null) => (price && price > 0 ? (shares * price * LLTV) / debt : null);
    const series: Series[] = [
      { id: 'truth', label: 'True health (hidden)', color: 'var(--fg)', hf: res.steps.map((s) => hf(s.truePrice)) },
      { id: 'naive', label: 'Naive DEX vault', color: 'var(--protection)', hf: res.steps.map((s) => hf(s.spotBlend)) },
      { id: 'frozen', label: 'Frozen-oracle vault', color: 'var(--caution)', hf: res.steps.map((s) => hf(s.reference)) },
      {
        id: 'clobell',
        label: 'Clobell vault',
        color: 'var(--normal)',
        hf: res.reports.map((r) => (r.actions.pauseLiquidations || r.actions.liquidationPrice === null ? null : hf(r.actions.liquidationPrice))),
      },
    ];
    const firstBreach = (xs: Array<number | null>) => xs.findIndex((v) => v !== null && v < 1);
    const verdicts = series
      .filter((s) => s.id !== 'truth')
      .map((s) => {
        const i = firstBreach(s.hf);
        const truth = i >= 0 ? series[0].hf[i] : null;
        return { ...s, i, at: i >= 0 ? res.steps[i].t : null, truth, wrongful: i >= 0 && truth !== null && truth >= 1 };
      });
    const truthBreach = firstBreach(series[0].hf);
    return { res, series, verdicts, debt, p0, truthBreach };
  }, [scenario, shares, ltv]);

  const all = data.series.flatMap((s) => s.hf.filter((v): v is number => v !== null));
  const finite = all.filter((v) => v < 4);
  const lo = Math.min(0.85, ...finite) - 0.03;
  const hi = Math.max(1.3, ...finite) + 0.03;
  const x = scaleLinear().domain([0, data.res.steps.length - 1]).range([10, W - 10]);
  const y = scaleLinear().domain([lo, hi]).range([H - 10, 10]).clamp(true);
  const path = (xs: Array<number | null>) =>
    line<number | null>()
      .defined((v) => v !== null)
      .x((_, i) => x(i))
      .y((v) => y(v!))(xs) ?? '';

  return (
    <div className="panel-solid overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-6 py-5">
        <div>
          <h3 className="font-display text-[24px] font-semibold tracking-tight">Your position, three vaults</h3>
          <p className="mt-1 max-w-xl text-[13.5px] text-muted">Pick a weekend and a borrow size. We track your health factor under each vault’s pricing rule, step by step.</p>
        </div>
        <Tag tone="warn">Simulation · synthetic path</Tag>
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-5">
          <div>
            <div className="mb-2 text-[12px] text-muted">Weekend</div>
            <div className="grid grid-cols-1 gap-1.5">
              {SCENARIOS.filter((s) => s.id !== 'normal').map((s) => (
                <button
                  key={s.id}
                  onClick={() => setScenario(s.id)}
                  className={cn('rounded-xl border px-3 py-2 text-left text-[13px] transition-colors', s.id === scenario ? 'border-ember/50 bg-ember/[0.07] text-fg' : 'border-line text-muted hover:text-fg')}
                >
                  {s.title}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="flex justify-between text-[12px] text-muted">
              Collateral <span className="num text-fg">{shares} TSLAc</span>
            </span>
            <input type="range" min={1} max={100} value={shares} onChange={(e) => setShares(Number(e.target.value))} className="mt-2 w-full accent-[var(--ember)]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[12px] text-muted">
              Current LTV <span className="num text-fg">{Math.round(ltv * 100)}% · {fmtUsd(data.debt, { dp: 0 })}</span>
            </span>
            <input type="range" min={0.3} max={0.78} step={0.01} value={ltv} onChange={(e) => setLtv(Number(e.target.value))} className="mt-2 w-full accent-[var(--ember)]" />
          </label>
          <p className="text-[11.5px] leading-relaxed text-faint">Liquidation at health &lt; 1.00 (LLTV 80%). New borrows stop at 70% LTV; existing positions drift above it as prices move. Starting price {fmtUsd(data.p0)}.</p>
        </div>

        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
            <line x1={10} x2={W - 10} y1={y(1)} y2={y(1)} stroke="var(--protection)" strokeDasharray="4 4" strokeOpacity="0.6" />
            <text x={W - 12} y={y(1) - 6} textAnchor="end" fontSize="10" className="font-mono" fill="var(--protection)">
              LIQUIDATION · HF 1.00
            </text>
            {data.series.map((s) => (
              <path
                key={s.id}
                d={path(s.hf)}
                fill="none"
                stroke={s.color}
                strokeWidth={s.id === 'clobell' ? 2.4 : s.id === 'truth' ? 1.4 : 1.6}
                strokeDasharray={s.id === 'truth' ? '2 3' : undefined}
                strokeOpacity={s.id === 'truth' ? 0.6 : 0.95}
              />
            ))}
            {data.verdicts.map((v) =>
              v.i >= 0 ? (
                <g key={v.id}>
                  <circle cx={x(v.i)} cy={y(v.hf[v.i]!)} r="6" fill={v.color} stroke="var(--bg)" strokeWidth="2" />
                </g>
              ) : null,
            )}
          </svg>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[11.5px] text-muted">
            {data.series.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ background: s.color, opacity: s.id === 'truth' ? 0.6 : 1 }} />
                {s.label}
              </span>
            ))}
            <span className="text-faint">Gaps in the Clobell line are paused steps: no liquidation possible.</span>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {data.verdicts.map((v) => (
              <div key={v.id} className="rounded-2xl border border-line p-4">
                <div className="flex items-center gap-2 text-[13px] font-medium">
                  <span className="size-2 rounded-full" style={{ background: v.color }} />
                  {v.label}
                </div>
                <div className={cn('mt-2 text-[14px]', v.i < 0 ? 'text-normal' : v.wrongful ? 'text-protection' : 'text-fg')}>
                  {v.i < 0 ? 'You are never liquidated.' : v.wrongful ? 'Liquidated while actually healthy.' : 'Liquidated: the position really was underwater.'}
                </div>
                {v.at && (
                  <div className="mt-1 font-mono text-[11px] text-muted">
                    {fmtEtTime(v.at, { date: true })} ET · true HF {v.truth?.toFixed(2)}
                  </div>
                )}
              </div>
            ))}
          </div>
          {data.truthBreach >= 0 && (
            <p className="mt-3 text-[12px] text-muted">
              Your true health first drops below 1.00 at {fmtEtTime(data.res.steps[data.truthBreach].t, { date: true })} ET. A vault that never liquidates after that point
              would be carrying bad debt.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
