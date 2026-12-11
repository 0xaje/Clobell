import type { Metadata } from 'next';
import { Check, Terminal as TerminalIcon } from 'lucide-react';
import { PageHero } from '@/components/page-hero';
import { Container, SectionHeading, Tag } from '@/components/ui';
import { PositionSandbox } from '@/components/vault/position-sandbox';
import { VaultLive } from '@/components/vault/vault-live';
import { getDeployment } from '@/lib/deployments';
import { highlight } from '@/lib/highlight';

export const metadata: Metadata = {
  title: 'Demo Vault',
  description: 'One lending vault contract in three pricing modes: naive DEX spot, frozen oracle and Clobell. Try it on Base Sepolia, or run your own position through a simulated weekend.',
};

const MODES = [
  {
    name: 'NAIVE_DEX',
    color: 'var(--protection)',
    rule: 'Borrow and liquidate at pool spot.',
    weekend: 'A $1k sell in a thin pool moves its collateral price, so a cheap attack can liquidate healthy borrowers.',
  },
  {
    name: 'FROZEN_ORACLE',
    color: 'var(--caution)',
    rule: 'Borrow and liquidate at the last reference round.',
    weekend: 'Safe from pool games, but blind to a real crash: it keeps lending at Friday’s price and books the bad debt on Monday.',
  },
  {
    name: 'CLOBELL',
    color: 'var(--normal)',
    rule: 'Borrow at the lower bound, liquidate past the upper bound, honour the pause signal.',
    weekend: 'Thin, disagreeing or unconfirmed weekend prices pause liquidations; a sustained, deep move is acted on inside its cap.',
  },
];

const POLICY = `(uint256 borrowPrice, uint256 liquidationPrice,
 uint8 actions, uint16 haircutBps) = engine.getPolicyPrices(asset);

canBorrow   = actions & ALLOW_BORROW   != 0;   // bit 0
canWithdraw = actions & ALLOW_WITHDRAW != 0;   // bit 1
// liquidationPrice == 0  ->  liquidations are paused (bit 4)`;

export default async function VaultPage() {
  const d = getDeployment();
  const code = await highlight(POLICY, 'solidity');
  return (
    <>
      <PageHero
        eyebrow="Demo lending vault"
        title={
          <>
            One vault, <em className="font-serif font-normal italic text-muted">three oracles.</em>
          </>
        }
        lede="ClobellLendingVault is a minimal single-collateral market deployed three times, identical except for where it gets its price. Use it on Base Sepolia, or run your own position through a simulated weekend right here."
      >
        <div className="flex flex-wrap gap-2">
          <Tag tone={d ? 'good' : 'warn'}>{d ? 'Live on Base Sepolia' : 'Testnet deploy pending'}</Tag>
          <Tag>Demo tokens only · no value</Tag>
          <Tag>Not audited</Tag>
        </div>
      </PageHero>

      <Container className="space-y-20">
        <section className="grid gap-4 lg:grid-cols-3">
          {MODES.map((m) => (
            <div key={m.name} className="panel-solid p-6">
              <div className="flex items-center gap-2.5">
                <span className="size-2.5 rounded-full" style={{ background: m.color }} />
                <span className="font-mono text-[12.5px] tracking-wide">Mode.{m.name}</span>
              </div>
              <p className="mt-4 text-[15px] font-medium leading-snug">{m.rule}</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{m.weekend}</p>
            </div>
          ))}
        </section>

        <section>
          <SectionHeading eyebrow="On-chain" title="Use the vaults" lede="Mint demo collateral, deposit, borrow and watch each vault’s quote move with the engine." />
          <div className="mt-10">
            {d ? (
              <VaultLive d={d} />
            ) : (
              <div className="panel-solid grid gap-8 p-8 lg:grid-cols-[1fr_1fr]">
                <div>
                  <Tag tone="warn">Pending deploy</Tag>
                  <h3 className="mt-4 font-display text-[26px] font-semibold tracking-tight">The Sepolia contracts aren’t deployed from this build yet.</h3>
                  <p className="mt-3 text-[14px] leading-relaxed text-muted">
                    The UI reads every address from the environment the deploy script prints, so it never points at a contract we didn’t deploy. Once they are set, this panel
                    becomes a live wallet flow:
                  </p>
                  <ul className="mt-5 space-y-2.5 text-[14px]">
                    {['Faucet demoTSLA and demoUSD', 'Deposit and borrow in all three vaults', 'Live quote(), health factor and headroom per vault', 'Typed reverts: BorrowingPaused, LiquidationsPaused, ExceedsLtv'].map(
                      (x) => (
                        <li key={x} className="flex items-center gap-2.5">
                          <Check className="size-4 text-normal" /> {x}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
                <div className="rounded-2xl border border-line bg-bg/50 p-5 font-mono text-[12px] leading-relaxed text-fg-2">
                  <div className="mb-3 flex items-center gap-2 text-muted">
                    <TerminalIcon className="size-3.5" /> deploy
                  </div>
                  <div className="text-faint"># one-time: store the deployer key encrypted</div>
                  <div>npx hardhat keystore set BASE_SEPOLIA_PRIVATE_KEY</div>
                  <div className="mt-3 text-faint"># deploy engine, feeds, tokens and 3 vaults</div>
                  <div>npm run deploy:sepolia -w contracts</div>
                  <div className="mt-3 text-faint"># paste the printed NEXT_PUBLIC_CLOBELL_* lines</div>
                  <div>apps/web/.env.local</div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section>
          <SectionHeading eyebrow="Simulation" title="Your position through a weekend" lede="The same three rules, applied step by step to a position you size, on a controlled weekend path." />
          <div className="mt-10">
            <PositionSandbox />
          </div>
        </section>

        <section className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <div className="eyebrow">Integration</div>
            <h2 className="mt-4 font-display text-[32px] font-semibold leading-tight tracking-tight">Three lines change the vault.</h2>
            <p className="mt-4 text-[14.5px] leading-relaxed text-muted">
              The Clobell mode doesn’t reimplement any risk logic. It asks the engine for the two prices it should use and the action bits, and it reverts with a typed error
              when an action is off.
            </p>
          </div>
          <div className="panel-solid min-w-0 overflow-hidden p-1">
            <div className="shiki-wrap overflow-x-auto p-5 text-[13px]" dangerouslySetInnerHTML={{ __html: code }} />
          </div>
        </section>
      </Container>
    </>
  );
}
