'use client';

import { decodeFlags, explorerAddress, FLAG_COPY, fmtBps, fmtUsd, shortAddress, STATE_BY_CODE } from '@clobell/sdk';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { ArrowUpRight, Droplets, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatUnits, maxUint256, parseUnits, type Address, type ContractFunctionParameters } from 'viem';
import { useAccount, useReadContracts, useSwitchChain, useWaitForTransactionReceipt, useWriteContract } from 'wagmi';
import { StatePill, Tag } from '@/components/ui';
import { clobellLendingVaultAbi, clobellRiskEngineAbi, demoTokenAbi } from '@/lib/abis';
import { cn } from '@/lib/cn';
import type { Deployment } from '@/lib/deployments';

const COL_DEC = 8;
const DEBT_DEC = 6;
const px = (v: bigint | undefined) => (v === undefined ? null : Number(formatUnits(v, 18)));

type VaultKey = 'naive' | 'frozen' | 'protected';
const VAULTS: Array<{ key: VaultKey; name: string; blurb: string; color: string }> = [
  { key: 'naive', name: 'Naive DEX vault', blurb: 'Prices collateral at the pool spot.', color: 'var(--protection)' },
  { key: 'frozen', name: 'Frozen-oracle vault', blurb: 'Prices collateral at the reference feed.', color: 'var(--caution)' },
  { key: 'protected', name: 'Clobell vault', blurb: 'Reads getPolicyPrices() from the engine.', color: 'var(--normal)' },
];

