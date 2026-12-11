'use client';

import { fmtUsd } from '@clobell/sdk';
import { compareStrategies, STRATEGIES, type ComparisonResult, type StrategyId } from '@clobell/sdk/simulation';
import { useEffect, useState } from 'react';
import { Accent, Button, Container, Counter, Reveal, SpotlightCard, Tag } from '@/components/ui';
import { cn } from '@/lib/cn';

const TONE: Record<StrategyId, string> = { naive: 'var(--protection)', frozen: 'var(--caution)', clobell: 'var(--normal)' };

export function ScenarioTeaser() {
  const [res, setRes] = useState<Record<string, ComparisonResult> | null>(null);
  useEffect(() => {
    // Deterministic, runs in a few ms; done after mount to keep SSR light.
    setRes({ manipulation: compareStrategies('manipulation'), crash: compareStrategies('crash') });
  }, []);
  const m = res?.manipulation.outcomes;
  const c = res?.crash.outcomes;

  return (
    <section className="relative border-t border-line py-32">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="max-w-2xl">
            <Reveal>
              <div className="eyebrow mb-5 flex items-center gap-3">
                <span className="h-px w-6 bg-ember" />
                Scenario Lab
              </div>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 className="font-display text-huge font-semibold text-balance">
                Same weekend. <Accent className="text-muted">Three vaults.</Accent>
              </h2>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-5 text-[17px] leading-relaxed text-muted">
                A 48-borrower book faces a manipulated pool at 3am Saturday, then a genuine crash. One vault trusts the pool, one trusts the frozen feed, one
                trusts Clobell.
              </p>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <Tag tone="warn">Controlled simulation · synthetic inputs</Tag>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-3 lg:grid-cols-3">
          {STRATEGIES.map((s, i) => {
            const mo = m?.[s.id];
            const co = c?.[s.id];
            const hero = s.id === 'clobell';
            return (
              <Reveal key={s.id} delay={i * 0.07}>
                <SpotlightCard glow={TONE[s.id]} className={cn('h-full p-7', hero && 'ring-1 ring-normal/40')}>
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold">{s.name}</span>
                    <span className="size-2 rounded-full" style={{ background: TONE[s.id] }} />
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted">{s.blurb}</p>

                  <div className="mt-8 grid grid-cols-2 gap-6">
                    <div>
                      <div className="text-[11.5px] text-muted">Wrongful liquidations</div>
                      <div className="mt-2 font-display text-[52px] font-semibold leading-none tracking-[-0.05em]" style={{ color: mo && mo.incorrectLiquidations > 0 ? TONE.naive : undefined }}>
                        <Counter value={mo ? mo.incorrectLiquidations : null} format={(v) => Math.round(v).toString()} />
                      </div>
                      <div className="mt-1 text-[11px] text-faint">manipulated pool</div>
                    </div>
                    <div>
                      <div className="text-[11.5px] text-muted">Bad debt</div>
                      <div className="mt-2 font-display text-[52px] font-semibold leading-none tracking-[-0.05em]" style={{ color: co && co.badDebt > 1 ? TONE.frozen : undefined }}>
                        <Counter value={co ? co.badDebt : null} format={(v) => fmtUsd(v, { compact: true, dp: 0 })} />
                      </div>
                      <div className="mt-1 text-[11px] text-faint">genuine crash</div>
                    </div>
                  </div>

                  <div className="mt-7 space-y-2 border-t border-line pt-5 text-[13px]">
                    <Row label="Borrower losses (manipulation)" value={mo ? fmtUsd(mo.borrowerLoss, { dp: 0 }) : '—'} />
                    <Row label="Correct liquidations (crash)" value={co ? String(co.correctLiquidations) : '—'} />
                    <Row label="Time to detect" value={mo?.detectionMinutes != null ? `${mo.detectionMinutes} min` : hero ? '—' : 'never'} />
                  </div>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-4">
          <Button href="/simulator" arrow>
            Open the Scenario Lab
          </Button>
          <span className="text-[13px] text-muted">Five scenarios, adjustable attack size, depth, crash and gap. Same engine as the contracts.</span>
        </div>
      </Container>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted">{label}</span>
      <span className="num text-fg">{value}</span>
    </div>
  );
}
