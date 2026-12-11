import type { ReactNode } from 'react';
import { Container, Reveal } from './ui';

export function PageHero({ eyebrow, title, lede, children }: { eyebrow: ReactNode; title: ReactNode; lede?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden pt-36 pb-12 sm:pt-44">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="aurora opacity-70" />
        <div className="grid-lines absolute inset-0 radial-mask opacity-50" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-bg to-transparent" />
      </div>
      <Container>
        <Reveal>
          <div className="eyebrow mb-6 flex items-center gap-3">
            <span className="h-px w-6 bg-ember" />
            {eyebrow}
          </div>
        </Reveal>
        <Reveal delay={0.05}>
          <h1 className="max-w-5xl font-display text-giant font-semibold text-balance">{title}</h1>
        </Reveal>
        {lede && (
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-muted text-pretty">{lede}</p>
          </Reveal>
        )}
        {children && (
          <Reveal delay={0.15}>
            <div className="mt-8">{children}</div>
          </Reveal>
        )}
      </Container>
    </section>
  );
}
