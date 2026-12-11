import Link from 'next/link';
import { ASSETS, BASE_CONTRACTS, DEFAULT_PARAMS, explorerAddress, FLAG_BITS, FLAG_COPY, shortAddress } from '@clobell/sdk';
import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import { CodeTabs } from '@/components/code-tabs';
import { DocsNav } from '@/components/docs-nav';
import { PageHero } from '@/components/page-hero';
import { Container, STATE_COLOR, Tag } from '@/components/ui';
import { getDeployment } from '@/lib/deployments';
import { CONTRACTS as POLICY_CONTRACTS } from '@/lib/evidence';
import { highlight } from '@/lib/highlight';
import { SNIPPETS } from '@/lib/snippets';

export const metadata: Metadata = {
  title: 'Developers',
  description: 'Integrate Clobell: TypeScript SDK, Solidity interface, Morpho and AggregatorV3 adapters, state codes, action bits, risk flags, parameters and addresses.',
};

const NAV = [
  { id: 'quickstart', label: 'Quickstart', group: 'Start' },
  { id: 'integrate', label: 'Integrate in Solidity', group: 'Start' },
  { id: 'api', label: 'Risk API', group: 'Reference' },
  { id: 'states', label: 'Market states', group: 'Reference' },
  { id: 'actions', label: 'Action bits', group: 'Reference' },
  { id: 'flags', label: 'Risk flags', group: 'Reference' },
  { id: 'params', label: 'Engine parameters', group: 'Reference' },
  { id: 'keeper', label: 'Checkpoints', group: 'Operate' },
  { id: 'http', label: 'HTTP snapshot', group: 'Operate' },
  { id: 'addresses', label: 'Addresses', group: 'Operate' },
  { id: 'limits', label: 'Limits & safety', group: 'Operate' },
];

const API: Array<{ fn: string; sol: string; ts: string; what: string }> = [
  { fn: 'getEstimatedPrice', sol: 'returns (uint256 price, uint256 updatedAt)', ts: '{ price, updatedAt }', what: 'The guarded estimate (1e18 USD). The live reference when it is fresh; a capped, liquidity-weighted DEX TWAP blend when it is frozen.' },
  { fn: 'getConfidenceBand', sol: 'returns (uint256 lower, uint256 estimate, uint256 upper, uint8 confidence)', ts: '{ lower, estimate, upper, confidence }', what: 'Band around the estimate. Borrow against lower, liquidate only past upper. Confidence is 0–100.' },
  { fn: 'getRiskScore', sol: 'returns (uint8)', ts: 'number', what: '0–100 composite of raised flags, divergence and depth. Higher is riskier.' },
  { fn: 'getMarketState', sol: 'returns (uint8)', ts: "'NORMAL' | 'CAUTION' | 'PROTECTION' | 'REOPENING'", what: 'The state machine output. Codes 0–3, see below.' },
  { fn: 'getLiquidityScore', sol: 'returns (uint8)', ts: 'number', what: '0–100. Combined depth within ±2% across included venues, against the asset’s target.' },
  { fn: 'getRecommendedActions', sol: 'returns (uint8 actions, uint16 ltvHaircutBps)', ts: '{ allowBorrow, allowWithdraw, liquidateStandard, liquidateBandGated, pauseLiquidations, ltvHaircutBps }', what: 'What a lending market should do right now, as a bitfield plus an extra LTV haircut for new borrows.' },
  { fn: 'getReopeningRisk', sol: 'returns (int32 expectedGapBps, uint32 sigmaBps, int32 downsideP99Bps, uint64 secondsToReopen)', ts: '{ expectedGapBps, sigmaBps, downsideP99Bps, secondsToReopen }', what: 'Monday gap engine: how far the reference could reopen from where it froze, sized by time closed.' },
  { fn: 'getPolicyPrices', sol: 'returns (uint256 borrowPrice, uint256 liquidationPrice, uint8 actions, uint16 ltvHaircutBps)', ts: '—', what: 'The two prices a vault should use. liquidationPrice is 0 when liquidations are paused. The one call most integrations need.' },
  { fn: 'getRiskReport', sol: 'returns (RiskReport)', ts: 'OnchainRiskReport', what: 'Everything above in one struct, plus reference and blend prices, cap, divergence, dispersion and flags.' },
];

