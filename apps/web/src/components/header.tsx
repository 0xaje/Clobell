'use client';

import { fmtDuration } from '@clobell/sdk';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { Menu, Moon, Sun, Wallet, X } from 'lucide-react';
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useLiveSession } from '@/lib/hooks';
import { NAV } from '@/lib/site';
import { Logo } from './logo';

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = !mounted || resolvedTheme !== 'light';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn('relative grid size-9 place-items-center overflow-hidden rounded-full border border-line text-fg-2 transition-colors hover:border-line-strong hover:text-fg', className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={dark ? 'moon' : 'sun'}
          initial={{ y: 14, rotate: -40, opacity: 0 }}
          animate={{ y: 0, rotate: 0, opacity: 1 }}
          exit={{ y: -14, rotate: 40, opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

export function BellClock({ compact = false }: { compact?: boolean }) {
  const live = useLiveSession(1000);
  if (!live) return <span className="h-8 w-56 rounded-full border border-line" />;
  const { session, bell, now } = live;
  const feedLive = session.referenceLive;
  const color = session.regularOpen ? 'var(--normal)' : feedLive ? 'var(--reopening)' : 'var(--caution)';
  const target = feedLive ? (session.regularOpen ? session.nextRegularCloseAt : bell.at) : session.nextCoverageStartAt;
  const label = session.regularOpen ? 'Closing bell in' : feedLive ? (bell.kind === 'OPEN' ? 'Opening bell in' : 'Close in') : 'Feeds resume in';
  return (
    <Link
      href="/terminal"
      className="group inline-flex h-8 items-center gap-2.5 rounded-full border border-line bg-card pl-2.5 pr-3 text-[12px] backdrop-blur transition-colors hover:border-line-strong"
      title={`${session.label} · ${session.etLabel}`}
    >
      <span className="relative grid size-2 place-items-center">
        <span className="absolute inset-0 rounded-full animate-pulse-dot" style={{ background: color }} />
        <span className="relative size-1.5 rounded-full" style={{ background: color }} />
      </span>
      <span className="font-medium text-fg">{session.label}</span>
      {!compact && (
        <>
          <span className="h-3 w-px bg-line-strong" />
          <span className="text-muted">{label}</span>
          <span className="num text-fg">{fmtDuration(target - now)}</span>
        </>
      )}
    </Link>
  );
}

function WalletButton() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const ready = mounted;
        const connected = ready && account && chain;
        if (!ready) return <span className="h-9 w-32 rounded-full border border-line opacity-0" aria-hidden />;
        if (!connected)
          return (
            <button
              onClick={openConnectModal}
              aria-label="Connect wallet"
              className="group inline-flex h-9 items-center gap-2 rounded-full bg-fg px-3 text-[13px] min-[360px]:px-4 font-medium text-bg transition-transform hover:-translate-y-0.5 active:scale-95"
            >
              <Wallet className="size-3.5" aria-hidden />
              <span className="hidden min-[360px]:inline">Connect</span>
            </button>
          );
        if (chain.unsupported)
          return (
            <button onClick={openChainModal} className="inline-flex h-9 items-center rounded-full bg-protection px-4 text-[13px] font-medium text-white">
              Wrong network
            </button>
          );
        return (
          <div className="flex items-center gap-1.5">
            <button onClick={openChainModal} className="hidden h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] text-fg-2 hover:border-line-strong sm:inline-flex">
              <span className="size-2 rounded-[3px] bg-chain" />
              {chain.name}
            </button>
            <button onClick={openAccountModal} className="inline-flex h-9 items-center gap-2 rounded-full border border-line-strong bg-card px-3.5 text-[13px] font-medium hover:border-fg/40">
              <span className="size-4 rounded-full bg-gradient-to-br from-ember-2 to-chain" />
              {account.displayName}
            </button>
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}

export function Header() {
  const pathname = usePathname();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, 'change', (v) => setScrolled(v > 24));
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50">
        <div
          className={cn(
            'mx-auto mt-3 flex h-14 max-w-[1360px] items-center justify-between gap-4 rounded-full px-3 pl-5 transition-all duration-500 ease-out-expo sm:mx-4 xl:mx-auto',
            scrolled || open ? 'border border-line bg-bg/75 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.5)] backdrop-blur-xl' : 'border border-transparent',
          )}
        >
          <Link href="/" aria-label="Clobell home" className="shrink-0">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn('relative rounded-full px-3.5 py-2 text-[13.5px] transition-colors', active ? 'text-fg' : 'text-muted hover:text-fg')}
                >
                  {active && (
                    <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-fg/[0.07]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                  )}
                  <span className="relative">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden xl:block">
              <BellClock />
            </div>
            <ThemeToggle />
            <WalletButton />
            <button
              className="grid size-9 place-items-center rounded-full border border-line lg:hidden"
              onClick={() => setOpen((o) => !o)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-menu"
            >
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            className="fixed inset-0 z-40 bg-bg/95 backdrop-blur-xl lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <nav className="flex h-full flex-col overflow-y-auto px-7 pt-20 pb-8" aria-label="Mobile" data-lenis-prevent>
              <div className="my-auto flex flex-col gap-1">
              {[{ href: '/', label: 'Home', blurb: 'The market closes. DeFi doesn’t.' }, ...NAV].map((item, i) => (
                <motion.div key={item.href} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
                  <Link href={item.href} className="group flex items-baseline justify-between border-b border-line py-3 sm:py-4">
                    <span className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{item.label}</span>
                    <span className="eyebrow hidden sm:block">{String(i).padStart(2, '0')}</span>
                  </Link>
                </motion.div>
              ))}
              <div className="mt-8">
                <BellClock />
              </div>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
