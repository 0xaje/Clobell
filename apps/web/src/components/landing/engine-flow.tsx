'use client';

import { capFor, DEFAULT_PARAMS, fmtBps, fmtUsd, getAsset } from '@clobell/sdk';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { BaseMark, BrandIcon, Monogram } from '@/components/brand-icon';
import { Accent, Container, Reveal } from '@/components/ui';
import { cn } from '@/lib/cn';
import { actionBits, bin5 } from '@/lib/format';
import { useSnapshots } from '@/lib/hooks';

const INPUTS = [
  { icon: <BrandIcon name="chainlink" className="size-4" />, title: 'Chainlink 24/5 reference', sub: 'Coinbase NAV feeds · 8 dp' },
  { icon: <Monogram letters="AE" />, title: 'Aerodrome Slipstream TWAP', sub: 'Observation-backed, depth ±2%' },
  { icon: <Monogram letters="U3" />, title: 'Uniswap v3 TWAP', sub: 'Second venue for dispersion' },
  { icon: <BaseMark className="size-4" />, title: 'Base sequencer uptime', sub: 'L2 liveness + grace period' },
  { icon: <Monogram letters="NY" />, title: 'NYSE calendar', sub: 'Holidays, half-days, DST' },
];

const GUARDS = [
  { k: 'w', title: 'Liquidity weighting', sub: 'Dust venues are ignored' },
  { k: 'c', title: 'Volatility cap', sub: '2.5·σ·√t from the last print' },
  { k: 'm', title: 'Manipulation evidence', sub: 'Spot/TWAP, liquidity pulls, dispersion' },
  { k: 'p', title: 'Persistence test', sub: '4h, same sign, deep, clean' },
];

function useOutputs() {
  const { data } = useSnapshots();
  const a = data?.assets.find((x) => x.symbol === 'TSLAc');
  const r = a?.report;
  return {
    live: !!r,
    block: a ? Number(a.blockNumber).toLocaleString() : null,
    rows: [
      { k: 'getEstimatedPrice', v: r ? fmtUsd(r.estimatedPrice) : '···' },
      { k: 'getConfidenceBand', v: r ? `±${fmtBps(r.bandBps)}` : '···' },
      { k: 'getRiskScore', v: r ? `${Math.round(r.riskScore)} / 100` : '···' },
      { k: 'getMarketState', v: r ? r.state : '···' },
      { k: 'getRecommendedActions', v: r ? bin5(actionBits(r.actions)) : '···' },
      { k: 'getReopeningRisk', v: a ? `P95 ${fmtBps(a.reopening.downsideP95Bps, { dp: 1 })}` : '···' },
    ],
  };
}

function Beam({ delay = 0, vertical = false }: { delay?: number; vertical?: boolean }) {
  return (
    <div className={cn('relative overflow-hidden', vertical ? 'mx-auto h-10 w-px' : 'h-px w-full')}>
      <div className={cn('absolute inset-0', vertical ? 'bg-gradient-to-b' : 'bg-gradient-to-r', 'from-line-strong via-line-strong to-line-strong')} />
      <motion.div
        className={cn('absolute', vertical ? 'inset-x-0 h-8 bg-gradient-to-b' : 'inset-y-0 w-16 bg-gradient-to-r', 'from-transparent via-ember to-transparent')}
        initial={vertical ? { top: '-30%' } : { left: '-20%' }}
        animate={vertical ? { top: '130%' } : { left: '120%' }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay, repeatDelay: 0.6 }}
      />
    </div>
  );
}

