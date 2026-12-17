'use client';

import { useState, type FormEvent } from 'react';

type Analysis = {
  block: string;
  observedAt: number;
  expiresAt: number;
  observationsCurrent: boolean;
  conventional: string;
  policyHeadroom: string;
  liquidityPassed: boolean;
  stressedSale: string;
  executionDiscountBps: number | null;
  liquidityReasons: string[];
  policy: string;
  policyReasons: string[];
  allowed: boolean;
};

const fields = [
  { name: 'collateral', label: 'Collateral (NVDAc)', initial: '0.05' },
  { name: 'debt', label: 'Existing debt (USDC)', initial: '0' },
  { name: 'borrow', label: 'Proposed borrow (USDC)', initial: '0.25' },
];

export function PositionCalculator() {
  const [state, setState] = useState<{ pending?: boolean; error?: string; result?: Analysis }>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.pending) return;
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams(fields.map(({ name }) => [name, String(data.get(name) ?? '').trim()]));
    setState({ pending: true });
    try {
      const response = await fetch(`/api/position-analysis?${params}`, { signal: AbortSignal.timeout(32_000) });
      const payload: Analysis | { error: string } = await response.json();
      if ('error' in payload) setState({ error: payload.error });
      else if (response.ok) setState({ result: payload });
      else setState({ error: 'The calculation is temporarily unavailable.' });
    } catch {
      setState({ error: 'The calculation timed out or the service is unavailable. Try again.' });
    }
  }

  const result = state.result;
  return (
    <div className="panel-solid mt-8 space-y-6 p-5 sm:p-8">
      <form action="/api/position-analysis" method="get" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
        {fields.map(({ name, label, initial }) => (
          <label key={name} className="grid gap-2 text-sm">
            {label}
            <input name={name} inputMode="decimal" defaultValue={initial} required maxLength={16}
              className="min-h-11 min-w-0 rounded-xl border border-muted bg-bg p-3 font-mono focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember" />
          </label>
        ))}
        <div className="sm:col-span-3">
          <button type="submit" disabled={state.pending} className="min-h-11 rounded-full bg-ember px-5 py-2 font-medium text-ember-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember active:opacity-80 disabled:opacity-60">
            {state.pending ? 'Reading Base…' : 'Evaluate position'}
          </button>
        </div>
      </form>
      {state.error && <p role="alert" className="text-sm text-muted">{state.error}</p>}
      {result && (
        <div role="status" className="space-y-3 border-t border-line pt-5">
          <p className="font-medium">{result.allowed ? 'Request passed at the observed block' : 'Request did not pass'} ({result.policy})</p>
          {!result.observationsCurrent && <p className="text-sm text-muted">The source observations have expired.</p>}
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">Conventional limit</dt><dd>{result.conventional} USDC</dd></div>
            <div><dt className="text-muted">Policy headroom</dt><dd>{result.policyHeadroom} USDC</dd></div>
            <div><dt className="text-muted">Position liquidity check</dt><dd>{result.liquidityPassed ? 'Passed' : 'Failed'}</dd></div>
            <div><dt className="text-muted">Stressed collateral sale</dt><dd>{result.stressedSale} NVDAc{result.executionDiscountBps !== null && ` · ${(result.executionDiscountBps / 100).toFixed(2)}% discount`}</dd></div>
          </dl>
          <ul className="list-disc pl-5 text-sm text-muted">
            {[...result.liquidityReasons, ...result.policyReasons].map((reason, i) => <li key={`${i}-${reason}`}>{reason}</li>)}
          </ul>
          <p className="text-sm text-muted">Observed {new Date(result.observedAt * 1000).toISOString()} at <a className="link-underline" href={`https://basescan.org/block/${result.block}`}>Base block {result.block}</a>.</p>
          <p className="text-sm text-muted">Policy observation expires {new Date(result.expiresAt * 1000).toISOString()}.</p>
        </div>
      )}
    </div>
  );
}
