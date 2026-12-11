import { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * The Clobell mark: a bell resting on the closing line, with a price path cut
 * through its body. The bell is the session; the line is the close; the cut is
 * the market that keeps moving after it.
 */
export function BellMark({ className, clapper = 'var(--ember)', title = 'Clobell' }: { className?: string; clapper?: string; title?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 40" className={cn('shrink-0', className)} role="img" aria-label={title}>
      <defs>
        <mask id={`cut-${id}`} maskUnits="userSpaceOnUse">
          <rect width="40" height="40" fill="white" />
          <polyline points="12.5,23.2 16.4,19.6 19.6,21.8 23.4,16.4 27.6,18.6" fill="none" stroke="black" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
      </defs>
      <g className="bell-body" style={{ transformOrigin: '20px 7px' }}>
        <circle cx="20" cy="6.2" r="2.1" fill="currentColor" />
        <path
          d="M20 8.4c-6.3 0-10 4.9-10 10.9v5.4l-2.6 3.9h25.2L30 24.7v-5.4c0-6-3.7-10.9-10-10.9Z"
          fill="currentColor"
          mask={`url(#cut-${id})`}
        />
        <circle cx="20" cy="32.6" r="2.6" fill={clapper} />
      </g>
      <rect x="3" y="28.6" width="34" height="1.6" rx="0.8" fill="currentColor" opacity="0.32" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-display font-bold lowercase tracking-[-0.06em] leading-none', className)}>
      clobell
    </span>
  );
}

export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn('group/logo inline-flex items-center gap-2', className)}>
      <BellMark className={cn('size-7 transition-transform duration-500 group-hover/logo:[&_.bell-body]:animate-bell', markClassName)} />
      <Wordmark className="text-[1.45rem]" />
    </span>
  );
}
