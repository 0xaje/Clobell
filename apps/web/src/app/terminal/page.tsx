import type { Metadata } from 'next';
import { PageHero } from '@/components/page-hero';
import { Terminal } from '@/components/terminal/terminal';
import { Container, Tag } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Risk Terminal',
  description: 'Live Clobell risk state for Coinbase tokenized stocks on Base: estimate, confidence band, policy actions, reopening risk and full provenance.',
};

export default function TerminalPage() {
  return (
    <>
      <PageHero
        eyebrow="Risk Terminal · live"
        title={
          <>
            Every input, <em className="font-serif font-normal italic text-muted">every reason.</em>
          </>
        }
        lede="The engine’s live view of each stock: what it estimates, how sure it is, what it would let a lending market do, and exactly which block, round and pool every number came from."
      >
        <div className="flex flex-wrap gap-2">
          <Tag tone="chain">Base mainnet · read-only</Tag>
          <Tag>Refreshes every 60s</Tag>
          <Tag>No API keys</Tag>
        </div>
      </PageHero>
      <Container>
        <Terminal />
      </Container>
    </>
  );
}
