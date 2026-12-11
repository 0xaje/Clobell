import { ImageResponse } from 'next/og';
import { OG_PATHS } from '@/lib/brand-paths';

export const alt = 'Clobell: the closing bell for tokenized stocks on Base';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const CREAM = '#f3efe6';
const EMBER = '#ff5a1f';
const STATES = [
  ['NORMAL', '#3fe0a0'],
  ['CAUTION', '#f7b538'],
  ['PROTECTION', '#ff4f6e'],
  ['REOPENING', '#6b98ff'],
] as const;

function Line({ p, color }: { p: { d: string; width: number }; color: string }) {
  const top = 112 * 0.92;
  const h = 112 * 1.12;
  return (
    <svg width={p.width} height={h} viewBox={`0 ${-top} ${p.width} ${h}`} style={{ display: 'flex' }}>
      <path d={p.d} fill={color} />
    </svg>
  );
}

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'radial-gradient(circle at 88% 8%, rgba(255,90,31,0.28), rgba(8,8,10,0) 46%), radial-gradient(circle at 0% 100%, rgba(77,125,255,0.16), rgba(8,8,10,0) 40%), #08080a',
          color: CREAM,
        }}
      >
        {/* The week as a ring: Sun 00:00 at top, clockwise. Ember = reference frozen (Fri 20:00 → Sun 20:00 ET). */}
        <svg width="380" height="380" viewBox="0 0 380 380" style={{ position: 'absolute', right: 64, top: 128 }}>
          <circle cx="190" cy="190" r="160" fill="none" stroke={CREAM} strokeOpacity="0.14" strokeWidth="22" />
          <path d="M 51.4 110 A 160 160 0 0 1 298.8 72.7" fill="none" stroke={EMBER} strokeWidth="22" />
          {Array.from({ length: 7 }, (_, i) => {
            const t = (i / 7) * Math.PI * 2;
            const x1 = 190 + 132 * Math.sin(t);
            const y1 = 190 - 132 * Math.cos(t);
            const x2 = 190 + 120 * Math.sin(t);
            const y2 = 190 - 120 * Math.cos(t);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={CREAM} strokeOpacity="0.35" strokeWidth="2" />;
          })}
          <circle cx="190" cy="190" r="4" fill={EMBER} />
        </svg>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <svg width="52" height="52" viewBox="0 0 40 40">
            <circle cx="20" cy="6.2" r="2.1" fill={CREAM} />
            <path d="M20 8.4c-6.3 0-10 4.9-10 10.9v5.4l-2.6 3.9h25.2L30 24.7v-5.4c0-6-3.7-10.9-10-10.9Z" fill={CREAM} />
            <polyline points="12.5,23.2 16.4,19.6 19.6,21.8 23.4,16.4 27.6,18.6" fill="none" stroke="#08080a" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20" cy="32.6" r="2.6" fill={EMBER} />
            <rect x="3" y="28.6" width="34" height="1.6" rx="0.8" fill={CREAM} fillOpacity="0.32" />
          </svg>
          <svg width={OG_PATHS.wordmark.width} height="52" viewBox={`0 -40 ${OG_PATHS.wordmark.width} 52`}>
            <path d={OG_PATHS.wordmark.d} fill={CREAM} />
          </svg>
          <div style={{ display: 'flex', marginLeft: 'auto', fontSize: 22, color: 'rgba(243,239,230,0.6)', letterSpacing: 1 }}>Risk engine · Base</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          <Line p={OG_PATHS.line1} color={CREAM} />
          <Line p={OG_PATHS.line2} color={CREAM} />
          <Line p={OG_PATHS.line3} color={EMBER} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 24, color: 'rgba(243,239,230,0.72)', maxWidth: 620 }}>
            Weekend-safe prices and liquidation policy for Coinbase tokenized stocks.
          </div>
          <div style={{ display: 'flex', gap: 18 }}>
            {STATES.map(([s, c]) => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, color: 'rgba(243,239,230,0.7)', letterSpacing: 1.5 }}>
                <div style={{ width: 10, height: 10, borderRadius: 10, background: c }} />
                {s}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
