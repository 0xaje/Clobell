import { ArrowUpRight, Check, X } from 'lucide-react';
import { historicalBorrowingPolicy } from '../../../../reference/lib/borrowing-evidence';
import { Tag } from '@/components/ui';
import { mainnetAddressUrl, mainnetBlockUrl, PREVIEW, REPO_BLOB } from '@/lib/evidence';

const n = (v: string | number, dp = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;

/**
 * The teammate's historical borrowing preview, rebuilt in this design. Every market
 * number is read from evidence/market-data/borrowing-preview.json, which pins Base
 * mainnet block 68,760,210. Only the position (0.22 NVDAc, 0.50 USDC debt) is illustrative.
 */
export function BorrowingPreview() {
  const P = PREVIEW;
  const m = P.market;
  const s = P.scenario;
  const block = Number(m.network.blockNumber);
  const conventional = Number(P.conventionalRaw) / 1e6;
  const cap = Number(P.capRaw) / 1e6;
  const collateralValue = Number(P.collateralValueRaw) / 1e6;
  const max = Math.max(conventional, ...P.candidates.map((c) => Number(c.request)));
  const ref = m.reference.data as { price: string; description: string };
  const pool = m.pool.data as { spotUsdcPerToken: string; feeMillionths: number };

  const facts: [string, string, string?][] = [
    ['Position (illustrative)', `${s.collateral} NVDAc · ${s.debt} USDC debt`],
    ['Reference', `$${n(ref.price)} · ${ref.description} 24/5`, mainnetAddressUrl(m.reference.address!)],
    ['Pool spot', `$${n(pool.spotUsdcPerToken)} · Aerodrome Slipstream ${(pool.feeMillionths / 10000).toFixed(2)}%`, mainnetAddressUrl(m.pool.address!)],
    ['Collateral value', `${n(collateralValue, 6)} USDC`],
  ];

  return (
    <div className="panel-solid min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone="chain">Recorded mainnet</Tag>
          <a href={mainnetBlockUrl(block)} target="_blank" rel="noreferrer" className="link-underline inline-flex items-center gap-1 font-mono text-[12px] text-fg-2">
            Base block {block.toLocaleString('en-US')} <ArrowUpRight className="size-3 opacity-60" aria-hidden />
          </a>
        </div>
        <span className="font-mono text-[11.5px] text-faint">read-only quotes · no trade executed</span>
      </div>

      <div className="grid gap-10 p-6 sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="min-w-0">
          <dl className="divide-y divide-line">
            {facts.map(([k, v, href]) => (
              <div key={k} className="grid grid-cols-[7rem_1fr] gap-3 py-2.5 sm:grid-cols-[9rem_1fr] sm:gap-4 text-[13.5px]">
                <dt className="text-muted">{k}</dt>
                <dd className="min-w-0 font-mono text-[12.5px] text-fg-2">
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer" className="link-underline hover:text-fg">
                      {v}
                    </a>
                  ) : (
                    v
                  )}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 space-y-5">
            {[
              { label: 'Conventional limit', sub: `${pct(s.ltvBps)} LTV minus existing debt`, value: conventional, color: 'var(--faint)' },
              { label: 'Liquidity-checked cap', sub: 'Largest tested passing candidate', value: cap, color: 'var(--ember)' },
            ].map((b) => (
              <div key={b.label}>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[14px] font-medium">{b.label}</span>
                  <span className="font-mono text-[18px]">{n(b.value)} USDC</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-fg/5">
                  <div className="h-full rounded-full" style={{ width: `${(b.value / max) * 100}%`, background: b.color }} />
                </div>
                <div className="mt-1.5 text-[12.5px] text-muted">{b.sub}</div>
              </div>
            ))}
            <p className="text-[13.5px] leading-relaxed text-muted">
              Both requests pass the loan-to-value check. The largest tested passing candidate is <span className="font-mono text-fg">{n(conventional - cap, 6)} USDC</span> below the conventional limit.
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="eyebrow">How each request is tested</div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
            Assume the price falls {pct(s.declineBps)} and the position is liquidated at a {pct(s.liquidationThresholdBps)} threshold with a {pct(s.bonusBps)} bonus and{' '}
            {pct(s.closeFactorBps)} close factor. That fixes how much NVDAc a liquidator must sell. Quote that exact sale against the pool at this block; if it lands more than{' '}
            {pct(s.maxExecutionDiscountBps)} below spot, the request fails.
          </p>
          <div className="mt-6 grid gap-3">
            {P.candidates.map((c) => {
              const q = c.quote.data as { amountIn: string; amountOutUsdc: string; ticksCrossed: number };
              return (
                <div
                  key={c.request}
                  className="rounded-2xl border p-5"
                  style={{
                    borderColor: `color-mix(in oklab, ${c.passes ? 'var(--normal)' : 'var(--protection)'} 30%, transparent)`,
                    background: `color-mix(in oklab, ${c.passes ? 'var(--normal)' : 'var(--protection)'} 5%, transparent)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[15px] font-medium">Borrow {n(c.request)} more USDC</span>
                    <span className={`inline-flex items-center gap-1.5 font-mono text-[12px] uppercase tracking-[0.1em] ${c.passes ? 'text-normal' : 'text-protection'}`}>
                      {c.passes ? <Check className="size-3.5" aria-hidden /> : <X className="size-3.5" aria-hidden />}
                      {c.passes ? 'Liquidity passed' : 'Liquidity failed'}
                    </span>
                  </div>
                  <p className="mt-3 text-[13.5px] text-muted">
                    Full policy at snapshot: <strong className="text-fg">{historicalBorrowingPolicy.state}</strong>.{' '}
                    {historicalBorrowingPolicy.borrowingAllowed ? 'Asset policy permits borrowing.' : 'Borrowing blocked.'}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-3 font-mono text-[12.5px]">
                    <div>
                      <div className="font-sans text-[11.5px] text-muted">Liquidator sells</div>
                      <div className="mt-1">{n(q.amountIn, 4)} NVDAc</div>
                    </div>
                    <div>
                      <div className="font-sans text-[11.5px] text-muted">Pool pays</div>
                      <div className="mt-1">{n(q.amountOutUsdc)} USDC</div>
                    </div>
                    <div>
                      <div className="font-sans text-[11.5px] text-muted">Below spot</div>
                      <div className={`mt-1 ${c.passes ? '' : 'text-protection'}`}>{pct(c.discount)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-t border-line px-6 py-5 sm:px-8">
        <ul className="grid gap-x-8 gap-y-1.5 text-[12.5px] leading-relaxed text-muted md:grid-cols-2">
          {m.limitations.map((l) => (
            <li key={l} className="flex gap-2">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" />
              {l}
            </li>
          ))}
        </ul>
        <a
          href={REPO_BLOB + 'evidence/market-data/borrowing-preview.json'}
          target="_blank"
          rel="noreferrer"
          className="link-underline mt-4 inline-flex items-center gap-1 font-mono text-[12px] text-fg-2 hover:text-fg"
        >
          evidence/market-data/borrowing-preview.json <ArrowUpRight className="size-3 opacity-60" aria-hidden />
        </a>
      </div>
    </div>
  );
}
