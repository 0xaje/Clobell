# Clobell judge guide

Use these links to review the demo without GitHub access or a connected wallet. [Clobell](https://clobell.xyz) · [Developer documentation](https://clobell.xyz/developers) · [Evidence](https://clobell.xyz/evidence)

1. Open Evidence for the Base Sepolia registry read, confirmed transaction links, bytecode checks, and downloadable JSON. [Evidence](https://clobell.xyz/evidence)
2. Compare the conventional loan-to-value limit and the largest tested passing liquidity candidate. This uses pinned Base mainnet observations and an illustrative position. The separate Solidity guard calls ran on local Anvil. The snapshot cannot authorize new borrowing. [Wallet-free borrowing preview](https://clobell.xyz/vault#preview)
3. Open the public reference Vault to see the balance layout and four action fields. Connecting through the header lets you read your account's balances. Public transaction submission is disabled. [Reference Vault](https://clobell.xyz/vault#actions)
4. Explore the live risk engine and labelled weekend simulations. [Terminal](https://clobell.xyz/terminal) · [Scenario Lab](https://clobell.xyz/simulator)

The Risk Terminal describes asset-level market conditions. The NVDAc position calculator uses a proposed collateral amount, existing debt and requested borrow to evaluate the position under the private service's policy rules. The calculator returns the conventional limit, liquidity result and policy decision for a specific Base block. The private preview also checks wallet, vault reserve and short-lived onchain authorization before issuing a borrow.

The calculator batches contract reads at the same Base block and skips optional issuer HTTP metadata. If the primary RPC cannot supply a complete snapshot, the public calculator can retry the snapshot through dRPC and reports which provider supplied the data. Stressed-sale quotes must still match the original block hash. If a required source remains unavailable or the NVDAc reference is more than 60 minutes old, the calculator reports the unavailable source or last update. The historical comparison remains available with its original block and policy decision.

## What to verify

- The [pinned market evidence](../evidence/market-data/borrowing-preview.json) shows a liquidity pass at 9.50 USDC and a liquidity failure at 12 USDC. The full policy returned `PROTECTION` and blocked borrowing at that snapshot. The [local guard checks](../evidence/test-results/borrowing-preview-local.json) used a permissive test policy to isolate cap enforcement. The preview documents the 50% stress decline, 70% liquidation threshold, 10% bonus, 100% close factor and 20% maximum execution discount.
- The [first Base Sepolia report](../evidence/transactions/base-sepolia-first-risk-report.json) was confirmed in a transaction and subsequently expired. The recorded evidence includes the transaction, source block, observation time and expiry. The [registry and consumer deployment](../evidence/deployments/base-sepolia-registry-consumer.json) records both addresses.
- The test vault uses [project-issued CLNVDT](../evidence/transactions/base-sepolia-test-collateral.json) without an equity claim and Circle's Base Sepolia test USDC. The scenario treats one CLNVDT unit as one NVDAc unit when applying the verified Base mainnet market inputs. There is no conversion or redemption mechanism. Deployment and lifecycle steps appear as confirmed evidence when a receipt and state checks are recorded. A rejected read-only call has a block, calldata and returned error selector. It has no transaction hash.
- The operator deposited test collateral, borrowed 0.25 test USDC, and repaid it in full. The repayment left zero debt. A separate read-only request for 0.250001 test USDC returned `LiquidityCapExceeded`. [Confirmed transactions](https://clobell.xyz/evidence#lifecycle) · [Independent lifecycle verification](https://clobell.xyz/evidence/records/sepolia-vault-live-lifecycle.json)

## How the test vault works

The wallet operator approves a CLNVDT deposit and funds the test USDC reserve through Hatchway on Base Sepolia. A single-operator contract publishes the fresh asset report and position commitment and calls the existing vault guard in one transaction. Publication and borrowing revert together if the guard rejects the request. Combining the steps preserves the original 30-second freshness limit. The registry owner must authorize the operator contract as a publisher. The owner can revoke that role or activate the existing emergency controls.

The publisher is trusted to supply authentic mainnet market inputs and the USDC-denominated collateral value. Use the market evidence payload and its onchain hash to check the exact inputs. The operational cap applies to the largest tested passing size under the current policy. A read-only rejection above that cap proves enforcement of the registered cap. The separate historical preview includes an observation where the larger request missed the configured liquidity threshold.

This experimental integration has a prefunded test reserve, no interest or liquidation implementation and no external lending protocol integration. The reserve stays in the test vault after repayment. The operator can withdraw the deposited test collateral after debt reaches zero. Anyone can review the evidence without holding either token.

## Restricted personal-wallet test on Base Sepolia

On December 16, 2026, the signed wallet test in the private preview confirmed a 0.05 CLNVDT deposit, a 0.25 test-USDC borrow and repayment, and a 0.05 CLNVDT withdrawal. The final position showed zero deposited collateral and zero debt. The public site shows read-only balances and receipts from the earlier operator test. The three-mode risk-engine vaults are tested locally and still await testnet deployment. [December 16 wallet receipts](../evidence/test-results/sepolia-wallet-test-2026-12-16.json)

Open **Vault**, then choose **Connect Wallet** and switch to Base Sepolia. The position is keyed to the account selected in the browser wallet. Deposit and repayment request an exact token allowance when needed. The wallet signs each vault write and the app links the actual receipt. A CLNVDT balance is required to open a position. CLNVDT supply is capped at one test unit, issued to the operator; a user needs a test transfer before depositing.

Borrowing uses a signed quote request and the same market, liquidity and vault rules demonstrated above. A separate authorized testnet publisher publishes the asset report and position commitment. It uses a small Sepolia gas allowance and holds no borrower funds; the borrower sends their own vault transaction. The report and commitment expire using the original market observation. Stale sources, restricted policy, changed positions and exhausted reserve block borrowing. Repayment and collateral additions use direct vault calls.

During the first borrow attempt, both publisher transactions succeeded onchain, but the quote service failed to confirm them and left a publication lock. The preview was updated to poll both receipts directly within the existing quote deadline. The lock was cleared after verifying the two receipts and checking that the publisher had no pending nonce. The successful wallet test used the repaired preview.

## Lending-team validation

A pilot can use anonymized positions supplied by one lending team. At the same Base block, record each position's collateral, existing debt and proposed borrow, then compare the team's current policy with Clobell's conventional limit, stressed sale and policy decision. Include a request that needs no sale under stress, a request that requires a sale, and a stale-feed case. Review any disagreement with the team before proposing policy changes. Record the inputs, block, configuration and agreed outcomes so the comparison can be repeated.

## Reproduce

From the repository root, `npm test` runs the SDK and risk-engine contract tests, `npm run test:reference` the first app’s tests, and `npm run test:policy` the policy contract tests on Anvil. `npm run verify:policy:bytecode -w @clobell/contracts` re-checks the deployed bytecode. `apps/reference/scripts/check-borrowing-browser.mjs` verifies the landing navigation and keyboard access to the no-wallet preview at desktop and mobile sizes. Set `CLOBELL_PREVIEW_URL` to the running app. The app's evidence JSON records Base Sepolia runs from `contracts/scripts/sepolia-demo.mjs`, whose write actions require approval in the connected Hatchway wallet.
