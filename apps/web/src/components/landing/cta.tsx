'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { BellMark } from '@/components/logo';
import { Accent, Button, Container } from '@/components/ui';

export function Cta() {
  const [rings, setRings] = useState<number[]>([]);
  const [swing, setSwing] = useState(0);
  const ring = () => {
    const id = Date.now();
    setSwing((s) => s + 1);
    setRings((r) => [...r.slice(-4), id]);
    setTimeout(() => setRings((r) => r.filter((x) => x !== id)), 1800);
  };
  return (
    <section className="relative py-24">
      <Container>
        <div className="relative isolate overflow-hidden rounded-[32px] border border-line bg-bg-2 px-6 py-20 text-center sm:px-16 sm:py-28">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <div className="aurora opacity-80" />
            <div className="grid-lines absolute inset-0 radial-mask opacity-50" />
          </div>

          <button onClick={ring} className="relative mx-auto grid size-28 place-items-center rounded-full outline-none" aria-label="Ring the bell">
            <AnimatePresence>
              {rings.map((id) => (
                <motion.span
                  key={id}
                  className="absolute inset-0 rounded-full border border-ember"
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: 3.2, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
                />
              ))}
            </AnimatePresence>
            <span className="absolute inset-3 rounded-full bg-ember/10 blur-xl" />
            <span key={swing} className={swing ? '[&_.bell-body]:animate-bell' : 'animate-float'}>
              <BellMark className="size-24 text-fg" />
            </span>
          </button>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">tap the bell</p>

          <h2 className="mx-auto mt-10 max-w-4xl font-display text-giant font-semibold text-balance">
            Let lending markets hear <Accent className="text-ember">the closing bell.</Accent>
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
            Watch the live risk state, replay a weekend, or wire the engine into your market.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Button href="/terminal" size="lg" arrow>
              Open the terminal
            </Button>
            <Button href="/developers" variant="secondary" size="lg">
              Integrate Clobell
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
