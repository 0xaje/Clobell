# Reproduce the borrowing preview

Open **Vault** and go to **Borrowing preview** (`/vault#preview`). The preview renders without wallet access, testnet tokens, or an account. The single illustrative position has 0.22 NVDAc and 0.50 USDC debt. Only the position and stress parameters are illustrative. The market inputs are Base mainnet observations.

At Base block 68760210, the conventional additional limit is 13.383937 USDC and the largest verified passing candidate is 9.5 USDC, a reduction of 3.883937 USDC. Both candidates satisfy conventional collateral requirements. The 9.5 USDC candidate returns 18.405599 USDC for 0.17430215 NVDAc (16.12% below pre-trade pool spot). The 12 USDC candidate returns 20.356918 USDC for 0.21787768 NVDAc (25.78% below spot) and fails the 20% execution-discount limit.

## Reproduction

1. Run `npx tsx scripts/verify-borrowing-preview.ts 68760210` from `apps/reference`. The RPC must support historical eth_call. The verifier preserves the previous historical artifact if a quote cannot be retrieved.
2. Run `npm run test:policy` from the repository root with Foundry Anvil available. The pinned-data test calls the same Solidity enforcement method a host vault would call. The permitted and reverted decisions are eth_call results. A separate mined Anvil transaction tests one-time evidence consumption. The script never broadcasts to Base.
3. Run `npm run dev` and open `http://localhost:3000/vault#preview`; every number there is read from the market artifact. The original standalone page still runs with `npm run dev:reference` at `http://127.0.0.1:3000/borrowing-preview`, and `node scripts/check-borrowing-browser.mjs` (from `apps/reference`) checks it at desktop and mobile sizes.

Market evidence resides in evidence/market-data/borrowing-preview.json. Local call evidence resides in evidence/test-results/borrowing-preview-local.json. Rerun the contract suite after regenerating the market artifact so the hashes match.

## What is still required for vault deployment

The historical cases above still show the original guard calls. The separate [reference vault integration](CONTRACTS.md#reference-vault-and-independent-position-authorization) now executes borrowing, repayments and deposits on local Anvil using controlled test tokens. A public release still requires verified Base Sepolia collateral, an authorized deployment and fresh observable position evidence. This historical demonstration cannot authorize borrowing.
