'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/** Sticky table of contents with scroll-spy. */
export function DocsNav({ items }: { items: Array<{ id: string; label: string; group?: string }> }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((x): x is HTMLElement => !!x);
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-120px 0px -60% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  let lastGroup: string | undefined;
  return (
    <nav className="sticky top-28 hidden max-h-[calc(100vh-8rem)] overflow-y-auto pr-4 lg:block" aria-label="On this page">
      <ul className="space-y-0.5 text-[13px]">
        {items.map((i, k) => {
          const header = i.group && i.group !== lastGroup ? i.group : null;
          lastGroup = i.group;
          return (
            <li key={i.id}>
              {header && <div className={cn('mb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-faint', k > 0 && 'mt-7')}>{header}</div>}
              <a
                href={`#${i.id}`}
                className={cn(
                  'relative block rounded-lg py-1.5 pl-4 transition-colors',
                  active === i.id ? 'text-fg' : 'text-muted hover:text-fg',
                )}
              >
                <span className={cn('absolute left-0 top-1/2 h-4 w-px -translate-y-1/2 transition-colors', active === i.id ? 'bg-ember' : 'bg-line')} />
                {i.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
