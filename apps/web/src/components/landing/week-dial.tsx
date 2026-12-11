'use client';

import { etOffsetSec, etWallToUtc, fmtDuration, getSession, type SessionKind } from '@clobell/sdk';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import { useLiveSession } from '@/lib/hooks';

/**
 * The Week Dial: the 168 hours of the current New York week as one ring.
 * Arcs are computed from the same calendar the on-chain engine uses, so a
 * holiday shows up here exactly as the contract will treat it.
 */

const SIZE = 440;
const C = SIZE / 2;
const R = 176;
const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const SLOT = 1800; // 30-minute resolution

const STYLE: Record<SessionKind, { color: string; width: number; opacity: number; dash?: string }> = {
  REGULAR: { color: 'var(--ember)', width: 16, opacity: 1 },
  PRE_MARKET: { color: 'var(--ember-2)', width: 10, opacity: 0.55 },
  POST_MARKET: { color: 'var(--ember-2)', width: 10, opacity: 0.55 },
  OVERNIGHT: { color: 'var(--chain)', width: 6, opacity: 0.55 },
  WEEKEND: { color: 'var(--fg)', width: 2, opacity: 0.35, dash: '1.5 5' },
  HOLIDAY: { color: 'var(--caution)', width: 2, opacity: 0.8, dash: '1.5 5' },
};

function polar(r: number, frac: number) {
  const a = frac * Math.PI * 2 - Math.PI / 2;
  // Rounded so server and browser trig agree to the pixel (no hydration drift).
  return [Math.round((C + r * Math.cos(a)) * 100) / 100, Math.round((C + r * Math.sin(a)) * 100) / 100] as const;
}

