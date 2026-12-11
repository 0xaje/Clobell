# Clobell

Clobell uses Base mainnet NVDAc market data to compare a collateral-based borrowing limit with executable sale liquidity. A Base Sepolia reference vault enforces approved limits with test collateral and test USDC.

[Wallet-free judge view](https://patrol-latinas-fees-pays.trycloudflare.com/#proof) · [Historical borrowing preview](https://patrol-latinas-fees-pays.trycloudflare.com/borrowing-preview) · [Judge guide](docs/JUDGE_GUIDE.md)

## What judges can verify

**Historical comparison.** At Base mainnet block **68760210**, both requests fit the conventional limit. **9.50 USDC** was the largest verified passing candidate in the tested set. The **12 USDC** request exceeded the configured execution-discount threshold. The full policy returned **`PROTECTION`** and blocked borrowing on the snapshot. The local guard check used a test policy to isolate liquidity-cap enforcement. [Pinned observations](evidence/market-data/borrowing-preview.json)

**Base Sepolia execution.** The test operator deposited **0.05 CLNVDT**, borrowed **0.25 test USDC**, and repaid it to **zero debt** with Hatchway. A separate read-only request for **0.250001 test USDC** returned `LiquidityCapExceeded`. The live borrow required zero stressed collateral sale under its scenario. CLNVDT is project-issued test collateral. [Transaction data](evidence/transactions/base-sepolia-vault.json) · [Independent verification](evidence/test-results/sepolia-vault-live-lifecycle.json)

| Confirmed event | Base Sepolia receipt |
|---|---|
| Policy registry deployment | [Block 70296671](https://sepolia.basescan.org/tx/0x5e05c6bfdb631ac3977e7ebbdfa99abd2b107d51deefe2b6f3b4f3442d3c88c7) |
| Borrowing guard deployment | [Block 70296867](https://sepolia.basescan.org/tx/0x5898b69472c4a1729cadda74fb74fe9ba304bcbfec494153edcd6f8cbd646b14) |
| First risk report | [Block 70298880](https://sepolia.basescan.org/tx/0x0e6d3fae796b5a528d82324194ef3ff3fe805d793aaadd3e1bc72b0055291eda) |
| Test collateral creation | [Block 70324395](https://sepolia.basescan.org/tx/0x5eab0b20bb420fa221bc5d577307651445d4c3073eb8031410d167854f19a03b) |
| Reference vault deployment | [Block 70335392](https://sepolia.basescan.org/tx/0x456be2f60e4e79123be3bbf36da9a34088d5142a8446ce4e325d31579ed0701a) |
| Collateral deposit | [Block 70336168](https://sepolia.basescan.org/tx/0x499bcfaf55d99eb6f34611c7e6d7f87220790f45b11c5363c7a492b43d2b47a8) |
| Borrow | [Block 70348027](https://sepolia.basescan.org/tx/0xf33ace3df004866da98706ef0af60da9e92e5ca33abdc855f2ca0233f8a2e81c) |
| Repayment | [Block 70348504](https://sepolia.basescan.org/tx/0xd391de52dba2db0d9f70390cc0af1eb6e4532ff4544c0dc28ff943294589f2f9) |

## Run and verify locally

Node.js 22 or later is required. The Solidity tests use Foundry Anvil. The browser check uses Chrome, with an optional `CHROME_PATH` override.

```powershell
npm ci
npm --prefix contracts ci
npm test
npm --prefix contracts test
$env:CLOBELL_POLICY_ADDRESS = '0x2790567bCdA65648b89177581A9F95730Ca247dF'
npm run dev
```

In a second terminal, run `node scripts/check-borrowing-browser.mjs` to verify the preview and receipt links in a fresh Chrome profile. The browser check uses `http://127.0.0.1:3000` by default and accepts `CLOBELL_PREVIEW_URL` for other builds. The judge link uses a temporary tunnel. This README accompanies the source and evidence files for the judge build.

## Scope

An authorized publisher supplies evidence from the configured oracle and DEX route. The guard verifies the commitment, position binding and expiry. The test vault has a prefunded reserve and experimental stress settings. A signed deposit, borrow and repayment from the public personal-wallet screen still needs end-to-end verification. [Risk methodology](docs/RISK_METHODOLOGY.md) · [Security model](docs/SECURITY_MODEL.md) · [Contracts](docs/CONTRACTS.md)
