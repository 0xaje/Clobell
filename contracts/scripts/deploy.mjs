import { Contract, ContractFactory } from 'ethers';
import { compile } from './compile.mjs';
import { connectWallet, address, broadcast, recordTransaction, evidence } from './wallet.mjs';

// Never reads or accepts a private key. Hatchway owns wallet connection/signing.
async function main() {
  const asset = address('CLOBELL_ASSET');
  const publisher = address('CLOBELL_PUBLISHER');
  const deployVault = process.argv.includes('--with-vault');
  const collateral = deployVault ? address('CLOBELL_SEPOLIA_COLLATERAL') : undefined;
  const settlement = deployVault ? address('CLOBELL_SEPOLIA_SETTLEMENT') : undefined;
  const { provider, signer, account } = await connectWallet();
  try {
    if (deployVault) {
      if (collateral.toLowerCase() === settlement.toLowerCase()) throw new Error('The collateral and settlement tokens must differ.');
      for (const [token, decimals] of [[collateral, 8n], [settlement, 6n]]) {
        if (await provider.getCode(token) === '0x') throw new Error('Configured asset has no Base Sepolia bytecode.');
        const erc20 = new Contract(token, ['function decimals() view returns (uint8)'], provider);
        if (await erc20.decimals() !== decimals) throw new Error('Configured Base Sepolia asset has unexpected precision.');
      }
    }
    const compiled = compile();
    console.log(JSON.stringify({ network: 'Base Sepolia', chainId: 84532, owner: account, publisher, asset, broadcast,
      plan: ['Deploy registry', 'Authorize publisher', 'Enable verified source-chain asset identifier', 'Deploy consumer',
        ...(deployVault ? ['Deploy testnet reference vault'] : [])], collateral, settlement,
      warning: 'Experimental contracts. The optional vault is for test assets only. The source asset is a Base Mainnet identifier.' }, null, 2));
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
    let vaultAddress;
    if (deployVault) {
      const v = compiled.ClobellReferenceVault;
      const vault = await new ContractFactory(v.abi, v.evm.bytecode.object, signer)
        .deploy(await consumer.getAddress(), collateral, settlement, asset);
      await recordTransaction('reference-vault-deployment', vault.deploymentTransaction());
      vaultAddress = await vault.getAddress();
    }
    evidence('configuration', { vault: vaultAddress, collateral, settlement, registry: registryAddress, consumer: await consumer.getAddress(), owner: account, publisher, asset,
      sourceChainId: 8453, compiler: r.compiler, verificationStatus: 'not submitted', audited: false });
  } finally { provider.destroy(); }
}
main().catch(error => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
