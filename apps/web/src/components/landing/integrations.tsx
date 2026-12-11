import { BaseMark, BrandIcon, Monogram } from '@/components/brand-icon';
import { Container, Reveal } from '@/components/ui';

const GROUPS = [
  {
    label: 'Built on',
    items: [
      { name: 'Base', icon: <BaseMark className="size-6" />, note: 'Mainnet reads · Sepolia contracts' },
      { name: 'Coinbase tokenized stocks', icon: <BrandIcon name="coinbase" className="size-6 text-[#0052FF]" />, note: 'TSLAc · NVDAc · AAPLc' },
    ],
  },
  {
    label: 'Reads from',
    items: [
      { name: 'Chainlink', icon: <BrandIcon name="chainlink" className="size-6 text-[#375BD2]" />, note: '24/5 reference feeds, L2 sequencer feed' },
      { name: 'Aerodrome Slipstream', icon: <Monogram letters="AE" className="size-6 text-[10px]" />, note: 'Concentrated-liquidity TWAPs, quoter' },
      { name: 'Uniswap v3', icon: <Monogram letters="U3" className="size-6 text-[10px]" />, note: 'Second venue for dispersion checks' },
    ],
  },
  {
    label: 'Designed for',
    items: [
      { name: 'Morpho-style markets', icon: <Monogram letters="MB" className="size-6 text-[10px]" />, note: 'ClobellMorphoOracle adapter' },
      { name: 'AggregatorV3 consumers', icon: <Monogram letters="V3" className="size-6 text-[10px]" />, note: 'Aave-style and custom lenders' },
      { name: 'Wallets', icon: <BrandIcon name="walletconnect" className="size-6 text-[#3B99FC]" />, note: 'Base Account, Coinbase, WalletConnect' },
    ],
  },
];

export function Integrations() {
  return (
    <section className="relative border-t border-line py-24">
      <Container>
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-[clamp(1.6rem,2.6vw,2.2rem)] font-semibold tracking-tight">The stack Clobell stands on</h2>
            <p className="max-w-md text-[13px] text-muted">These are the networks, feeds and venues Clobell reads and the interfaces it speaks. Integrations, not partnerships.</p>
          </div>
        </Reveal>
        <div className="mt-10 grid gap-px overflow-hidden rounded-[22px] border border-line bg-line md:grid-cols-3">
          {GROUPS.map((g, gi) => (
            <div key={g.label} className="bg-bg-2 p-6">
              <div className="eyebrow mb-5">{g.label}</div>
              <ul className="space-y-1">
                {g.items.map((it, i) => (
                  <Reveal as="li" key={it.name} delay={gi * 0.06 + i * 0.04}>
                    <div className="group flex items-center gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-fg/[0.03]">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-bg grayscale transition duration-500 group-hover:grayscale-0">
                        {it.icon}
                      </span>
                      <span>
                        <span className="block text-[15px] font-medium">{it.name}</span>
                        <span className="block text-[12.5px] text-muted">{it.note}</span>
                      </span>
                    </div>
                  </Reveal>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
