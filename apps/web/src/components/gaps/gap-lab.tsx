'use client';

import { explorerAddress, fmtBps, fmtUsd, shortAddress } from '@clobell/sdk';
import { ArrowUpRight, Share2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { BrandIcon } from '@/components/brand-icon';
import { STATE_COLOR, Tag } from '@/components/ui';
import type { AssetReplay, WeekendReplay } from '@/lib/backtest';
import { cn } from '@/lib/cn';
import { fmtDateShort } from '@/lib/format';
import { GapChart } from './gap-chart';

const ICON = { TSLA: 'tesla', NVDA: 'nvidia', AAPL: 'apple' } as const;

function signed(b: number | null) {
  return fmtBps(b, { sign: true, dp: 2 });
}

function tone(b: number | null, warn = 150) {
  if (b === null) return 'text-muted';
  return Math.abs(b) >= warn ? 'text-protection' : 'text-fg';
}

export function GapLab({ data }: { data: AssetReplay[] }) {
  const [sym, setSym] = useState(data[0]?.symbol ?? 'TSLAc');
  const asset = data.find((a) => a.symbol === sym) ?? data[0];
  const firstUseful = useMemo(
    () => asset?.weekends.reduce<WeekendReplay | null>((best, w) => (w.maxDexDevBps !== null && (!best || w.maxDexDevBps > (best.maxDexDevBps ?? 0)) ? w : best), null),
    [asset],
  );
  const [selKey, setSelKey] = useState<string | null>(null);
  const sel = asset?.weekends.find((w) => w.key === selKey) ?? firstUseful ?? asset?.weekends[0];

  if (!asset || !sel) return <p className="text-muted">Gap data unavailable.</p>;

  const s = asset.summary;
  const pausedShare = (() => {
    let p = 0;
    let n = 0;
    for (const w of asset.weekends) {
      p += w.stateCounts.PROTECTION;
      n += w.stateCounts.PROTECTION + w.stateCounts.CAUTION + w.stateCounts.NORMAL + w.stateCounts.REOPENING;
    }
    return n ? p / n : null;
  })();

  const selTotal = sel.stateCounts.NORMAL + sel.stateCounts.CAUTION + sel.stateCounts.PROTECTION + sel.stateCounts.REOPENING;
  const shareText = sel.maxDexDevBps
    ? `${sel.symbol} on Base, weekend of ${fmtDateShort(sel.closedAt)}: the pool drifted up to ${fmtBps(sel.maxDexDevBps, { dp: 1 })} from Friday's frozen price, and the reference reopened ${signed(sel.reopenGapBps)}. Replayed through Clobell: ${selTotal ? Math.round((sel.stateCounts.PROTECTION / selTotal) * 100) : 0}% of the closure in PROTECTION.`
    : '';

  return (
    <div>
      {/* Asset tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {data.map((a) => (
          <button
            key={a.symbol}
            onClick={() => {
              setSym(a.symbol);
              setSelKey(null);
            }}
            className={cn(
              'relative inline-flex h-11 items-center gap-2.5 rounded-full border px-4 text-[14px] font-medium transition-colors',
              a.symbol === sym ? 'border-fg/30 text-fg' : 'border-line text-muted hover:text-fg',
            )}
          >
            {a.symbol === sym && <motion.span layoutId="gap-asset" className="absolute inset-0 rounded-full bg-fg/[0.06]" />}
            {a.ticker in ICON && <BrandIcon name={ICON[a.ticker as keyof typeof ICON]} className="relative size-4" />}
            <span className="relative">{a.symbol}</span>
          </button>
        ))}
        <span className="ml-auto hidden font-mono text-[11px] text-faint md:block">
          pool {asset.pool ? shortAddress(asset.pool.address) : '—'} · {asset.pool?.venue}
        </span>
      </div>

      {/* Summary */}
      <div className="mt-6 grid gap-px overflow-hidden rounded-[22px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Closures replayed" value={String(s.complete)} foot={`${asset.weekends.length} found, incl. holidays`} />
        <Stat
          label="Worst pool excursion"
          value={s.worstDexDev ? fmtBps(s.worstDexDev.bps, { dp: 1 }) : '—'}
          foot={s.worstDexDev ? `weekend of ${s.worstDexDev.friday}` : ''}
          accent
        />
        <Stat label="Time under PROTECTION" value={pausedShare === null ? '—' : `${Math.round(pausedShare * 100)}%`} foot="of sampled weekend hours" />
        <div className="bg-bg-2 p-5">
          <div className="text-[12px] text-muted">Mean |error| vs reopen print</div>
          <div className="mt-3 space-y-1.5 text-[13px]">
            <ErrBar label="Pool TWAP" bps={s.meanAbsDexErrBps} max={Math.max(s.meanAbsDexErrBps ?? 0, s.meanAbsClobellErrBps ?? 0, s.meanAbsFrozenErrBps ?? 0)} color="var(--chain)" />
            <ErrBar label="Clobell" bps={s.meanAbsClobellErrBps} max={Math.max(s.meanAbsDexErrBps ?? 0, s.meanAbsClobellErrBps ?? 0, s.meanAbsFrozenErrBps ?? 0)} color="var(--ember)" />
            <ErrBar label="Frozen feed" bps={s.meanAbsFrozenErrBps} max={Math.max(s.meanAbsDexErrBps ?? 0, s.meanAbsClobellErrBps ?? 0, s.meanAbsFrozenErrBps ?? 0)} color="var(--fg)" />
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="panel-solid mt-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-[26px] font-semibold tracking-tight">
                {sel.symbol} · weekend of {sel.friday}
              </h3>
              {sel.holiday && <Tag tone="warn">Holiday closure</Tag>}
              {sel.inProgress && <Tag tone="info">In progress</Tag>}
            </div>
            <p className="mt-1 text-[13px] text-muted">
              Feed frozen at <span className="num text-fg">{fmtUsd(sel.frozen?.price)}</span>
              {sel.reopenPrint ? (
                <>
                  , reopened at <span className="num text-fg">{fmtUsd(sel.reopenPrint.price)}</span> ({signed(sel.reopenGapBps)})
                </>
              ) : (
                ', reopen not yet printed'
              )}
              .
            </p>
          </div>
          <div className="flex items-center gap-2">
            {shareText && (
              <a
                href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-3.5 text-[12.5px] text-fg-2 hover:border-line-strong hover:text-fg"
              >
                <Share2 className="size-3.5" /> Share
              </a>
            )}
          </div>
        </div>

        <div className="mt-6">
          <GapChart w={sel} />
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[11.5px] text-muted">
          <Legend swatch={<span className="h-0.5 w-4 bg-chain" />} label="Pool TWAP (dots coloured by Clobell state)" />
          <Legend swatch={<span className="h-0.5 w-4 bg-ember" />} label="Clobell estimate" />
          <Legend swatch={<span className="h-2.5 w-4 rounded-sm bg-ember/20" />} label="Clobell band" />
          <Legend swatch={<span className="h-2.5 w-4 rounded-sm border border-dashed border-fg/25" />} label="Volatility cap" />
          <Legend swatch={<span className="h-0 w-4 border-t border-dashed border-fg/60" />} label="Frozen reference" />
        </div>

        <div className="mt-6 grid gap-3 border-t border-line pt-6 sm:grid-cols-2 lg:grid-cols-5">
          <Mini label="Max pool drift" value={fmtBps(sel.maxDexDevBps, { dp: 2 })} cls={tone(sel.maxDexDevBps, 300)} />
          <Mini label="Max Clobell drift" value={fmtBps(sel.maxClobellDevBps, { dp: 2 })} />
          <Mini label="Pool error at reopen" value={signed(sel.dexErrBps)} cls={tone(sel.dexErrBps)} />
          <Mini label="Clobell error at reopen" value={signed(sel.clobellErrBps)} cls={tone(sel.clobellErrBps)} />
          <Mini label="Monday 9:30 vs Fri close" value={signed(sel.mondayGapBps)} />
        </div>
      </div>

      {/* Weekend table */}
      <div className="mt-4 overflow-x-auto rounded-[22px] border border-line" data-lenis-prevent>
        <table className="w-full min-w-[920px] text-left text-[13px]">
          <thead className="border-b border-line bg-bg-2 text-[11px] uppercase tracking-[0.1em] text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Closure</th>
              <th className="px-3 py-3 font-medium">Pool path</th>
              <th className="px-3 py-3 text-right font-medium">Frozen</th>
              <th className="px-3 py-3 text-right font-medium">Max drift</th>
              <th className="px-3 py-3 text-right font-medium">Reopen gap</th>
              <th className="px-3 py-3 text-right font-medium">Pool err</th>
              <th className="px-3 py-3 text-right font-medium">Clobell err</th>
              <th className="px-3 py-3 text-right font-medium">Avg depth</th>
              <th className="px-4 py-3 font-medium">States</th>
            </tr>
          </thead>
          <tbody>
            {asset.weekends.map((w) => {
              const on = w.key === sel.key;
              const total = w.stateCounts.NORMAL + w.stateCounts.CAUTION + w.stateCounts.PROTECTION + w.stateCounts.REOPENING;
              return (
                <tr
                  key={w.key}
                  onClick={() => setSelKey(w.key)}
                  className={cn('cursor-pointer border-b border-line transition-colors last:border-0', on ? 'bg-ember/[0.06]' : 'hover:bg-fg/[0.02]')}
                >
                  <td className="px-4 py-3">
                    <div className="font-medium">{w.friday}</div>
                    <div className="text-[11px] text-muted">{w.holiday ? 'Holiday' : 'Weekend'}{w.complete ? '' : ' · partial'}</div>
                  </td>
                  <td className="w-40 px-3 py-2">{w.points.some((p) => p.dex !== null) ? <GapChart w={w} compact /> : <span className="text-[11px] text-faint">No pool yet</span>}</td>
                  <td className="num px-3 py-3 text-right">{fmtUsd(w.frozen?.price)}</td>
                  <td className={cn('num px-3 py-3 text-right', tone(w.maxDexDevBps, 300))}>{fmtBps(w.maxDexDevBps, { dp: 2 })}</td>
                  <td className="num px-3 py-3 text-right">{signed(w.reopenGapBps)}</td>
                  <td className={cn('num px-3 py-3 text-right', tone(w.dexErrBps))}>{signed(w.dexErrBps)}</td>
                  <td className={cn('num px-3 py-3 text-right', tone(w.clobellErrBps))}>{signed(w.clobellErrBps)}</td>
                  <td className="num px-3 py-3 text-right text-muted">{fmtUsd(w.avgDepthUsd, { compact: true })}</td>
                  <td className="px-4 py-3">
                    {total ? (
                      <div className="flex h-2 w-28 overflow-hidden rounded-full bg-fg/5">
                        {(['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'] as const).map((st) =>
                          w.stateCounts[st] ? <span key={st} style={{ width: `${(w.stateCounts[st] / total) * 100}%`, background: STATE_COLOR[st] }} /> : null,
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-faint">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] text-faint">
        <a className="inline-flex items-center gap-1 hover:text-fg" href={explorerAddress(asset.feed)} target="_blank" rel="noreferrer">
          feed {shortAddress(asset.feed)} <ArrowUpRight className="size-3" />
        </a>
        {asset.pool && (
          <a className="inline-flex items-center gap-1 hover:text-fg" href={explorerAddress(asset.pool.address)} target="_blank" rel="noreferrer">
            pool {shortAddress(asset.pool.address)} <ArrowUpRight className="size-3" />
          </a>
        )}
        <span>head block {Number(asset.headBlock).toLocaleString()}</span>
        {asset.notes.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, foot, accent }: { label: string; value: string; foot?: string; accent?: boolean }) {
  return (
    <div className="bg-bg-2 p-5">
      <div className="text-[12px] text-muted">{label}</div>
      <AnimatePresence mode="wait">
        <motion.div
          key={value}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className={cn('mt-3 font-display text-[40px] font-semibold leading-none tracking-[-0.04em]', accent && 'text-ember')}
        >
          {value}
        </motion.div>
      </AnimatePresence>
      {foot && <div className="mt-2 text-[11.5px] text-faint">{foot}</div>}
    </div>
  );
}

function ErrBar({ label, bps, max, color }: { label: string; bps: number | null; max: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-muted">{label}</span>
      <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-fg/5">
        <motion.span className="absolute inset-y-0 left-0 rounded-full" style={{ background: color }} animate={{ width: `${max ? ((bps ?? 0) / max) * 100 : 0}%` }} />
      </span>
      <span className="num w-14 text-right">{fmtBps(bps, { dp: 2 })}</span>
    </div>
  );
}

function Mini({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div>
      <div className="text-[11.5px] text-muted">{label}</div>
      <div className={cn('num mt-1 text-[18px]', cls)}>{value}</div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      {swatch}
      {label}
    </span>
  );
}
