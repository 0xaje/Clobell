import { before, after, beforeEach, test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { JsonRpcProvider, Contract, ContractFactory, ZeroAddress, ZeroHash, keccak256, toUtf8Bytes } from 'ethers';
import { compile } from '../scripts/compile.mjs';

// Separate local chains keep historical evidence and synthetic fixtures independent.
const suite = process.env.CLOBELL_CONTRACT_SUITE || 'correctness';
function test(name, body) {
  const selected = name.startsWith('pinned Base') ? 'pinned' :
    name.startsWith('Sepolia operator') ? 'demo' :
    /^(reference vault|position authorizations)/.test(name) ? 'vault' : 'correctness';
  if (selected === suite) nodeTest(name, body);
}

// Controlled correctness/security inputs on an isolated local EVM. Never market evidence.
let transport, provider, owner, publisher, outsider, registry, consumer, artifact, anvil;
const asset = '0x0000000000000000000000000000000000000042';
let snapshot;
async function deploy(name, args) {
  const component = artifact[name];
  const factory = new ContractFactory(component.abi, component.evm.bytecode.object, owner);
  const contract = await factory.deploy(...args);
  await contract.waitForDeployment();
  return contract;
}
before(async () => {
  artifact = compile({ testFixtures: suite === 'vault' || suite === 'demo' });
  const local = fileURLToPath(new URL(`../.tools/bin/anvil${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url));
  const binary = process.env.ANVIL_PATH || (existsSync(local) ? local : 'anvil');
  const portServer = createServer();
  await new Promise(resolve => portServer.listen(0, '127.0.0.1', resolve));
  const port = portServer.address().port;
  await new Promise(resolve => portServer.close(resolve));
  anvil = spawn(binary, ['--host', '127.0.0.1', '--port', String(port), '--chain-id', '31337', '--hardfork', 'shanghai', '--silent'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let launchError;
  anvil.on('error', e => { launchError = e; });
  const url = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (launchError) throw launchError;
    try {
      const response = await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }), headers: { 'content-type': 'application/json' } });
      if ((await response.json()).result === '0x7a69') { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error('Anvil did not start; install Foundry or set ANVIL_PATH.');
  provider = new JsonRpcProvider(url, undefined, { cacheTimeout: -1, pollingInterval: 10 });
  transport = { request: ({ method, params }) => provider.send(method, params) };
  [owner, publisher, outsider] = await Promise.all([0, 1, 2].map(index => provider.getSigner(index)));
  registry = await deploy('ClobellPolicyRegistry', [await owner.getAddress()]);
  consumer = await deploy('ClobellPolicyConsumer', [await registry.getAddress()]);
  await (await registry.setPublisher(await publisher.getAddress(), true)).wait();
  await (await registry.setAsset(asset, true)).wait();
  snapshot = await transport.request({ method: 'evm_snapshot', params: [] });
});
beforeEach(async () => {
  await transport.request({ method: 'evm_revert', params: [snapshot] });
  snapshot = await transport.request({ method: 'evm_snapshot', params: [] });
});
after(async () => { await provider?.destroy(); anvil?.kill(); });
async function report(overrides = {}) {
  const block = await provider.getBlock('latest');
  return { sequence: 1n, observedAt: BigInt(block.timestamp), validUntil: BigInt(block.timestamp + 240), sourceBlock: 100n, sourceChainId: 8453n, maxBorrowBps: 7000, haircutBps: 1000, state: 0, evidenceHash: keccak256(toUtf8Bytes('internal test input, not market evidence')), ...overrides };
}
async function publish(r) {
  const transaction = await registry.connect(publisher).publish(asset,r,{gasLimit:500000});
  const receipt = await provider.getTransactionReceipt(transaction.hash);
  assert.equal(receipt?.status,1);
  return receipt;
}
async function rejects(call, name) {
  await assert.rejects(call, error => {
    const encoded = error.data ?? error.info?.error?.data?.result;
    assert.ok(encoded && encoded !== '0x', `Expected ${name} revert data, received ${error.code}`);
    const parsed = registry.interface.parseError(encoded) || consumer.interface.parseError(encoded);
    assert.equal(parsed?.name, name);
    return true;
  });
}
test('pinned Base quotations drive real local EVM permission and rejection calls', async () => {
  const { readFile, writeFile, mkdir } = await import('node:fs/promises');
  const source = new URL('../../evidence/market-data/borrowing-preview.json', import.meta.url);
  const bytes = await readFile(source);
  const e = JSON.parse(bytes);
  assert.equal(e.scope, 'historical-snapshot');
  assert.equal(e.candidates[0].passes, true);
  assert.equal(e.candidates[1].passes, false);
  const vault = consumer.connect(owner);
  const position = {
    borrower: await outsider.getAddress(), asset,
    collateralUnits: 22000000n, collateralValue: BigInt(e.collateralValueRaw),
    debt: 500000n, ltvBps: e.scenario.ltvBps,
    configuration: keccak256(toUtf8Bytes(JSON.stringify(e.scenario))),
  };
  const marketHash = keccak256(bytes);
  const cap = BigInt(e.capRaw);
  const [conventional, adjusted] = await vault.positionLimits(position.collateralValue, position.debt, position.ltvBps, cap);
  assert.equal(conventional, BigInt(e.conventionalRaw));
  assert.equal(adjusted, cap);
  const allowed = BigInt(e.candidates[0].amountRaw);
  const denied = BigInt(e.candidates[1].amountRaw);
  assert(denied <= conventional);
  const read = (amount, p=position) => vault.enforcePositionBorrow.staticCall(p, amount, cap, marketHash);
  await assert.rejects(read(allowed), /PolicyUnavailable/);
  const evidenceHash = await vault.positionEvidenceHash(await owner.getAddress(), position, cap, marketHash);
  const baseReport = await report({
    evidenceHash, sourceBlock: BigInt(e.market.network.blockNumber), maxBorrowBps: position.ltvBps, haircutBps: 0,
  });
  await assert.rejects(registry.connect(outsider).publish.staticCall(asset, baseReport), /Unauthorized/);
  const publication = await registry.connect(publisher).publish(asset, baseReport, {gasLimit:500000});
  assert.equal((await provider.getTransactionReceipt(publication.hash)).status,1);
  assert.equal(await read(allowed), cap);
  await assert.rejects(read(denied), /LiquidityCapExceeded/);
  await assert.rejects(read(allowed, {...position, debt:position.debt+1n}), /InvalidEvidence/);
  await assert.rejects(read(allowed, {...position, collateralUnits:position.collateralUnits+1n}), /InvalidEvidence/);
  await assert.rejects(read(allowed, {...position, borrower:await publisher.getAddress()}), /InvalidEvidence/);
  await assert.rejects(read(allowed, {...position, asset:await outsider.getAddress()}), /PolicyUnavailable/);
  await assert.rejects(consumer.connect(outsider).enforcePositionBorrow.staticCall(position, allowed, cap, marketHash), /InvalidEvidence/);
  const tx = await vault.enforcePositionBorrow(position,allowed,cap,marketHash,{gasLimit:500000});
  const receipt = await provider.getTransactionReceipt(tx.hash);
  assert.equal(receipt.status, 1);
  await assert.rejects(read(allowed), /EvidenceUsed/);
  await provider.send('evm_setNextBlockTimestamp', [Number(baseReport.validUntil)]);
  await provider.send('evm_mine', []);
  await assert.rejects(read(allowed), /PolicyUnavailable/);
  assert.equal(await consumer.riskReducingActionsAllowed(), true);
  const folder = new URL('../../evidence/test-results/', import.meta.url);
  await mkdir(folder,{recursive:true});
  await writeFile(new URL('borrowing-preview-local.json',folder), JSON.stringify({
    environment: 'Local Anvil, chain 31337', sourceBlock: e.market.network.blockNumber, marketHash,
    conventionalRaw:conventional.toString(), capRaw:adjusted.toString(),
    cases: [
      {request:e.candidates[0].request,kind:'eth_call',result:'Returned the adjusted cap'},
      {request:e.candidates[1].request,kind:'eth_call',result:'Reverted with LiquidityCapExceeded'},
    ],
    localReplayTest:{kind:'mined Anvil transaction',hash:receipt.hash,blockNumber:receipt.blockNumber},
  },null,2)+'\n');
});

test('missing report is UNAVAILABLE and rejects borrowing', async () => {
  const p = await registry.effectivePolicy(asset);
  assert.deepEqual([...p], [4n, 0n, 10000n, false, 0n]);
  await rejects(() => consumer.borrowingLimit(asset, 1000000), 'PolicyUnavailable');
});
test('authorized publication stores report and emits provenance event', async () => {
  const r = await report(); const receipt = await publish(r);
  const event = receipt.logs.map(l => { try { return registry.interface.parseLog(l); } catch { return null; } }).find(e => e?.name === 'PolicyPublished');
  assert.equal(event.args.evidenceHash, r.evidenceHash);
  assert.equal(event.args.sequence, 1n);
  assert.equal((await registry.latestReport(asset)).sourceBlock, 100n);
  assert.equal((await registry.effectivePolicy(asset)).valid, true);
});
test('unauthorized publisher and unauthorized administration rejected', async () => {
  const r = await report();
  await rejects(() => registry.connect(outsider).publish.staticCall(asset, r), 'Unauthorized');
  for (const call of [() => registry.connect(outsider).setAsset.staticCall(asset, false), () => registry.connect(outsider).setPublisher.staticCall(ZeroAddress, true), () => registry.connect(outsider).setEmergency.staticCall(true)]) await rejects(call, 'Unauthorized');
});
test('replay and sequence regression rejected', async () => {
  const r = await report({ sequence: 9n }); await publish(r);
  for (const sequence of [0n, 8n, 9n]) await rejects(() => registry.connect(publisher).publish.staticCall(asset, { ...r, sequence }), 'Replay');
  await publish(await report({ sequence: 10n }));
});
test('zero, future, stale, expired and excessive-lifetime reports rejected', async () => {
  const r = await report();
  for (const patch of [ { observedAt: 0 }, { observedAt: r.observedAt + 100n }, { observedAt: r.observedAt - 301n }, { validUntil: r.observedAt }, { validUntil: r.observedAt + 901n } ]) {
    await rejects(() => registry.connect(publisher).publish.staticCall(asset, { ...r, ...patch }), 'InvalidReport');
  }
});
test('zero provenance, out-of-bound financial parameters and unsupported asset rejected', async () => {
  const r = await report();
  for (const patch of [ { sourceBlock: 0 }, { sourceChainId: 0 }, { evidenceHash: ZeroHash }, { maxBorrowBps: 8001 }, { haircutBps: 10001 } ]) await rejects(() => registry.connect(publisher).publish.staticCall(asset, { ...r, ...patch }), 'InvalidReport');
  await rejects(() => registry.connect(publisher).publish.staticCall(ZeroAddress, r), 'UnsupportedAsset');
});
test('older observations and regressing source blocks rejected', async () => {
  const r = await report(); await publish(r);
  for (const patch of [{ observedAt: r.observedAt - 1n }, { sourceBlock: 99n }]) await rejects(() => registry.connect(publisher).publish.staticCall(asset, { ...r, sequence: 2n, ...patch }), 'InvalidReport');
});
test('PROTECTION and UNAVAILABLE cannot enable borrowing or retain collateral value', async () => {
  for (const state of [2, 4]) {
    const r = await report({ state });
    await rejects(() => registry.connect(publisher).publish.staticCall(asset, r), 'InvalidReport');
    await rejects(() => registry.connect(publisher).publish.staticCall(asset, { ...r, maxBorrowBps: 0 }), 'InvalidReport');
  }
  await publish(await report({ state: 2, maxBorrowBps: 0, haircutBps: 10000 }));
  await rejects(() => consumer.assertBorrowAllowed(asset, 1000000, 0, 1), 'BorrowingRestricted');
  assert.equal(await consumer.riskReducingActionsAllowed(), true);
});
test('expiry is fail-closed at exact boundary while raw report remains inspectable', async () => {
  const r = await report(); await publish(r);
  await transport.request({ method: 'evm_setNextBlockTimestamp', params: [Number(r.validUntil)] });
  await transport.request({ method: 'evm_mine', params: [] });
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  assert.equal((await registry.latestReport(asset)).sequence, 1n);
  await rejects(() => consumer.borrowingLimit(asset, 1000000), 'PolicyUnavailable');
});
test('emergency disables reports and clearing emergency does not resurrect prior permissions', async () => {
  await publish(await report());
  await (await registry.setEmergency(true)).wait();
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  const r = await report({ sequence: 2n });
  await rejects(() => registry.connect(publisher).publish.staticCall(asset, r), 'EmergencyActive');
  await (await registry.setEmergency(false)).wait();
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  await publish(await report({ sequence: 2n }));
  assert.equal((await registry.effectivePolicy(asset)).valid, true);
});
test('asset disable/re-enable invalidates old policy and preserves replay protection', async () => {
  await publish(await report());
  await (await registry.setAsset(asset, false)).wait();
  await (await registry.setAsset(asset, true)).wait();
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  const r = await report();
  await rejects(() => registry.connect(publisher).publish.staticCall(asset, r), 'Replay');
});
test('publisher revocation invalidates its reports', async () => {
  await publish(await report());
  await (await registry.setPublisher(await publisher.getAddress(), false)).wait();
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  await (await registry.setPublisher(await publisher.getAddress(), true)).wait();
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
});
test('consumer applies haircut then borrowing cap, rounding down, and rejects excess debt', async () => {
  await publish(await report());
  assert.equal(await consumer.borrowingLimit(asset, 1000000), 630000n);
  assert.equal(await consumer.assertBorrowAllowed(asset, 1000000, 600000, 30000), 630000n);
  await rejects(() => consumer.assertBorrowAllowed(asset, 1000000, 600000, 30001), 'BorrowLimitExceeded');
  await rejects(() => consumer.assertBorrowAllowed(asset, 1000000, 0, 0), 'InvalidAmount');
  assert.equal(await consumer.borrowingLimit(asset, 1), 0n);
  const max = (1n << 128n) - 1n;
  assert.equal(await consumer.borrowingLimit(asset, max), ((max * 9000n) / 10000n) * 7000n / 10000n);
});
test('two-step ownership requires acceptance and revokes former owner administration', async () => {
  await (await registry.transferOwnership(await outsider.getAddress())).wait();
  assert.equal(await registry.owner(), await owner.getAddress());
  await rejects(() => registry.connect(publisher).acceptOwnership.staticCall(), 'Unauthorized');
  await (await registry.connect(outsider).acceptOwnership()).wait();
  assert.equal(await registry.pendingOwner(), ZeroAddress);
  await rejects(() => registry.setEmergency.staticCall(true), 'Unauthorized');
  await (await registry.connect(outsider).setEmergency(true)).wait();
});
test('5000 and 2500 base LTV policies apply execution haircut once, not twice', async () => {
  await publish(await report({ maxBorrowBps: 5000, haircutBps: 2000 }));
  assert.equal(await consumer.borrowingLimit(asset, 1000000), 400000n);
  await publish(await report({ sequence: 2n, state: 1, maxBorrowBps: 2500, haircutBps: 2000 }));
  assert.equal(await consumer.borrowingLimit(asset, 1000000), 200000n);
});
test('all states remain inspectable and bounded over state transitions', async () => {
  for (let state = 0; state < 5; state++) {
    const blocked = [2, 4].includes(state);
    await publish(await report({ sequence: BigInt(state + 1), state, maxBorrowBps: blocked ? 0 : 5000, haircutBps: blocked ? 10000 : 500 }));
    const p = await registry.effectivePolicy(asset);
    assert.equal(p.state, BigInt(state));
    assert.equal(p.maxBorrowBps, blocked ? 0n : 5000n);
    assert.equal(p.valid, true);
  }
});
test('administrative zero addresses and EOA consumer registry rejected', async () => {
  await rejects(() => registry.transferOwnership.staticCall(ZeroAddress), 'InvalidAddress');
  await rejects(() => registry.setPublisher.staticCall(ZeroAddress, true), 'InvalidAddress');
  await rejects(() => registry.setAsset.staticCall(ZeroAddress, true), 'InvalidAddress');
  const a = artifact.ClobellPolicyConsumer;
  await assert.rejects(new ContractFactory(a.abi, a.evm.bytecode.object, owner).deploy(await outsider.getAddress()));
});





test('reference vault transfers assets and independently enforces fresh commitments for two borrowers', async () => {
  const collateral = await deploy('VaultTestToken', [8, 100000000n]);
  const settlement = await deploy('VaultTestToken', [6, 100000000n]);
  const vault = await deploy('ClobellReferenceVault', [consumer, collateral, settlement, asset]);
  const vaultAddress = await vault.getAddress();
  const borrowers = [await provider.getSigner(3), await provider.getSigner(4)];
  const accounts = await Promise.all(borrowers.map(signer => signer.getAddress()));
  const value = 20000000n;
  const cap = 4000000n;
  const marketHash = keccak256(toUtf8Bytes('controlled valuation fixture'));
  const baseReport = await report({ maxBorrowBps: 2500, haircutBps: 0, state: 1 });
  await publish(baseReport);
  await (await settlement.transfer(vaultAddress, 20000000n)).wait();

  for (const [index, account] of accounts.entries()) {
    await (await collateral.transfer(account, 15000000n)).wait();
    await (await collateral.connect(borrowers[index]).approve(vaultAddress, 15000000n)).wait();
    await (await vault.connect(borrowers[index]).addCollateral(10000000n)).wait();
  }
  const commitment = async (account) => consumer.positionEvidenceHash(
    vaultAddress, (await vault.position(account, value)).toArray(), cap, marketHash
  );
  const commitments = await Promise.all(accounts.map(commitment));
  const authorize = (hash, signer = publisher, expiry = baseReport.validUntil) =>
    registry.connect(signer).publishPosition(asset, hash, baseReport.observedAt, expiry, 100n);
  const request = (index, amount = cap) =>
    vault.connect(borrowers[index]).borrow.staticCall(amount, value, cap, marketHash);

  await rejects(() => request(0), 'InvalidEvidence');
  await assert.rejects(registry.connect(outsider).publishPosition.staticCall(
    asset, commitments[0], baseReport.observedAt, baseReport.validUntil, 100n
  ), /Unauthorized/);
  await (await authorize(commitments[0])).wait();
  await (await authorize(commitments[1])).wait();
  for (const hash of commitments) assert.equal(await registry.positionAuthorizationValid(asset, hash), true);
  await assert.rejects(registry.connect(publisher).publishPosition.staticCall(
    asset, commitments[0], baseReport.observedAt, baseReport.validUntil, 100n
  ), /Replay/);
  assert.equal(await request(0), cap);
  await rejects(() => request(0, 5000000n), 'LiquidityCapExceeded');

  const borrow = await vault.connect(borrowers[0]).borrow(cap, value, cap, marketHash);
  assert.equal((await borrow.wait()).status, 1);
  assert.equal(await settlement.balanceOf(accounts[0]), cap);
  assert.equal((await vault.balances(accounts[0])).debt, cap);
  assert.equal(await consumer.usedEvidence(commitments[0]), true);
  await rejects(() => request(0), 'InvalidEvidence');
  assert.equal(await request(1), cap);

  await (await registry.setEmergency(true)).wait();
  await rejects(() => request(1), 'PolicyUnavailable');
  await (await settlement.connect(borrowers[0]).approve(vaultAddress, cap)).wait();
  await (await vault.connect(borrowers[0]).repay(cap)).wait();
  await (await vault.connect(borrowers[0]).addCollateral(1000000n)).wait();
  const updated = await vault.balances(accounts[0]);
  assert.equal(updated.debt, 0n);
  assert.equal(updated.collateral, 11000000n);
  await (await vault.connect(borrowers[0]).withdrawCollateral(updated.collateral)).wait();
  assert.equal(await collateral.balanceOf(accounts[0]), 15000000n);
  assert.equal(await settlement.balanceOf(vaultAddress), 20000000n);

  await (await registry.setEmergency(false)).wait();
  await publish(await report({ sequence: 2n, maxBorrowBps: 5000, haircutBps: 0 }));
  assert.equal(await registry.positionAuthorizationValid(asset, commitments[1]), false);
  await rejects(() => request(1), 'InvalidEvidence');
});

test('position authorizations expire and stay revoked after publisher or asset reactivation', async () => {
  const r = await report();
  const hashes = ['publisher revocation', 'asset deactivation', 'report expiry'].map(label =>
    keccak256(toUtf8Bytes(label))
  );
  const authorize = hash =>
    registry.connect(publisher).publishPosition(asset, hash, r.observedAt, r.validUntil, r.sourceBlock);
  await (await authorize(hashes[0])).wait();
  await (await registry.setPublisher(await publisher.getAddress(), false)).wait();
  await (await registry.setPublisher(await publisher.getAddress(), true)).wait();
  assert.equal(await registry.positionAuthorizationValid(asset, hashes[0]), false);

  await (await authorize(hashes[1])).wait();
  await (await registry.setAsset(asset, false)).wait();
  await (await registry.setAsset(asset, true)).wait();
  assert.equal(await registry.positionAuthorizationValid(asset, hashes[1]), false);

  await (await authorize(hashes[2])).wait();
  assert.equal(await registry.positionAuthorizationValid(asset, hashes[2]), true);
  await provider.send('evm_setNextBlockTimestamp', [Number(r.validUntil)]);
  await provider.send('evm_mine', []);
  assert.equal(await registry.positionAuthorizationValid(asset, hashes[2]), false);
});

test('reference vault checks partial repayment after expiry and isolates two open positions', async () => {
  const collateral = await deploy('VaultTestToken', [8, 100000000n]);
  const settlement = await deploy('VaultTestToken', [6, 100000000n]);
  const vault = await deploy('ClobellReferenceVault', [consumer, collateral, settlement, asset]);
  const vaultAddress = await vault.getAddress();
  const borrowers = [await provider.getSigner(3), await provider.getSigner(4)];
  const accounts = await Promise.all(borrowers.map(signer => signer.getAddress()));
  const positions = borrowers.map(signer => vault.connect(signer));
  const collateralValue = 20000000n;
  const verifiedCap = 4000000n;
  const debtAmounts = [4000000n, 3000000n];
  const fundedCash = 20000000n;
  const marketHash = keccak256(toUtf8Bytes('controlled expiry and repayment case'));
  const assetPolicy = await report({maxBorrowBps: 2500, haircutBps: 0, state: 1});
  await publish(assetPolicy);
  await (await settlement.transfer(vaultAddress, fundedCash)).wait();

  for (const [i, account] of accounts.entries()) {
    await (await collateral.transfer(account, 15000000n)).wait();
    await (await collateral.connect(borrowers[i]).approve(vaultAddress, 15000000n)).wait();
    await (await positions[i].addCollateral(10000000n)).wait();
    const terms = (await vault.position(account, collateralValue)).toArray();
    const commitment = await consumer.positionEvidenceHash(vaultAddress, terms, verifiedCap, marketHash);
    await (await registry.connect(publisher).publishPosition(asset, commitment,
      assetPolicy.observedAt, assetPolicy.validUntil, assetPolicy.sourceBlock)).wait();
  }

  for (const [i, borrower] of positions.entries()) {
    const mined = await (await borrower.borrow(debtAmounts[i], collateralValue, verifiedCap, marketHash)).wait();
    assert.equal(mined.status, 1);
    assert.equal((await vault.balances(accounts[i])).debt, debtAmounts[i]);
  }

  await provider.send('evm_setNextBlockTimestamp', [Number(assetPolicy.validUntil)]);
  await provider.send('evm_mine', []);
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  await rejects(() => positions[0].borrow.staticCall(1n, collateralValue, verifiedCap, marketHash), 'PolicyUnavailable');

  await (await settlement.connect(borrowers[0]).approve(vaultAddress, debtAmounts[0])).wait();
  await (await positions[0].repay(1000000n)).wait();
  await (await positions[0].addCollateral(1000000n)).wait();
  assert.equal((await vault.balances(accounts[0])).debt, 3000000n);
  assert.equal((await vault.balances(accounts[0])).collateral, 11000000n);
  await assert.rejects(positions[0].withdrawCollateral.staticCall(1n), /OutstandingDebt/);
  await assert.rejects(positions[0].repay.staticCall(3000001n), /InvalidAmount/);

  await (await positions[0].repay(3000000n)).wait();
  await (await positions[0].withdrawCollateral(11000000n)).wait();
  assert.equal((await vault.balances(accounts[0])).debt, 0n);
  assert.equal((await vault.balances(accounts[0])).collateral, 0n);
  assert.equal(await collateral.balanceOf(accounts[0]), 15000000n);
  assert.equal((await vault.balances(accounts[1])).debt, debtAmounts[1]);
  assert.equal((await vault.balances(accounts[1])).collateral, 10000000n);
  assert.equal(await settlement.balanceOf(accounts[1]), debtAmounts[1]);
  assert.equal(await settlement.balanceOf(vaultAddress), fundedCash - debtAmounts[1]);
});

test('Sepolia operator publishes atomically, rejects above cap, and repays after expiry', async () => {
  const collateral = await deploy('VaultTestToken', [8, 100000000n]);
  const settlement = await deploy('VaultTestToken', [6, 1000000n]);
  const actor = await deploy('ClobellSepoliaDemo', [consumer, collateral, settlement, asset]);
  const actorAddress = await actor.getAddress();
  const vault = new Contract(await actor.vault(), artifact.ClobellReferenceVault.abi, owner);
  const vaultAddress = await vault.getAddress();
  const collateralAmount = 5000000n;
  const value = 6000000n;
  const cap = 250000n;
  const reserve = 500000n;

  await (await registry.setPublisher(actorAddress, true)).wait();
  await (await collateral.approve(actorAddress, collateralAmount)).wait();
  await (await actor.postCollateral(collateralAmount)).wait();
  await (await settlement.transfer(vaultAddress, reserve)).wait();
  const freshReport = await report({maxBorrowBps: 2500, haircutBps: 1000, state: 1});

  await assert.rejects(actor.connect(outsider).publishAndBorrow.staticCall(freshReport, cap, value, cap), /Unauthorized/);
  await rejects(() => actor.publishAndBorrow.staticCall(freshReport, cap + 1n, value, cap), 'LiquidityCapExceeded');
  assert.equal((await registry.latestReport(asset)).sequence, 0n);
  assert.equal((await vault.balances(actorAddress)).debt, 0n);
  assert.equal((await (await actor.publishAndBorrow(freshReport, cap, value, cap)).wait()).status, 1);
  assert.equal((await vault.balances(actorAddress)).debt, cap);
  assert.equal(await settlement.balanceOf(actorAddress), cap);
  assert.equal(await settlement.balanceOf(vaultAddress), reserve - cap);
  await assert.rejects(actor.publishAndBorrow.staticCall(freshReport, cap, value, cap), error =>
    registry.interface.parseError(error.data)?.name === 'Replay');

  await provider.send('evm_setNextBlockTimestamp', [Number(freshReport.validUntil)]);
  await provider.send('evm_mine', []);
  assert.equal((await registry.effectivePolicy(asset)).valid, false);
  await (await actor.repay(cap)).wait();
  assert.equal((await vault.balances(actorAddress)).debt, 0n);
  assert.equal(await settlement.balanceOf(vaultAddress), reserve);
  await (await actor.withdrawCollateral(collateralAmount)).wait();
  assert.equal(await collateral.balanceOf(await owner.getAddress()), 100000000n);
});
