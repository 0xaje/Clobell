'use client';

import { fmtBps, fmtUsd } from '@clobell/sdk';
import { motion, useScroll, useTransform } from 'motion/react';
import { useRef } from 'react';
import { BaseMark } from '@/components/brand-icon';
import { Accent, Button, Container, StatePill } from '@/components/ui';
import { useSnapshots } from '@/lib/hooks';
import { WeekDial } from './week-dial';

const ease = [0.16, 1, 0.3, 1] as const;

function Line({ children, delay, className }: { children: React.ReactNode; delay: number; className?: string }) {
  return (
    <span className="block overflow-hidden pb-[0.06em]">
      <motion.span className={`block ${className ?? ''}`} initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 1.1, delay, ease }}>
        {children}
      </motion.span>
    </span>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const dialY = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, -40]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const { data } = useSnapshots();
  const tsla = data?.assets.find((a) => a.symbol === 'TSLAc');

  return (
    <section ref={ref} className="relative isolate overflow-hidden pt-32 pb-24 sm:pt-40">
      {/* Background: aurora + fading grid */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="aurora" />
        <div className="grid-lines absolute inset-0 radial-mask opacity-60" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-bg to-transparent" />
      </div>

      <Container>
        <div className="grid items-center gap-16 lg:grid-cols-[1.12fr_0.88fr] lg:gap-8">
          <motion.div style={{ y: textY, opacity: fade }}>
            <motion.a
              href="https://base.org/stocksmaxxing"
              target="_blank"
              rel="noreferrer"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease }}
              className="group mb-8 inline-flex items-center gap-2.5 rounded-full border border-line bg-card py-1 pl-1 pr-3.5 text-[12.5px] text-fg-2 backdrop-blur transition-colors hover:border-line-strong"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full bg-fg/[0.06] px-2 py-0.5">
                <BaseMark className="size-3" />
                <span className="font-medium text-fg">Base</span>
              </span>
              Built for Stocks Maxxing Season
              <span className="text-muted transition-transform group-hover:translate-x-0.5">→</span>
            </motion.a>

            <h1 className="font-display font-semibold text-[clamp(3.1rem,8.2vw,8.4rem)] leading-[0.88] tracking-[-0.055em]">
              <Line delay={0.1}>The market</Line>
              <Line delay={0.18}>closes.</Line>
              <Line delay={0.3} className="text-ember">
                <Accent className="pr-[0.08em]">DeFi doesn’t.</Accent>
              </Line>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.55, ease }}
              className="mt-8 max-w-xl text-[17.5px] leading-relaxed text-muted text-pretty"
            >
              Clobell is the risk layer for tokenized stocks on Base. It knows when the bell rings, prices the weekend from{' '}
              <span className="text-fg">guarded DEX evidence</span>, and tells lending markets when to{' '}
              <span className="text-fg">stop liquidating</span>.
            </motion.p>

            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.68, ease }} className="mt-9 flex flex-wrap items-center gap-3">
              <Button href="/terminal" size="lg" arrow>
                Open the Risk Terminal
              </Button>
              <Button href="/vault#preview" variant="secondary" size="lg">
                Explore Borrowing Preview
              </Button>
            </motion.div>

            <motion.dl
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1, delay: 0.9 }}
              className="mt-12 grid max-w-xl grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line"
            >
              <HeroStat label="TSLAc state" value={tsla ? <StatePill state={tsla.report.state} size="sm" /> : <span className="num text-[15px] text-muted">···</span>} />
              <HeroStat label="Clobell estimate" value={<span className="num text-[15px]">{tsla ? fmtUsd(tsla.report.estimatedPrice) : '···'}</span>} />
              <HeroStat
                label="Band (±)"
                value={<span className="num text-[15px]">{tsla ? fmtBps(tsla.report.bandBps) : '···'}</span>}
                foot={tsla ? `block ${Number(tsla.blockNumber).toLocaleString()}` : 'reading Base…'}
              />
            </motion.dl>
          </motion.div>

          <motion.div style={{ y: dialY }} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.4, delay: 0.2, ease }}>
            <WeekDial />
          </motion.div>
        </div>
      </Container>
    </section>
  );
}

function HeroStat({ label, value, foot }: { label: string; value: React.ReactNode; foot?: string }) {
  return (
    <div className="bg-bg-2/80 px-4 py-3.5 backdrop-blur">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="mt-1.5 flex min-h-6 items-center">{value}</dd>
      {foot && <dd className="mt-1 truncate font-mono text-[10px] text-faint">{foot}</dd>}
    </div>
  );
}
