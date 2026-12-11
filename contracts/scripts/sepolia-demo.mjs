import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Contract, ContractFactory, Interface, getAddress, keccak256, toUtf8Bytes } from 'ethers';
import { address, broadcast, connectWallet, evidence, recordTransaction, root } from './wallet.mjs';

const sourceAsset = getAddress('0xb20000000000000000000078ee7ce2fe4908108c');
const settlement = getAddress('0x036cbd53842c5426634e7929541ec2318f3dcf7e');
const collateralAmount = 5_000_000n; // 0.05 CLNVDT
const requestedAmount = 250_000n; // 0.25 test USDC
const reserveAmount = 500_000n; // 0.50 test USDC
const tokenAbi = [
  'function decimals() view returns (uint8)', 'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)', 'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)', 'function transfer(address,uint256) returns (bool)',
];
const artifact = name => JSON.parse(readFileSync(resolve(root, 'policy-artifacts', name + '.json'), 'utf8'));
const json = item => JSON.stringify(item, (_, value) => typeof value === 'bigint' ? value.toString() : value, 2);

function publishProof(section, item) {
  const directory = resolve(root, '..', 'evidence', 'transactions');
  const path = resolve(directory, 'base-sepolia-vault.json');
  let proof = {destinationChainId: 84532, marketSourceChainId: 8453};
  try { proof = JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (section === 'deployment' && proof.deployment?.vault !== item.vault) {
    delete proof.deposit;
    delete proof.borrow;
    delete proof.repay;
  }
  mkdirSync(directory, {recursive: true});
  const temp = path + '.tmp';
  writeFileSync(temp, json({...proof, [section]: item}) + '\n');
  renameSync(temp, path);
}

function getQuote(vault, actor) {
  const project = resolve(root, '..');
  return JSON.parse(execFileSync(process.execPath, [
    resolve(project, 'node_modules/tsx/dist/cli.mjs'), resolve(project, 'scripts/quote-position.ts'),
    vault, actor, '0.25',
  ], { cwd: project, encoding: 'utf8', timeout: 25_000 }));
}

async function main() {
  const action = process.argv[2];
  assert(['deploy', 'authorize', 'approve', 'deposit', 'fund', 'borrow', 'repay', 'withdraw', 'status'].includes(action),
    'Expected deploy, authorize, approve, deposit, fund, borrow, repay, withdraw or status.');
  assert(action === 'status' || broadcast, 'Pass --broadcast for a wallet transaction.');
  const collateral = address('CLOBELL_SEPOLIA_COLLATERAL');
  const guardAddress = address('CLOBELL_CONSUMER');
  const { provider, signer, account } = await connectWallet();
  try {
    const guardArtifact = artifact('ClobellPolicyConsumer');
    const guard = new Contract(guardAddress, guardArtifact.abi, signer);
    const registry = new Contract(await guard.registry(), artifact('ClobellPolicyRegistry').abi, signer);
    const collateralToken = new Contract(collateral, tokenAbi, signer);
    const debtToken = new Contract(settlement, tokenAbi, signer);
    const actorArtifact = artifact('ClobellSepoliaDemo');
    assert(await registry.supportedAssets(sourceAsset), 'Verified mainnet NVDAc identifier is unavailable.');
    assert.equal(await collateralToken.symbol(), 'CLNVDT');
    assert.equal(await collateralToken.decimals(), 8n);
    assert.equal(await debtToken.decimals(), 6n);

    if (action === 'deploy') {
      assert.equal(await registry.owner(), account, 'Use the registry owner as the demonstration operator.');
      const factory = new ContractFactory(actorArtifact.abi, actorArtifact.evm.bytecode.object, signer);
      const args = [guardAddress, collateral, settlement, sourceAsset];
      await signer.estimateGas(await factory.getDeployTransaction(...args));
      console.log('Hatchway request ready: deploy the operator and reference vault.');
      const actor = await factory.deploy(...args);
      const receipt = await recordTransaction('sepolia-demo-deploy', actor.deploymentTransaction());
      const vault = await actor.vault();
      const item = { actor: await actor.getAddress(), vault, operator: account, registry: await registry.getAddress(),
        consumer: guardAddress, collateral, settlement, sourceAsset, compiler: actorArtifact.compiler,
        transactionHash: receipt.hash, blockNumber: receipt.blockNumber };
      evidence('sepolia-demo-configuration', item);
      publishProof('deployment', item);
      console.log(json(item));
      return;
    }

    const actorAddress = address('CLOBELL_DEMO_ACTOR');
    const actor = new Contract(actorAddress, actorArtifact.abi, signer);
    const vaultAddress = await actor.vault();
    const vault = new Contract(vaultAddress, artifact('ClobellReferenceVault').abi, signer);
    assert.equal(await actor.operator(), account);
    assert.equal(await actor.registry(), await registry.getAddress());
    assert.equal(await vault.consumer(), guardAddress);
    assert.equal(await vault.collateralToken(), collateral);
    assert.equal(await vault.debtToken(), settlement);
    assert.equal(await vault.sourceAsset(), sourceAsset);

    async function balances(blockTag = 'latest') {
      const overrides = { blockTag };
      const [position, actorUsdc, reserveUsdc] = await Promise.all([
        vault.balances(actorAddress, overrides), debtToken.balanceOf(actorAddress, overrides),
        debtToken.balanceOf(vaultAddress, overrides),
      ]);
      return { collateral: position[0], debt: position[1], revision: position[2], actorUsdc, reserveUsdc };
    }

    const beforeBlock = await provider.getBlockNumber();
    const before = await balances(beforeBlock);
    if (action === 'status') {
      console.log(json({ actorAddress, vaultAddress, authorized: await registry.publishers(actorAddress),
        collateralAllowance: await collateralToken.allowance(account, actorAddress), beforeBlock, before }));
      return;
    }

    async function send(label, method, args) {
      await method.staticCall(...args);
      console.log('Hatchway request ready:', label);
      return recordTransaction(label, await method(...args));
    }

    if (action === 'authorize') {
      if (!await registry.publishers(actorAddress)) await send('sepolia-demo-authorize', registry.setPublisher, [actorAddress, true]);
    } else if (action === 'approve') {
      if (await collateralToken.allowance(account, actorAddress) < collateralAmount)
        await send('sepolia-demo-approve', collateralToken.approve, [actorAddress, collateralAmount]);
    } else if (action === 'deposit') {
      if (before.collateral === 0n) {
        const receipt = await send('sepolia-demo-deposit', actor.postCollateral, [collateralAmount]);
        const after = await balances(receipt.blockNumber);
        assert.equal(after.collateral, before.collateral + collateralAmount);
        assert.equal(after.debt, before.debt);
        await verifyVaultEvent(vault, receipt, 'CollateralAdded', collateralAmount);
        const item = { kind: 'Confirmed onchain collateral deposit', actor: actorAddress, vault: vaultAddress,
          transactionHash: receipt.hash, blockNumber: receipt.blockNumber, beforeBlock, before, after,
          amountRaw: collateralAmount };
        evidence('sepolia-demo-deposit-proof', item);
        publishProof('deposit', item);
        console.log(json(item));
        return;
      }
    } else if (action === 'fund') {
      if (before.reserveUsdc < reserveAmount)
        await send('sepolia-demo-fund', debtToken.transfer, [vaultAddress, reserveAmount - before.reserveUsdc]);
    } else if (action === 'withdraw') {
      if (before.collateral > 0n) await send('sepolia-demo-withdraw', actor.withdrawCollateral, [before.collateral]);
    } else if (action === 'borrow') {
      assert.equal(before.collateral, collateralAmount);
      assert.equal(before.debt, 0n);
      assert(before.reserveUsdc > requestedAmount, 'Fund the testnet reserve first.');
      assert(await registry.publishers(actorAddress), 'Authorize the operator contract first.');
      const { sequence } = await registry.latestReport(sourceAsset);
      const quote = getQuote(vaultAddress, actorAddress);
      const sourceJson = json(quote) + '\n';
      const marketHash = keccak256(toUtf8Bytes(sourceJson));
      const cap = BigInt(quote.observations.capRaw);
      const collateralValue = BigInt(quote.observations.collateralValueRaw);
      const conventional = BigInt(quote.observations.conventionalRaw);
      const deniedAmount = cap + 1n;
      assert(cap >= requestedAmount && deniedAmount <= conventional && deniedAmount <= before.reserveUsdc);
      const report = { ...quote.report, sequence: sequence + 1n, evidenceHash: marketHash };
      const args = [report, requestedAmount, collateralValue, cap];
      const rejectArgs = [report, deniedAmount, collateralValue, cap];
      const readBlock = await provider.getBlockNumber();
      const guardInterface = new Interface(guardArtifact.abi);
      const denied = guardInterface.getError('LiquidityCapExceeded');
      const deniedCall = { from: account, to: actorAddress,
        data: actor.interface.encodeFunctionData('publishAndBorrow', rejectArgs) };
      await assert.rejects(actor.publishAndBorrow.staticCall(...rejectArgs, { blockTag: readBlock }),
        error => error.data === denied.selector);
      const limit = await actor.publishAndBorrow.staticCall(...args, { blockTag: readBlock });
      assert.equal(limit, cap);
      const gasLimit = (await actor.publishAndBorrow.estimateGas(...args)) * 12n / 10n;
      assert(quote.report.validUntil - Date.now() / 1_000 > 8, 'Quote nearly expired before signing. Request a fresh quote.');
      console.log('Hatchway request ready: borrow 0.25 test USDC. Fresh quote expires at',
        new Date(quote.report.validUntil * 1_000).toISOString());
      const transaction = await actor.publishAndBorrow(...args, { gasLimit });
      const receipt = await recordTransaction('sepolia-demo-borrow', transaction);
      const after = await balances(receipt.blockNumber);
      assert.equal(after.debt, before.debt + requestedAmount);
      assert.equal(after.actorUsdc, before.actorUsdc + requestedAmount);
      assert.equal(after.reserveUsdc, before.reserveUsdc - requestedAmount);
      await verifyVaultEvent(vault, receipt, 'Borrowed', requestedAmount);
      const item = { kind: 'Confirmed onchain borrow', actor: actorAddress, vault: vaultAddress,
        transactionHash: receipt.hash, blockNumber: receipt.blockNumber, beforeBlock, before, after,
        requestedRaw: requestedAmount, conventionalRaw: conventional, adjustedRaw: cap, marketHash,
        marketEvidenceUtf8: sourceJson,
        rejected: { kind: 'Read-only contract call', blockNumber: readBlock, amountRaw: deniedAmount,
          call: deniedCall, error: denied.name, errorData: denied.selector } };
      evidence('sepolia-demo-borrow-proof', item);
      publishProof('borrow', item);
      console.log(json({ ...item, marketEvidenceUtf8: undefined, rejected: { ...item.rejected, call: undefined } }));
      return;
    } else if (action === 'repay') {
      assert(before.debt > 0n && before.actorUsdc >= before.debt, 'No test debt to repay or borrower balance is insufficient.');
      const receipt = await send('sepolia-demo-repay', actor.repay, [before.debt]);
      const after = await balances(receipt.blockNumber);
      assert.equal(after.debt, 0n);
      assert.equal(after.actorUsdc, before.actorUsdc - before.debt);
      assert.equal(after.reserveUsdc, before.reserveUsdc + before.debt);
      await verifyVaultEvent(vault, receipt, 'Repaid', before.debt);
      const item = { kind: 'Confirmed onchain repayment', actor: actorAddress, vault: vaultAddress,
        transactionHash: receipt.hash, blockNumber: receipt.blockNumber, beforeBlock, before, after };
      evidence('sepolia-demo-repay-proof', item);
      publishProof('repay', item);
      console.log(json(item));
      return;
    }
    console.log(json({ actorAddress, vaultAddress, state: await balances() }));
  } finally {
    provider.destroy();
  }
}

async function verifyVaultEvent(vault, receipt, event, amount) {
  const vaultAddress = await vault.getAddress();
  assert(receipt.logs.some(log => {
    if (log.address !== vaultAddress) return false;
    const decoded = vault.interface.parseLog(log);
    return decoded?.name === event && decoded.args.amount === amount;
  }), 'Expected vault event missing from the receipt: ' + event);
}

main().catch(error => {
  console.error(error.shortMessage || error.message);
  process.exitCode = 1;
});
