'use client';

import type { MarketState } from '@clobell/sdk';
import { ArrowUpRight } from 'lucide-react';
import { animate, motion, useInView, useMotionValue, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* -------------------------------------------------------------------------- */
/* Buttons                                                                     */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'chain';

const buttonBase =
  'group/btn relative inline-flex select-none items-center justify-center gap-2 overflow-hidden rounded-full font-medium transition-[transform,background-color,border-color,color,box-shadow] duration-300 ease-out-expo active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-ember text-ember-ink shadow-[0_10px_30px_-12px_var(--ember),inset_0_1px_0_rgb(255_255_255/0.25)] hover:shadow-[0_16px_40px_-14px_var(--ember),inset_0_1px_0_rgb(255_255_255/0.3)] hover:-translate-y-0.5',
  secondary: 'border border-line-strong bg-card text-fg backdrop-blur hover:border-fg/40 hover:-translate-y-0.5',
  ghost: 'text-fg-2 hover:text-fg hover:bg-fg/5',
  chain: 'bg-chain text-white shadow-[0_10px_30px_-14px_var(--chain)] hover:-translate-y-0.5',
};

const buttonSizes = {
  sm: 'h-8 px-3.5 text-[13px]',
  md: 'h-11 px-5 text-sm',
  lg: 'h-13 px-7 text-[15px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  href,
  external,
  arrow,
  children,
  ...rest
}: {
  variant?: ButtonVariant;
  size?: keyof typeof buttonSizes;
  href?: string;
  external?: boolean;
  arrow?: boolean;
} & ComponentProps<'button'>) {
  const cls = cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
  const inner = (
    <>
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      {arrow && (
        <span className="relative z-10 grid size-5 place-items-center overflow-hidden">
          <ArrowUpRight className="size-4 transition-transform duration-500 ease-out-expo group-hover/btn:translate-x-4 group-hover/btn:-translate-y-4" />
          <ArrowUpRight className="absolute size-4 -translate-x-4 translate-y-4 transition-transform duration-500 ease-out-expo group-hover/btn:translate-x-0 group-hover/btn:translate-y-0" />
        </span>
      )}
      {variant === 'primary' && (
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover/btn:translate-x-full" />
      )}
    </>
  );
  if (href) {
    if (external || href.startsWith('http')) {
      return (
        <a href={href} target="_blank" rel="noreferrer" className={cls}>
          {inner}
        </a>
      );
    }
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button className={cls} {...rest}>
      {inner}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* State language                                                              */
/* -------------------------------------------------------------------------- */

export const STATE_COLOR: Record<MarketState, string> = {
  NORMAL: 'var(--normal)',
  CAUTION: 'var(--caution)',
  PROTECTION: 'var(--protection)',
  REOPENING: 'var(--reopening)',
};

export function StatePill({ state, className, size = 'md', pulse = true }: { state: MarketState | null; className?: string; size?: 'sm' | 'md' | 'lg'; pulse?: boolean }) {
  const color = state ? STATE_COLOR[state] : 'var(--faint)';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border font-mono uppercase tracking-[0.12em]',
        size === 'sm' && 'h-6 px-2 text-[10px]',
        size === 'md' && 'h-7 px-2.5 text-[11px]',
        size === 'lg' && 'h-9 px-3.5 text-xs',
        className,
      )}
      style={{ color, borderColor: `color-mix(in oklab, ${color} 35%, transparent)`, background: `color-mix(in oklab, ${color} 9%, transparent)` }}
    >
      <span className="relative grid size-2 place-items-center">
        {pulse && state && <span className="absolute inset-0 rounded-full animate-pulse-dot" style={{ background: color, opacity: 0.6 }} />}
        <span className="relative size-1.5 rounded-full" style={{ background: color }} />
      </span>
      {state ?? 'Unavailable'}
    </span>
  );
}

export function Tag({ children, className, tone = 'neutral' }: { children: ReactNode; className?: string; tone?: 'neutral' | 'ember' | 'chain' | 'good' | 'warn' | 'danger' | 'info' }) {
  const color =
    tone === 'ember' ? 'var(--ember)' : tone === 'chain' ? 'var(--chain)' : tone === 'good' ? 'var(--normal)' : tone === 'warn' ? 'var(--caution)' : tone === 'danger' ? 'var(--protection)' : tone === 'info' ? 'var(--reopening)' : null;
  return (
    <span
      className={cn('inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em]', !color && 'border-line-strong text-muted', className)}
      style={color ? { color, borderColor: `color-mix(in oklab, ${color} 30%, transparent)`, background: `color-mix(in oklab, ${color} 8%, transparent)` } : undefined}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

export function Container({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cn('mx-auto w-full max-w-[1320px] px-5 sm:px-8', className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lede,
  align = 'left',
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div className={cn('max-w-3xl', align === 'center' && 'mx-auto text-center', className)}>
      {eyebrow && (
        <Reveal>
          <div className={cn('eyebrow mb-5 flex items-center gap-3', align === 'center' && 'justify-center')}>
            <span className="h-px w-6 bg-ember" />
            {eyebrow}
          </div>
        </Reveal>
      )}
      <Reveal delay={0.05}>
        <h2 className="font-display text-huge font-semibold text-balance">{title}</h2>
      </Reveal>
      {lede && (
        <Reveal delay={0.1}>
          <p className="mt-5 text-[17px] leading-relaxed text-muted text-pretty">{lede}</p>
        </Reveal>
      )}
    </div>
  );
}

/** Serif italic accent used inside display headings. */
export function Accent({ children, className }: { children: ReactNode; className?: string }) {
  return <em className={cn('font-serif font-normal italic tracking-[-0.02em]', className)}>{children}</em>;
}

/* -------------------------------------------------------------------------- */
/* Motion                                                                      */
/* -------------------------------------------------------------------------- */

export function Reveal({
  children,
  delay = 0,
  y = 18,
  className,
  as = 'div',
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: 'div' | 'span' | 'li' | 'section';
}) {
  const reduce = useReducedMotion();
  const Comp = motion[as];
  return (
    <Comp
      className={className}
      initial={reduce ? false : { opacity: 0, y, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </Comp>
  );
}

/** Animated number that eases to new values and starts when scrolled into view. */
export function Counter({ value, format, className, duration = 1.4 }: { value: number | null; format: (v: number) => string; className?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const mv = useMotionValue(0);
  const [text, setText] = useState(() => (value === null ? '—' : format(0)));
  useEffect(() => {
    if (value === null) {
      setText('—');
      return;
    }
    if (!inView) return;
    const controls = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setText(format(v)) });
    return () => controls.stop();
  }, [value, inView, duration, format, mv]);
  return (
    <span ref={ref} className={cn('num', className)}>
      {text}
    </span>
  );
}

/** Card with a cursor-following light. */
export function SpotlightCard({ className, children, style, glow = 'var(--ember)', ...rest }: ComponentProps<'div'> & { glow?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        ref.current!.style.setProperty('--mx', `${e.clientX - r.left}px`);
        ref.current!.style.setProperty('--my', `${e.clientY - r.top}px`);
      }}
      className={cn('group/spot panel relative overflow-hidden', className)}
      style={{ ...(style as CSSProperties), ['--glow' as string]: glow }}
      {...rest}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
        style={{ background: 'radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--glow) 13%, transparent), transparent 65%)' }}
      />
      <div
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-500 group-hover/spot:opacity-100"
        style={{
          padding: 1,
          background: 'radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, var(--glow) 55%, transparent), transparent 70%)',
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line-strong bg-bg-3 px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('inline-block animate-pulse rounded-md bg-fg/8', className)} />;
}
