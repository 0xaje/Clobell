import { JsonRpcProvider, isAddress } from 'ethers';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const broadcast = process.argv.includes('--broadcast');
export function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be configured locally; never paste secret values into chat.`);
  return value;
}
export function address(name) {
  const value = required(name);
  if (!isAddress(value) || /^0x0{40}$/i.test(value)) throw new Error(`${name} must be a nonzero Ethereum address.`);
  return value;
}
export async function connectWallet() {
  const endpoint = new URL(required('HATCHWAY_RPC_URL'));
  if (!['http:', 'https:'].includes(endpoint.protocol)) throw new Error('HATCHWAY_RPC_URL must be HTTP(S).');
  const provider = new JsonRpcProvider(endpoint.href);
  const network = await provider.getNetwork();
  if (network.chainId !== 84532n) { provider.destroy(); throw new Error('Only Base Sepolia chain 84532 is permitted by these experimental deployment scripts.'); }
  const accounts = await provider.send('eth_accounts', []);
  if (!Array.isArray(accounts) || !accounts.length) { provider.destroy(); throw new Error('Connect an authorized wallet through Hatchway before proceeding.'); }
  const account = process.env.CLOBELL_DEPLOYER || accounts[0];
  if (!accounts.some(a => a.toLowerCase() === account.toLowerCase())) { provider.destroy(); throw new Error('Configured deployer is not exposed by the wallet bridge.'); }
  const signer = await provider.getSigner(account);
  return { provider, signer, account };
}
export function evidence(name, data) {
  const destination = resolve(root, 'deployments');
  mkdirSync(destination, { recursive: true });
  const filename = resolve(destination, `${name}-${Date.now()}.json`);
  writeFileSync(filename, JSON.stringify({ recordedAt: new Date().toISOString(), chainId: 84532, ...data }, (_, value) => typeof value === 'bigint' ? value.toString() : value, 2));
  console.log(`Recorded transaction evidence: ${filename}`);
}
export async function recordTransaction(label, transaction) {
  const receipt = await transaction.wait(1);
  if (receipt.status !== 1) throw new Error(`${label} reverted; transaction ${receipt.hash}`);
  evidence(label, { label, transactionHash: receipt.hash, blockNumber: receipt.blockNumber, blockHash: receipt.blockHash,
    contractAddress: receipt.contractAddress, from: receipt.from, to: receipt.to, gasUsed: receipt.gasUsed,
    logs: receipt.logs.map(l => ({ address: l.address, topics: l.topics, data: l.data, index: l.index })) });
  return receipt;
}
