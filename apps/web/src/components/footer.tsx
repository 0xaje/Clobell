import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { FOOTER_LINKS, SITE } from '@/lib/site';
import { BaseMark, BrandIcon } from './brand-icon';
import { BellMark } from './logo';
import { BellClock } from './header';
import { Container } from './ui';

export function Footer() {
  return (
    <footer className="relative mt-32 overflow-hidden border-t border-line">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ember/60 to-transparent" />
      <Container className="relative pt-20">
        <div className="grid gap-14 lg:grid-cols-[1.3fr_2fr]">
          <div>
            <p className="font-display text-3xl font-semibold leading-[1.05] tracking-tight text-balance">
              Risk that knows <em className="font-serif font-normal italic">when the bell rings.</em>
            </p>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              Built for Base’s {SITE.hackathon.name} ({SITE.hackathon.track}). Read-only on mainnet; the policy vault runs on Base Sepolia.
            </p>
            <div className="mt-7">
              <BellClock />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {Object.entries(FOOTER_LINKS).map(([group, links]) => (
              <div key={group}>
                <div className="eyebrow mb-4">{group}</div>
                <ul className="space-y-2.5">
                  {links.map((l) => (
                    <li key={l.href}>
                      {'external' in l && l.external ? (
                        <a href={l.href} target="_blank" rel="noreferrer" className="link-underline inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg">
                          {l.label}
                          <ArrowUpRight className="size-3 opacity-60" />
                        </a>
                      ) : (
                        <Link href={l.href} className="link-underline text-sm text-fg-2 hover:text-fg">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-6 text-[12px] text-muted">
          <span className="inline-flex items-center gap-2">
            <BaseMark className="size-3.5" /> Built on Base
          </span>
          <span className="inline-flex items-center gap-2">
            <BrandIcon name="chainlink" className="size-3.5" /> Reads Chainlink reference feeds
          </span>
          <span className="inline-flex items-center gap-2">
            <BrandIcon name="coinbase" className="size-3.5" /> Prices Coinbase tokenized stocks
          </span>
          <a href={SITE.github} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-2 hover:text-fg">
            <BrandIcon name="github" className="size-3.5" /> Source
          </a>
        </div>
        <p className="mt-4 max-w-4xl text-[11.5px] leading-relaxed text-faint">
          Clobell is independent software. Names and marks of Base, Coinbase, Chainlink, Aerodrome, Uniswap and others identify the data sources and venues
          Clobell reads; they do not imply partnership or endorsement. Nothing here is investment advice. Live figures come from Base mainnet at the block
          shown next to them; scenario figures are controlled simulations and are labelled as such.
        </p>
      </Container>

      <div className="relative mt-12 select-none" aria-hidden>
        <div className="pointer-events-none flex items-end justify-center gap-[2vw] px-4 leading-none">
          <BellMark className="mb-[1.6vw] size-[14vw] text-fg/[0.06]" clapper="color-mix(in oklab, var(--ember) 40%, transparent)" />
          <span className="font-display text-[22vw] font-bold lowercase leading-[0.74] tracking-[-0.07em] text-transparent [-webkit-text-stroke:1px_var(--line-strong)]">
            clobell
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg to-transparent" />
      </div>
    </footer>
  );
}
