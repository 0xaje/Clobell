# Security model

Updated 2026-12-10. Experimental, unaudited, non-custodial software. No customer funds may be introduced.

## Trust boundaries

RPC providers, issuer metadata, reference-feed operators and the offchain publisher can be wrong or unavailable. An evidence hash proves commitment, not correctness. An owner controls authorized publishers/assets and emergency mode; deployment operator selection must be disclosed. A reference consumer trusts host-supplied collateral and debt values in identical units. No external lending protocol is automatically protected.

| Threat | Required/current control | Residual risk |
| --- | --- | --- |
| Bad units/corporate actions | Verify decimals, token ordering, raw/UI multiplier and NAV denomination before assessment | Issuer restrictions, seizure, credit risk and delayed metadata remain |
| Stale reference/block | risk.ts rejects missing/future/stale reference and stale blocks; report expiry bounded by input validity | Feed publication time is not underlying-input observation time |
| Sequencer interruption | Engine requires uptime and one-hour recovery grace | RPC and uptime-feed integrity remain trusted |
| Manipulated DEX spot/thin liquidity | Same-block quote for actual quantity; compare to independent normalized reference | Quote is not execution; MEV, routing limits and later price changes remain |
| USDC depeg | Convert using actual USDC/USD; explicit depeg thresholds | Feed lag and issuer redemption risks remain |
| Publisher replay/revocation | Registry sequences, timestamp bounds and epoch invalidation in source | Authorized publisher can still publish dishonest inputs |
| Stale permission | Consumers must use effectivePolicy, not raw latestReport | Host protocols can integrate incorrectly |
| Web/API abuse | Validate amounts, bound calls/timeouts and requests; server-only credentials | Load protection must be verified in deployment, not assumed |
| Dependency/injection | Pin dependencies, retain audit/test output, escape rendered input | A clean package scan is not an audit |

## Explicit tradeoffs

`apps/reference/lib/risk.ts` uses experimental thresholds, not calibrated probabilities. UNKNOWN session currently produces CAUTION when critical inputs are otherwise valid; this is not a verified calendar. Missing critical financial inputs gives UNAVAILABLE. Reopening/protection suppress risk-increasing borrowing. The reference guard does not block repayment/collateral addition and does not implement a liquidation freeze.

## Release gates

Test access control, report expiry, replay, revoked publisher/asset behavior, emergency recovery, amount precision and policy mapping. Verify no double application of haircut between engine and consumer. Store actual command output and distinguish controlled test inputs, fork execution and public-chain transactions. Do not publish keys or request them in chat. Deployment requires authorization and secure credential configuration. No claim of audited security or production readiness is justified.

## Position-bound borrowing guard

The authorized registry publisher commits to the chain ID, consumer address, calling vault, borrower, asset, collateral units and value, debt, policy configuration, cap and evidence digest. The host must pass authoritative current position values and call the guard atomically with debt issuance. The guard applies the lower of the conventional limit and verified cap, also retaining the existing registry haircut and borrowing limit. Expiry, publication authorization and revocation are inherited from the registry. A successful call consumes the commitment. The registry maintains an asset-level report and separate short-lived position authorizations. Two borrowers can hold independent permits. Disabling the asset, revoking the publisher or entering emergency mode invalidates existing permits.

The consumer does not attest quote correctness or cross-chain state. Publishers must verify inputs and reserve operational reports for fresh position-specific evidence. Anvil tests bind historical observations to a local test report. The deployed Base Sepolia reference vault has separate evidence for both the operator run and the December 16 wallet test. The reference vault has no liquidation implementation and must not handle customer funds. [Wallet test receipts](../evidence/test-results/sepolia-wallet-test-2026-12-16.json)
