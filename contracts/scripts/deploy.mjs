import { ContractFactory } from 'ethers';
import { compile } from './compile.mjs';
import { connectWallet, address, broadcast, recordTransaction, evidence } from './wallet.mjs';

// Never reads or accepts a private key. Hatchway owns wallet connection/signing.
async function main() {
  const asset = address('CLOBELL_ASSET');
  const publisher = address('CLOBELL_PUBLISHER');
  const { provider, signer, account } = await connectWallet();
  try {
    const compiled = compile();
    console.log(JSON.stringify({ network: 'Base Sepolia', chainId: 84532, owner: account, publisher, asset, broadcast,
      plan: ['Deploy registry', 'Authorize publisher', 'Enable verified source-chain asset identifier', 'Deploy consumer'],
      warning: 'Experimental noncustodial contracts; source token address identifies a Base mainnet asset, not a Sepolia collateral token.' }, null, 2));
    if (!broadcast) { console.log('Preflight only. No transaction sent. Explicitly authorize deployment before running with --broadcast.'); return; }
    if (await provider.getBalance(account) === 0n) throw new Error('Deployment wallet has no Base Sepolia gas.');
    const r = compiled.ClobellPolicyRegistry;
    const registry = await new ContractFactory(r.abi, r.evm.bytecode.object, signer).deploy(account);
    await recordTransaction('registry-deployment', registry.deploymentTransaction());
    const registryAddress = await registry.getAddress();
    await recordTransaction('publisher-authorization', await registry.setPublisher(publisher, true));
    await recordTransaction('asset-authorization', await registry.setAsset(asset, true));
    const c = compiled.ClobellPolicyConsumer;
    const consumer = await new ContractFactory(c.abi, c.evm.bytecode.object, signer).deploy(registryAddress);
    await recordTransaction('consumer-deployment', consumer.deploymentTransaction());
    evidence('configuration', { registry: registryAddress, consumer: await consumer.getAddress(), owner: account, publisher, asset,
      sourceChainId: 8453, compiler: r.compiler, verificationStatus: 'not submitted', audited: false });
  } finally { provider.destroy(); }
}
main().catch(error => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
