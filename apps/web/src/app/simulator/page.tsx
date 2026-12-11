import type { Metadata } from 'next';
import { PageHero } from '@/components/page-hero';
import { Simulator } from '@/components/simulator/simulator';
import { Container, Tag } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Scenario Lab',
  description: 'Three lending vaults face the same weekend: a naive DEX vault, a frozen-oracle vault and a Clobell vault. Five scenarios, adjustable attacks, crashes and gaps.',
};

export default function SimulatorPage() {
  return (
    <>
      <PageHero
        eyebrow="Scenario Lab · controlled simulation"
        title={
          <>
            Same weekend. <em className="font-serif font-normal italic text-muted">Three vaults.</em>
          </>
        }
        lede="A naive vault trusts the pool. A frozen vault trusts Friday’s price. A Clobell vault trusts the engine. Push the attack, deepen the crash, widen the gap, and watch who gets liquidated and who eats the bad debt."
      >
        <div className="flex flex-wrap gap-2">
          <Tag tone="warn">Synthetic market paths · not market data</Tag>
          <Tag>Same engine as the contracts</Tag>
          <Tag>Deterministic seeds</Tag>
        </div>
      </PageHero>
      <Container>
        <Simulator />
      </Container>
    </>
  );
}