function arc(r: number, f0: number, f1: number) {
  const [x0, y0] = polar(r, f0);
  const [x1, y1] = polar(r, f1);
  const large = f1 - f0 > 0.5 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function weekStart(now: number) {
  const etDays = Math.floor((now + etOffsetSec(now)) / 86400);
  const weekday = ((etDays + 3) % 7 + 7) % 7; // 0 = Monday (1970-01-01 was a Thursday)
  return etWallToUtc(etDays - weekday, 0);
}

export function WeekDial() {
  const live = useLiveSession(1000);
  const startKey = live ? weekStart(Math.floor(live.now)) : null;

  const segments = useMemo(() => {
    if (startKey === null) return [];
    const end = startKey + 7 * 86400;
    const segs: Array<{ kind: SessionKind; f0: number; f1: number }> = [];
    for (let t = startKey; t < end; t += SLOT) {
      const kind = getSession(t + 60).kind;
      const f0 = (t - startKey) / (end - startKey);
      const f1 = (t + SLOT - startKey) / (end - startKey);
      const last = segs[segs.length - 1];
      if (last && last.kind === kind) last.f1 = f1;
      else segs.push({ kind, f0, f1 });
    }
    return segs;
  }, [startKey]);

  const frozenHours = useMemo(() => segments.filter((s) => s.kind === 'WEEKEND' || s.kind === 'HOLIDAY').reduce((h, s) => h + (s.f1 - s.f0) * 168, 0), [segments]);

  const frac = live && startKey !== null ? (live.now - startKey) / (7 * 86400) : 0;
  const [mx, my] = polar(R, frac);
  const session = live?.session;
  const countdown = live
    ? session!.regularOpen
      ? { label: 'Closing bell in', sec: session!.nextRegularCloseAt - live.now }
      : session!.referenceLive
        ? { label: 'Opening bell in', sec: session!.nextRegularOpenAt - live.now }
        : { label: 'Feeds resume in', sec: session!.nextCoverageStartAt - live.now }
    : null;

  return (
    <div className="relative mx-auto mb-14 aspect-square w-full max-w-[460px]">
      <div className="absolute inset-[12%] rounded-full bg-[radial-gradient(circle,var(--glow-a),transparent_65%)] blur-2xl" />
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="relative size-full overflow-visible" role="img" aria-label="This week's market sessions in New York time, with the current time marked">
        <defs>
          <linearGradient id="dial-needle" x1="0" x2="1">
            <stop offset="0" stopColor="var(--ember)" stopOpacity="0" />
            <stop offset="1" stopColor="var(--ember)" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* Hour ticks */}
        {Array.from({ length: 168 }, (_, h) => {
          const major = h % 24 === 0;
          const mid = h % 6 === 0;
          const [x0, y0] = polar(R + 18, h / 168);
          const [x1, y1] = polar(R + (major ? 32 : mid ? 25 : 21), h / 168);
          return <line key={h} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--fg)" strokeOpacity={major ? 0.5 : mid ? 0.22 : 0.08} strokeWidth={major ? 1.4 : 1} />;
        })}
        {DAY_LABELS.map((d, i) => {
          const [x, y] = polar(R + 46, (i + 0.5) / 7);
          return (
            <text key={d} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-muted font-mono" fontSize="10.5" letterSpacing="1.5">
              {d}
            </text>
          );
        })}

        {/* Track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--line-strong)" strokeWidth="1" />
        <circle cx={C} cy={C} r={R - 34} fill="none" stroke="var(--line)" strokeWidth="1" strokeDasharray="2 6" />

        {/* Session arcs */}
        {segments.map((s, i) => {
          const st = STYLE[s.kind];
          return (
            <motion.path
              key={`${s.kind}-${i}`}
              d={arc(R, s.f0 + 0.0008, s.f1 - 0.0008)}
              fill="none"
              stroke={st.color}
              strokeOpacity={st.opacity}
              strokeWidth={st.width}
              strokeLinecap={st.dash ? 'round' : 'butt'}
              strokeDasharray={st.dash}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.1, delay: 0.15 + s.f0 * 1.2, ease: [0.16, 1, 0.3, 1] }}
            />
          );
        })}

        {/* Frozen-feed label on the weekend arc */}
        {segments
          .filter((s) => s.kind === 'WEEKEND' && s.f1 - s.f0 > 0.1)
          .map((s) => {
            const mid = (s.f0 + s.f1) / 2;
            const [x, y] = polar(R - 22, mid);
            return (
              <text key={s.f0} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-faint font-mono" fontSize="9.5" letterSpacing="1.2">
                FEEDS FROZEN
              </text>
            );
          })}

        {/* Now marker */}
        {live && (
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.6 }}>
            <line x1={C} y1={C} x2={mx} y2={my} stroke="url(#dial-needle)" strokeWidth="1.5" />
            <circle cx={mx} cy={my} r="16" fill="var(--ember)" opacity="0.14">
              <animate attributeName="r" values="10;22;10" dur="2.4s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.25;0;0.25" dur="2.4s" repeatCount="indefinite" />
            </circle>
            <circle cx={mx} cy={my} r="6.5" fill="var(--bg)" stroke="var(--ember)" strokeWidth="3" />
          </motion.g>
        )}
      </svg>

      {/* Center readout */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="eyebrow">{session ? session.etLabel : 'New York'}</div>
          <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-tight sm:text-[32px]">{session ? session.label : '—'}</div>
          <div className="mt-4 text-[12px] text-muted">{countdown?.label ?? 'Next bell'}</div>
          <div className="num mt-1 text-[22px] font-medium text-fg sm:text-[26px]">{countdown ? fmtDuration(countdown.sec) : '—'}</div>
          {session?.holidayName && <div className="mt-2 text-[11px] text-caution">{session.holidayName}</div>}
        </div>
      </div>

      {/* Legend */}
      <div className="absolute -bottom-14 left-1/2 flex w-full -translate-x-1/2 flex-wrap justify-center gap-x-4 gap-y-1 text-[10.5px] text-muted">
        <LegendSwatch color="var(--ember)" label="Regular" />
        <LegendSwatch color="var(--ember-2)" label="Extended" faded />
        <LegendSwatch color="var(--chain)" label="Overnight 24/5" faded />
        <LegendSwatch color="var(--fg)" label={`Frozen ${frozenHours ? `${Math.round(frozenHours)}h` : ''}`} dashed />
      </div>
    </div>
  );
}

function LegendSwatch({ color, label, faded, dashed }: { color: string; label: string; faded?: boolean; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-[3px] w-4 rounded-full"
        style={dashed ? { backgroundImage: `radial-gradient(circle, ${color} 45%, transparent 50%)`, backgroundSize: '5px 3px', opacity: 0.5 } : { background: color, opacity: faded ? 0.6 : 1 }}
      />
      {label}
    </span>
  );
}