const STATES = [
  { s: 'NORMAL' as const, code: 0, enter: 'Fresh reference with no hard flags, or a frozen reference with a calm, deep, agreeing blend.', borrow: 'Yes', withdraw: 'Yes', liq: 'Standard (band-gated if the reference isn’t fresh)', haircut: '—', bits: '0b00111' },
  { s: 'CAUTION' as const, code: 1, enter: 'Frozen reference and an uncertain blend: confidence below 70, cap binding, venues disagreeing, a sustained move, or divergence past half the cap.', borrow: 'Yes, at lower bound', withdraw: 'Yes', liq: 'Band-gated at upper bound', haircut: '500 bps', bits: '0b01011' },
  { s: 'PROTECTION' as const, code: 2, enter: 'Thin depth, manipulation, a hard flag (missing or stale reference, sequencer) or confidence below 45. A clean sustained move stays in CAUTION.', borrow: 'No', withdraw: 'No', liq: 'Paused, or band-gated if the move is sustained and clean', haircut: '1,000 bps', bits: '0b10000' },
  { s: 'REOPENING' as const, code: 3, enter: 'Within an hour of the reference resuming.', borrow: 'No', withdraw: 'No', liq: 'Band-gated if a fresh round landed, else paused', haircut: '500 bps', bits: '0b01000' },
];

const ACTIONS = [
  { bit: 0, mask: 1, name: 'ALLOW_BORROW', meaning: 'New borrows may open, valued at borrowPrice.' },
  { bit: 1, mask: 2, name: 'ALLOW_WITHDRAW', meaning: 'Health-reducing collateral withdrawals are allowed.' },
  { bit: 2, mask: 4, name: 'LIQUIDATE_STANDARD', meaning: 'Liquidate at the estimate, as normal.' },
  { bit: 3, mask: 8, name: 'LIQUIDATE_BAND_GATED', meaning: 'Liquidate only positions underwater at the upper bound.' },
  { bit: 4, mask: 16, name: 'PAUSE_LIQUIDATIONS', meaning: 'Do not liquidate. The weekend circuit breaker.' },
];

const FLAG_DOC: Record<string, string> = {
  MARKET_CLOSED: 'The 24/5 reference is outside its live window (weekend, holiday or overnight pause).',
  REFERENCE_UNAVAILABLE: 'No usable reference answer. The engine cannot anchor anything.',
  STALE_REFERENCE: 'The reference should be live but has missed its heartbeat plus grace.',
  NO_DEX_DATA: 'No venue passed the inclusion checks.',
  SINGLE_VENUE: 'Only one venue is included, so there is nothing to cross-check.',
  THIN_LIQUIDITY: 'Combined depth within ±2% is below minLiquidityUsd.',
  LIQUIDITY_WITHDRAWAL: 'A venue’s depth fell by more than liquidityDropAlertBps against its baseline.',
  SPOT_TWAP_DEVIATION: 'A venue’s spot is more than spotTwapAlertBps from its own TWAP: a fast move.',
  CROSS_VENUE_DISPERSION: 'Included venues disagree by more than dispersionAlertBps.',
  CAP_BINDING: 'The DEX blend wants to move further than the time-based cap allows.',
  SUSTAINED_DIVERGENCE: 'Divergence has held one direction with real depth for sustainedWindowSec: the cap widens.',
  DEX_DISLOCATION: 'Live session, but pools trade far from the reference. The reference wins.',
  SEQUENCER_DOWN: 'Base sequencer uptime feed reports down.',
  SEQUENCER_GRACE: 'Sequencer recently restarted; within sequencerGraceSec.',
  REOPENING_WINDOW: 'Within reopeningWindowSec of the reference resuming.',
  MANIPULATION_SUSPECTED: 'Hard evidence (fast spot move, pulled liquidity, thin disagreeing venues) or a capped move more than 2× the cap.',
};

