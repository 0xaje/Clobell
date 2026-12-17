'use client';

import { useState, type FormEvent } from 'react';
import { encodeFunctionData, formatUnits, getAddress, type Address, type Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useAccount, usePublicClient, useReadContracts, useSwitchChain, useWalletClient } from 'wagmi';
import { quoteIntent, tokenAbi, tokenAmount, vaultAbi, type VaultDeployment, type VaultQuote } from '../../../../reference/lib/vault';

const actions = [
  { name: 'deposit', label: 'Deposit collateral', decimals: 8 },
  { name: 'borrow', label: 'Borrow', decimals: 6 },
  { name: 'repay', label: 'Repay', decimals: 6 },
  { name: 'withdraw', label: 'Withdraw collateral', decimals: 8 },
] as const;

type Action = typeof actions[number];
const explorer = 'https://sepolia.basescan.org';
// ERC-8021 encoded suffix copied from Clobell’s Base Dashboard project.
const builderDataSuffix = '0x62635f793378747137337a0b0080218021802180218021802180218021';
const button = 'rounded-full bg-ember px-4 py-2 font-medium text-ember-ink disabled:opacity-50';

export function ReferenceVault({ deployment, allowedBorrower, quoteReady }: {
  deployment: VaultDeployment;
  allowedBorrower: Address | null;
  quoteReady: boolean;
}) {
  const { address, chainId } = useAccount();
  const { switchChain } = useSwitchChain();
  const { data: wallet } = useWalletClient({ chainId: baseSepolia.id });
  const client = usePublicClient({ chainId: baseSepolia.id });
  const allowed = !!address && getAddress(address) === allowedBorrower;
  const user = address ?? deployment.vault;

  const reads = useReadContracts({
    allowFailure: false,
    contracts: [
      { address: deployment.vault, abi: vaultAbi, functionName: 'balances', args: [user], chainId: baseSepolia.id },
      { address: deployment.collateral, abi: tokenAbi, functionName: 'balanceOf', args: [user], chainId: baseSepolia.id },
      { address: deployment.settlement, abi: tokenAbi, functionName: 'balanceOf', args: [user], chainId: baseSepolia.id },
      { address: deployment.settlement, abi: tokenAbi, functionName: 'balanceOf', args: [deployment.vault], chainId: baseSepolia.id },
    ],
    query: { enabled: !!address },
  });

  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [hash, setHash] = useState<Hex>();
  const [quote, setQuote] = useState<VaultQuote>();

  async function submit(event: FormEvent<HTMLFormElement>, action: Action) {
    event.preventDefault();
    if (!address || !wallet || !client || !allowed || pending || chainId !== baseSepolia.id || !reads.data) return;
    const form = event.currentTarget;
    const input = String(new FormData(form).get('amount') ?? '');
    setPending(true);
    setError('');
    setStatus('');
    setHash(undefined);
    setQuote(undefined);

    async function send(to: Address, data: Hex, label: string, validUntil?: number) {
      if (!wallet || !client || !address) throw new Error('Connect your preview wallet.');
      const [walletNetwork, accounts] = await Promise.all([wallet.getChainId(), wallet.getAddresses()]);
      if (walletNetwork !== baseSepolia.id || !accounts.some(account => getAddress(account) === getAddress(address)))
        throw new Error('Reconnect the same wallet on Base Sepolia.');
      await client.call({ account: address, to, data });
      if (validUntil && validUntil - Math.floor(Date.now() / 1000) < 8)
        throw new Error('The quote is too close to expiry. Request a new quote.');
      setStatus(`Approve ${label} in your wallet.`);
      const tx = await wallet.sendTransaction({ chain: baseSepolia, account: address, to, data, dataSuffix: builderDataSuffix });
      setHash(tx);
      setStatus(`Waiting for ${label} to confirm.`);
      const receipt = await client.waitForTransactionReceipt({ hash: tx, timeout: 90_000 });
      if (receipt.status !== 'success') throw new Error(`The ${label} transaction reverted.`);
    }

    try {
      const amount = tokenAmount(input, action.decimals);
      const [[collateral, debt], walletCollateral, walletUsdc, reserve] = reads.data;
      if (action.name === 'borrow') {
        if (!quoteReady || !collateral || amount > reserve) throw new Error('The quote service, collateral, or reserve is unavailable for this request.');
        const timestamp = Math.floor(Date.now() / 1000);
        setStatus('Approve the quote request in your wallet.');
        const signature = await wallet.signMessage({
          account: address, message: quoteIntent(deployment.vault, address, amount.toString(), timestamp),
        });
        setStatus('Waiting for the publisher to confirm your quote.');
        const response = await fetch('/api/vault-quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ account: address, amount: input, timestamp, signature }),
          signal: AbortSignal.timeout(35_000),
        });
        const result = await response.json() as VaultQuote & { error?: string };
        if (!response.ok) throw new Error(result.error ?? 'Borrowing quote unavailable.');
        if (result.amountRaw !== amount.toString() || result.validUntil <= Math.floor(Date.now() / 1000) + 8)
          throw new Error('The quote expired. Request a fresh quote.');
        setQuote(result);
        await send(deployment.vault, encodeFunctionData({
          abi: vaultAbi, functionName: 'borrow',
          args: [amount, BigInt(result.collateralValueRaw), BigInt(result.capRaw), result.marketHash],
        }), 'the borrow', result.validUntil);
      } else {
        if (action.name === 'deposit' || action.name === 'repay') {
          const isDeposit = action.name === 'deposit';
          if (amount > (isDeposit ? walletCollateral : walletUsdc) || (!isDeposit && amount > debt))
            throw new Error('Enter an amount within your wallet balance and outstanding debt.');
          const token = isDeposit ? deployment.collateral : deployment.settlement;
          const allowance = await client.readContract({ address: token, abi: tokenAbi, functionName: 'allowance', args: [address, deployment.vault] });
          if (allowance < amount) await send(token, encodeFunctionData({
            abi: tokenAbi, functionName: 'approve', args: [deployment.vault, amount],
          }), 'the exact token allowance');
        } else if (debt !== 0n || amount > collateral) {
          throw new Error('Withdrawals require zero debt and enough deposited collateral.');
        }

        const functionName = action.name === 'deposit' ? 'addCollateral' : action.name === 'repay' ? 'repay' : 'withdrawCollateral';
        await send(deployment.vault, encodeFunctionData({ abi: vaultAbi, functionName, args: [amount] }), action.label.toLowerCase());
      }
      setStatus('Transaction confirmed on Base Sepolia.');
      form.reset();
    } catch (cause) {
      const failure = cause as { shortMessage?: string; message?: string };
      setError((failure.shortMessage ?? failure.message ?? 'Wallet request failed.').split('\n')[0]);
      setStatus('');
    } finally {
      setPending(false);
      void reads.refetch();
    }
  }

  const [[collateral, debt], walletCollateral, walletUsdc, reserve] = reads.data ?? [[0n, 0n], 0n, 0n, 0n];
  const available = { deposit: walletCollateral, repay: walletUsdc < debt ? walletUsdc : debt, withdraw: debt ? 0n : collateral, borrow: collateral && quoteReady ? reserve : 0n };

  return (
    <div className="panel-solid space-y-6 p-5 sm:p-8">
      {!address && <p className="text-muted">Connect your wallet from the header to view balances and vault actions.</p>}
      {address && !allowed && <p className="text-muted">Transactions require the wallet assigned to this restricted preview.</p>}
      {allowed && chainId !== baseSepolia.id && <button type="button" className={button} onClick={() => switchChain({ chainId: baseSepolia.id })}>Switch to Base Sepolia</button>}
      {address && reads.isError && <p role="alert" className="text-protection">Base Sepolia balances are unavailable.</p>}
      {address && reads.isLoading && <p role="status" className="text-muted">Reading Base Sepolia balances.</p>}
      {address && reads.data && (
        <>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {[['Deposited collateral', collateral, 8, 'CLNVDT'], ['Outstanding debt', debt, 6, 'test USDC'], ['Wallet collateral', walletCollateral, 8, 'CLNVDT'], ['Wallet settlement', walletUsdc, 6, 'test USDC'], ['Vault reserve', reserve, 6, 'test USDC']].map(([label, value, decimals, unit]) => (
              <div key={String(label)}><dt className="text-sm text-muted">{label}</dt><dd className="font-mono">{formatUnits(value as bigint, decimals as number)} {unit}</dd></div>
            ))}
          </dl>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {actions.map(action => {
              const disabled = !allowed || pending || chainId !== baseSepolia.id || !available[action.name];
              return <form className="space-y-2" key={action.name} onSubmit={event => submit(event, action)}>
                <label htmlFor={`reference-${action.name}`} className="block text-sm">{action.label} amount ({action.decimals === 8 ? 'CLNVDT' : 'test USDC'})</label>
                <input id={`reference-${action.name}`} name="amount" inputMode="decimal" autoComplete="off" required disabled={disabled}
                  className="w-full rounded-xl border border-line bg-bg px-3 py-2 font-mono disabled:opacity-50" />
                <button type="submit" className={button} disabled={disabled}>{action.label}</button>
              </form>;
            })}
          </div>
        </>
      )}
      {allowed && !quoteReady && <p className="text-sm text-muted">Borrowing quotes are unavailable in this preview.</p>}
      {allowed && status && <p role="status">{status}</p>}
      {allowed && error && <p role="alert" className="text-protection">{error}</p>}
      {allowed && hash && <a className="link-underline block" href={`${explorer}/tx/${hash}`}>View wallet transaction</a>}
      {allowed && quote && <p className="text-sm text-muted">
        Verified cap {formatUnits(BigInt(quote.capRaw), 6)} test USDC.{' '}
        <a className="link-underline" href={`https://basescan.org/block/${quote.sourceBlock}`}>Market block {quote.sourceBlock}</a>.{' '}
        <a className="link-underline" href={`${explorer}/tx/${quote.authorizationTransaction}`}>View position authorization</a>.
      </p>}
      <a className="link-underline block text-sm text-muted" href={`${explorer}/address/${deployment.vault}`}>Reference vault on BaseScan</a>
    </div>
  );
}
