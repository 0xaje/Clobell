'use client';

import { fmtBps, fmtUsd } from '@clobell/sdk';
import type { LiveAssetSnapshot } from '@clobell/sdk/onchain';
import { motion } from 'motion/react';

/**
 * One horizontal price axis with everything the engine weighed: the
 * reference, the cap it allows, the DEX blend, each venue, the band and the
 * estimate. Executable quotes far outside the cap are drawn as off-scale.
 */
export function BandGauge({ a }: { a: LiveAssetSnapshot }) {
  const r = a.report;
  const ref = r.referencePrice;
  const est = r.estimatedPrice;
  if (!ref || !est || !r.lowerBound || !r.upperBound) {
    return <div className="grid h-40 place-items-center rounded-2xl border border-dashed border-line text-[13px] text-muted">No estimate: the engine reports this asset unavailable.</div>;
  }
  const cap = r.capBps / 10_000;
  const capLo = ref * (1 - cap);
  const capHi = ref * (1 + cap);
  const venues = a.venues.filter((v) => v.included);
  const quote = venues.find((v) => v.quote)?.quote;
  const inScale = [ref, est, r.lowerBound, r.upperBound, capLo, capHi, r.blendPrice ?? est, ...venues.map((v) => v.spot)].filter((v) => Math.abs(v / ref - 1) < cap * 3 + 0.02);
  let lo = Math.min(...inScale);
  let hi = Math.max(...inScale);
  const pad = (hi - lo) * 0.12;
  lo -= pad;
  hi += pad;
  const X = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  const quoteOff = quote ? quote.executionPrice < lo || quote.executionPrice > hi : false;

  const marks: Array<{ v: number; label: string; color: string; row: 0 | 1 }> = [
    { v: ref, label: `Reference ${fmtUsd(ref)}`, color: 'var(--fg)', row: 0 },
  ];
  if (r.blendPrice) marks.push({ v: r.blendPrice, label: `DEX blend ${fmtUsd(r.blendPrice)}`, color: 'var(--chain)', row: 1 });

  return (
    <div className="select-none">
      <div className="relative h-36">
        {/* cap range: only meaningful while the reference is frozen */}
        {r.capBps > 0 && (
          <>
            <motion.div
              className="hatch absolute top-10 h-14 rounded-md border border-dashed border-line-strong"
              initial={false}
              animate={{ left: `${X(capLo)}%`, width: `${X(capHi) - X(capLo)}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 22 }}
            />
            <div className="absolute top-[118px] font-mono text-[10px] text-faint" style={{ left: `${X(capLo)}%` }}>
              cap −{fmtBps(r.capBps, { dp: 1 })}
            </div>
            <div className="absolute top-[118px] -translate-x-full font-mono text-[10px] text-faint" style={{ left: `${X(capHi)}%` }}>
              +{fmtBps(r.capBps, { dp: 1 })}
            </div>
          </>
        )}

        {/* band */}
        <motion.div
          className="absolute top-[52px] h-6 rounded-full"
          style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--ember) 35%, transparent), color-mix(in oklab, var(--ember) 60%, transparent), color-mix(in oklab, var(--ember) 35%, transparent))' }}
          initial={false}
          animate={{ left: `${X(r.lowerBound)}%`, width: `${Math.max(0.6, X(r.upperBound) - X(r.lowerBound))}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
        />

        {/* venues */}
        {venues.map((v) => (
          <span key={v.address} className="absolute top-[60px] size-2.5 -translate-x-1/2 rounded-full border-2 border-bg bg-chain" style={{ left: `${X(v.spot)}%` }} title={`${v.venue} spot ${fmtUsd(v.spot)}`} />
        ))}

        {/* estimate */}
        <motion.div className="absolute top-6 flex -translate-x-1/2 flex-col items-center" initial={false} animate={{ left: `${X(est)}%` }} transition={{ type: 'spring', stiffness: 120, damping: 22 }}>
          <span className="whitespace-nowrap rounded-full bg-ember px-2 py-0.5 font-mono text-[10.5px] font-medium text-ember-ink">{fmtUsd(est)}</span>
          <span className="h-12 w-0.5 bg-ember" />
        </motion.div>

        {/* reference + blend ticks */}
        {marks.map((m) => (
          <div key={m.label} className="absolute flex -translate-x-1/2 flex-col items-center" style={{ left: `${X(m.v)}%`, top: m.row === 0 ? 84 : 0 }}>
            {m.row === 1 && <span className="whitespace-nowrap font-mono text-[10px]" style={{ color: m.color }}>{m.label}</span>}
            <span className="h-5 w-px" style={{ background: m.color }} />
            {m.row === 0 && <span className="whitespace-nowrap font-mono text-[10px]" style={{ color: m.color }}>{m.label}</span>}
          </div>
        ))}

        {quote && !quoteOff && (
          <span className="absolute top-[60px] size-2.5 -translate-x-1/2 rotate-45 bg-protection" style={{ left: `${X(quote.executionPrice)}%` }} title="Executable $1k sell" />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-ember/50" /> Band {fmtUsd(r.lowerBound)} – {fmtUsd(r.upperBound)} (±{fmtBps(r.bandBps)})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-chain" /> Venue spot
        </span>
        {quote && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rotate-45 bg-protection" /> ${Math.round(quote.amountIn * (venues.find((v) => v.quote)?.spot ?? 0)).toLocaleString()} sell executes at {fmtUsd(quote.executionPrice)} ({fmtBps(-quote.discountBps, { dp: 1 })})
            {quoteOff && <span className="text-faint">· off scale</span>}
          </span>
        )}
      </div>
    </div>
  );
}