function Column({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('panel p-5', className)}>
      <div className="eyebrow mb-4">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

export function EngineFlow() {
  const tsla = getAsset('TSLAc')!;
  const outputs = useOutputs();
  const [hours, setHours] = useState(48);
  const params = useMemo(() => ({ ...DEFAULT_PARAMS, ...tsla.params }), [tsla]);
  const cap = capFor(params, hours);
  const sustained = Math.min(params.maxCapBps, cap * params.sustainedCapExpansion);

  return (
    <section className="relative overflow-hidden border-t border-line py-32">
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-50 fade-mask-y" />
      <Container className="relative">
        <div className="max-w-3xl">
          <Reveal>
            <div className="eyebrow mb-5 flex items-center gap-3">
              <span className="h-px w-6 bg-ember" />
              The engine
            </div>
          </Reveal>
          <Reveal delay={0.05}>
            <h2 className="font-display text-huge font-semibold text-balance">
              Evidence in. <Accent className="text-muted">Policy out.</Accent>
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
              The same math runs in TypeScript and in Solidity. A parity suite checks them against each other on hundreds of timestamps, so what you see in the
              terminal is what a contract reads on-chain.
            </p>
          </Reveal>
        </div>

        <div className="mt-16 grid items-center gap-4 lg:grid-cols-3 xl:grid-cols-[1fr_56px_1fr_56px_1fr]">
          <Reveal>
            <Column title="Inputs · Base mainnet">
              {INPUTS.map((x) => (
                <div key={x.title} className="flex items-center gap-3 rounded-xl border border-line bg-bg/40 px-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-fg/[0.05] text-fg-2">{x.icon}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium">{x.title}</span>
                    <span className="block truncate text-[11.5px] text-muted">{x.sub}</span>
                  </span>
                </div>
              ))}
            </Column>
          </Reveal>
          <div className="hidden xl:block">
            <Beam />
          </div>
          <div className="lg:hidden">
            <Beam vertical />
          </div>
          <Reveal delay={0.08}>
            <Column title="Guards" className="border-ember/30">
              {GUARDS.map((g, i) => (
                <div key={g.k} className="relative overflow-hidden rounded-xl border border-line bg-bg/40 px-3.5 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] text-ember">0{i + 1}</span>
                    <span className="text-[13.5px] font-medium">{g.title}</span>
                  </div>
                  <div className="mt-0.5 pl-6 text-[11.5px] text-muted">{g.sub}</div>
                </div>
              ))}
            </Column>
          </Reveal>
          <div className="hidden xl:block">
            <Beam delay={0.8} />
          </div>
          <div className="lg:hidden">
            <Beam vertical delay={0.8} />
          </div>
          <Reveal delay={0.16}>
            <Column title="Outputs · TSLAc, live">
              {outputs.rows.map((o) => (
                <div key={o.k} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg/40 px-3.5 py-2.5 font-mono text-[12px]">
                  <span className="truncate text-fg-2">{o.k}()</span>
                  <span className="shrink-0 text-fg">{o.v}</span>
                </div>
              ))}
              <p className="pt-1 font-mono text-[10.5px] text-faint">{outputs.block ? `Base mainnet · block ${outputs.block}` : 'Reading Base mainnet…'}</p>
            </Column>
          </Reveal>
        </div>

        {/* Cap calculator */}
        <Reveal delay={0.1}>
          <div className="panel-solid mt-6 grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <div className="eyebrow">How far can the weekend move the price?</div>
              <p className="mt-3 font-mono text-[13px] leading-relaxed text-fg-2">
                cap = clamp(2.5 · σ · √(h / 8760), 1.5%, 25%)
                <br />
                <span className="text-muted">σ for TSLAc = {fmtBps(params.annualVolBps, { dp: 0 })} annualised (model input)</span>
              </p>
              <label className="mt-8 block">
                <span className="flex items-center justify-between text-[13px] text-muted">
                  <span>Hours since the last reference print</span>
                  <span className="num text-fg">{hours}h</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={120}
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                  className="mt-3 w-full accent-[var(--ember)]"
                  aria-label="Hours since the last reference print"
                />
                <span className="mt-1 flex justify-between font-mono text-[10px] text-faint">
                  <span>1h</span>
                  <span>48h · weekend</span>
                  <span>120h · long weekend</span>
                </span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line p-5">
                <div className="text-[12px] text-muted">Normal cap</div>
                <div className="num mt-3 text-[40px] font-medium leading-none tracking-tight text-ember">±{fmtBps(cap, { dp: 1 })}</div>
                <div className="mt-3 text-[12px] leading-relaxed text-muted">The blend can’t move further than this from Friday’s print.</div>
              </div>
              <div className="rounded-2xl border border-line p-5">
                <div className="text-[12px] text-muted">Proven move</div>
                <div className="num mt-3 text-[40px] font-medium leading-none tracking-tight">±{fmtBps(sustained, { dp: 1 })}</div>
                <div className="mt-3 text-[12px] leading-relaxed text-muted">Widened ×{params.sustainedCapExpansion} (max 25%) once a deep, clean move persists 4h.</div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
