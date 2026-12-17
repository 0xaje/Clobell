import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Check, CircleDashed, FileJson, ShieldAlert, X } from 'lucide-react';
import { PageHero } from '@/components/page-hero';
import { Container, Reveal, SectionHeading, STATE_COLOR, Tag } from '@/components/ui';
import {
  addressUrl,
  blockUrl,
  BYTECODE,
  CONTRACTS,
  FIRST_REPORT,
  LIFECYCLE,
  mainnetBlockUrl,
  readRegistry,
  RECORD_FILES,
  REJECTION,
  evidenceRecordUrl,
  short,
  txUrl,
  WALLET_TEST_FINAL,
  WALLET_TEST_STEPS,
  clnvdt,
  usdc,
  type LiveRegistry,
  type PolicyState,
} from '@/lib/evidence';

export const metadata: Metadata = {
  title: 'Evidence',
  description:
    'Every Clobell claim with its receipt: the policy registry, borrowing guard and reference vault on Base Sepolia, a confirmed borrow and repayment, a live registry read and bytecode checks.',
};

// Re-read the registry at most once a minute; everything else is a static record.
export const revalidate = 60;

const color = (s: PolicyState) => (s === 'UNAVAILABLE' ? 'var(--faint)' : STATE_COLOR[s]);

const utc = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' UTC';

function ago(seconds: number, now: number) {
  const s = Math.max(0, now - seconds);
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

function Ext({ href, children, mono = true }: { href: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`link-underline inline-flex items-center gap-1 text-fg-2 hover:text-fg ${mono ? 'font-mono text-[12.5px]' : ''}`}>
      {children}
      <ArrowUpRight className="size-3 shrink-0 opacity-60" aria-hidden />
    </a>
  );
}

