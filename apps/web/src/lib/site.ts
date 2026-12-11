export const SITE = {
  name: 'Clobell',
  long: 'Clobell (Closing Bell)',
  tagline: 'The market closes. DeFi doesn’t.',
  description:
    'Clobell is a market-session-aware risk engine for tokenized stocks on Base. It knows when the bell rings, prices the weekend from guarded DEX evidence, and tells lending markets when to stop liquidating.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  github: 'https://github.com/0xaje/Clobell',
  hackathon: { name: 'Stocks Maxxing Season', url: 'https://base.org/stocksmaxxing', track: 'Programmable Stock Markets' },
} as const;

export const NAV = [
  { href: '/terminal', label: 'Terminal', blurb: 'Live risk state for TSLAc, NVDAc and AAPLc' },
  { href: '/gaps', label: 'Gap Lab', blurb: 'Weekend DEX vs Friday close, reconstructed on-chain' },
  { href: '/simulator', label: 'Scenario Lab', blurb: 'Three vaults, five weekends, one engine' },
  { href: '/vault', label: 'Vault', blurb: 'The protected lending vault on Base Sepolia' },
  { href: '/evidence', label: 'Evidence', blurb: 'Sepolia receipts, live registry read, bytecode checks' },
  { href: '/developers', label: 'Developers', blurb: 'SDK, Solidity interface and adapters' },
] as const;

export const FOOTER_LINKS = {
  Product: [
    { href: '/terminal', label: 'Risk Terminal' },
    { href: '/gaps', label: 'Weekend Gap Lab' },
    { href: '/simulator', label: 'Scenario Lab' },
    { href: '/vault', label: 'Demo Vault' },
    { href: '/evidence', label: 'Evidence' },
  ],
  Build: [
    { href: '/developers', label: 'Developer docs' },
    { href: '/developers#solidity', label: 'Solidity interface' },
    { href: '/developers#api', label: 'HTTP API' },
    { href: '/methodology', label: 'Methodology' },
  ],
  Brand: [
    { href: '/brand', label: 'Brand kit' },
    { href: SITE.github, label: 'GitHub', external: true },
    { href: SITE.hackathon.url, label: 'Stocks Maxxing', external: true },
  ],
} as const;
