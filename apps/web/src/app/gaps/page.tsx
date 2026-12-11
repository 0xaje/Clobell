import type { Metadata } from 'next';
import { GapLab } from '@/components/gaps/gap-lab';
import { PageHero } from '@/components/page-hero';
import { Container, Tag } from '@/components/ui';
import { GAPS, replayAll } from '@/lib/backtest';
import { fmtEtTime } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Weekend Gap Lab',
  description: 'Real weekends on Base: what thin DEX pools said while the reference was frozen, what the bell said when it reopened, and what Clobell would have done.',
};

export default function GapsPage() {
  const data = replayAll();
  return (
    <>
      <PageHero
        eyebrow="Weekend Gap Lab · Base mainnet archive"
        title={
          <>
            What the pools said. <em className="font-serif font-normal italic text-muted">What the bell said.</em>
          </>
        }
        lede="Every recent closure for TSLAc, NVDAc and AAPLc, rebuilt from the chain: Chainlink rounds for Friday’s close and the reopen, archive reads of the deepest pool every few hours in between, and the Clobell engine replayed on top."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone="chain">Real data · block-referenced</Tag>
          <Tag>Generated {fmtEtTime(GAPS.generatedAt, { date: true })} ET</Tag>
          <Tag>Sampled every {GAPS.sampleEveryHours}h</Tag>
        </div>
      </PageHero>
      <Container>
        <GapLab data={data} />

        <div className="mt-14 grid gap-6 text-[14px] leading-relaxed text-muted md:grid-cols-3">
          <div>
            <h3 className="font-display text-[18px] font-semibold text-fg">How to read it</h3>
            <p className="mt-2">
              Pool error and Clobell error compare the last weekend value with the reference’s first print after feeds resume. Max drift is the largest gap
              between the pool and Friday’s frozen price during the closure.
            </p>
          </div>
          <div>
            <h3 className="font-display text-[18px] font-semibold text-fg">What the replay can’t see</h3>
            <p className="mt-2">
              Spot price was not sampled, so spot-versus-TWAP manipulation checks cannot fire here; the live engine runs them. Depth is in-range liquidity at the
              sampled block. Early in a pool’s life one large concentrated position can show deep liquidity at a dislocated price (TSLAc, 30 Oct).
            </p>
          </div>
          <div>
            <h3 className="font-display text-[18px] font-semibold text-fg">The honest takeaway</h3>
            <p className="mt-2">
              Weekend pools for these stocks are usually far below the depth needed to liquidate on, so the engine spends most closures in PROTECTION. Clobell’s
              estimate is not a better forecaster of the open than the frozen feed; it is a refusal to act on thin evidence.
            </p>
          </div>
        </div>
      </Container>
    </>
  );
}
