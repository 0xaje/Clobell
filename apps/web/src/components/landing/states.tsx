'use client';

import { MARKET_STATES, STATE_CODES, type MarketState } from '@clobell/sdk';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Accent, Container, Reveal, STATE_COLOR } from '@/components/ui';
import { cn } from '@/lib/cn';

const DETAIL: Record<MarketState, { headline: string; when: string[]; does: string[]; bits: string }> = {
  NORMAL: {
    headline: 'Business as usual.',
    when: ['Reference feed live and fresh', 'Depth above threshold', 'No manipulation evidence'],
    does: ['Borrow and withdraw at the estimate', 'Standard liquidations', 'Band ±0.3%'],
    bits: '0b00111',
  },
  CAUTION: {
    headline: 'Lend conservatively.',
    when: ['Reference frozen, blend in use', 'Divergence past half the cap', 'Confidence below 70'],
    does: ['Borrow at the lower bound, −5% LTV', 'Liquidate only if underwater at the upper bound', 'Band widens with time'],
    bits: '0b01011',
  },
  PROTECTION: {
    headline: 'Hold the line.',
    when: ['Spot/TWAP gap or liquidity pulled', 'Venues disagree on thin depth', 'Sequencer down, or confidence below 45'],
    does: ['New borrows and withdrawals off', 'Liquidations paused', 'Band-gated only if the move is proven sustained'],
    bits: '0b10000',
  },
  REOPENING: {
    headline: 'Reconcile at the bell.',
    when: ['First hour after feeds resume', 'First 30 minutes after the regular open', 'After any weekend or holiday'],
    does: ['Fresh reference replaces the blend', 'Risky borrows held back', 'Band-gated liquidations'],
    bits: '0b01000',
  },
};

export function States() {
  const [hover, setHover] = useState<MarketState>('PROTECTION');
  return (
    <section className="relative border-t border-line py-32">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-2xl">
            <Reveal>
              <div className="eyebrow mb-5 flex items-center gap-3">
                <span className="h-px w-6 bg-ember" />
                Programmable states
              </div>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 className="font-display text-huge font-semibold text-balance">
                Four states. <Accent className="text-muted">One byte of policy.</Accent>
              </h2>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <p className="max-w-sm text-[15px] leading-relaxed text-muted">
              Every report carries a state and an actions bitmask. Lending markets don’t have to interpret prices: they read what is allowed.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {MARKET_STATES.map((s, i) => {
            const d = DETAIL[s];
            const color = STATE_COLOR[s];
            const on = hover === s;
            return (
              <Reveal key={s} delay={i * 0.06}>
                <motion.article
                  onPointerEnter={() => setHover(s)}
                  onFocus={() => setHover(s)}
                  tabIndex={0}
                  className={cn('relative flex h-full min-h-[440px] flex-col overflow-hidden rounded-[22px] border p-6 transition-colors duration-500 outline-none')}
                  style={{
                    borderColor: on ? `color-mix(in oklab, ${color} 45%, transparent)` : 'var(--line)',
                    background: on ? `linear-gradient(180deg, color-mix(in oklab, ${color} 12%, transparent), transparent 70%)` : 'var(--card)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] tracking-[0.14em]" style={{ color }}>
                      0{STATE_CODES[s]} · {s}
                    </span>
                    <span className="relative grid size-3 place-items-center">
                      <span className="absolute inset-0 rounded-full animate-pulse-dot" style={{ background: color, opacity: on ? 0.6 : 0 }} />
                      <span className="relative size-2 rounded-full" style={{ background: color }} />
                    </span>
                  </div>
                  <h3 className="mt-10 font-display text-[30px] font-semibold leading-[1.02] tracking-[-0.035em]">{d.headline}</h3>
                  <div className="mt-7">
                    <div className="eyebrow mb-2.5">When</div>
                    <ul className="space-y-1.5 text-[13.5px] text-fg-2">
                      {d.when.map((w) => (
                        <li key={w} className="flex gap-2">
                          <span className="mt-[9px] h-px w-2.5 shrink-0" style={{ background: color }} />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-6">
                    <div className="eyebrow mb-2.5">Lending does</div>
                    <ul className="space-y-1.5 text-[13.5px] text-fg-2">
                      {d.does.map((w) => (
                        <li key={w} className="flex gap-2">
                          <span className="mt-[9px] h-px w-2.5 shrink-0 bg-fg/30" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-auto pt-8">
                    <div className="flex items-center justify-between rounded-xl border border-line bg-bg/40 px-3 py-2 font-mono text-[11px]">
                      <span className="text-muted">actions</span>
                      <span style={{ color }}>{d.bits}</span>
                    </div>
                  </div>
                </motion.article>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
