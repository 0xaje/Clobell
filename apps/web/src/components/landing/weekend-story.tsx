'use client';

import type { MarketState } from '@clobell/sdk';
import { Check, Minus, X } from 'lucide-react';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Accent, Container, STATE_COLOR, StatePill, Tag } from '@/components/ui';
import { cn } from '@/lib/cn';

type Act = 'yes' | 'gated' | 'no';

interface Chapter {
  time: string;
  day: string;
  title: string;
  body: string;
  state: MarketState;
  mode: string;
  borrow: Act;
  withdraw: Act;
  liquidations: { label: string; act: Act };
  /** 0..1 position along the illustrative path. */
  at: number;
}

const CHAPTERS: Chapter[] = [
  {
    day: 'FRI',
    time: '16:00',
    title: 'Closing bell',
    body: 'The regular session ends but the 24/5 reference keeps printing through post-market. Clobell passes it through with a tight band.',
    state: 'NORMAL',
    mode: 'LIVE_REFERENCE',
    borrow: 'yes',
    withdraw: 'yes',
    liquidations: { label: 'Standard', act: 'yes' },
    at: 0.08,
  },
  {
    day: 'FRI',
    time: '20:00',
    title: 'The feed freezes',
    body: 'The last print becomes the anchor. Clobell switches to a liquidity-weighted DEX TWAP, capped to 2.5σ of the time elapsed and wrapped in a widening band.',
    state: 'CAUTION',
    mode: 'GUARDED_BLEND',
    borrow: 'gated',
    withdraw: 'gated',
    liquidations: { label: 'Band-gated', act: 'gated' },
    at: 0.26,
  },
  {
    day: 'SAT',
    time: '03:10',
    title: 'Someone leans on a thin pool',
    body: 'Liquidity is pulled and spot is dumped 18% below its own TWAP. That is manipulation evidence, not news. The cap holds, new borrows stop, and liquidations pause.',
    state: 'PROTECTION',
    mode: 'GUARDED_BLEND',
    borrow: 'no',
    withdraw: 'no',
    liquidations: { label: 'Paused', act: 'no' },
    at: 0.48,
  },
  {
    day: 'SUN',
    time: '20:00',
    title: 'Feeds resume',
    body: 'The reference prints again. Clobell reconciles its weekend estimate against the fresh print and keeps risk tight for the first hour of coverage.',
    state: 'REOPENING',
    mode: 'LIVE_REFERENCE',
    borrow: 'no',
    withdraw: 'no',
    liquidations: { label: 'Band-gated', act: 'gated' },
    at: 0.78,
  },
  {
    day: 'MON',
    time: '10:00',
    title: 'Opening bell, settled',
    body: 'Thirty minutes after the regular open the reopening window closes. Fresh reference, deep books: back to standard operations.',
    state: 'NORMAL',
    mode: 'LIVE_REFERENCE',
    borrow: 'yes',
    withdraw: 'yes',
    liquidations: { label: 'Standard', act: 'yes' },
    at: 0.96,
  },
];

// Illustrative path (not market data): reference flat over the weekend, DEX noisy, attack dip, gap at reopen.
const W = 560;
const H = 230;
const PATH: Array<[number, number]> = [
  [0, 0.42], [0.04, 0.4], [0.08, 0.43], [0.12, 0.41], [0.16, 0.44], [0.2, 0.42], [0.24, 0.45], [0.28, 0.43], [0.32, 0.47], [0.36, 0.44],
  [0.4, 0.48], [0.44, 0.46], [0.46, 0.5], [0.47, 0.86], [0.49, 0.84], [0.51, 0.5], [0.55, 0.49], [0.6, 0.52], [0.65, 0.5], [0.7, 0.53],
  [0.75, 0.52], [0.78, 0.58], [0.82, 0.57], [0.87, 0.59], [0.92, 0.58], [1, 0.6],
];
/** Vertical stretch so the moves read clearly in the panel. */
const Y = (v: number) => Math.round((0.2 + (v - 0.4) * 1.5) * H * 100) / 100;
const toXY = ([x, y]: [number, number]) => [Math.round(x * W * 100) / 100, Y(y)] as const;
const dexD = PATH.map((p, i) => `${i ? 'L' : 'M'}${toXY(p).join(' ')}`).join(' ');
const refY = Y(0.42);

function ActRow({ label, act, detail }: { label: string; act: Act; detail?: string }) {
  const Icon = act === 'yes' ? Check : act === 'gated' ? Minus : X;
  const color = act === 'yes' ? 'var(--normal)' : act === 'gated' ? 'var(--caution)' : 'var(--protection)';
  return (
    <div className="flex items-center justify-between border-t border-line py-3 text-[13.5px]">
      <span className="text-muted">{label}</span>
      <span className="inline-flex items-center gap-2 font-medium" style={{ color }}>
        <motion.span key={act} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="grid size-5 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
          <Icon className="size-3" strokeWidth={3} />
        </motion.span>
        {detail ?? (act === 'yes' ? 'Allowed' : act === 'gated' ? 'At the conservative bound' : 'Off')}
      </span>
    </div>
  );
}

