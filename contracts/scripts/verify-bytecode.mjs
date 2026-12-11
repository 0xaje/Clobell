// Compares the runtime bytecode of the deployed Base Sepolia policy contracts with a
// fresh local compile of contracts/src, and records the result under evidence/.
// Read-only: it never sends a transaction and needs no key.
//
//   node scripts/verify-bytecode.mjs
//
// Bytes that differ are classified. Zero bytes in the local deployedBytecode are
// immutable placeholders (constructor-set addresses), so they always differ. The CBOR
// tail is the compiler metadata hash, which changes when source text changes even
// if the executable code does not. Anything else is a real code mismatch.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import { compile } from './compile.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const evidence = resolve(root, '..', 'evidence');
const vault = JSON.parse(readFileSync(resolve(evidence, 'transactions', 'base-sepolia-vault.json'), 'utf8'));

const targets = {
  ClobellPolicyRegistry: vault.deployment.registry,
  ClobellPolicyConsumer: vault.deployment.consumer,
  ClobellReferenceVault: vault.deployment.vault,
  ClobellSepoliaDemo: vault.deployment.actor,
};

const rpc = process.env.BASE_SEPOLIA_RPC_URL || 'https://sepolia.base.org';
const client = createPublicClient({ chain: baseSepolia, transport: http(rpc) });
const artifacts = compile();
const block = await client.getBlockNumber();

const results = {};
for (const [name, address] of Object.entries(targets)) {
  const local = artifacts[name].evm.deployedBytecode.object.toLowerCase();
  const chain = ((await client.getCode({ address, blockNumber: block })) ?? '0x').slice(2).toLowerCase();
  const metadataLength = parseInt(local.slice(-4), 16);
  const metadataStart = local.length / 2 - metadataLength - 2;
  let immutable = 0;
  let metadata = 0;
  let code = 0;
  if (local.length === chain.length) {
    for (let i = 0; i < local.length; i += 2) {
      const a = local.slice(i, i + 2);
      if (a === chain.slice(i, i + 2)) continue;
      if (i / 2 >= metadataStart) metadata++;
      else if (a === '00') immutable++;
      else code++;
    }
  }
  results[name] = {
    address,
    localBytes: local.length / 2,
    deployedBytes: chain.length / 2,
    sameLength: local.length === chain.length,
    differingBytes: { immutablePlaceholders: immutable, metadataHash: metadata, executableCode: code },
    executableCodeMatches: local.length === chain.length && code === 0,
    exactMatch: local === chain,
  };
}

const record = {
  kind: 'Runtime bytecode comparison (read-only)',
  recordedAt: new Date().toISOString(),
  chainId: 84532,
  rpc,
  block: Number(block),
  compiler: artifacts.ClobellPolicyRegistry.compiler,
  settings: 'solc-js, optimizer 200, evmVersion shanghai (contracts/scripts/compile.mjs)',
  method:
    'Zero bytes in local deployedBytecode are immutable placeholders; bytes inside the CBOR tail are the metadata hash. Any other difference is an executable-code mismatch.',
  results,
};
mkdirSync(resolve(evidence, 'source-verification'), { recursive: true });
const out = resolve(evidence, 'source-verification', 'sepolia-bytecode-match.json');
writeFileSync(out, JSON.stringify(record, null, 2) + '\n');
for (const [name, r] of Object.entries(results)) {
  console.log(`${name.padEnd(24)} ${r.exactMatch ? 'exact match' : r.executableCodeMatches ? 'code matches (immutables/metadata differ)' : 'MISMATCH'}`);
}
console.log(`Recorded ${out}`);
