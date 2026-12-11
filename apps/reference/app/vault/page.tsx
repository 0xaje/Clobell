import Link from 'next/link';
import {readVaultConfiguration} from '@/lib/vault-configuration';
import VaultWallet from './wallet';
import './vault.css';

export const dynamic='force-dynamic';

export default async function VaultPage() {
  const deployment = await readVaultConfiguration();
  return <main id="main" className="container vault-page">
    <div className="page-title">
      <div><h1>Base Sepolia vault</h1><p>Deposit CLNVDT test collateral, borrow test USDC and manage your position with your wallet.</p></div>
      <Link className="button quiet" href="/#proof">Verify the evidence</Link>
    </div>
    {deployment ? <VaultWallet deployment={deployment} borrowingAvailable={Boolean(process.env.CLOBELL_VAULT_PUBLISHER_KEY)}/> :
      <section className="empty"><h2>Vault unavailable</h2><p>A confirmed Base Sepolia vault deployment is required before transactions are enabled.</p></section>}
  </main>;
}
