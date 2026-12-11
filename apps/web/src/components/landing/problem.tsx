'use client';

import { fmtBps, fmtUsd } from '@clobell/sdk';
import { motion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { Container, Counter, Reveal, SpotlightCard, Tag } from '@/components/ui';
import { useSnapshots } from '@/lib/hooks';

const STATEMENT =
  'Every Friday at 8pm New York time, the official price of a tokenized stock stops moving. For the next 48 hours DeFi keeps lending against it, and the only fresh price comes from pools a few thousand dollars deep.';

function Word({ children, progress, range }: { children: ReactNode; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <span className="relative mr-[0.24em] inline-block">
      <motion.span style={{ opacity }}>{children}</motion.span>
    </span>
  );
}

export function Problem({ lastWeekend }: { lastWeekend?: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.45'] });
  const words = STATEMENT.split(' ');
  const { data } = useSnapshots();

  const assets = data?.assets ?? [];
  const depth = assets.length ? assets.reduce((s, a) => s + a.report.totalLiquidityUsd, 0) : null;
  const tsla = assets.find((a) => a.symbol === 'TSLAc');
  const quoted = tsla?.venues.find((v) => v.quote);
  const block = tsla ? Number(tsla.blockNumber).toLocaleString() : null;

  return (
    <section className="relative py-32 sm:py-40">
      <Container>
        <div className="eyebrow mb-10 flex items-center gap-3">
          <span className="h-px w-6 bg-ember" />
          The weekend problem
        </div>
        <p ref={ref} className="max-w-6xl font-display text-[clamp(1.9rem,4.3vw,4.1rem)] font-medium leading-[1.06] tracking-[-0.035em]">
          {words.map((w, i) => {
            const start = i / words.length;
            const hl = /48|8pm|thousand/.test(w);
            return (
              <Word key={i} progress={scrollYProgress} range={[start, start + 1 / words.length]}>
                {hl ? <span className="text-ember">{w}</span> : w}
              </Word>
            );
          })}
        </p>

        <div className="mt-20 grid gap-4 md:grid-cols-3">
          <Reveal>
            <SpotlightCard className="h-full p-7">
              <Tag>Chainlink 24/5 schedule</Tag>
              <div className="mt-8 font-display text-[64px] font-semibold leading-none tracking-[-0.05em]">
                48<span className="text-muted">h</span>
              </div>
              <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
                Coinbase stock feeds on Base publish Sunday 8pm to Friday 8pm ET. Every weekend and holiday the reference freezes at its last print.
              </p>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.08}>
            <SpotlightCard className="h-full p-7" glow="var(--chain)">
              <Tag tone="chain">Live · Base mainnet</Tag>
              <div className="mt-8 font-display text-[64px] font-semibold leading-none tracking-[-0.05em]">
                <Counter value={depth} format={(v) => fmtUsd(v, { compact: v >= 10_000 })} />
              </div>
              <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
                Combined USDC depth within ±2% of price across the live TSLAc, NVDAc and AAPLc pools Clobell reads{block ? `, at block ${block}` : ''}.
              </p>
            </SpotlightCard>
          </Reveal>
          <Reveal delay={0.16}>
            <SpotlightCard className="h-full p-7" glow="var(--protection)">
              <Tag tone="danger">Executable quote</Tag>
              <div className="mt-8 font-display text-[64px] font-semibold leading-none tracking-[-0.05em]">
                {quoted?.quote ? <Counter value={quoted.quote.discountBps} format={(v) => fmtBps(-v, { dp: 1 })} /> : <span className="text-muted">—</span>}
              </div>
              <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
                {quoted?.quote
                  ? `Price impact of selling ${fmtUsd(quoted.quote.amountIn * quoted.spot, { dp: 0 })} of TSLAc into the Aerodrome pool right now (read-only quoter call, no trade).`
                  : 'Price impact of a $1,000 TSLAc sell, quoted read-only on Aerodrome. Shown when the quoter answers.'}
              </p>
            </SpotlightCard>
          </Reveal>
        </div>

        {lastWeekend && <div className="mt-4">{lastWeekend}</div>}
      </Container>
    </section>
  );
}
