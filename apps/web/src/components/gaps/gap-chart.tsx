'use client';

import { etOffsetSec, fmtBps, fmtUsd } from '@clobell/sdk';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { motion } from 'motion/react';
import { useId, useMemo, useState } from 'react';
import { STATE_COLOR } from '@/components/ui';
import type { ReplayPoint, WeekendReplay } from '@/lib/backtest';
import { fmtEtTime } from '@/lib/format';

const W = 920;
const H = 360;
const M = { t: 20, r: 70, b: 34, l: 16 };
const tickFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function GapChart({ w, compact = false }: { w: WeekendReplay; compact?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const clip = `clip-${useId().replace(/:/g, '')}`;
  const height = compact ? 120 : H;
  const margin = compact ? { t: 6, r: 6, b: 6, l: 6 } : M;

  const geo = useMemo(() => {
    const pts = w.points;
    const t0 = w.closedAt;
    const t1 = Math.max(w.reopenAt, w.reopenPrint?.updatedAt ?? 0, compact ? 0 : (w.mondayOpen?.updatedAt ?? 0)) + (compact ? 0 : 3600 * 2);
    const vals: number[] = [];
    for (const p of pts) {
      if (p.dex !== null) vals.push(p.dex);
      if (!compact) {
        if (p.lower !== null) vals.push(p.lower);
        if (p.upper !== null) vals.push(p.upper);
      }
    }
    if (w.frozen) vals.push(w.frozen.price);
    if (w.reopenPrint) vals.push(w.reopenPrint.price);
    if (!compact && w.mondayOpen) vals.push(w.mondayOpen.price);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.12 || hi * 0.01;
    const x = scaleLinear().domain([t0, t1]).range([margin.l, W - margin.r]);
    const y = scaleLinear().domain([lo - pad, hi + pad]).range([height - margin.b, margin.t]);
    const valid = pts.filter((p) => p.dex !== null);
    const mk = line<ReplayPoint>()
      .x((p) => x(p.t))
      .curve(curveMonotoneX);
    const dexPath = mk.y((p) => y(p.dex!))(valid) ?? '';
    const estPath = line<ReplayPoint>()
      .x((p) => x(p.t))
      .y((p) => y(p.estimate!))
      .curve(curveMonotoneX)(valid.filter((p) => p.estimate !== null)) ?? '';
    const band = area<ReplayPoint>()
      .x((p) => x(p.t))
      .y0((p) => y(p.lower!))
      .y1((p) => y(p.upper!))
      .curve(curveMonotoneX)(valid.filter((p) => p.lower !== null && p.upper !== null)) ?? '';
    const cap = area<ReplayPoint>()
      .x((p) => x(p.t))
      .y0((p) => y(p.capLo))
      .y1((p) => y(p.capHi))
      .curve(curveMonotoneX)(pts.filter((p) => p.capLo > 0)) ?? '';
    // Ticks at ET midnight and noon
    const ticks: Array<{ t: number; label: string }> = [];
    const off = etOffsetSec(t0);
    for (let t = Math.ceil((t0 + off) / 43200) * 43200 - off; t < t1; t += 43200) ticks.push({ t, label: tickFmt.format(new Date(t * 1000)).replace(',', '') });
    return { x, y, dexPath, estPath, band, cap, valid, ticks, t0, t1 };
  }, [w, compact, height, margin.b, margin.l, margin.r, margin.t]);

  const { x, y } = geo;
  const hp = hover !== null ? geo.valid[hover] : null;
  // Is the Monday 9:30 print drawn above the reopen print? (SVG y grows downward.)
  const mondayAbove = !!(w.mondayOpen && w.reopenPrint && w.mondayOpen.price >= w.reopenPrint.price);

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full"
        onPointerMove={(e) => {
          if (compact) return;
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          let bd = Infinity;
          geo.valid.forEach((p, i) => {
            const d = Math.abs(x(p.t) - px);
            if (d < bd) {
              bd = d;
              best = i;
            }
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`${w.symbol} weekend of ${w.friday}: DEX TWAP against the frozen reference`}
      >
        <defs>
          <clipPath id={clip}>
            <rect x={margin.l} y={margin.t - 4} width={W - margin.l - margin.r} height={height - margin.t - margin.b + 8} />
          </clipPath>
        </defs>
        {!compact &&
          geo.ticks.map((tk) => (
            <g key={tk.t}>
              <line x1={x(tk.t)} x2={x(tk.t)} y1={margin.t} y2={height - margin.b} stroke="var(--line)" />
              <text x={x(tk.t) + 4} y={height - 12} className="fill-faint font-mono" fontSize="10">
                {tk.label}
              </text>
            </g>
          ))}

        {/* Reopen marker */}
        <line x1={x(w.reopenAt)} x2={x(w.reopenAt)} y1={margin.t} y2={height - margin.b} stroke="var(--reopening)" strokeOpacity="0.5" strokeDasharray="3 4" />
        {!compact && (
          <text x={x(w.reopenAt) + 5} y={margin.t + 10} className="font-mono" fill="var(--reopening)" fontSize="10">
            FEEDS RESUME
          </text>
        )}

        {/* Cap envelope + band */}
        {!compact && <path clipPath={`url(#${clip})`} d={geo.cap} fill="var(--fg)" fillOpacity="0.035" stroke="var(--fg)" strokeOpacity="0.12" strokeDasharray="2 4" />}
        {!compact && <path clipPath={`url(#${clip})`} d={geo.band} fill="var(--ember)" fillOpacity="0.12" />}

        {/* Frozen reference */}
        {w.frozen && (
          <>
            <line x1={x(geo.t0)} x2={x(w.reopenAt)} y1={y(w.frozen.price)} y2={y(w.frozen.price)} stroke="var(--fg)" strokeOpacity="0.55" strokeWidth={compact ? 1 : 1.5} strokeDasharray="5 5" />
            {!compact && (
              <text x={W - margin.r + 6} y={y(w.frozen.price) + 3} className="fill-muted font-mono" fontSize="10">
                {fmtUsd(w.frozen.price)}
              </text>
            )}
          </>
        )}

        {/* DEX */}
        <motion.path
          d={geo.dexPath}
          fill="none"
          stroke="var(--chain)"
          strokeWidth={compact ? 1.5 : 2}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        />
        {!compact && geo.estPath && <path d={geo.estPath} fill="none" stroke="var(--ember)" strokeWidth="2.25" />}
        {!compact &&
          geo.valid.map((p, i) => <circle key={p.t} cx={x(p.t)} cy={y(p.dex!)} r={hover === i ? 5 : 2.6} fill={p.state ? STATE_COLOR[p.state] : 'var(--chain)'} stroke="var(--bg)" strokeWidth="1.5" />)}

        {/* Reopen + Monday prints. Labels go on opposite sides so they never collide. */}
        {w.reopenPrint && (
          <g>
            <circle cx={x(w.reopenPrint.updatedAt)} cy={y(w.reopenPrint.price)} r={compact ? 3 : 6} fill="var(--fg)" stroke="var(--bg)" strokeWidth="2" />
            {!compact && (
              <text x={x(w.reopenPrint.updatedAt) + 9} y={y(w.reopenPrint.price) + (mondayAbove ? 18 : -8)} className="fill-fg font-mono" fontSize="10.5">
                reopen {fmtUsd(w.reopenPrint.price)}
              </text>
            )}
          </g>
        )}
        {!compact && w.mondayOpen && w.mondayOpen.updatedAt < geo.t1 && (
          <g>
            <rect x={x(w.mondayOpen.updatedAt) - 4.5} y={y(w.mondayOpen.price) - 4.5} width="9" height="9" fill="var(--ember)" transform={`rotate(45 ${x(w.mondayOpen.updatedAt)} ${y(w.mondayOpen.price)})`} />
            <text x={x(w.mondayOpen.updatedAt) - 8} y={y(w.mondayOpen.price) + (mondayAbove ? -10 : 18)} textAnchor="end" className="fill-muted font-mono" fontSize="10">
              9:30 open {fmtUsd(w.mondayOpen.price)}
            </text>
          </g>
        )}

        {hp && (
          <line x1={x(hp.t)} x2={x(hp.t)} y1={margin.t} y2={height - margin.b} stroke="var(--fg)" strokeOpacity="0.3" />
        )}
      </svg>

      {hp && !compact && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-60 rounded-xl border border-line bg-bg-2/95 p-3 text-[12px] shadow-xl backdrop-blur"
          style={{ left: `${Math.min(70, (x(hp.t) / W) * 100)}%` }}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10.5px] text-muted">{fmtEtTime(hp.t, { date: true })} ET</span>
            {hp.state && (
              <span className="font-mono text-[10px]" style={{ color: STATE_COLOR[hp.state] }}>
                {hp.state}
              </span>
            )}
          </div>
          <dl className="mt-2 space-y-1">
            <Row k="Pool TWAP" v={`${fmtUsd(hp.dex)} (${fmtBps(w.frozen ? (hp.dex! / w.frozen.price - 1) * 10_000 : null, { sign: true })})`} />
            <Row k="Clobell estimate" v={fmtUsd(hp.estimate)} />
            <Row k="Band" v={hp.lower && hp.upper ? `${fmtUsd(hp.lower)} – ${fmtUsd(hp.upper)}` : '—'} />
            <Row k="Depth ±2%" v={fmtUsd(hp.depth, { compact: true })} />
            <Row k="Block" v={Number(hp.block).toLocaleString()} />
          </dl>
        </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className="num text-fg">{v}</dd>
    </div>
  );
}
