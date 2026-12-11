# Reproduce the borrowing preview

Open the landing page and choose **Try Clobell**. The preview renders without wallet access, testnet tokens, or an account. The single illustrative position has 0.22 NVDAc and 0.50 USDC debt. Only the position and stress parameters are illustrative. The market inputs are Base mainnet observations.

At Base block 68760210, the conventional additional limit is 13.383937 USDC and the largest verified passing candidate is 9.5 USDC, a reduction of 3.883937 USDC. Both candidates satisfy conventional collateral requirements. The 9.5 USDC candidate returns 18.405599 USDC for 0.17430215 NVDAc (16.12% below pre-trade pool spot). The 12 USDC candidate returns 20.356918 USDC for 0.21787768 NVDAc (25.78% below spot) and fails the 20% execution-discount limit.

## Reproduction

1. Run `npx tsx scripts/verify-borrowing-preview.ts 68760210` from the repository. The RPC must support historical eth_call. The verifier preserves the previous historical artifact if a quote cannot be retrieved.
2. Run `npm --prefix contracts test` with Foundry Anvil available. The pinned-data test calls the same Solidity enforcement method a host vault would call. The permitted and reverted decisions are eth_call results. A separate mined Anvil transaction tests one-time evidence consumption. The script never broadcasts to Base.
3. Run `npm run dev` and open `http://127.0.0.1:3000/borrowing-preview`. The page offers the exact JSON source data. Run `node scripts/check-borrowing-browser.mjs` for desktop and mobile keyboard navigation and rendering checks.

Market evidence resides in evidence/market-data/borrowing-preview.json. Local call evidence resides in evidence/test-results/borrowing-preview-local.json. Rerun the contract suite after regenerating the market artifact so the hashes match.

## What is still required for vault deployment

The checkout had a policy registry and a reference guard, with no existing lending vault or Sepolia deployment. The guard now exposes state-bound enforcement for direct host-vault integration. Actual borrowing, repayments and top-ups require an authorized deployment and a vault that provides its own position accounting. Tests establish that the guard never blocks the risk-reducing actions; they do not demonstrate actual repayment or deposit execution. The demonstration is historical and cannot serve as operational authorization.
