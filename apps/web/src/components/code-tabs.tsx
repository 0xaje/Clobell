'use client';

import { Check, Copy } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { cn } from '@/lib/cn';

export interface CodeTab {
  id: string;
  label: string;
  file?: string;
  html: string;
  raw: string;
}

export function CodeTabs({ tabs, className }: { tabs: CodeTab[]; className?: string }) {
  const [active, setActive] = useState(tabs[0].id);
  const [copied, setCopied] = useState(false);
  const tab = tabs.find((t) => t.id === active)!;
  return (
    <div className={cn('panel-solid overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
        <div className="flex items-center gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActive(t.id)}
              className={cn('relative rounded-full px-3 py-1.5 text-[12.5px] transition-colors', active === t.id ? 'text-fg' : 'text-muted hover:text-fg')}
            >
              {active === t.id && <motion.span layoutId={`code-tab-${tabs[0].id}`} className="absolute inset-0 rounded-full bg-fg/[0.07]" />}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {tab.file && <span className="hidden font-mono text-[11px] text-faint sm:inline">{tab.file}</span>}
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(tab.raw);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
            className="grid size-7 place-items-center rounded-md text-muted hover:bg-fg/5 hover:text-fg"
            aria-label="Copy code"
          >
            {copied ? <Check className="size-3.5 text-normal" /> : <Copy className="size-3.5" />}
          </button>
        </div>
      </div>
      <div className="max-h-[520px] overflow-auto px-5 py-5" data-lenis-prevent dangerouslySetInnerHTML={{ __html: tab.html }} />
    </div>
  );
}