function useTx(onDone: () => void) {
  const { writeContractAsync, isPending } = useWriteContract();
  const [hash, setHash] = useState<`0x${string}` | undefined>();
  const [error, setError] = useState<string | null>(null);
  const receipt = useWaitForTransactionReceipt({ hash });
  useEffect(() => {
    if (receipt.isSuccess) onDone();
  }, [receipt.isSuccess]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (args: Parameters<typeof writeContractAsync>[0]) => {
    setError(null);
    try {
      setHash(await writeContractAsync(args));
    } catch (e) {
      const err = e as { shortMessage?: string; message: string };
      setError((err.shortMessage ?? err.message).split('\n')[0]);
    }
  };
  return { send, busy: isPending || receipt.isLoading, hash, error, done: receipt.isSuccess };
}

export function VaultLive({ d }: { d: Deployment }) {
  const { address, chainId, isConnected } = useAccount();
  const { switchChain } = useSwitchChain();
  const user = (address ?? '0x0000000000000000000000000000000000000000') as Address;
  const wrongChain = isConnected && chainId !== d.chainId;

  const vaultAddr: Record<VaultKey, Address> = { naive: d.vaults.naive, frozen: d.vaults.frozen, protected: d.vaults.protected };
  const reads = useReadContracts({
    allowFailure: true,
    contracts: [
      { address: d.engine, abi: clobellRiskEngineAbi, functionName: 'getRiskReport', args: [d.collateral], chainId: d.chainId },
      { address: d.collateral, abi: demoTokenAbi, functionName: 'balanceOf', args: [user], chainId: d.chainId },
      { address: d.debtToken, abi: demoTokenAbi, functionName: 'balanceOf', args: [user], chainId: d.chainId },
      ...VAULTS.flatMap((v) => [
        { address: vaultAddr[v.key], abi: clobellLendingVaultAbi, functionName: 'quote', chainId: d.chainId },
        { address: vaultAddr[v.key], abi: clobellLendingVaultAbi, functionName: 'positions', args: [user], chainId: d.chainId },
        { address: vaultAddr[v.key], abi: clobellLendingVaultAbi, functionName: 'healthFactor', args: [user], chainId: d.chainId },
        { address: vaultAddr[v.key], abi: clobellLendingVaultAbi, functionName: 'maxDebt', args: [user], chainId: d.chainId },
        { address: d.collateral, abi: demoTokenAbi, functionName: 'allowance', args: [user, vaultAddr[v.key]], chainId: d.chainId },
        { address: d.debtToken, abi: demoTokenAbi, functionName: 'allowance', args: [user, vaultAddr[v.key]], chainId: d.chainId },
      ]),
      // Mixed ABIs in one multicall; results are narrowed by index below.
    ] as readonly ContractFunctionParameters[],
    query: { refetchInterval: 12_000 },
  });
  const r = reads.data;
  const report = r?.[0]?.result as
    | { estimatedPrice: bigint; lowerBound: bigint; upperBound: bigint; referencePrice: bigint; bandBps: number; state: number; flags: number; actions: number; confidence: number; timestamp: bigint }
    | undefined;
  const colBal = r?.[1]?.result as bigint | undefined;
  const debtBal = r?.[2]?.result as bigint | undefined;

  const faucetCol = useTx(() => reads.refetch());
  const faucetDebt = useTx(() => reads.refetch());

  return (
    <div className="space-y-4">
      {/* Engine + wallet */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="panel-solid p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="eyebrow">ClobellRiskEngine · Base Sepolia</h2>
            <a href={explorerAddress(d.engine, d.chainId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-fg">
              {shortAddress(d.engine)} <ArrowUpRight className="size-3" />
            </a>
          </div>
          {report ? (
            <div className="mt-5 grid gap-6 sm:grid-cols-[auto_1fr]">
              <div>
                <StatePill state={STATE_BY_CODE[report.state] ?? null} size="lg" />
                <div className="num mt-4 text-[40px] font-medium leading-none tracking-tight">{fmtUsd(px(report.estimatedPrice))}</div>
                <div className="num mt-2 text-[12.5px] text-muted">
                  {fmtUsd(px(report.lowerBound))} – {fmtUsd(px(report.upperBound))} · ±{fmtBps(report.bandBps)} · conf {report.confidence}
                </div>
              </div>
              <div className="flex flex-wrap content-start gap-1.5">
                {decodeFlags(report.flags).map((f) => (
                  <Tag key={f} tone={FLAG_COPY[f].tone === 'danger' ? 'danger' : FLAG_COPY[f].tone === 'warn' ? 'warn' : 'info'}>
                    {FLAG_COPY[f].label}
                  </Tag>
                ))}
                {decodeFlags(report.flags).length === 0 && <span className="text-[13px] text-muted">No risk flags raised.</span>}
              </div>
            </div>
          ) : (
            <p className="mt-5 text-[13px] text-muted">{reads.isLoading ? 'Reading the engine…' : 'Engine unreachable on this RPC.'}</p>
          )}
          <p className="mt-5 text-[12px] leading-relaxed text-faint">
            The testnet engine reads scenario feeds that the keeper script mirrors from live TSLAc data on Base mainnet. Every vault below prices the same demo
            collateral from the same inputs.
          </p>
        </section>

        <section className="panel-solid p-6">
          <h2 className="eyebrow">Your wallet</h2>
          {!isConnected ? (
            <div className="mt-5">
              <p className="text-[13.5px] text-muted">Connect a wallet on Base Sepolia to mint demo tokens and use the vaults. Testnet only; nothing here has value.</p>
              <div className="mt-4">
                <ConnectButton />
              </div>
            </div>
          ) : wrongChain ? (
            <div className="mt-5">
              <p className="text-[13.5px] text-muted">The demo vaults live on Base Sepolia.</p>
              <button onClick={() => switchChain({ chainId: d.chainId })} className="mt-4 inline-flex h-10 items-center rounded-full bg-chain px-4 text-[13px] font-medium text-white">
                Switch to Base Sepolia
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <Balance label="demoTSLA" v={colBal} dec={COL_DEC} />
              <Balance label="demoUSD" v={debtBal} dec={DEBT_DEC} />
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  disabled={faucetCol.busy}
                  onClick={() => faucetCol.send({ address: d.collateral, abi: demoTokenAbi, functionName: 'faucet', chainId: d.chainId })}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-3.5 text-[12.5px] hover:border-line-strong disabled:opacity-50"
                >
                  {faucetCol.busy ? <Loader2 className="size-3.5 animate-spin" /> : <Droplets className="size-3.5" />} demoTSLA faucet
                </button>
                <button
                  disabled={faucetDebt.busy}
                  onClick={() => faucetDebt.send({ address: d.debtToken, abi: demoTokenAbi, functionName: 'faucet', chainId: d.chainId })}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-3.5 text-[12.5px] hover:border-line-strong disabled:opacity-50"
                >
                  {faucetDebt.busy ? <Loader2 className="size-3.5 animate-spin" /> : <Droplets className="size-3.5" />} demoUSD faucet
                </button>
              </div>
              {(faucetCol.error || faucetDebt.error) && <p className="text-[12px] text-protection">{faucetCol.error ?? faucetDebt.error}</p>}
            </div>
          )}
        </section>
      </div>

      {/* Vaults */}
      <div className="grid gap-4 lg:grid-cols-3">
        {VAULTS.map((v, k) => {
          const base = 3 + k * 6;
          const quote = r?.[base]?.result as readonly [bigint, bigint, boolean, boolean, number] | undefined;
          const pos = r?.[base + 1]?.result as readonly [bigint, bigint] | undefined;
          const hf = r?.[base + 2]?.result as bigint | undefined;
          const maxDebt = r?.[base + 3]?.result as bigint | undefined;
          const colAllow = r?.[base + 4]?.result as bigint | undefined;
          const debtAllow = r?.[base + 5]?.result as bigint | undefined;
          return (
            <VaultCard
              key={v.key}
              d={d}
              meta={v}
              vault={vaultAddr[v.key]}
              quote={quote}
              pos={pos}
              hf={hf}
              maxDebt={maxDebt}
              colAllow={colAllow ?? 0n}
              debtAllow={debtAllow ?? 0n}
              enabled={isConnected && !wrongChain}
              refetch={() => reads.refetch()}
            />
          );
        })}
      </div>
    </div>
  );
}

function Balance({ label, v, dec }: { label: string; v: bigint | undefined; dec: number }) {
  return (
    <div className="flex items-center justify-between border-b border-line pb-3 text-[13.5px]">
      <span className="text-muted">{label}</span>
      <span className="num">{v === undefined ? '—' : Number(formatUnits(v, dec)).toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
    </div>
  );
}

type Action = 'deposit' | 'borrow' | 'repay' | 'withdraw';

function VaultCard({
  d,
  meta,
  vault,
  quote,
  pos,
  hf,
  maxDebt,
  colAllow,
  debtAllow,
  enabled,
  refetch,
}: {
  d: Deployment;
  meta: (typeof VAULTS)[number];
  vault: Address;
  quote?: readonly [bigint, bigint, boolean, boolean, number];
  pos?: readonly [bigint, bigint];
  hf?: bigint;
  maxDebt?: bigint;
  colAllow: bigint;
  debtAllow: bigint;
  enabled: boolean;
  refetch: () => void;
}) {
  const [action, setAction] = useState<Action>('deposit');
  const [amount, setAmount] = useState('');
  const tx = useTx(() => {
    setAmount('');
    refetch();
  });
  const approve = useTx(refetch);
  const dec = action === 'deposit' || action === 'withdraw' ? COL_DEC : DEBT_DEC;
  let parsed = 0n;
  try {
    parsed = amount ? parseUnits(amount, dec) : 0n;
  } catch {
    parsed = 0n;
  }
  const needsApproval = (action === 'deposit' && colAllow < parsed) || (action === 'repay' && debtAllow < parsed);
  const hfNum = hf === undefined ? null : hf > 10n ** 30n ? Infinity : Number(formatUnits(hf, 18));
  const liqPaused = quote ? quote[1] === 0n : false;

  return (
    <section className={cn('panel-solid p-6', meta.key === 'protected' && 'ring-1 ring-normal/30')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[15px] font-semibold">{meta.name}</div>
          <div className="text-[12px] text-muted">{meta.blurb}</div>
        </div>
        <a href={explorerAddress(vault, d.chainId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[10.5px] text-muted hover:text-fg">
          {shortAddress(vault)} <ArrowUpRight className="size-3" />
        </a>
      </div>

      <dl className="mt-5 space-y-1.5 text-[13px]">
        <Row k="Borrow price" v={quote ? fmtUsd(px(quote[0])) : '—'} />
        <Row k="Liquidation price" v={quote ? (liqPaused ? <span className="text-protection">Paused</span> : fmtUsd(px(quote[1]))) : '—'} />
        <Row k="New borrows" v={quote ? (quote[2] ? `Allowed${quote[4] ? `, −${fmtBps(quote[4], { dp: 0 })} LTV` : ''}` : <span className="text-protection">Off</span>) : '—'} />
        <Row k="Your collateral" v={pos ? `${Number(formatUnits(pos[0], COL_DEC)).toLocaleString(undefined, { maximumFractionDigits: 4 })} demoTSLA` : '—'} />
        <Row k="Your debt" v={pos ? `${Number(formatUnits(pos[1], DEBT_DEC)).toLocaleString(undefined, { maximumFractionDigits: 2 })} demoUSD` : '—'} />
        <Row k="Borrow headroom" v={maxDebt !== undefined && pos ? `${Math.max(0, Number(formatUnits(maxDebt - (maxDebt > pos[1] ? pos[1] : maxDebt), DEBT_DEC))).toLocaleString(undefined, { maximumFractionDigits: 2 })} demoUSD` : '—'} />
        <Row
          k="Health factor"
          v={hfNum === null ? '—' : hfNum === Infinity ? '∞' : <span className={hfNum < 1 ? 'text-protection' : hfNum < 1.1 ? 'text-caution' : 'text-normal'}>{hfNum.toFixed(3)}</span>}
        />
      </dl>

      <div className="mt-5 flex rounded-full border border-line p-0.5 text-[12px]">
        {(['deposit', 'borrow', 'repay', 'withdraw'] as const).map((a) => (
          <button key={a} onClick={() => setAction(a)} className={cn('flex-1 rounded-full py-1.5 capitalize transition-colors', a === action ? 'bg-fg/[0.08] text-fg' : 'text-muted hover:text-fg')}>
            {a}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          inputMode="decimal"
          placeholder={`Amount (${action === 'deposit' || action === 'withdraw' ? 'demoTSLA' : 'demoUSD'})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
          className="num h-10 min-w-0 flex-1 rounded-full border border-line bg-transparent px-4 text-[13px] outline-none focus:border-ember/60"
          disabled={!enabled}
        />
        {needsApproval ? (
          <button
            disabled={!enabled || approve.busy}
            onClick={() =>
              approve.send({ address: action === 'deposit' ? d.collateral : d.debtToken, abi: demoTokenAbi, functionName: 'approve', args: [vault, maxUint256], chainId: d.chainId })
            }
            className="inline-flex h-10 items-center gap-2 rounded-full bg-chain px-4 text-[13px] font-medium text-white disabled:opacity-50"
          >
            {approve.busy && <Loader2 className="size-3.5 animate-spin" />} Approve
          </button>
        ) : (
          <button
            disabled={!enabled || tx.busy || parsed === 0n}
            onClick={() => tx.send({ address: vault, abi: clobellLendingVaultAbi, functionName: action, args: [parsed], chainId: d.chainId })}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-ember px-4 text-[13px] font-medium capitalize text-ember-ink disabled:opacity-50"
          >
            {tx.busy && <Loader2 className="size-3.5 animate-spin" />} {action}
          </button>
        )}
      </div>
      {(tx.error || approve.error) && <p className="mt-2 text-[12px] text-protection">{tx.error ?? approve.error}</p>}
      {tx.hash && (
        <a href={`https://sepolia.basescan.org/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-fg">
          {tx.done ? 'Confirmed' : 'Pending'} {shortAddress(tx.hash)} <ArrowUpRight className="size-3" />
        </a>
      )}
    </section>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className="num text-right">{v}</dd>
    </div>
  );
}