function PolicyPill({ state }: { state: PolicyState }) {
  const c = color(state);
  return (
    <span
      className="inline-flex h-9 items-center gap-2 rounded-full border px-3.5 font-mono text-xs uppercase tracking-[0.12em]"
      style={{ color: c, borderColor: `color-mix(in oklab, ${c} 35%, transparent)`, background: `color-mix(in oklab, ${c} 9%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: c }} />
      {state}
    </span>
  );
}

function Live({ r }: { r: LiveRegistry }) {
  if (!r.ok) {
    return (
      <div className="panel-solid p-7">
        <Tag tone="warn">Live read unavailable</Tag>
        <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-muted">
          The Base Sepolia RPC did not answer this time ({r.error}). Nothing is shown in its place; the recorded transactions below don’t depend on this read.
        </p>
      </div>
    );
  }
  const L = r.latest;
  const expired = r.blockTime >= L.validUntil;
  const rows: [string, React.ReactNode][] = [
    ['Sequence', L.sequence],
    ['Published state', <span key="s" style={{ color: color(L.state) }}>{L.state}</span>],
    ['Max borrow / haircut', `${(L.maxBorrowBps / 100).toFixed(0)}% / ${(L.haircutBps / 100).toFixed(0)}%`],
    ['Source', <Ext key="b" href={mainnetBlockUrl(L.sourceBlock)}>Base block {L.sourceBlock.toLocaleString('en-US')}</Ext>],
    ['Observed', utc(L.observedAt)],
    ['Valid until', <span key="v">{utc(L.validUntil)} <span className="text-faint">· {expired ? `expired ${ago(L.validUntil, r.blockTime)}` : 'live'}</span></span>],
    ['Evidence hash', <span key="h" className="break-all">{L.evidenceHash}</span>],
    ['Emergency mode', r.emergency ? 'on' : 'off'],
    ['Vault reserve', `${r.reserveUsdc.toFixed(2)} test USDC · ${r.vaultCollateral} CLNVDT`],
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="panel-solid relative min-w-0 overflow-hidden p-7">
        <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full opacity-25 blur-3xl" style={{ background: color(r.effective.state) }} />
        <div className="eyebrow">effectivePolicy(NVDAc)</div>
        <div className="mt-5">
          <PolicyPill state={r.effective.state} />
        </div>
        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5">
          <div>
            <div className="text-[12px] text-muted">Borrowing</div>
            <div className="mt-1 font-mono text-[22px]">{(r.effective.maxBorrowBps / 100).toFixed(0)}%</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">Haircut</div>
            <div className="mt-1 font-mono text-[22px]">{(r.effective.haircutBps / 100).toFixed(0)}%</div>
          </div>
          <div>
            <div className="text-[12px] text-muted">Valid</div>
            <div className="mt-1 font-mono text-[22px]">{r.effective.valid ? 'yes' : 'no'}</div>
          </div>
        </div>
        <p className="mt-6 text-[14px] leading-relaxed text-muted">
          {r.effective.valid
            ? 'A fresh report is in force. Integrators read exactly these numbers.'
            : expired
              ? 'The last report has expired and nobody has published a newer one, so the registry fails closed: no borrowing, full haircut. That is the intended behaviour, not an outage.'
              : 'The registry is refusing the current report (emergency, revoked publisher or disabled asset), so it fails closed.'}
        </p>
        <div className="mt-6 font-mono text-[11.5px] text-faint">
          Read at <Ext href={blockUrl(r.block)}>Sepolia block {r.block.toLocaleString('en-US')}</Ext> · refreshed at most every 60s
        </div>
      </div>
      <div className="panel-solid min-w-0 p-7">
        <div className="eyebrow">latestReport(NVDAc), raw</div>
        <dl className="mt-5 divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7rem_1fr] gap-3 py-2.5 sm:grid-cols-[9.5rem_1fr] sm:gap-4 text-[13.5px]">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 font-mono text-[12.5px] text-fg-2">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const MATRIX: { surface: string; href: string; data: string; kind: 'live' | 'recorded' | 'testnet' | 'simulated' | 'pending' }[] = [
  { surface: 'Risk Terminal', href: '/terminal', data: 'Base mainnet reads on every refresh: Chainlink 24/5 rounds, Aerodrome and Uniswap pools, the sequencer feed.', kind: 'live' },
  { surface: 'Weekend Gap Lab', href: '/gaps', data: 'Recorded Base mainnet rounds and swaps from past weekends, replayed through the engine. Retrospective, not a forecast.', kind: 'recorded' },
  { surface: 'Borrowing preview', href: '/vault#preview', data: 'Observations and quoter calls pinned to Base mainnet block 68,760,210. The position size is illustrative.', kind: 'recorded' },
  { surface: 'Policy registry and vault', href: '#lifecycle', data: 'Confirmed Base Sepolia transactions with test tokens. Market inputs come from Base mainnet.', kind: 'testnet' },
  { surface: 'Scenario Lab and position sandbox', href: '/simulator', data: 'Synthetic weekend paths to show how each pricing rule behaves. Labelled on the page; never shown as market data.', kind: 'simulated' },
  { surface: 'Risk-engine demo vaults', href: '/vault', data: 'ClobellRiskEngine and the three-mode vault pass their tests but are not deployed from this build yet.', kind: 'pending' },
];

const KIND: Record<(typeof MATRIX)[number]['kind'], { label: string; tone: 'good' | 'chain' | 'info' | 'warn' | 'neutral' }> = {
  live: { label: 'Live', tone: 'good' },
  recorded: { label: 'Recorded mainnet', tone: 'chain' },
  testnet: { label: 'Testnet receipts', tone: 'info' },
  simulated: { label: 'Simulated', tone: 'warn' },
  pending: { label: 'Not deployed', tone: 'neutral' },
};

export default async function EvidencePage() {
  const live = await readRegistry();
  const bytecodeFor = (name: string) => (BYTECODE.results as Record<string, { exactMatch: boolean; executableCodeMatches: boolean }>)[name];
  const borrow = LIFECYCLE.find((s) => s.key === 'borrow')!;
  return (
    <>
      <PageHero
        eyebrow="Evidence"
        title={
          <>
            Every claim, <em className="font-serif font-normal italic text-muted">a receipt.</em>
          </>
        }
        lede="What Clobell has actually done on chain, what it read from Base mainnet, and what is only simulated. Each line links to the transaction, block or file that backs it."
      >
        <div className="flex flex-wrap gap-2">
          <Tag tone="info">Base Sepolia · 84532</Tag>
          <Tag tone="chain">Market inputs · Base mainnet 8453</Tag>
          <Tag>Test tokens only</Tag>
          <Tag>Not audited</Tag>
        </div>
      </PageHero>

      <Container className="space-y-24">
        <section>
          <SectionHeading
            eyebrow="Live"
            title="The registry, read right now."
            lede="This page asks the deployed ClobellPolicyRegistry on Base Sepolia for the NVDAc policy. Lending markets should only ever use effectivePolicy; the raw report is shown beside it for provenance."
          />
          <div className="mt-10">
            <Live r={live} />
          </div>
        </section>

        <section id="wallet-test" className="scroll-mt-28">
          <SectionHeading
            title="One wallet completed all four steps"
            lede="On December 16, 2026, after the competition submission, a connected browser wallet deposited, borrowed, repaid and withdrew using the private Base Sepolia preview."
          />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WALLET_TEST_STEPS.map(step => (
              <li key={step.transactionHash} className="panel-solid p-4">
                <p className="font-medium">{step.title}</p>
                <p className="mt-1 text-sm text-muted">Block {Number(step.blockNumber).toLocaleString('en-US')}</p>
                <p className="mt-2"><Ext href={txUrl(step.transactionHash)} mono={false}>View receipt</Ext></p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">
            At block {Number(WALLET_TEST_FINAL.block).toLocaleString('en-US')}, the wallet position held {clnvdt(WALLET_TEST_FINAL.position[0])} CLNVDT and owed {usdc(WALLET_TEST_FINAL.position[1])} test USDC.
          </p>
          <p className="mt-2 text-sm"><Link className="link-underline" href={evidenceRecordUrl('sepolia-wallet-test-2026-12-16.json')}>Download the wallet test record</Link></p>
        </section>

        <section id="lifecycle" className="scroll-mt-28">
          <SectionHeading
            eyebrow="On chain"
            title="From empty registry to a repaid loan."
            lede="Each receipt below is a mined Base Sepolia transaction. The borrow used Base mainnet market evidence and required zero stressed collateral sale."
          />
          <ol className="relative mt-12 space-y-0 border-l border-line pl-0">
            {LIFECYCLE.map((s, i) => (
              <Reveal as="li" key={s.key} delay={Math.min(i * 0.03, 0.2)} className="relative grid gap-2 pb-9 pl-8 sm:grid-cols-[1fr_auto] sm:gap-8">
                <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full border-2 border-bg" style={{ background: s.key === 'first-report' ? 'var(--protection)' : s.key === 'borrow' || s.key === 'repay' ? 'var(--normal)' : 'var(--chain)' }} />
                <div className="min-w-0">
                  <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Step {String(i + 1).padStart(2, '0')}</div>
                  <h3 className="mt-1.5 text-[17px] font-medium">{s.title}</h3>
                  <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-muted">{s.detail}</p>
                </div>
                <div className="flex flex-row gap-4 sm:flex-col sm:items-end sm:gap-1.5">
                  <Ext href={txUrl(s.hash)}>{short(s.hash, 6)}</Ext>
                  <Ext href={blockUrl(s.block)}>block {s.block.toLocaleString('en-US')}</Ext>
                </div>
              </Reveal>
            ))}
            <Reveal as="li" className="relative pl-8">
              <span className="absolute -left-[5px] top-1.5 size-2.5 rounded-full border-2 border-bg bg-[var(--protection)]" />
              <div className="panel-solid p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldAlert className="size-4 text-protection" aria-hidden />
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-faint">Read-only call · no transaction</span>
                </div>
                <h3 className="mt-3 text-[17px] font-medium">
                  One more unit is refused: {REJECTION.amount} USDC → <span className="font-mono text-protection">{REJECTION.error}</span>
                </h3>
                <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-muted">
                  The same position, asking for {REJECTION.amount.toFixed(6)} USDC instead of {REJECTION.cap.toFixed(2)}, reverts with selector{' '}
                  <span className="font-mono text-fg-2">{REJECTION.selector}</span> at <Ext href={blockUrl(REJECTION.block)}>block {REJECTION.block.toLocaleString('en-US')}</Ext>. Reproduced as an
                  eth_call, so there is no transaction hash to link.
                </p>
              </div>
            </Reveal>
          </ol>
          <p className="mt-8 max-w-3xl text-[13.5px] leading-relaxed text-muted">
            At the first report, the NVDAc pool quoted {Number(FIRST_REPORT.market.executableQuoteUsdc).toFixed(2)} USDC for one
            token worth ${Number(FIRST_REPORT.market.referencePriceUsdPerToken).toFixed(2)}, so that report was PROTECTION with 0% borrowing. The borrow in{' '}
            <Ext href={txUrl(borrow.hash)}>step {LIFECYCLE.indexOf(borrow) + 1}</Ext> ran under a newer CAUTION report. The confirmed borrow required zero stressed collateral sale. The read-only rejection demonstrates enforcement of the published cap.
          </p>
        </section>

        <section>
          <SectionHeading
            eyebrow="Contracts"
            title="What is deployed, and is it this code?"
            lede="Addresses come from the deployment records. The bytecode column compares each contract’s on-chain runtime code with a fresh compile of contracts/src."
          />
          <div className="panel-solid mt-10 min-w-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-[11.5px] uppercase tracking-[0.1em] text-faint">
                    <th className="px-6 py-3.5 font-mono font-normal">Contract</th>
                    <th className="px-6 py-3.5 font-mono font-normal">Role</th>
                    <th className="px-6 py-3.5 font-mono font-normal">Address</th>
                    <th className="px-6 py-3.5 font-mono font-normal">Bytecode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {CONTRACTS.map((c) => {
                    const b = bytecodeFor(c.name);
                    return (
                      <tr key={c.name} className="align-top">
                        <td className="px-6 py-4 font-mono text-[12.5px]">{c.name}</td>
                        <td className="max-w-md px-6 py-4 leading-relaxed text-muted">{c.role}</td>
                        <td className="px-6 py-4">
                          <Ext href={addressUrl(c.address)}>{short(c.address, 5)}</Ext>
                        </td>
                        <td className="px-6 py-4 text-[12.5px]">
                          {!b ? (
                            <span className="text-faint">Token, not ours</span>
                          ) : b.exactMatch ? (
                            <span className="inline-flex items-center gap-1.5 text-normal">
                              <Check className="size-3.5" aria-hidden /> Byte-for-byte
                            </span>
                          ) : b.executableCodeMatches ? (
                            <span className="inline-flex items-center gap-1.5 text-normal">
                              <Check className="size-3.5" aria-hidden /> Code matches
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-protection">
                              <X className="size-3.5" aria-hidden /> Mismatch
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-5 max-w-3xl text-[13px] leading-relaxed text-muted">
            “Code matches” means every executable byte is identical; only constructor-set addresses and the compiler’s metadata hash differ, and the metadata hash changes with
            source comments. Checked at Sepolia block {BYTECODE.block.toLocaleString('en-US')} with {BYTECODE.compiler.split('+')[0]}. Rerun with{' '}
            <span className="font-mono text-fg-2">npm run verify:policy:bytecode -w @clobell/contracts</span>. Source is not yet verified on BaseScan.
          </p>
        </section>

        <section>
          <SectionHeading eyebrow="Honesty" title="Real, recorded or simulated." lede="Every surface of this site falls into exactly one of these. If a number isn’t real, the page it is on says so." />
          <div className="mt-10 grid gap-3">
            {MATRIX.map((m) => (
              <Link key={m.surface} href={m.href} className="panel-solid group grid gap-3 p-5 transition-colors hover:border-line-strong sm:grid-cols-[13rem_10rem_1fr] sm:items-center sm:gap-6">
                <span className="text-[15px] font-medium group-hover:text-ember">{m.surface}</span>
                <span>
                  <Tag tone={KIND[m.kind].tone}>
                    {m.kind === 'pending' ? <CircleDashed className="size-3" aria-hidden /> : null}
                    {KIND[m.kind].label}
                  </Tag>
                </span>
                <span className="text-[13.5px] leading-relaxed text-muted">{m.data}</span>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <SectionHeading eyebrow="Records" title="The files behind this page." lede="Written by the scripts that sent each transaction or ran each check, committed unchanged, and imported directly by this page." />
          <ul className="mt-10 grid gap-3 md:grid-cols-2">
            {RECORD_FILES.map((f) => (
              <li key={f.name}>
                <a href={evidenceRecordUrl(f.name)} target="_blank" rel="noreferrer" className="panel-solid group flex h-full gap-4 p-5 transition-colors hover:border-line-strong">
                  <FileJson className="mt-0.5 size-5 shrink-0 text-ember" aria-hidden />
                  <span className="min-w-0">
                    <span className="block break-all font-mono text-[12.5px] text-fg-2 group-hover:text-fg">{f.name}</span>
                    <span className="mt-1.5 block text-[13.5px] leading-relaxed text-muted">{f.what}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-10 rounded-2xl border border-line p-6 text-[13.5px] leading-relaxed text-muted">
            <span className="font-medium text-fg">Trust model, in one paragraph.</span> The registry trusts its authorized publisher to derive reports from real observations; the evidence
            hash commits to those inputs but does not prove them, and a Sepolia contract cannot verify Base mainnet state. The operator can revoke publishers or switch on emergency mode,
            which permanently invalidates earlier reports. The vault has no interest or liquidation logic and holds only test tokens. See the{' '}
            <Link href="/methodology#limits" className="link-underline">methodology limits</Link> and{' '}
            <Link href="/developers#addresses" className="link-underline">deployed addresses</Link>.
          </div>
        </section>
      </Container>
    </>
  );
}
