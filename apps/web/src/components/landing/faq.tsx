'use client';

import { Plus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Accent, Container, Reveal } from '@/components/ui';

const FAQ = [
  {
    q: 'Is Clobell an oracle?',
    a: 'It is a risk layer on top of oracles. While the official feed is live, Clobell passes it through with a tight band. When it freezes, Clobell builds a guarded estimate from DEX evidence and, more importantly, tells a lending market what it may safely do: borrow at which price, liquidate at which price, or pause.',
  },
  {
    q: 'Why not use a 24/7 price feed instead?',
    a: 'Chainlink lists 24/7 smoothed feeds for these stocks, and asks integrators to contact them before using those feeds. Clobell shows them in the terminal for comparison and can take them as another input. Either way a price is not a policy: a protocol still needs to know when the evidence behind a weekend price is too thin to liquidate on.',
  },
  {
    q: 'Can someone manipulate the weekend estimate?',
    a: 'Cheaply, no. The estimate is a TWAP, weighted by real depth, capped to a volatility budget from the last official print, and checked for spot/TWAP gaps, pulled liquidity and venue disagreement. Any of that evidence moves the market to PROTECTION, where liquidations pause instead of following the attacker.',
  },
  {
    q: 'What if the crash is real?',
    a: 'Pausing forever would create bad debt, so Clobell tests for persistence: a deep, clean, same-direction move held for four hours is treated as information. The cap widens threefold and liquidations resume, band-gated against the upper bound so only positions underwater on any reading are closed.',
  },
  {
    q: 'Is the data on this site real?',
    a: 'The terminal, ticker and Gap Lab read Base mainnet: Chainlink rounds, pool observations and read-only quoter calls, with the block number shown next to the figures. The Scenario Lab is a controlled simulation with synthetic inputs and is labelled that way everywhere it appears.',
  },
  {
    q: 'What is deployed?',
    a: 'On Base Sepolia today: a policy registry, a borrowing guard and a reference vault. That vault has completed a deposit, a liquidity-capped borrow and a full repayment, and every receipt is on the Evidence page. The on-chain risk engine, adapters and three-mode demo vaults have a parity suite against the SDK and a fork test against live Base mainnet pools, but are not deployed from this build yet; the Vault page says so plainly.',
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="relative border-t border-line py-32">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[0.75fr_1.25fr]">
          <Reveal>
            <h2 className="font-display text-huge font-semibold text-balance">
              Questions <Accent className="text-muted">worth asking.</Accent>
            </h2>
          </Reveal>
          <div>
            {FAQ.map((f, i) => {
              const on = open === i;
              return (
                <Reveal key={f.q} delay={i * 0.04}>
                  <div className="border-b border-line">
                    <button onClick={() => setOpen(on ? null : i)} className="group flex w-full items-center justify-between gap-6 py-6 text-left" aria-expanded={on}>
                      <span className="font-display text-[clamp(1.15rem,1.8vw,1.45rem)] font-medium tracking-tight transition-colors group-hover:text-ember">{f.q}</span>
                      <motion.span animate={{ rotate: on ? 45 : 0 }} className="grid size-8 shrink-0 place-items-center rounded-full border border-line">
                        <Plus className="size-4" />
                      </motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {on && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                          <p className="max-w-2xl pb-7 text-[15.5px] leading-relaxed text-muted">{f.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </Container>
    </section>
  );
}
