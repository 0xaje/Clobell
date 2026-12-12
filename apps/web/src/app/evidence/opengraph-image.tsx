import { ImageResponse } from 'next/og';
import { OG_PATHS } from '@/lib/brand-paths';
import { BYTECODE, REJECTION, usdc, VAULT_RECORD } from '@/lib/evidence';

export const alt = 'Clobell evidence: a liquidity-capped borrow and repayment on Base Sepolia, with live registry reads';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const CREAM = '#f3efe6';
const EMBER = '#ff5a1f';

function Line({ p, color, scale = 1 }: { p: { d: string; width: number }; color: string; scale?: number }) {
  const top = 112 * 0.92;
  const h = 112 * 1.12;
  return (
    <svg width={p.width * scale} height={h * scale} viewBox={`0 ${-top} ${p.width} ${h}`} style={{ display: 'flex' }}>
      <path d={p.d} fill={color} />
    </svg>
  );
}

export default function EvidenceOgImage() {
  const conventional = usdc(VAULT_RECORD.borrow.conventionalRaw).toFixed(2);
  const registryExact = (BYTECODE.results as Record<string, { exactMatch: boolean }>).ClobellPolicyRegistry?.exactMatch;
  const facts: [string, string][] = [
    ['Borrow capped by pool depth', `${conventional} → ${REJECTION.cap.toFixed(2)} USDC`],
    ['One unit more', REJECTION.error],
    ['Registry bytecode', registryExact ? 'Byte-for-byte match' : 'Executable code matches'],
  ];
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
          background: 'radial-gradient(circle at 92% 6%, rgba(107,152,255,0.24), rgba(8,8,10,0) 44%), radial-gradient(circle at 0% 100%, rgba(255,90,31,0.2), rgba(8,8,10,0) 42%), #08080a',
          color: CREAM,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <svg width="44" height="44" viewBox="0 0 40 40">
            <circle cx="20" cy="6.2" r="2.1" fill={CREAM} />
            <path d="M20 8.4c-6.3 0-10 4.9-10 10.9v5.4l-2.6 3.9h25.2L30 24.7v-5.4c0-6-3.7-10.9-10-10.9Z" fill={CREAM} />
            <polyline points="12.5,23.2 16.4,19.6 19.6,21.8 23.4,16.4 27.6,18.6" fill="none" stroke="#08080a" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20" cy="32.6" r="2.6" fill={EMBER} />
          </svg>
          <svg width={OG_PATHS.wordmark.width * 0.85} height="44" viewBox={`0 -40 ${OG_PATHS.wordmark.width} 52`}>
            <path d={OG_PATHS.wordmark.d} fill={CREAM} />
          </svg>
          <div
            style={{
              display: 'flex',
              marginLeft: 'auto',
              fontSize: 18,
              letterSpacing: 2,
              color: '#6b98ff',
              border: '1.5px solid rgba(107,152,255,0.4)',
              borderRadius: 999,
              padding: '8px 18px',
            }}
          >
            EVIDENCE · BASE SEPOLIA 84532
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Line p={OG_PATHS.evidence1} color={CREAM} />
          <Line p={OG_PATHS.evidence2} color={EMBER} />
        </div>

        <div style={{ display: 'flex', gap: 16 }}>
          {facts.map(([k, v]) => (
            <div
              key={k}
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                gap: 8,
                padding: '18px 22px',
                borderRadius: 18,
                border: '1.5px solid rgba(243,239,230,0.12)',
                background: 'rgba(243,239,230,0.04)',
              }}
            >
              <div style={{ display: 'flex', fontSize: 17, color: 'rgba(243,239,230,0.6)' }}>{k}</div>
              <div style={{ display: 'flex', fontSize: 25, color: CREAM }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
