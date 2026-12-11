'use client';

import { fmtBps, fmtUsd } from '@clobell/sdk';
import type { LiveAssetSnapshot } from '@clobell/sdk/onchain';
import Link from 'next/link';
import { BrandIcon } from '@/components/brand-icon';
import { STATE_COLOR } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useSnapshots } from '@/lib/hooks';

const TICKER_ICON = { TSLA: 'tesla', NVDA: 'nvidia', AAPL: 'apple' } as const;

function Item({ a }: { a: LiveAssetSnapshot }) {
  const r = a.report;
  const div = r.divergenceBps;
  return (
    <Link href={`/terminal?asset=${a.symbol}`} className="group flex shrink-0 items-center gap-4 px-7">
      <span className="flex items-center gap-2">
        {a.ticker in TICKER_ICON && <BrandIcon name={TICKER_ICON[a.ticker as keyof typeof TICKER_ICON]} className="size-4 text-fg-2" />}
        <span className="font-display text-[17px] font-semibold tracking-tight">{a.symbol}</span>
      </span>
      <span className="num text-[15px] text-fg">{fmtUsd(r.estimatedPrice)}</span>
      <span className="text-[11px] text-muted">
        ref <span className="num text-fg-2">{fmtUsd(r.referencePrice)}</span>
      </span>
      <span className={cn('num text-[12px]', Math.abs(div) < 25 ? 'text-muted' : div > 0 ? 'text-normal' : 'text-protection')}>
        DEX {fmtBps(div, { sign: true })}
      </span>
      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em]" style={{ color: STATE_COLOR[r.state] }}>
        <span className="size-1.5 rounded-full" style={{ background: STATE_COLOR[r.state] }} />
        {r.state}
      </span>
      <span className="text-line-strong">/</span>
    </Link>
  );
}

export function TickerTape() {
  const { data, isError } = useSnapshots();
  const assets = data?.assets ?? [];
  return (
    <section aria-label="Live risk states" className="relative border-y border-line bg-bg-2/60 backdrop-blur">
      <div className="flex items-stretch">
        <div className="relative z-10 flex shrink-0 items-center gap-2 border-r border-line bg-bg-2 px-5 py-4">
          <span className="relative grid size-2 place-items-center">
            <span className={cn('absolute inset-0 rounded-full', assets.length ? 'animate-pulse-dot bg-normal' : 'bg-faint')} />
          </span>
          <span className="eyebrow !text-fg">Live · Base</span>
        </div>
        <div className="fade-mask-x relative flex-1 overflow-hidden py-4">
          {assets.length ? (
            <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
              {[0, 1, 2, 3].map((k) => (
                <div key={k} className="flex" aria-hidden={k > 0}>
                  {assets.map((a) => (
                    <Item key={`${k}-${a.symbol}`} a={a} />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="px-7 text-[13px] text-muted">{isError ? 'Live data unavailable right now. The RPC did not answer.' : 'Reading Chainlink feeds and pool TWAPs from Base mainnet…'}</div>
          )}
        </div>
      </div>
    </section>
  );
}