function ChapterBlock({ c, i, onActive }: { c: Chapter; i: number; onActive: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-45% 0px -45% 0px' });
  useEffect(() => {
    if (inView) onActive(i);
  }, [inView, i, onActive]);
  return (
    <div ref={ref} className="flex min-h-[62vh] flex-col justify-center py-10 lg:min-h-[78vh]">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-[12px] tracking-[0.14em] text-ember">{c.day}</span>
        <span className="num text-[40px] font-semibold leading-none tracking-tight">{c.time}</span>
        <span className="font-mono text-[11px] text-muted">ET</span>
      </div>
      <h3 className="mt-5 font-display text-[clamp(1.8rem,3.2vw,2.8rem)] font-semibold leading-[1.02] tracking-[-0.035em]">{c.title}</h3>
      <p className="mt-4 max-w-md text-[16px] leading-relaxed text-muted">{c.body}</p>
      <div className="mt-6 lg:hidden">
        <StatePill state={c.state} />
      </div>
    </div>
  );
}

export function WeekendStory() {
  const [active, setActive] = useState(0);
  const c = CHAPTERS[active];
  const color = STATE_COLOR[c.state];
  const [cx, cy] = toXY(PATH.reduce((best, p) => (Math.abs(p[0] - c.at) < Math.abs(best[0] - c.at) ? p : best), PATH[0]));

  return (
    <section className="relative border-t border-line">
      <Container>
        <div className="grid gap-10 pt-28 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
          <div>
            <div className="eyebrow mb-5 flex items-center gap-3">
              <span className="h-px w-6 bg-ember" />
              Anatomy of a weekend
            </div>
            <h2 className="font-display text-huge font-semibold text-balance">
              65½ hours <Accent className="text-muted">between bells.</Accent>
            </h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-muted">From Friday’s close to Monday’s open, Clobell changes what lending markets are allowed to do, minute by minute.</p>
            {CHAPTERS.map((ch, i) => (
              <ChapterBlock key={ch.title} c={ch} i={i} onActive={setActive} />
            ))}
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-28 pb-24">
              <div className="panel-solid overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                  <div className="flex items-center gap-3">
                    <AnimatePresence mode="wait">
                      <motion.span key={c.state + active} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
                        <StatePill state={c.state} size="lg" />
                      </motion.span>
                    </AnimatePresence>
                    <span className="font-mono text-[11px] text-muted">{c.mode}</span>
                  </div>
                  <Tag>Illustrative path</Tag>
                </div>

                <div className="relative px-6 pt-6">
                  <svg viewBox={`-10 -10 ${W + 20} ${H + 30}`} className="w-full overflow-visible">
                    {/* weekend shading */}
                    <rect x={0.16 * W} y={-10} width={(0.78 - 0.16) * W} height={H + 20} className="fill-fg/[0.03]" />
                    <text x={0.47 * W} y={H + 16} textAnchor="middle" className="fill-faint font-mono" fontSize="10" letterSpacing="1.5">
                      REFERENCE FROZEN
                    </text>
                    {/* reference line */}
                    <line x1={0} x2={0.26 * W} y1={refY} y2={refY} stroke="var(--fg)" strokeWidth="2" />
                    <line x1={0.26 * W} x2={0.78 * W} y1={refY} y2={refY} stroke="var(--fg)" strokeOpacity="0.4" strokeWidth="1.5" strokeDasharray="4 5" />
                    <line x1={0.78 * W} x2={W} y1={Y(0.58)} y2={Y(0.6)} stroke="var(--fg)" strokeWidth="2" />
                    {/* clobell band */}
                    <motion.path
                      d={`M ${0.26 * W} ${refY - 6} C ${0.4 * W} ${refY - 22}, ${0.6 * W} ${Y(0.47) - 34}, ${0.78 * W} ${Y(0.5) - 36} L ${0.78 * W} ${Y(0.62) + 26} C ${0.6 * W} ${Y(0.58) + 34}, ${0.4 * W} ${refY + 38}, ${0.26 * W} ${refY + 6} Z`}
                      fill="var(--ember)"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: active >= 1 && active <= 3 ? 0.12 : 0 }}
                    />
                    {/* dex path */}
                    <path d={dexD} fill="none" stroke="var(--chain)" strokeWidth="1.6" strokeOpacity="0.8" />
                    {/* clobell estimate (capped) */}
                    <path
                      d={`M 0 ${refY} L ${0.26 * W} ${refY} C ${0.4 * W} ${refY + 4}, ${0.46 * W} ${Y(0.47)}, ${0.5 * W} ${Y(0.48)} S ${0.7 * W} ${Y(0.52)}, ${0.78 * W} ${Y(0.56)} L ${W} ${Y(0.6)}`}
                      fill="none"
                      stroke="var(--ember)"
                      strokeWidth="2.5"
                    />
                    {/* cursor */}
                    <motion.line animate={{ x1: cx, x2: cx }} y1={-10} y2={H + 4} stroke={color} strokeOpacity="0.5" strokeDasharray="2 4" transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
                    <motion.circle animate={{ cx, cy }} r="6" fill="var(--bg)" stroke={color} strokeWidth="3" transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
                  </svg>
                  <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 pb-5 text-[11.5px] text-muted">
                    <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-fg" /> Reference feed</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-chain" /> DEX spot</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-ember" /> Clobell estimate + band</span>
                  </div>
                </div>

                <div className="px-6 pb-3">
                  <ActRow label="New borrows" act={c.borrow} detail={c.borrow === 'gated' ? 'Lower bound, −5% LTV' : undefined} />
                  <ActRow label="Collateral withdrawals" act={c.withdraw} detail={c.withdraw === 'gated' ? 'Valued at lower bound' : undefined} />
                  <ActRow label="Liquidations" act={c.liquidations.act} detail={c.liquidations.label} />
                </div>

                <div className="flex border-t border-line">
                  {CHAPTERS.map((ch, i) => (
                    <div key={ch.title} className={cn('relative flex-1 px-3 py-3 text-center transition-colors', i === active ? 'text-fg' : 'text-faint')}>
                      <div className="font-mono text-[10px] tracking-[0.12em]">{ch.day}</div>
                      <div className="num text-[12px]">{ch.time}</div>
                      {i === active && <motion.span layoutId="story-tab" className="absolute inset-x-2 top-0 h-0.5 rounded-full" style={{ background: STATE_COLOR[ch.state] }} />}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
