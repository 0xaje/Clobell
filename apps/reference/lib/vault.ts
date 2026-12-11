import {defineChain, parseAbi, parseUnits, type Address, type Hex} from 'viem';

export const vaultChain = defineChain({
  id:84532,name:'Base Sepolia',testnet:true,nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},
  rpcUrls:{default:{http:['https://sepolia.base.org']}},
  blockExplorers:{default:{name:'BaseScan',url:'https://sepolia.basescan.org'}},
});
export const vaultNetworkHex = '0x14a34';
export const vaultAbi = parseAbi([
  'function balances(address borrower) view returns (uint128 collateral, uint128 debt, uint64 revision)',
  'function sourceAsset() view returns (address)',
  'function LTV_BPS() view returns (uint16)',
  'function consumer() view returns (address)',
  'function collateralToken() view returns (address)',
  'function debtToken() view returns (address)',
  'function position(address borrower,uint128 collateralValue) view returns ((address borrower,address asset,uint128 collateralUnits,uint128 collateralValue,uint128 debt,uint16 ltvBps,bytes32 configuration))',
  'function addCollateral(uint128 amount)',
  'function borrow(uint128 amount,uint128 collateralValue,uint128 verifiedCap,bytes32 marketHash) returns (uint256)',
  'function repay(uint128 amount)',
  'function withdrawCollateral(uint128 amount)',
]);
export const tokenAbi = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address holder,address spender) view returns (uint256)',
  'function approve(address spender,uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
]);
export type VaultDeployment = {vault:Address; collateral:Address; settlement:Address; registry:Address; consumer:Address};
export type VaultQuote = {
  amountRaw:string; collateralValueRaw:string; conventionalRaw:string; capRaw:string;
  marketHash:Hex; observedAt:number; validUntil:number; sourceBlock:string;
  publicationTransaction:Hex; authorizationTransaction:Hex; marketEvidence:string;
};

export function tokenAmount(value:string, decimals:number) {
  const pattern = new RegExp(`^(?:0|[1-9][0-9]{0,31})(?:\\.[0-9]{1,${decimals}})?$`);
  if (!pattern.test(value)) throw new Error(`Enter a positive amount with at most ${decimals} decimal places.`);
  const amount = parseUnits(value,decimals);
  if (amount <= 0n || amount >= 1n << 128n) throw new Error('Amount is outside the supported range.');
  return amount;
}

export function quoteIntent(vault:Address, borrower:Address, amountRaw:string, timestamp:number) {
  return [
    'Request a Clobell Base Sepolia borrowing quote. This signature only authorizes a quote request.',
    `Vault ${vault.toLowerCase()}`, `Borrower ${borrower.toLowerCase()}`,
    `Test USDC base units ${amountRaw}`, `Request time ${timestamp}`, 'Chain ID 84532',
  ].join('\n');
}
