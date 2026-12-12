import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Accent, Container, Reveal } from '@/components/ui';
import { LIFECYCLE, REJECTION, txUrl, VAULT_RECORD, usdc } from '@/lib/evidence';

const PICK: Record<string, { tag: string; color: string }> = {
  'registry-deployment': { tag: 'Deploy', color: 'var(--chain)' },
  'first-report': { tag: 'Protect', color: 'var(--protection)' },
  borrow: { tag: 'Borrow', color: 'var(--normal)' },
  repay: { tag: 'Repay', color: 'var(--normal)' },
};

/** Landing strip: the confirmed Base Sepolia loan cycle, straight from evidence/. */
export function OnchainProof() {
  const steps = LIFECYCLE.filter((s) => s.key in PICK);
  const conventional = usdc(VAULT_RECORD.borrow.conventionalRaw);
  return (
    <section className="relative border-t border-line py-32">
      <Container>
        <div className="grid gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20">
          <div>
            <Reveal>
              <div className="eyebrow mb-5 flex items-center gap-3">
                <span className="h-px w-6 bg-ember" />
                Already on chain
              </div>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 className="font-display text-huge font-semibold text-balance">
                A test loan, <Accent className="text-muted">with receipts.</Accent>
              </h2>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mt-5 text-[17px] leading-relaxed text-muted text-pretty">
                On Base Sepolia, a Clobell-guarded vault took test collateral standing in for NVDAc and lent against it using Base mainnet market evidence. Loan-to-value alone allowed{' '}
                {conventional.toFixed(2)} USDC. The test operator borrowed and repaid {REJECTION.cap.toFixed(2)} test USDC. It required zero stressed collateral sale.
                A separate read-only request for {REJECTION.amount} test USDC returned{' '}
                <span className="font-mono text-[15px] text-fg-2">{REJECTION.error}</span>.
              </p>
            </Reveal>
            <Reveal delay={0.15}>
              <Link href="/evidence" className="group mt-8 inline-flex items-center gap-2 text-[15px] font-medium text-fg">
                <span className="link-underline">Verify every receipt</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
          </div>

          <ol className="relative min-w-0 space-y-3">
            {steps.map((s, i) => (
              <Reveal as="li" key={s.key} delay={0.05 + i * 0.06}>
                <a
                  href={txUrl(s.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="panel-solid group grid grid-cols-[4.5rem_1fr_auto] items-center gap-4 p-5 transition-colors hover:border-line-strong"
                >
                  <span
                    className="inline-flex h-6 w-fit items-center rounded-full border px-2 font-mono text-[10.5px] uppercase tracking-[0.1em]"
                    style={{ color: PICK[s.key].color, borderColor: `color-mix(in oklab, ${PICK[s.key].color} 30%, transparent)` }}
                  >
                    {PICK[s.key].tag}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium">{s.title}</span>
                    <span className="mt-0.5 block truncate font-mono text-[11.5px] text-faint">
                      block {s.block.toLocaleString('en-US')} · {s.hash.slice(0, 10)}…{s.hash.slice(-6)}
                    </span>
                  </span>
                  <ArrowUpRight className="size-4 text-faint transition-colors group-hover:text-ember" aria-hidden />
                </a>
              </Reveal>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
