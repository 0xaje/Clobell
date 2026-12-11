const fs = require('fs');
const pick = { ClobellLendingVault: 'demo/ClobellLendingVault.sol', DemoToken: 'demo/DemoToken.sol', ClobellRiskEngine: 'ClobellRiskEngine.sol' };
const out = ['/* Generated from contracts/artifacts by scripts/gen-abis. Do not edit by hand. */'];
for (const [name, file] of Object.entries(pick)) {
  const j = JSON.parse(fs.readFileSync(`contracts/artifacts/contracts/${file}/${name}.json`, 'utf8'));
  const abi = j.abi.filter((x) => x.type !== 'constructor');
  out.push(`export const ${name[0].toLowerCase() + name.slice(1)}Abi = ${JSON.stringify(abi)} as const;`);
}
fs.writeFileSync('apps/web/src/lib/abis.ts', out.join('\n\n') + '\n');
console.log('ok', fs.statSync('apps/web/src/lib/abis.ts').size);