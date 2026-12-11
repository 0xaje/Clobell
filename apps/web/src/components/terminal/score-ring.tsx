'use client';

import { motion } from 'motion/react';

export function ScoreRing({ value, label, color, hint, invert = false }: { value: number | null; label: string; color: string; hint?: string; invert?: boolean }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-4">
      <div className="relative size-[84px] shrink-0">
        <svg viewBox="0 0 84 84" className="size-full -rotate-90">
          <circle cx="42" cy="42" r={r} fill="none" stroke="var(--line-strong)" strokeWidth="6" />
          <motion.circle
            cx="42"
            cy="42"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - v / 100) }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="num text-[22px] font-medium">{value === null ? '—' : Math.round(v)}</span>
        </div>
      </div>
      <div>
        <div className="text-[14px] font-medium">{label}</div>
        {hint && <div className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</div>}
        <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">{invert ? 'lower is safer' : 'higher is safer'}</div>
      </div>
    </div>
  );
}
