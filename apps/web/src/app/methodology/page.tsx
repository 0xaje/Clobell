import { capFor, DEFAULT_PARAMS, fmtBps, getAsset, type EngineParams } from '@clobell/sdk';
import { scaleLinear } from 'd3-scale';
import { line } from 'd3-shape';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DocsNav } from '@/components/docs-nav';
import { PageHero } from '@/components/page-hero';
import { Container, STATE_COLOR, Tag } from '@/components/ui';
import { replayAll } from '@/lib/backtest';

export const metadata: Metadata = {
  title: 'Methodology',
  description: 'How Clobell values tokenized stocks while the market is closed: reference freshness, liquidity-weighted TWAP, time-scaled caps, confidence bands, manipulation evidence, the state machine and the Monday gap model.',
};

const NAV = [
  { id: 'premise', label: 'Premise' },
  { id: 'reference', label: '1 · Reference' },
  { id: 'venues', label: '2 · Venues & blend' },
  { id: 'cap', label: '3 · The cap' },
  { id: 'band', label: '4 · Band & confidence' },
  { id: 'evidence', label: '5 · Manipulation vs. moves' },
  { id: 'states', label: '6 · State machine' },
  { id: 'gap', label: '7 · Monday gap' },
  { id: 'backtest', label: 'Backtest' },
  { id: 'limits', label: 'What it can’t do' },
];

function Section({ id, n, title, children }: { id: string; n?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28">
      {n && <div className="font-mono text-[12px] tracking-[0.14em] text-ember">{n}</div>}
      <h2 className="mt-2 font-display text-[clamp(1.8rem,3vw,2.4rem)] font-semibold leading-tight tracking-tight">{title}</h2>
      <div className="mt-5 space-y-4 text-[15.5px] leading-[1.75] text-fg-2 [&_strong]:font-medium [&_strong]:text-fg">{children}</div>
    </section>
  );
}

function Formula({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <figure className="panel-solid my-6 overflow-x-auto px-6 py-5">
      <div className="whitespace-pre font-mono text-[13.5px] leading-[1.9] text-fg">{children}</div>
      {note && <figcaption className="mt-3 border-t border-line pt-3 text-[12.5px] text-muted">{note}</figcaption>}
    </figure>
  );
}

