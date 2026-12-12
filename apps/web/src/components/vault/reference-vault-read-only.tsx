'use client';

import { formatUnits, type Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useAccount, useReadContract, useReadContracts } from 'wagmi';
import { tokenAbi, vaultAbi } from '../../../../reference/lib/vault';

const actions = [
  { id: 'deposit', label: 'Deposit collateral', unit: 'CLNVDT' },
  { id: 'borrow', label: 'Borrow', unit: 'test USDC' },
  { id: 'repay', label: 'Repay', unit: 'test USDC' },
  { id: 'withdraw', label: 'Withdraw collateral', unit: 'CLNVDT' },
];

export function ReferenceVaultReadOnly({ vault, collateral, settlement }: {
  vault: Address;
  collateral: Address;
  settlement: Address;
}) {
  const { address } = useAccount();
  const account = address ?? vault;
  const chainId = baseSepolia.id;
  const position = useReadContracts({
    allowFailure: false,
    contracts: [
      { address: vault, abi: vaultAbi, functionName: 'balances', args: [account], chainId },
      { address: collateral, abi: tokenAbi, functionName: 'balanceOf', args: [account], chainId },
      { address: settlement, abi: tokenAbi, functionName: 'balanceOf', args: [account], chainId },
    ],
    query: { enabled: Boolean(address) },
  });
  const reserve = useReadContract({ address: settlement, abi: tokenAbi, functionName: 'balanceOf', args: [vault], chainId });
  const balances = [
    { label: 'Deposited collateral', value: position.data?.[0][0], decimals: 8, unit: 'CLNVDT' },
    { label: 'Outstanding debt', value: position.data?.[0][1], decimals: 6, unit: 'test USDC' },
    { label: 'Wallet collateral', value: position.data?.[1], decimals: 8, unit: 'CLNVDT' },
    { label: 'Wallet settlement', value: position.data?.[2], decimals: 6, unit: 'test USDC' },
    { label: 'Vault reserve', value: reserve.data, decimals: 6, unit: 'test USDC' },
  ];

  return (
    <div className="panel-solid mt-8 space-y-6 p-5 sm:p-8">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {balances.map(({ label, value, decimals, unit }) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="break-words font-mono">{value === undefined ? '—' : `${formatUnits(value, decimals)} ${unit}`}</dd>
          </div>
        ))}
      </dl>
      {!address && <p className="text-sm text-muted">Connect your wallet in the header to view its Base Sepolia balances.</p>}
      {address && position.isLoading && <p role="status" className="text-sm text-muted">Reading Base Sepolia wallet balances…</p>}
      {address && position.isError && <p role="status" className="text-sm text-muted">Base Sepolia wallet balances are unavailable.</p>}
      {reserve.isError && <p role="status" className="text-sm text-muted">The Base Sepolia vault reserve is unavailable.</p>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-describedby="reference-vault-status">
        {actions.map(({ id, label, unit }) => (
          <div key={id} className="space-y-2">
            <label htmlFor={`reference-${id}`} className="block text-sm">{label} amount ({unit})</label>
            <input id={`reference-${id}`} type="text" disabled className="w-full rounded-xl border border-line bg-bg px-3 py-2 font-mono" />
            <button type="button" disabled className="rounded-full bg-ember px-4 py-2 font-medium text-ember-ink disabled:opacity-50">{label}</button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
        <a className="link-underline" href={`https://sepolia.basescan.org/address/${vault}`}>Reference vault on BaseScan</a>
        <a className="link-underline" href="/evidence#lifecycle">View confirmed transactions</a>
      </div>
    </div>
  );
}
