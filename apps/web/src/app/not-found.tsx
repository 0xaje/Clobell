import Link from 'next/link';
import { BellMark } from '@/components/logo';
import { Container } from '@/components/ui';

export default function NotFound() {
  return (
    <section className="relative isolate grid min-h-[86vh] place-items-center overflow-hidden pt-28">
      <div className="grid-lines radial-mask pointer-events-none absolute inset-0 -z-10 opacity-60" />
      <Container className="text-center">
        <BellMark className="mx-auto size-20 text-fg [&_.bell-body]:animate-bell" />
        <div className="mt-8 font-mono text-[12px] uppercase tracking-[0.2em] text-ember">404 · Session not found</div>
        <h1 className="mx-auto mt-5 max-w-3xl font-display text-[clamp(2.6rem,7vw,5.5rem)] font-semibold leading-[0.95] tracking-[-0.04em]">
          This page is outside <em className="font-serif font-normal italic text-muted">trading hours.</em>
        </h1>
        <p className="mx-auto mt-6 max-w-md text-[15px] text-muted">There is no reference for it and no pool deep enough to guess. We are not going to make one up.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex h-11 items-center rounded-full bg-fg px-5 text-[14px] font-medium text-bg transition-transform hover:-translate-y-0.5">
            Back to the open
          </Link>
          <Link href="/terminal" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[14px] hover:border-line-strong">
            Risk Terminal
          </Link>
        </div>
      </Container>
    </section>
  );
}