function CapChart() {
  const W = 720;
  const H = 260;
  const m = { l: 44, r: 20, t: 18, b: 34 };
  const assets = ['TSLAc', 'NVDAc', 'AAPLc'] as const;
  const colors = ['var(--ember)', 'var(--chain)', 'var(--fg-2)'];
  const hours = Array.from({ length: 73 }, (_, i) => i);
  const x = scaleLinear().domain([0, 72]).range([m.l, W - m.r]);
  const y = scaleLinear().domain([0, 2600]).range([H - m.b, m.t]);
  const series = assets.map((s) => {
    const p: EngineParams = { ...DEFAULT_PARAMS, ...(getAsset(s)?.params ?? {}) };
    return { s, p, d: line<number>().x((h) => x(h)).y((h) => y(capFor(p, h)))(hours) ?? '' };
  });
  return (
    <figure className="panel-solid my-6 p-5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cap width versus hours since the last reference round">
        {[0, 500, 1000, 1500, 2000, 2500].map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={m.l - 8} y={y(v) + 3.5} textAnchor="end" fontSize="10" className="fill-muted font-mono">
              {v / 100}%
            </text>
          </g>
        ))}
        {[0, 12, 24, 36, 48, 60, 72].map((h) => (
          <text key={h} x={x(h)} y={H - 12} textAnchor="middle" fontSize="10" className="fill-muted font-mono">
            {h}h
          </text>
        ))}
        <line x1={x(65.5)} x2={x(65.5)} y1={m.t} y2={H - m.b} stroke="var(--fg)" strokeOpacity="0.3" strokeDasharray="3 4" />
        <text x={x(65.5) - 6} y={m.t + 10} textAnchor="end" fontSize="10" className="fill-muted font-mono">
          Sun 20:00 ET reopen
        </text>
        {series.map((sr, i) => (
          <path key={sr.s} d={sr.d} fill="none" stroke={colors[i]} strokeWidth={2} />
        ))}
      </svg>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted">
        {series.map((sr, i) => (
          <span key={sr.s} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: colors[i] }} />
            {sr.s} · σ {fmtBps(sr.p.annualVolBps, { dp: 0 })}/yr · {fmtBps(capFor(sr.p, 65.5), { dp: 1 })} at reopen
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export default function MethodologyPage() {
  const replays = replayAll();
  return (
    <>
      <PageHero
        eyebrow="Methodology"
        title={
          <>
            Doubt, <em className="font-serif font-normal italic text-muted">quantified.</em>
          </>
        }
        lede="Every number Clobell produces comes from a short chain of rules you can check: when to trust the reference, how much the pools may move the estimate, how wide the band is, and when a lending market should stop acting. This page is that chain."
      >
        <div className="flex flex-wrap gap-2">
          <Tag>Same maths in TypeScript and Solidity</Tag>
          <Tag>Parameters per asset</Tag>
        </div>
      </PageHero>

      <Container className="grid gap-12 lg:grid-cols-[200px_1fr]">
        <aside>
          <DocsNav items={NAV} />
        </aside>
        <article className="min-w-0 max-w-3xl space-y-20">
          <Section id="premise" title="Premise">
            <p>
              Coinbase’s tokenized stocks trade on Base around the clock, but the price they are supposed to track does not. Chainlink’s “Coinbase TICKER” reference feeds
              publish <strong>24/5</strong>: from Sunday 20:00 ET to Friday 20:00 ET, then they hold their last value through the weekend and on exchange holidays.
            </p>
            <p>
              For about 65½ hours a week, the only live prices are on-chain pools, and those are thin. A lending market that reads them will liquidate on whatever a
              single trader prints. One that reads the frozen feed will keep lending at Friday’s price through a real crash. Clobell sits between the two and
              answers a narrower question: <strong>how much of what the pools say should a lending market act on right now?</strong>
            </p>
          </Section>

          <Section id="reference" n="01" title="Trust the reference while it is fresh">
            <p>
              The engine computes the session from a built-in NYSE calendar (holidays and early closes included) and checks the reference against it. The reference
              is <strong>fresh</strong> when the session says it should be publishing, it is within its heartbeat plus grace, and either it has published since
              coverage resumed or an hour has passed since then.
            </p>
            <Formula note="While fresh, the estimate is the reference itself with a ±0.30% band. Pools that trade away from it are flagged DEX_DISLOCATION and ignored.">
              {`fresh = referenceLive
     ∧ age ≤ heartbeat + grace
     ∧ (publishedSinceResume ∨ timeSinceResume > reopeningWindow)`}
            </Formula>
            <p>
              Total-return feeds already include dividends and splits, so Clobell never applies the token’s multiplier a second time. The Base sequencer uptime feed
              is read on every report; a sequencer outage or the hour after a restart is a hard flag.
            </p>
          </Section>

          <Section id="venues" n="02" title="Observe every pool, weight by depth">
            <p>
              Pools are discovered on Aerodrome Slipstream and Uniswap v3 against USDC. For each we read a <strong>TWAP</strong> (up to 30 minutes, shorter if the
              pool’s observation buffer is shorter), the spot price, and the <strong>depth</strong>: USD of in-range liquidity executable within ±2% of spot. Depth
              six hours earlier is read as a baseline. Pools with less than $100 of depth are excluded as dust.
            </p>
            <Formula note="TWAPs, not spot, enter the blend. A spot print can still raise flags (below), but it cannot move the estimate by itself.">
              {`blend      = Σ twapᵢ · depthᵢ  /  Σ depthᵢ
dispersion = maxᵢ | twapᵢ / blend − 1 |
liquidity  = √ min(1, Σ depthᵢ / targetDepth) × 100`}
            </Formula>
          </Section>

          <Section id="cap" n="03" title="Let time, not trades, decide how far the estimate can move">
            <p>
              While the reference is frozen, the estimate starts at the last reference price and follows the blend, but only inside a <strong>cap</strong> that
              widens with the square root of time since the last round, scaled by the asset’s volatility. A pool can’t drag the estimate 10% at 3 a.m. Saturday
              because a stock doesn’t plausibly move 10% in a few hours with no news flow and no exchange open.
            </p>
            <Formula note="TSLAc uses σ = 60%/yr, NVDAc 50%, AAPLc 28%. A sustained move (section 5) triples the cap, still bounded by 25%.">
              {`σ(h)     = annualVol · √(h / 8760)
cap(h)   = clamp( 2.5 · σ(h),  1.5%,  25% )
estimate = reference · (1 + clamp(blend / reference − 1,  −cap,  +cap))`}
            </Formula>
            <CapChart />
          </Section>

          <Section id="band" n="04" title="Say how sure you are">
            <p>
              The <strong>band</strong> is what a lending market should actually use: borrow against the lower edge, liquidate only past the upper. It adds four
              independent sources of doubt in quadrature: elapsed time, venue disagreement, missing depth, and whatever the cap had to throw away.
            </p>
            <Formula>
              {`band = √( σ(h)² + dispersion² + ((1 − depthFactor) · 5%)² + (excessOverCap / 2)² )
       floored at 0.30%`}
            </Formula>
            <p>
              <strong>Confidence</strong> (0–100) multiplies freshness, depth and agreement, and is cut when the cap binds or manipulation is suspected. The
              risk score is its complement, floored by state.
            </p>
            <Formula>
              {`confidence = 100 · (0.35 + 0.65 · 1/(1 + h/72))
                 · (0.30 + 0.70 · √depthFactor)
                 · (0.40 + 0.60 · agreement)
                 · (cap binding ? (sustained ? 0.85 : 0.60) : 1)
                 · (manipulation ? 0.60 : 1)`}
            </Formula>
          </Section>

          <Section id="evidence" n="05" title="Tell manipulation from a real move">
            <p>Both look like the pool price leaving the reference. They differ in how they happen.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="panel-solid p-5">
                <div className="text-[13px] font-semibold text-protection">Manipulation evidence</div>
                <ul className="mt-3 space-y-2 text-[14px] text-fg-2">
                  <li>Spot more than 2.5% from its own TWAP: a fast, forced print.</li>
                  <li>Depth more than 50% below its six-hour baseline: liquidity pulled first.</li>
                  <li>Thin venues disagreeing by more than 2%.</li>
                  <li>A capped move more than twice the cap that has not persisted.</li>
                </ul>
              </div>
              <div className="panel-solid p-5">
                <div className="text-[13px] font-semibold text-normal">A sustained move</div>
                <ul className="mt-3 space-y-2 text-[14px] text-fg-2">
                  <li>At least 3% divergence, in one direction.</li>
                  <li>Held for four hours across on-chain checkpoints (each ≥ 2% and the same sign).</li>
                  <li>Real depth throughout, above $25k.</li>
                  <li>No manipulation evidence in any checkpoint.</li>
                </ul>
              </div>
            </div>
            <p>
              Checkpoints are written by a permissionless, rate-limited <code className="font-mono text-[14px] text-fg">checkpoint(asset)</code> call, so the
              history the engine trusts lives on-chain and costs an attacker four hours of holding a price against arbitrage.
            </p>
          </Section>

          <Section id="states" n="06" title="Turn doubt into four instructions">
            <p>Rules are checked in order; the first that matches wins.</p>
            <ol className="space-y-2.5">
              {[
                ['PROTECTION', 'Reference unavailable, or the sequencer is down.'],
                ['REOPENING', 'Within an hour of the reference resuming.'],
                ['NORMAL', 'Reference fresh and no hard flags (a hard flag here gives PROTECTION).'],
                ['PROTECTION', 'Hard flag, manipulation, thin depth or confidence below 45, unless a clean sustained move keeps it in CAUTION.'],
                ['CAUTION', 'Confidence below 70, cap binding, venues disagreeing, a sustained move, or divergence past half the cap.'],
                ['NORMAL', 'Otherwise: a calm, deep, agreeing weekend.'],
              ].map(([s, r], i) => (
                <li key={i} className="flex gap-4 rounded-2xl border border-line px-4 py-3">
                  <span className="num w-5 shrink-0 text-muted">{i + 1}</span>
                  <span className="w-28 shrink-0 font-mono text-[12.5px]" style={{ color: STATE_COLOR[s as keyof typeof STATE_COLOR] }}>
                    {s}
                  </span>
                  <span className="text-[14px]">{r}</span>
                </li>
              ))}
            </ol>
            <p>
              Each state maps to actions: borrows, withdrawals, standard or band-gated liquidations, or a pause, plus an LTV haircut. The full table is in the{' '}
              <Link href="/developers#states" className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ember">
                developer reference
              </Link>
              .
            </p>
          </Section>

          <Section id="gap" n="07" title="Size Monday before it happens">
            <p>
              The reopening model is deliberately simple: a normal distribution centred on the guarded estimate’s divergence from the frozen reference, with σ over
              the full horizon from the last round to the next one. It answers “how far could the reference reopen from where it froze?” so a market can size
              buffers before Sunday evening. It does not predict direction.
            </p>
            <Formula>
              {`horizon  = hours since last round + hours until coverage resumes
expected = estimate / reference − 1
P95↓     = expected − 1.645 · σ(horizon)
P99↓     = expected − 2.326 · σ(horizon)`}
            </Formula>
          </Section>

          <Section id="backtest" title="Backtest on real weekends">
            <p>
              We replayed recent closures through the engine using archived Chainlink rounds and pool TWAP and depth sampled every three hours from Base mainnet,
              then compared three answers to the price the reference reopened at: the deepest pool’s TWAP, Clobell’s estimate, and the frozen Friday value.
            </p>
            <div className="panel-solid overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-[13px]">
                <thead className="border-b border-line text-[11px] uppercase tracking-[0.1em] text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Asset</th>
                    <th className="px-4 py-3 font-medium">Closures</th>
                    <th className="px-4 py-3 text-right font-medium">Pool |err|</th>
                    <th className="px-4 py-3 text-right font-medium">Clobell |err|</th>
                    <th className="px-4 py-3 text-right font-medium">Frozen |err|</th>
                    <th className="px-4 py-3 text-right font-medium">Worst pool excursion</th>
                    <th className="px-4 py-3 text-right font-medium">PROTECTION</th>
                  </tr>
                </thead>
                <tbody>
                  {replays.map((r) => {
                    const counts = r.weekends.reduce(
                      (acc, w) => {
                        for (const [k, v] of Object.entries(w.stateCounts)) acc[k] = (acc[k] ?? 0) + v;
                        return acc;
                      },
                      {} as Record<string, number>,
                    );
                    const total = Object.values(counts).reduce((a, b) => a + b, 0);
                    return (
                      <tr key={r.symbol} className="border-t border-line">
                        <td className="px-4 py-3 font-medium">{r.symbol}</td>
                        <td className="num px-4 py-3">{r.summary.complete}</td>
                        <td className="num px-4 py-3 text-right">{fmtBps(r.summary.meanAbsDexErrBps, { dp: 2 })}</td>
                        <td className="num px-4 py-3 text-right">{fmtBps(r.summary.meanAbsClobellErrBps, { dp: 2 })}</td>
                        <td className="num px-4 py-3 text-right">{fmtBps(r.summary.meanAbsFrozenErrBps, { dp: 2 })}</td>
                        <td className="num px-4 py-3 text-right">{r.summary.worstDexDev ? fmtBps(Math.abs(r.summary.worstDexDev.bps), { dp: 1 }) : '—'}</td>
                        <td className="num px-4 py-3 text-right">{total ? `${Math.round(((counts.PROTECTION ?? 0) / total) * 100)}%` : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p>
              <strong>The honest reading:</strong> on these weekends the frozen Friday price was usually the closest guess for where the reference reopened, and
              Clobell does not beat it as a forecaster. That isn’t its job. What the table also shows is that the pools spent most weekend hours too thin to trust,
              that they strayed by up to 10–13% from the reference, and that Clobell spent those hours in PROTECTION, refusing to liquidate on them. A frozen feed
              gets lucky on calm weekends and fails silently on a real crash; a pool-reading market fails loudly on a thin one. Clobell is built to fail neither way.
            </p>
            <p>
              Every weekend, chart and sample is in the{' '}
              <Link href="/gaps" className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ember">
                Gap Lab
              </Link>
              ; the crash and manipulation cases the history doesn’t contain are in the{' '}
              <Link href="/simulator" className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ember">
                Scenario Lab
              </Link>
              .
            </p>
          </Section>

          <Section id="limits" title="What it can’t do">
            <ul className="list-disc space-y-2 pl-5 marker:text-ember">
              <li>See liquidity that is not on-chain, or orders that will arrive at the open.</li>
              <li>Know about news. A real weekend event that the pools reflect slowly will be followed slowly, at the speed the cap allows.</li>
              <li>Clear an underwater position while paused. The cap, the sustained-move path and band-gated REOPENING bound that risk; they don’t remove it.</li>
              <li>Replace an audit. The contracts are hackathon code.</li>
            </ul>
          </Section>
        </article>
      </Container>
    </>
  );
}