const PARAM_DOC: Record<string, string> = {
  annualVolBps: 'Annualised volatility used for the cap and reopening σ.',
  capSigmaMultiple: 'Cap = multiple × σ(hours closed).',
  minCapBps: 'Floor on the cap.',
  maxCapBps: 'Ceiling on the cap, including sustained expansion.',
  liveBandBps: 'Band half-width while the reference is live.',
  targetLiquidityUsd: 'Depth that scores 100 on the liquidity score.',
  minLiquidityUsd: 'Below this combined depth: THIN_LIQUIDITY.',
  minSourceLiquidityUsd: 'A venue with less depth than this is excluded.',
  spotTwapAlertBps: 'Spot vs TWAP gap that raises SPOT_TWAP_DEVIATION.',
  dispersionAlertBps: 'Cross-venue gap that raises CROSS_VENUE_DISPERSION.',
  liquidityDropAlertBps: 'Depth drop vs baseline that raises LIQUIDITY_WITHDRAWAL.',
  sustainedDivergenceBps: 'Minimum divergence for a move to count as sustained.',
  sustainedWindowSec: 'How long a divergence must hold to count as sustained.',
  sustainedCapExpansion: 'Cap multiplier once a move is sustained (bounded by maxCapBps).',
  reopeningWindowSec: 'Length of the REOPENING state after the reference resumes.',
  regularOpenWindowSec: 'Extra care after the 09:30 ET opening auction.',
  heartbeatSec: 'Expected maximum gap between live reference rounds.',
  heartbeatGraceSec: 'Grace added to the heartbeat before STALE_REFERENCE.',
  cautionConfidence: 'Confidence below this forces at least CAUTION.',
  protectionConfidence: 'Confidence below this forces PROTECTION.',
  cautionHaircutBps: 'Extra LTV haircut in CAUTION and REOPENING (doubled in PROTECTION).',
  sequencerGraceSec: 'Time after a sequencer restart treated as unsafe.',
};

const fmtParam = (k: string, v: number) =>
  k.endsWith('Bps') ? `${v.toLocaleString()} bps` : k.endsWith('Sec') ? `${v >= 3600 ? `${v / 3600}h` : `${v / 60}m`}` : k.endsWith('Usd') ? `$${v.toLocaleString()}` : String(v);

function H2({ id, kicker, children }: { id: string; kicker: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-28">
      <div className="eyebrow">{kicker}</div>
      <h2 className="mt-3 font-display text-[32px] font-semibold leading-tight tracking-tight">{children}</h2>
    </div>
  );
}

function Table({ head, children, min = 640 }: { head: string[]; children: React.ReactNode; min?: number }) {
  return (
    <div className="panel-solid mt-6 overflow-x-auto">
      <table className="w-full text-left text-[13px]" style={{ minWidth: min }}>
        <thead className="border-b border-line text-[11px] uppercase tracking-[0.1em] text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_tr+tr]:border-t [&_tr+tr]:border-line">{children}</tbody>
      </table>
    </div>
  );
}

