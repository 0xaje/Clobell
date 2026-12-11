import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import { Swatch } from '@/components/brand/swatch';
import { BellMark, Wordmark } from '@/components/logo';
import { PageHero } from '@/components/page-hero';
import { Container, SectionHeading, STATE_COLOR, Tag } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Brand kit',
  description: 'The Clobell mark, colours, type, voice and motifs, with downloadable logo files.',
};

const FILES = [
  { file: 'clobell-logo.svg', label: 'Logo', bg: 'light' },
  { file: 'clobell-logo-reversed.svg', label: 'Logo, reversed', bg: 'dark' },
  { file: 'clobell-mark.svg', label: 'Mark', bg: 'light' },
  { file: 'clobell-mark-reversed.svg', label: 'Mark, reversed', bg: 'dark' },
  { file: 'clobell-app-icon.svg', label: 'App icon', bg: 'dark' },
  { file: 'clobell-wordmark.svg', label: 'Wordmark', bg: 'light' },
] as const;

const CORE = [
  { name: 'Night', token: 'bg', dark: '#08080a', light: '#f4f1e9', role: 'Canvas. Near-black in dark, warm paper in light. Never pure #000 or #fff.' },
  { name: 'Cream', token: 'fg', dark: '#f3efe6', light: '#141311', role: 'Text and the mark. Warm, so the ember sits naturally on it.' },
  { name: 'Ember', token: 'ember', dark: '#ff5a1f', light: '#e6470e', role: 'The clapper. One accent per view: the action, the estimate, the bell.' },
  { name: 'Brass', token: 'brass', dark: '#e7b551', light: '#a87814', role: 'Secondary accent for the exchange world: the bell, the open, the close.' },
  { name: 'Chain', token: 'chain', dark: '#4d7dff', light: '#1f4cf0', role: 'On-chain data and Base. Pools, venues, transactions.' },
];

const STATES = [
  { name: 'Normal', token: 'normal', dark: '#3fe0a0', light: '#0b8a5c', role: 'Reliable data, standard operations.' },
  { name: 'Caution', token: 'caution', dark: '#f7b538', light: '#b26a00', role: 'Band-gated: borrow low, liquidate high.' },
  { name: 'Protection', token: 'protection', dark: '#ff4f6e', light: '#d0213f', role: 'Borrows off, liquidations paused.' },
  { name: 'Reopening', token: 'reopening', dark: '#6b98ff', light: '#2552e6', role: 'The bell is ringing; reconciling.' },
];

const TYPE = [
  {
    family: 'Bricolage Grotesque',
    role: 'Display',
    use: 'Headlines and the wordmark. Optical sizing on; tight tracking at large sizes.',
    sample: <span className="font-display text-[56px] font-semibold leading-none tracking-[-0.04em]">The bell rings.</span>,
  },
  {
    family: 'Instrument Serif',
    role: 'Accent',
    use: 'Italic only, one phrase per headline, in a muted tone. The human aside.',
    sample: <span className="font-serif text-[56px] italic leading-none text-muted">DeFi doesn’t.</span>,
  },
  {
    family: 'Geist',
    role: 'Interface',
    use: 'Body copy, labels, controls. 13–16 px; generous line height for prose.',
    sample: <span className="text-[22px] leading-snug">Liquidations are paused while pools are too thin to trust.</span>,
  },
  {
    family: 'Geist Mono',
    role: 'Data',
    use: 'Prices, basis points, addresses, eyebrows. Tabular figures, always.',
    sample: <span className="num font-mono text-[28px] leading-none">$347.14 ±0.30% · 0b00111</span>,
  },
];

const VOICE = [
  { do: 'Liquidations are paused: $3,214 of depth is too thin to trust.', dont: 'Our AI-powered oracle protects you from all risks!' },
  { do: 'The frozen feed was the closer guess on these weekends.', dont: 'Clobell predicts Monday prices with 99% accuracy.' },
  { do: 'Synthetic path, not market data.', dont: 'Real-time simulation of live markets.' },
];

