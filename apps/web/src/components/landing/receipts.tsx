import { fmtBps } from '@clobell/sdk';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { GapChart } from '@/components/gaps/gap-chart';
import { Reveal, Tag } from '@/components/ui';
import { replayAll } from '@/lib/backtest';

/** The worst real weekend per asset, straight from the Gap Lab replay. */
export function Receipts() {
  const worst = replayAll()
    .map((a) => a.weekends.filter((w) => w.complete && w.maxDexDevBps !== null).sort((x, y) => (y.maxDexDevBps ?? 0) - (x.maxDexDevBps ?? 0))[0])
    .filter(Boolean);
  if (!worst.length) return null;
  return (
    <Reveal>
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
          <div className="flex items-center gap-3">
            <Tag tone="chain">Receipts · Base mainnet</Tag>
            <span className="text-[13px] text-muted">The widest weekend drift we found for each stock, and where the reference actually reopened.</span>
          </div>
          <Link href="/gaps" className="inline-flex items-center gap-1 text-[13px] text-fg-2 hover:text-fg">
            Weekend Gap Lab <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        <div className="grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {worst.map((w) => {
            const dir = w.points.filter((p) => p.dex !== null).reduce((m, p) => (Math.abs(p.dex! / w.frozen!.price - 1) > Math.abs(m) ? p.dex! / w.frozen!.price - 1 : m), 0);
            return (
              <Link key={w.key} href="/gaps" className="group block p-6 transition-colors hover:bg-fg/[0.02]">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-[19px] font-semibold tracking-tight">{w.symbol}</span>
                  <span className="font-mono text-[11px] text-muted">weekend of {w.friday}</span>
                </div>
                <div className="mt-4">
                  <GapChart w={w} compact />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11.5px] text-muted">Pool said</div>
                    <div className="num mt-1 text-[24px] font-medium text-protection">{fmtBps(dir * 10_000, { sign: true, dp: 1 })}</div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-muted">Bell said</div>
                    <div className="num mt-1 text-[24px] font-medium">{fmtBps(w.reopenGapBps, { sign: true, dp: 1 })}</div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </Reveal>
  );
}