function Addr({ a, chainId }: { a: string; chainId?: number }) {
  return (
    <a href={explorerAddress(a, chainId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[12px] text-fg-2 hover:text-ember">
      {shortAddress(a)} <ArrowUpRight className="size-3 opacity-60" />
    </a>
  );
}

export default async function DevelopersPage() {
  const d = getDeployment();
  const [install, sdk, client, engine, solidity, morpho, keeper, http] = await Promise.all([
    highlight(SNIPPETS.install, 'bash'),
    highlight(SNIPPETS.sdk, 'ts'),
    highlight(SNIPPETS.client, 'ts'),
    highlight(SNIPPETS.engine, 'ts'),
    highlight(SNIPPETS.solidity, 'solidity'),
    highlight(SNIPPETS.morpho, 'solidity'),
    highlight(SNIPPETS.keeper, 'solidity'),
    highlight(SNIPPETS.http, 'bash'),
  ]);

  return (
    <>
      <PageHero
        eyebrow="Developers"
        title={
          <>
            Read the bell <em className="font-serif font-normal italic text-muted">from anywhere.</em>
          </>
        }
        lede="Clobell ships as a pure TypeScript engine, a typed on-chain client, a Solidity interface and drop-in adapters for Morpho Blue and anything that speaks AggregatorV3. Same maths everywhere."
      >
        <div className="flex flex-wrap gap-2">
          <Tag>TypeScript · viem</Tag>
          <Tag>Solidity ^0.8.24</Tag>
          <Tag tone="chain">Base</Tag>
          <Tag>MIT</Tag>
        </div>
      </PageHero>

      <Container className="grid gap-12 lg:grid-cols-[200px_1fr]">
        <aside>
          <DocsNav items={NAV} />
        </aside>

        <div className="min-w-0 space-y-24">
          <section>
            <H2 id="quickstart" kicker="Start">
              Quickstart
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              The SDK reads Base mainnet directly: Chainlink reference rounds, Aerodrome and Uniswap pools, the sequencer feed. No API keys, no hosted service in the path.
            </p>
            <CodeTabs
              className="mt-6"
              tabs={[
                { id: 'install', label: 'Install', file: 'terminal', html: install, raw: SNIPPETS.install },
                { id: 'sdk', label: 'Live snapshot', file: 'risk.ts', html: sdk, raw: SNIPPETS.sdk },
                { id: 'client', label: 'On-chain client', file: 'client.ts', html: client, raw: SNIPPETS.client },
                { id: 'engine', label: 'Pure engine', file: 'engine.ts', html: engine, raw: SNIPPETS.engine },
              ]}
            />
          </section>

          <section>
            <H2 id="integrate" kicker="Start">
              Integrate in Solidity
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              One view call gives a lending market both prices it needs and the action bits. If you already consume a Chainlink-style feed or run a Morpho Blue market,
              use the adapters instead and change nothing else.
            </p>
            <CodeTabs
              className="mt-6"
              tabs={[
                { id: 'sol', label: 'getPolicyPrices', file: 'StockLendingMarket.sol', html: solidity, raw: SNIPPETS.solidity },
                { id: 'adapters', label: 'Adapters', file: 'adapters/*.sol', html: morpho, raw: SNIPPETS.morpho },
              ]}
            />
          </section>

          <section>
            <H2 id="api" kicker="Reference">
              Risk API
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              Every function takes the stock token address. Prices are 1e18 USD on-chain and plain numbers in TypeScript. The TypeScript names match the contract.
            </p>
            <div className="mt-6 grid gap-3">
              {API.map((f) => (
                <div key={f.fn} className="panel-solid grid gap-3 p-5 md:grid-cols-[230px_1fr]">
                  <div className="space-y-2">
                    <div className="break-words font-mono text-[13.5px] text-ember">
                      {f.fn}
                      <span className="text-muted">(asset)</span>
                    </div>
                    {f.fn === 'getPolicyPrices' && <Tag tone="good">Start here</Tag>}
                  </div>
                  <div>
                    <p className="text-[14px] leading-relaxed text-fg-2">{f.what}</p>
                    <div className="mt-3 grid gap-1 font-mono text-[11.5px] text-muted">
                      <div>
                        <span className="text-faint">sol </span>
                        {f.sol}
                      </div>
                      <div>
                        <span className="text-faint">ts  </span>
                        {f.ts}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <H2 id="states" kicker="Reference">
              Market states
            </H2>
            <Table head={['Code', 'State', 'Entered when', 'Borrows', 'Withdrawals', 'Liquidations', 'Haircut', 'Actions']} min={960}>
              {STATES.map((s) => (
                <tr key={s.s}>
                  <td className="font-mono">{s.code}</td>
                  <td>
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="size-2 rounded-full" style={{ background: STATE_COLOR[s.s] }} />
                      {s.s}
                    </span>
                  </td>
                  <td className="text-muted">{s.enter}</td>
                  <td>{s.borrow}</td>
                  <td>{s.withdraw}</td>
                  <td>{s.liq}</td>
                  <td className="num">{s.haircut}</td>
                  <td className="font-mono text-[12px]">{s.bits}</td>
                </tr>
              ))}
            </Table>
          </section>

          <section>
            <H2 id="actions" kicker="Reference">
              Action bits
            </H2>
            <Table head={['Bit', 'Mask', 'Name', 'Meaning']}>
              {ACTIONS.map((a) => (
                <tr key={a.name}>
                  <td className="font-mono">{a.bit}</td>
                  <td className="font-mono">{a.mask}</td>
                  <td className="font-mono text-[12.5px]">{a.name}</td>
                  <td className="text-muted">{a.meaning}</td>
                </tr>
              ))}
            </Table>
          </section>

          <section>
            <H2 id="flags" kicker="Reference">
              Risk flags
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              A uint32 word in the report. Use <code className="font-mono text-[13px] text-fg">decodeFlags(word)</code> in TypeScript.
            </p>
            <Table head={['Bit', 'Flag', 'Raised when']} min={720}>
              {FLAG_BITS.map((f, i) => (
                <tr key={f}>
                  <td className="font-mono">{i}</td>
                  <td>
                    <div className="font-mono text-[12.5px]">{f}</div>
                    <div className="text-[11.5px] text-faint">{FLAG_COPY[f].label}</div>
                  </td>
                  <td className="text-muted">{FLAG_DOC[f]}</td>
                </tr>
              ))}
            </Table>
          </section>

          <section>
            <H2 id="params" kicker="Reference">
              Engine parameters
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              Defaults below; each asset can override any of them (TSLAc runs at a higher volatility than AAPLc). On-chain they are set per asset with{' '}
              <code className="font-mono text-[13px] text-fg">configureAsset</code>.
            </p>
            <Table head={['Parameter', 'Default', 'What it does']} min={720}>
              {Object.entries(DEFAULT_PARAMS).map(([k, v]) => (
                <tr key={k}>
                  <td className="font-mono text-[12.5px]">{k}</td>
                  <td className="num whitespace-nowrap">{fmtParam(k, v as number)}</td>
                  <td className="text-muted">{PARAM_DOC[k] ?? ''}</td>
                </tr>
              ))}
            </Table>
          </section>

          <section>
            <H2 id="keeper" kicker="Operate">
              Checkpoints
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              To tell a real weekend move from a spike, the engine needs to remember. <code className="font-mono text-[13px] text-fg">checkpoint(asset)</code> is
              permissionless and rate-limited; anyone can keep history warm. Without it, sustained moves are never recognised and the cap stays at its base width: safe,
              just conservative.
            </p>
            <CodeTabs className="mt-6" tabs={[{ id: 'keeper', label: 'Keeper', file: 'ClobellRiskEngine.sol', html: keeper, raw: SNIPPETS.keeper }]} />
          </section>

          <section>
            <H2 id="http" kicker="Operate">
              HTTP snapshot
            </H2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted">
              This site exposes the live snapshot it renders at <code className="font-mono text-[13px] text-fg">/api/snapshot</code>: every core asset’s report,
              reopening risk, venues, reference round and errors. Cached for 45 seconds. Convenient for dashboards; for anything that moves money, read the chain.
            </p>
            <CodeTabs className="mt-6" tabs={[{ id: 'http', label: 'curl', file: 'GET /api/snapshot', html: http, raw: SNIPPETS.http }]} />
          </section>

          <section>
            <H2 id="addresses" kicker="Operate">
              Addresses
            </H2>
            <h3 className="mt-8 text-[15px] font-semibold">Policy registry stack · Base Sepolia</h3>
            <p className="mt-2 text-[14px] text-muted">
              Deployed. Use <code className="font-mono text-[13px] text-fg">effectivePolicy(asset)</code> on the registry, never the raw report. Receipts and bytecode checks are on{' '}
              <Link href="/evidence" className="link-underline text-fg-2">Evidence</Link>.
            </p>
            <Table head={['Contract', 'Address']}>
              {POLICY_CONTRACTS.map((c) => (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>
                    <Addr a={c.address} chainId={84532} />
                  </td>
                </tr>
              ))}
            </Table>

            <h3 className="mt-10 text-[15px] font-semibold">Risk engine stack</h3>
            {d ? (
              <Table head={['Contract', 'Address']}>
                {[
                  ['ClobellRiskEngine', d.engine],
                  ['Vault · CLOBELL', d.vaults.protected],
                  ['Vault · NAIVE_DEX', d.vaults.naive],
                  ['Vault · FROZEN_ORACLE', d.vaults.frozen],
                  ['demoTSLA', d.collateral],
                  ['demoUSD', d.debtToken],
                  ...(d.aggregatorAdapter ? [['ClobellAggregatorAdapter', d.aggregatorAdapter]] : []),
                  ...(d.morphoOracle ? [['ClobellMorphoOracle', d.morphoOracle]] : []),
                ].map(([n, a]) => (
                  <tr key={n}>
                    <td>{n}</td>
                    <td>
                      <Addr a={a} chainId={d.chainId} />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <div className="mt-4 rounded-2xl border border-dashed border-line-strong p-5 text-[14px] text-muted">
                <Tag tone="warn">Pending deploy</Tag>
                <p className="mt-3">Engine, vault and adapter addresses appear here once the Base Sepolia deployment is configured. Nothing is shown until then.</p>
              </div>
            )}

            <h3 className="mt-10 text-[15px] font-semibold">Inputs on Base mainnet</h3>
            <Table head={['Asset', 'Token', '24/5 reference feed', '24/7 feed (comparison only)', 'Engine coverage']} min={860}>
              {ASSETS.map((a) => (
                <tr key={a.symbol}>
                  <td className="font-medium">{a.symbol}</td>
                  <td>
                    <Addr a={a.token} />
                  </td>
                  <td>{a.referenceFeed ? <Addr a={a.referenceFeed} /> : <span className="text-faint">—</span>}</td>
                  <td>{a.smoothedFeed ? <Addr a={a.smoothedFeed} /> : <span className="text-faint">—</span>}</td>
                  <td>{a.core ? <Tag tone="good">Core</Tag> : <span className="text-[12px] text-faint">Listed</span>}</td>
                </tr>
              ))}
            </Table>
            <Table head={['Infrastructure', 'Address']}>
              {[
                ['USDC', BASE_CONTRACTS.usdc],
                ['USDC / USD feed', BASE_CONTRACTS.usdcUsdFeed],
                ['L2 sequencer uptime feed', BASE_CONTRACTS.sequencerUptimeFeed],
                ['Aerodrome Slipstream factory', BASE_CONTRACTS.slipstreamFactory],
                ['Aerodrome Slipstream quoter', BASE_CONTRACTS.slipstreamQuoter],
                ['Uniswap v3 factory', BASE_CONTRACTS.uniswapV3Factory],
              ].map(([n, a]) => (
                <tr key={n}>
                  <td>{n}</td>
                  <td>
                    <Addr a={a} />
                  </td>
                </tr>
              ))}
            </Table>
          </section>

          <section>
            <H2 id="limits" kicker="Operate">
              Limits & safety
            </H2>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {[
                ['Not audited', 'The engine, adapters and demo vault are hackathon code. Do not secure real funds with them without a review.'],
                ['Depth is an approximation', 'In-range concentrated liquidity within ±2% of spot. It cannot see off-chain liquidity or orders that would arrive at the open.'],
                ['The 24/7 feed is not an input', 'Chainlink’s smoothed 24/7 stock feeds are shown for comparison only; Chainlink asks integrators to contact them before consuming those.'],
                ['Pausing has a cost', 'A paused market cannot clear a position that really is underwater. Clobell bounds that with the cap, the sustained-move path and the REOPENING state, but does not remove it.'],
                ['Gas', 'getRiskReport reads every configured source. Keep source lists short; a market that needs only prices should call getPolicyPrices.'],
                ['No forecasting', 'Clobell does not predict Monday. It refuses to act on evidence too thin to trust, and sizes how wrong Friday’s price could be.'],
              ].map(([t, b]) => (
                <div key={t} className="panel-solid p-5">
                  <div className="text-[14.5px] font-semibold">{t}</div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{b}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </Container>
    </>
  );
}
