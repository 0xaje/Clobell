'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

/** A colour chip that copies its hex value. Shows both theme values. */
export function Swatch({ name, token, dark, light, role }: { name: string; token: string; dark: string; light: string; role: string }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (v: string) => {
    await navigator.clipboard.writeText(v);
    setCopied(v);
    setTimeout(() => setCopied(null), 1200);
  };
  return (
    <div className="panel-solid overflow-hidden">
      <div className="grid h-28 grid-cols-2">
        {[
          ['Dark', dark],
          ['Light', light],
        ].map(([label, v]) => (
          <button key={label} onClick={() => copy(v)} className="group relative text-left" style={{ background: v }} aria-label={`Copy ${name} ${label.toLowerCase()} ${v}`}>
            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 font-mono text-[10.5px] text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
              {copied === v ? <Check className="size-3" /> : <Copy className="size-3" />} {label}
            </span>
          </button>
        ))}
      </div>
      <div className="p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[14px] font-semibold">{name}</span>
          <span className="font-mono text-[11px] text-faint">--{token}</span>
        </div>
        <div className="mt-1 font-mono text-[11.5px] text-muted">
          {dark} / {light}
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{role}</p>
      </div>
    </div>
  );
}