export default function BrandPage() {
  return (
    <>
      <PageHero
        eyebrow="Brand kit"
        title={
          <>
            A bell, a line, <em className="font-serif font-normal italic text-muted">a market that keeps moving.</em>
          </>
        }
        lede="Clobell’s identity comes from the one moment it exists for: the closing bell, and everything that happens on-chain after it."
      >
        <div className="flex flex-wrap gap-2">
          <Tag>SVG downloads</Tag>
          <Tag>Dark & light</Tag>
        </div>
      </PageHero>

      <Container className="space-y-28">
        {/* Logo */}
        <section>
          <SectionHeading eyebrow="Logo" title="The mark" />
          <div className="mt-10 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid aspect-[4/3] place-items-center rounded-[26px] border border-line bg-[#08080a] text-[#f3efe6]">
                <span className="inline-flex items-center gap-3">
                  <BellMark className="size-16" clapper="#ff5a1f" />
                  <Wordmark className="text-[3.3rem]" />
                </span>
              </div>
              <div className="grid aspect-[4/3] place-items-center rounded-[26px] border border-line bg-[#f4f1e9] text-[#141311]">
                <span className="inline-flex items-center gap-3">
                  <BellMark className="size-16" clapper="#e6470e" />
                  <Wordmark className="text-[3.3rem]" />
                </span>
              </div>
              <div className="grid aspect-[4/3] place-items-center rounded-[26px] bg-ember text-[#08080a]">
                <BellMark className="size-28" clapper="#f3efe6" />
              </div>
              <div className="grid aspect-[4/3] place-items-center rounded-[26px] border border-line">
                <div className="grid size-28 place-items-center rounded-[26px] bg-[#08080a] text-[#f3efe6] shadow-2xl">
                  <BellMark className="size-20" clapper="#ff5a1f" />
                </div>
              </div>
            </div>
            <div className="panel-solid p-7">
              <h3 className="font-display text-[22px] font-semibold tracking-tight">Anatomy</h3>
              <dl className="mt-5 space-y-4 text-[14px]">
                {[
                  ['The bell', 'The trading session. It has a shape, and it ends.'],
                  ['The closing line', 'The 20:00 ET close, drawn as the ground the bell rests on.'],
                  ['The cut', 'A price path running through the body: the market that keeps moving after the bell.'],
                  ['The clapper', 'Ember, always. The signal. The only coloured part of the mark.'],
                ].map(([t, d]) => (
                  <div key={t} className="grid grid-cols-[120px_1fr] gap-3 border-t border-line pt-4 first:border-0 first:pt-0">
                    <dt className="font-medium">{t}</dt>
                    <dd className="text-muted">{d}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-7 border-t border-line pt-5 text-[13px] leading-relaxed text-muted">
                Minimum size 16 px for the mark, 96 px wide for the lockup. Keep clear space equal to the clapper’s diameter × 2 on every side. On hover in the
                product, the bell swings once.
              </div>
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {FILES.map((f) => (
              <a
                key={f.file}
                href={`/brand/${f.file}`}
                download
                className="group flex items-center justify-between rounded-2xl border border-line px-4 py-3.5 transition-colors hover:border-line-strong"
              >
                <span className="flex items-center gap-3">
                  <span className={`grid size-10 place-items-center rounded-xl ${f.bg === 'dark' ? 'bg-[#08080a]' : 'bg-[#f4f1e9]'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/brand/${f.file}`} alt="" className="max-h-6 max-w-8" />
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-medium">{f.label}</span>
                    <span className="block font-mono text-[11px] text-faint">{f.file}</span>
                  </span>
                </span>
                <Download className="size-4 text-muted transition-colors group-hover:text-ember" />
              </a>
            ))}
          </div>
        </section>

        {/* Colour */}
        <section>
          <SectionHeading eyebrow="Colour" title="Ember on night" lede="Warm neutrals, one hot accent, and four state colours that mean exactly one thing each. Click a chip to copy." />
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CORE.map((c) => (
              <Swatch key={c.token} {...c} />
            ))}
          </div>
          <h3 className="mt-12 text-[15px] font-semibold">State colours</h3>
          <p className="mt-1 max-w-xl text-[13.5px] text-muted">Reserved for market state. Never decorative, never reused for anything else, always paired with the state’s name.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STATES.map((c) => (
              <Swatch key={c.token} {...c} />
            ))}
          </div>
        </section>

        {/* Type */}
        <section>
          <SectionHeading eyebrow="Typography" title="Four voices, one sentence" />
          <div className="mt-10 divide-y divide-line border-y border-line">
            {TYPE.map((t) => (
              <div key={t.family} className="grid gap-6 py-8 lg:grid-cols-[260px_1fr]">
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-ember">{t.role}</div>
                  <div className="mt-2 text-[17px] font-semibold">{t.family}</div>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{t.use}</p>
                </div>
                <div className="flex min-w-0 items-center overflow-hidden">{t.sample}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Voice */}
        <section>
          <SectionHeading eyebrow="Voice" title="Say the doubt out loud" lede="Clobell’s whole product is honesty about uncertainty. The copy should be too: specific numbers, plain verbs, labelled simulations, no superlatives." />
          <div className="mt-10 grid gap-3">
            {VOICE.map((v) => (
              <div key={v.do} className="grid gap-3 md:grid-cols-2">
                <div className="rounded-2xl border border-normal/30 bg-normal/[0.05] p-5">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-normal">Say</div>
                  <p className="mt-2 text-[15px]">{v.do}</p>
                </div>
                <div className="rounded-2xl border border-protection/30 bg-protection/[0.05] p-5">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-protection">Not</div>
                  <p className="mt-2 text-[15px] text-muted line-through decoration-protection/40">{v.dont}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Motifs */}
        <section>
          <SectionHeading eyebrow="Motifs" title="Recurring shapes" />
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="panel-solid overflow-hidden">
              <div className="relative h-40">
                <div className="absolute inset-x-6 top-1/2 h-8 -translate-y-1/2 rounded-full bg-ember/25" />
                <div className="absolute inset-x-16 top-1/2 h-8 -translate-y-1/2 rounded-full bg-ember/60" />
                <div className="absolute left-1/2 top-1/2 h-14 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-fg" />
              </div>
              <div className="border-t border-line p-4 text-[13px]">
                <div className="font-medium">The band</div>
                <div className="text-muted">Every estimate is drawn with its doubt.</div>
              </div>
            </div>
            <div className="panel-solid overflow-hidden">
              <div className="hatch h-40 opacity-70" />
              <div className="border-t border-line p-4 text-[13px]">
                <div className="font-medium">The cap hatch</div>
                <div className="text-muted">Range the estimate may not leave.</div>
              </div>
            </div>
            <div className="panel-solid overflow-hidden">
              <div className="grid h-40 place-items-center">
                <svg viewBox="0 0 120 120" className="size-28">
                  <circle cx="60" cy="60" r="48" fill="none" stroke="var(--line-strong)" strokeWidth="9" />
                  <path d="M 18.4 36 A 48 48 0 0 1 92.6 24.8" fill="none" stroke="var(--ember)" strokeWidth="9" />
                </svg>
              </div>
              <div className="border-t border-line p-4 text-[13px]">
                <div className="font-medium">The week ring</div>
                <div className="text-muted">168 hours; ember where the reference is frozen.</div>
              </div>
            </div>
            <div className="panel-solid overflow-hidden">
              <div className="flex h-40 items-center justify-center gap-2">
                {(['NORMAL', 'CAUTION', 'PROTECTION', 'REOPENING'] as const).map((s) => (
                  <span key={s} className="h-16 w-6 rounded-full" style={{ background: STATE_COLOR[s] }} />
                ))}
              </div>
              <div className="border-t border-line p-4 text-[13px]">
                <div className="font-medium">The state strip</div>
                <div className="text-muted">Time, coloured by what the engine decided.</div>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[26px] border border-line p-7 text-[13.5px] leading-relaxed text-muted">
          <span className="font-medium text-fg">Third-party marks. </span>
          Base, Coinbase, Chainlink, Aerodrome, Uniswap, Morpho and the company logos of listed stocks belong to their owners. Clobell uses them only to name the
          systems it reads from or is designed to work with; it is not affiliated with or endorsed by any of them.
        </section>
      </Container>
    </>
  );
}
