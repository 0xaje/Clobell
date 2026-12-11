import solc from 'solc';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function compile({ testFixtures = false } = {}) {
  const files = ['ClobellPolicyRegistry.sol', 'ClobellPolicyConsumer.sol', 'ClobellReferenceVault.sol',
    'ClobellSepoliaDemo.sol'];
  const sources = Object.fromEntries(files.map(file => [file, { content: readFileSync(resolve(root, 'src', file), 'utf8') }]));
  if (testFixtures) sources['VaultTestToken.sol'] = { content: readFileSync(resolve(root, 'test', 'fixtures', 'VaultTestToken.sol'), 'utf8') };
  const input = { language: 'Solidity', sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai', outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } } };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  for (const error of output.errors || []) {
    if (error.severity === 'error') throw new Error(error.formattedMessage);
    console.error(error.formattedMessage);
  }
  const artifacts = {};
  mkdirSync(resolve(root, 'policy-artifacts'), { recursive: true });
  for (const contracts of Object.values(output.contracts)) for (const [name, artifact] of Object.entries(contracts)) {
    if (!artifact.evm.bytecode.object) continue;
    artifacts[name] = { ...artifact, compiler: solc.version() };
    if (!testFixtures) writeFileSync(resolve(root, 'policy-artifacts', `${name}.json`), JSON.stringify(artifacts[name], null, 2));
  }
  if (!testFixtures) writeFileSync(resolve(root, 'policy-artifacts', 'standard-input.json'), JSON.stringify(input, null, 2));
  return artifacts;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = compile();
  console.log(`Compiled ${Object.keys(result).length} contracts with ${solc.version()} (Shanghai, optimizer 200).`);
}
