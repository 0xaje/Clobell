import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Contract, keccak256 } from 'ethers';
import { compile } from './compile.mjs';
import { connectWallet, address, broadcast, recordTransaction, evidence } from './wallet.mjs';

// Input: actual captured evidence envelope { asset, report: { observedAt, validUntil, sourceBlock,
// sourceChainId, maxBorrowBps, haircutBps, state }, observations: ... }. Sequence is read onchain.
async function main() {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) throw new Error('Usage: node scripts/publish.mjs <actual-evidence.json> [--broadcast]');
  const bytes = readFileSync(resolve(file));
  const input = JSON.parse(bytes.toString('utf8'));
  const asset = address('CLOBELL_ASSET');
  if (input.asset?.toLowerCase() !== asset.toLowerCase()) throw new Error('Evidence asset does not match CLOBELL_ASSET.');
  if (!input.observations || typeof input.observations !== 'object') throw new Error('Evidence must include the actual source observations.');
  if (BigInt(input.report?.sourceChainId ?? 0) !== 8453n) throw new Error('Only Base mainnet source observations are supported by this publisher.');
  const { provider, signer, account } = await connectWallet();
  try {
    const a = compile().ClobellPolicyRegistry;
    const registryAddress = address('CLOBELL_REGISTRY');
    if (await provider.getCode(registryAddress) === '0x') throw new Error('No registry contract exists at the configured Base Sepolia address.');
    const registry = new Contract(registryAddress, a.abi, signer);
    if (!await registry.publishers(account)) throw new Error('Connected account is not an authorized publisher.');
    const prior = await registry.latestReport(asset);
    const report = { ...input.report, sequence: prior.sequence + 1n, evidenceHash: keccak256(bytes) };
    // Contract validation and exact call are simulated before requesting wallet authorization.
    await registry.publish.staticCall(asset, report);
    console.log(JSON.stringify({ chainId: 84532, registry: registryAddress, asset, publisher: account, sequence: report.sequence.toString(), evidenceHash: report.evidenceHash, broadcast }));
    if (!broadcast) { console.log('Validation only. No transaction sent.'); return; }
    const receipt = await recordTransaction('policy-publication', await registry.publish(asset, report));
    evidence('publication-source', { registry: registryAddress, transactionHash: receipt.hash, asset, report, sourceEvidence: input, sourceEvidenceUtf8: bytes.toString('utf8') });
  } finally { provider.destroy(); }
}
main().catch(error => { console.error(error.shortMessage || error.message); process.exitCode = 1; });
