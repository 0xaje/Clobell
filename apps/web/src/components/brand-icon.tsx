import { BRAND_ICONS, type BrandIconName } from '@/lib/brand-icons';
import { cn } from '@/lib/cn';

export function BrandIcon({ name, className, title }: { name: BrandIconName; className?: string; title?: string }) {
  const icon = BRAND_ICONS[name];
  return (
    <svg viewBox="0 0 24 24" className={cn('size-5 fill-current', className)} role="img" aria-label={title ?? icon.title}>
      <path d={icon.path} />
    </svg>
  );
}

/** Base's square mark (drawn, not imported: simple-icons does not ship it). */
export function BaseMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-5', className)} role="img" aria-label="Base">
      <rect x="2" y="2" width="20" height="20" rx="4.5" fill="#0000FF" />
    </svg>
  );
}

/** Neutral monogram for protocols whose marks we do not reproduce. */
export function Monogram({ letters, className }: { letters: string; className?: string }) {
  return (
    <span className={cn('grid size-5 place-items-center rounded-md border border-current/40 font-mono text-[9px] font-bold leading-none', className)} aria-hidden>
      {letters}
    </span>
  );
}
