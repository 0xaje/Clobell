import { CodeTabs } from '@/components/code-tabs';
import { Accent, Button, Container, Reveal } from '@/components/ui';
import { highlight } from '@/lib/highlight';
import { SNIPPETS } from '@/lib/snippets';

const POINTS = [
  { k: 'One call', v: 'getPolicyPrices() returns the borrow price, liquidation price, action bits and LTV haircut in one read.' },
  { k: 'Drop-in', v: 'Morpho-style oracle and AggregatorV3 adapters for markets that already speak those interfaces.' },
  { k: 'Same math', v: 'TypeScript SDK and Solidity engine are tested against each other: price within 1e-9, band ±1 bps.' },
];

export async function DevSection() {
  const [sol, ts, morpho] = await Promise.all([highlight(SNIPPETS.solidity, 'solidity'), highlight(SNIPPETS.sdk, 'ts'), highlight(SNIPPETS.morpho, 'solidity')]);
  return (
    <section className="relative border-t border-line py-32">
      <Container>
        <div className="grid gap-14 xl:grid-cols-[0.8fr_1.2fr] xl:gap-16">
          <div>
            <Reveal>
              <div className="eyebrow mb-5 flex items-center gap-3">
                <span className="h-px w-6 bg-ember" />
                For builders
              </div>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 className="font-display text-huge font-semibold text-balance">
                Ten lines to stop <Accent className="text-muted">weekend liquidations.</Accent>
              </h2>
            </Reveal>
            <div className="mt-10 space-y-6">
              {POINTS.map((p, i) => (
                <Reveal key={p.k} delay={0.1 + i * 0.05}>
                  <div className="flex gap-5 border-t border-line pt-5">
                    <span className="w-24 shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-ember">{p.k}</span>
                    <p className="text-[15px] leading-relaxed text-fg-2">{p.v}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <Reveal delay={0.25}>
              <div className="mt-10 flex flex-wrap gap-3">
                <Button href="/developers" arrow>
                  Read the docs
                </Button>
                <Button href="/methodology" variant="secondary">
                  Methodology
                </Button>
              </div>
            </Reveal>
          </div>
          <Reveal delay={0.1} className="min-w-0">
            <CodeTabs
              tabs={[
                { id: 'sol', label: 'Solidity', file: 'StockLendingMarket.sol', html: sol, raw: SNIPPETS.solidity },
                { id: 'ts', label: 'TypeScript', file: 'risk.ts', html: ts, raw: SNIPPETS.sdk },
                { id: 'adapters', label: 'Adapters', file: 'Deploy.s.sol', html: morpho, raw: SNIPPETS.morpho },
              ]}
            />
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
