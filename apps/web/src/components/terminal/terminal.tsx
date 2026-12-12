'use client';

import { explorerAddress, FLAG_BITS, FLAG_COPY, fmtBps, fmtDuration, fmtUsd, shortAddress, STATE_COPY, type RiskFlag } from '@clobell/sdk';
import type { LiveAssetSnapshot } from '@clobell/sdk/onchain';
import { ArrowUpRight, Check, ChevronDown, Minus, RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { BrandIcon } from '@/components/brand-icon';
import { BellClock } from '@/components/header';
import { STATE_COLOR, StatePill, Tag } from '@/components/ui';
import { cn } from '@/lib/cn';
import { actionBits, bin5, fmtEtTime } from '@/lib/format';
import { useNow, useSnapshots } from '@/lib/hooks';
import { BandGauge } from './band-gauge';
import { ScoreRing } from './score-ring';

const ICON = { TSLA: 'tesla', NVDA: 'nvidia', AAPL: 'apple' } as const;
const TONE: Record<'info' | 'warn' | 'danger' | 'good', string> = { info: 'var(--reopening)', warn: 'var(--caution)', danger: 'var(--protection)', good: 'var(--normal)' };

function Card({ title, children, className, right }: { title: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <section className={cn('panel-solid min-w-0 p-5 sm:p-6', className)}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="eyebrow">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function KV({ k, v, mono = true, href }: { k: string; v: React.ReactNode; mono?: boolean; href?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line py-2.5 text-[13px] first:border-0">
      <span className="text-muted">{k}</span>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={cn('inline-flex items-center gap-1 text-fg hover:text-ember', mono && 'num')}>
          {v}
          <ArrowUpRight className="size-3 opacity-60" />
        </a>
      ) : (
        <span className={cn('text-right text-fg', mono && 'num')}>{v}</span>
      )}
    </div>
  );
}

export function Terminal() {
  const { data, isLoading, isError, refetch, isFetching } = useSnapshots();
  const now = useNow(1000);
  const [sym, setSym] = useState('TSLAc');
  const [raw, setRaw] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('asset');
    if (q) setSym(q);
  }, []);
  const select = (s: string) => {
    setSym(s);
    window.history.replaceState(null, '', `?asset=${s}`);
  };

  const assets = data?.assets ?? [];
  const a = assets.find((x) => x.symbol === sym) ?? assets[0];

  return (
    <div>
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center" role="group" aria-label="Asset">
          {(assets.length ? assets : (['TSLAc', 'NVDAc', 'AAPLc'].map((s) => ({ symbol: s })) as Array<Partial<LiveAssetSnapshot> & { symbol: string }>)).map((x) => {
            const on = x.symbol === (a?.symbol ?? sym);
            const st = x.report?.state ?? null;
            return (
              <button
                key={x.symbol}
                onClick={() => select(x.symbol)}
                aria-pressed={on}
                className={cn('relative flex h-14 min-w-0 items-center gap-2 rounded-2xl border px-3 text-left sm:min-w-44 sm:gap-3 sm:px-4 transition-colors', on ? 'border-fg/25' : 'border-line hover:border-line-strong')}
              >
                {on && <motion.span layoutId="term-asset" className="absolute inset-0 rounded-2xl bg-fg/[0.05]" />}
                {x.ticker && x.ticker in ICON && <BrandIcon name={ICON[x.ticker as keyof typeof ICON]} className="relative hidden size-5 shrink-0 text-fg-2 min-[420px]:block" />}
                <span className="relative">
                  <span className="block text-[14px] font-semibold">{x.symbol}</span>
                  <span className="num block text-[12px] text-muted">{x.report ? fmtUsd(x.report.estimatedPrice) : '···'}</span>
                </span>
                <span className="relative ml-auto size-2 shrink-0 rounded-full" style={{ background: st ? STATE_COLOR[st] : 'var(--faint)' }} />
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <BellClock />
          <button
            onClick={() => refetch()}
            className="inline-flex h-8 items-center gap-2 rounded-full border border-line px-3 text-[12px] text-fg-2 hover:border-line-strong"
            aria-label="Refresh live data"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />
            {data && now ? `${fmtDuration(now - data.generatedAt)} ago` : 'Refresh'}
          </button>
        </div>
      </div>

      {isLoading && <LoadingState />}
      {isError && !data && (
        <div className="mt-6 rounded-[22px] border border-protection/40 bg-protection/5 p-8 text-[14px]">
          <div className="font-medium text-protection">Live data unavailable</div>
          <p className="mt-2 text-muted">The Base RPC did not answer. Nothing is shown rather than stale or invented numbers. Try refreshing in a moment.</p>
        </div>
      )}

      {a && (
        <AnimatePresence mode="wait">
          <motion.div key={a.symbol} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35 }} className="mt-6 grid gap-4 lg:grid-cols-12">
            <StateCard a={a} />
            <Scores a={a} />
            <Policy a={a} />
            <Reopening a={a} />
            <Venues a={a} />
            <Flags a={a} />
            <Provenance a={a} now={now} />
            <section className="panel-solid lg:col-span-12">
              <button onClick={() => setRaw((x) => !x)} className="flex w-full items-center justify-between px-6 py-4 text-left">
                <span className="eyebrow">Raw snapshot JSON</span>
                <ChevronDown className={cn('size-4 text-muted transition-transform', raw && 'rotate-180')} />
              </button>
              {raw && (
                <pre className="max-h-[480px] overflow-auto border-t border-line px-6 py-5 font-mono text-[11.5px] leading-relaxed text-fg-2" data-lenis-prevent>
                  {JSON.stringify(a, null, 2)}
                </pre>
              )}
            </section>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function LoadingState() {
  const steps = ['Reading Chainlink reference rounds', 'Discovering Aerodrome and Uniswap pools', 'Sampling TWAPs and in-range depth', 'Quoting a $1k sell (read-only)', 'Replaying the last four hours'];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 1800);
    return () => clearInterval(id);
  }, [steps.length]);
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-12">
      <div className="panel-solid flex min-h-[340px] flex-col justify-center p-8 lg:col-span-8">
        <div className="eyebrow">Connecting to Base mainnet</div>
        <ul className="mt-6 space-y-3">
          {steps.map((s, k) => (
            <li key={s} className={cn('flex items-center gap-3 text-[15px] transition-colors', k <= i ? 'text-fg' : 'text-faint')}>
              <span className={cn('grid size-5 place-items-center rounded-full border', k < i ? 'border-normal bg-normal/15 text-normal' : k === i ? 'border-ember' : 'border-line')}>
                {k < i ? <Check className="size-3" strokeWidth={3} /> : k === i ? <span className="size-1.5 animate-pulse-dot rounded-full bg-ember" /> : null}
              </span>
              {s}
            </li>
          ))}
        </ul>
      </div>
      <div className="panel-solid min-h-[340px] animate-pulse lg:col-span-4" />
    </div>
  );
}

function StateCard({ a }: { a: LiveAssetSnapshot }) {
  const r = a.report;
  const color = STATE_COLOR[r.state];
  return (
    <section className="panel-solid relative min-w-0 overflow-hidden p-6 sm:p-8 lg:col-span-8">
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full blur-3xl" style={{ background: `color-mix(in oklab, ${color} 16%, transparent)` }} />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <StatePill state={r.state} size="lg" />
            <Tag>{r.mode.replace('_', ' ')}</Tag>
            <Tag>{a.session.label}</Tag>
          </div>
          <p className="mt-4 max-w-lg text-[14.5px] text-muted">{STATE_COPY[r.state].line}</p>
        </div>
        <div className="text-right">
          <div className="text-[12px] text-muted">Clobell estimate · {a.symbol}</div>
          <div className="num mt-1 text-[clamp(2.4rem,5vw,3.6rem)] font-medium leading-none tracking-tight">{fmtUsd(r.estimatedPrice)}</div>
          <div className="num mt-2 text-[13px] text-muted">
            ±{fmtBps(r.bandBps)} · div {fmtBps(r.divergenceBps, { sign: true })}
          </div>
        </div>
      </div>
      <div className="relative mt-10">
        <BandGauge a={a} />
      </div>
      {r.reasons.length > 0 && (
        <ul className="relative mt-6 space-y-1.5 border-t border-line pt-5 text-[13px] text-fg-2">
          {r.reasons.map((x) => (
            <li key={x} className="flex gap-2.5">
              <span className="mt-[9px] h-px w-3 shrink-0" style={{ background: color }} />
              {x}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Scores({ a }: { a: LiveAssetSnapshot }) {
  const r = a.report;
  return (
    <Card title="Scores" className="lg:col-span-4">
      <div className="space-y-6">
        <ScoreRing value={r.confidence} label="Confidence" color="var(--normal)" hint="Freshness × depth × agreement" />
        <ScoreRing value={r.liquidityScore} label="Liquidity score" color="var(--chain)" hint={`${fmtUsd(r.totalLiquidityUsd, { compact: true })} within ±2% (target $250K)`} />
        <ScoreRing value={r.riskScore} label="Risk score" color="var(--protection)" hint="Composite of the flags raised" invert />
      </div>
    </Card>
  );
}

function ActionRow({ label, on, gated, detail }: { label: string; on: boolean; gated?: boolean; detail: string }) {
  const color = !on ? 'var(--protection)' : gated ? 'var(--caution)' : 'var(--normal)';
  const Icon = !on ? X : gated ? Minus : Check;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-0">
      <span className="text-[13.5px]">{label}</span>
      <span className="inline-flex items-center gap-2 text-[13px]" style={{ color }}>
        <span className="grid size-5 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
          <Icon className="size-3" strokeWidth={3} />
        </span>
        {detail}
      </span>
    </div>
  );
}

function Policy({ a }: { a: LiveAssetSnapshot }) {
  const p = a.report.actions;
  const bits = actionBits(p);
  return (
    <Card title="Recommended actions" className="lg:col-span-5" right={<span className="num text-[11px] text-muted">actions {bin5(bits)}</span>}>
      <div
        className={cn('mb-4 flex items-center justify-between rounded-2xl border px-4 py-3.5', p.pauseLiquidations ? 'border-protection/40 bg-protection/[0.07]' : 'border-normal/30 bg-normal/[0.05]')}
      >
        <div>
          <div className="text-[12px] text-muted">Pause-liquidations signal</div>
          <div className="mt-0.5 font-display text-[22px] font-semibold tracking-tight" style={{ color: p.pauseLiquidations ? 'var(--protection)' : 'var(--normal)' }}>
            {p.pauseLiquidations ? 'PAUSE' : 'Clear'}
          </div>
        </div>
        <span className="relative grid size-4 place-items-center">
          <span className="absolute inset-0 animate-pulse-dot rounded-full" style={{ background: p.pauseLiquidations ? 'var(--protection)' : 'var(--normal)' }} />
        </span>
      </div>
      <ActionRow label="New borrows" on={p.allowNewBorrows} gated={p.ltvHaircutBps > 0} detail={p.allowNewBorrows ? `at ${fmtUsd(p.borrowPrice)}${p.ltvHaircutBps ? `, −${fmtBps(p.ltvHaircutBps, { dp: 0 })} LTV` : ''}` : 'Off'} />
      <ActionRow label="Collateral withdrawals" on={p.allowWithdrawals} gated={p.ltvHaircutBps > 0} detail={p.allowWithdrawals ? `valued at ${fmtUsd(p.borrowPrice)}` : 'Off'} />
      <ActionRow
        label="Liquidations"
        on={p.liquidationMode !== 'PAUSED'}
        gated={p.liquidationMode === 'BAND_GATED'}
        detail={p.liquidationMode === 'PAUSED' ? 'Paused' : `${p.liquidationMode === 'BAND_GATED' ? 'Band-gated' : 'Standard'} at ${fmtUsd(p.liquidationPrice)}`}
      />
    </Card>
  );
}

function Reopening({ a }: { a: LiveAssetSnapshot }) {
  const o = a.reopening;
  const live = a.session.referenceLive;
  // Normal density for the reopen distribution, drawn as a little bell curve.
  const sigma = Math.max(1, o.sigmaBps);
  const xs = Array.from({ length: 61 }, (_, i) => -3 + (i / 60) * 6);
  const path = xs.map((z, i) => `${i ? 'L' : 'M'}${((z + 3) / 6) * 280} ${70 - Math.exp(-0.5 * z * z) * 60}`).join(' ');
  const zOf = (b: number) => (b - o.expectedGapBps) / sigma;
  const px = (b: number) => ((Math.max(-3, Math.min(3, zOf(b))) + 3) / 6) * 280;
  return (
    <Card title="Reopening risk" className="lg:col-span-7" right={<Tag tone={live ? 'good' : 'info'}>{live ? 'Feed live' : `Reopens in ${fmtDuration(o.hoursToReopen * 3600)}`}</Tag>}>
      <div className="grid gap-6 xl:grid-cols-[1fr_260px]">
        <dl className="grid grid-cols-3 gap-x-4 gap-y-4">
          {[
            ['Expected gap', fmtBps(o.expectedGapBps, { sign: true })],
            ['σ to reopen', fmtBps(o.sigmaBps)],
            ['Horizon', `${o.horizonHours.toFixed(1)}h`],
            ['Downside P95', fmtBps(o.downsideP95Bps, { sign: true })],
            ['Downside P99', fmtBps(o.downsideP99Bps, { sign: true })],
            ['Upside P95', fmtBps(o.upsideP95Bps, { sign: true })],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11.5px] text-muted">{k}</dt>
              <dd className="num mt-1 text-[17px]">{v}</dd>
            </div>
          ))}
        </dl>
        <svg viewBox="0 0 280 90" className="w-full">
          <defs>
            <linearGradient id="bell-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--ember)" stopOpacity="0.35" />
              <stop offset="1" stopColor="var(--ember)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${path} L 280 70 L 0 70 Z`} fill="url(#bell-fill)" />
          <path d={path} fill="none" stroke="var(--ember)" strokeWidth="1.5" />
          <line x1="0" x2="280" y1="70" y2="70" stroke="var(--line-strong)" />
          {[
            { b: o.downsideP99Bps, l: 'P99' },
            { b: o.downsideP95Bps, l: 'P95' },
            { b: 0, l: 'frozen' },
          ].map((m) => (
            <g key={m.l}>
              <line x1={px(m.b)} x2={px(m.b)} y1="8" y2="70" stroke={m.l === 'frozen' ? 'var(--fg)' : 'var(--protection)'} strokeDasharray="2 3" strokeOpacity="0.7" />
              <text x={px(m.b)} y="84" textAnchor="middle" fontSize="9" className="fill-muted font-mono">
                {m.l}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-faint">
        A normal model on the engine’s own volatility input, centred on the guarded estimate’s divergence. It sizes how far the reference could reopen from where it
        froze; it is not a forecast of direction.
      </p>
    </Card>
  );
}

/** Dust pools can sit at absurd prices; show those as off-market instead of a 40-digit number. */
const sane = (v: number | null, ref: number | null) => v !== null && Number.isFinite(v) && (!ref || (v / ref > 0.2 && v / ref < 5));
const px = (v: number | null, ref: number | null) => (v === null ? '—' : sane(v, ref) ? fmtUsd(v) : <span className="text-faint">off-market</span>);

function Venues({ a }: { a: LiveAssetSnapshot }) {
  const src = new Map(a.report.sources.map((s) => [s.id.toLowerCase(), s]));
  const ref = a.reference?.price ?? null;
  return (
    <Card title={`Venues · ${a.venues.length} discovered`} className="lg:col-span-8">
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[620px] text-[13px]">
          <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-muted">
            <tr>
              <th className="px-2 pb-3 font-medium">Pool</th>
              <th className="px-2 pb-3 text-right font-medium">Spot</th>
              <th className="px-2 pb-3 text-right font-medium">TWAP</th>
              <th className="px-2 pb-3 text-right font-medium">Spot/TWAP</th>
              <th className="px-2 pb-3 text-right font-medium">Depth ±2%</th>
              <th className="px-2 pb-3 text-right font-medium">6h ago</th>
              <th className="px-2 pb-3 text-right font-medium">Weight</th>
            </tr>
          </thead>
          <tbody>
            {a.venues.map((v) => {
              const s = src.get(v.address.toLowerCase());
              return (
                <tr key={v.address} className={cn('border-t border-line', !v.included && 'text-muted')}>
                  <td className="px-2 py-3">
                    <a href={explorerAddress(v.address)} target="_blank" rel="noreferrer" className="group inline-flex flex-col">
                      <span className="inline-flex items-center gap-1.5 font-medium text-fg group-hover:text-ember">
                        {v.venue} <span className="font-mono text-[10.5px] text-muted">{v.kind === 'uniswap-v3' ? `${v.param / 10_000}%` : `ts${v.param}`}</span>
                      </span>
                      <span className="font-mono text-[10.5px] text-faint">{shortAddress(v.address)}</span>
                    </a>
                    {!v.included && v.excludedReason && <div className="mt-1 text-[11px] text-caution">Excluded: {v.excludedReason}</div>}
                  </td>
                  <td className="num px-2 py-3 text-right">{px(v.spot, ref)}</td>
                  <td className="num px-2 py-3 text-right">
                    {px(v.twap, ref)}
                    <div className="text-[10px] text-faint">{v.twapWindowSec ? `${Math.round(v.twapWindowSec / 60)}m` : ''}</div>
                  </td>
                  <td className="num px-2 py-3 text-right">{v.twap && sane(v.spot, ref) ? fmtBps((v.spot / v.twap - 1) * 10_000, { sign: true }) : '—'}</td>
                  <td className="num px-2 py-3 text-right">{fmtUsd(v.liquidityUsd, { compact: true })}</td>
                  <td className="num px-2 py-3 text-right text-muted">{fmtUsd(v.baselineLiquidityUsd, { compact: true })}</td>
                  <td className="num px-2 py-3 text-right">{s ? `${Math.round(s.weight * 100)}%` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Flags({ a }: { a: LiveAssetSnapshot }) {
  const active = new Set<RiskFlag>(a.report.flags);
  return (
    <Card title={`Risk flags · ${active.size} raised`} className="lg:col-span-4">
      <div className="grid grid-cols-2 gap-1.5">
        {FLAG_BITS.map((f, i) => {
          const on = active.has(f);
          const c = TONE[FLAG_COPY[f].tone];
          return (
            <div
              key={f}
              className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11.5px] transition-colors', on ? 'text-fg' : 'border-line text-faint')}
              style={on ? { borderColor: `color-mix(in oklab, ${c} 40%, transparent)`, background: `color-mix(in oklab, ${c} 9%, transparent)` } : undefined}
              title={`bit ${i}`}
            >
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: on ? c : 'var(--line-strong)' }} />
              <span className="truncate">{FLAG_COPY[f].label}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Provenance({ a, now }: { a: LiveAssetSnapshot; now: number | null }) {
  const ref = a.reference;
  const sm = a.smoothed;
  return (
    <Card title="Provenance" className="lg:col-span-12" right={<span className="num text-[11px] text-muted">Base mainnet · block {Number(a.blockNumber).toLocaleString()}</span>}>
      <div className="grid gap-x-10 gap-y-2 md:grid-cols-3">
        <div>
          <div className="mb-1 text-[12px] font-medium text-fg-2">Reference feed (24/5)</div>
          <KV k="Feed" v={ref ? shortAddress(ref.address) : 'unavailable'} href={ref ? explorerAddress(ref.address) : undefined} />
          <KV k="Description" v={ref?.description ?? '—'} mono={false} />
          <KV k="Answer" v={fmtUsd(ref?.price)} />
          <KV k="Updated" v={ref ? `${fmtEtTime(ref.updatedAt, { date: true })} ET` : '—'} />
          <KV k="Age" v={ref && now ? fmtDuration(now - ref.updatedAt) : '—'} />
          <KV k="Round" v={ref ? `…${ref.roundId.slice(-8)}` : '—'} />
        </div>
        <div>
          <div className="mb-1 text-[12px] font-medium text-fg-2">Token & comparison</div>
          <KV k="Token" v={a.token ? shortAddress(a.token.address) : '—'} href={a.token ? explorerAddress(a.token.address) : undefined} />
          <KV k="Issuer oracle" v={a.token?.oraclePaused === null || a.token?.oraclePaused === undefined ? '—' : a.token.oraclePaused ? 'Paused' : 'Active'} mono={false} />
          <KV k="24/7 smoothed feed" v={sm ? fmtUsd(sm.price) : 'not listed'} href={sm ? explorerAddress(sm.address) : undefined} />
          <KV k="Smoothed vs reference" v={sm && ref ? fmtBps((sm.price / ref.price - 1) * 10_000, { sign: true }) : '—'} />
          <KV k="USDC / USD" v={a.usdcUsd ? a.usdcUsd.toFixed(4) : '—'} />
          <p className="pt-2 text-[11px] leading-relaxed text-faint">The 24/7 feed is shown for comparison only; Chainlink asks integrators to contact them before consuming it.</p>
        </div>
        <div>
          <div className="mb-1 text-[12px] font-medium text-fg-2">Chain & session</div>
          <KV k="Sequencer" v={a.sequencer ? (a.sequencer.up ? 'Up' : 'Down') : '—'} mono={false} />
          <KV k="Up since" v={a.sequencer ? fmtEtTime(a.sequencer.statusSince, { date: true }) : '—'} />
          <KV k="Session" v={`${a.session.label} · ${a.session.etLabel}`} mono={false} />
          <KV k="Block time" v={`${fmtEtTime(a.blockTimestamp, { date: true, seconds: true })} ET`} />
          <KV k="Persistence samples" v={`${a.history.length} (1–4h ago)`} mono={false} />
          {a.errors.length > 0 && (
            <div className="mt-3 rounded-lg border border-caution/30 bg-caution/5 p-3 text-[11.5px] text-caution">
              {a.errors.length} partial read{a.errors.length > 1 ? 's' : ''}: {a.errors.slice(0, 2).join(' · ')}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
