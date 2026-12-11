# Technical feasibility

Assessed 2026-12-10. Feasibility decisions are narrower than production guarantees.

| Capability | Decision and proof still required |
| --- | --- |
| One NVDAc market | Feasible source path identified: Base RPC, token metadata/multiplier, official feed directory and Aerodrome pool/quoter. Require saved same-block reads and exact denomination verification. |
| Reference pricing | Prefer verified 24/5 NAV with explicit freshness. Do not silently switch to Chainlink 24/7 feeds: those require contact before integration. |
| Coinbase HTTP API | Public/documented, but current local DNS failure blocks access. Use verified onchain fields only where equivalent; missing prospectus/corporate-action history remains missing. |
| Size-dependent liquidation estimate | Quote via verified concentrated-liquidity quoter; an eth_call is an estimate, not an executed trade or guaranteed fill. No real-money trades required. |
| Risk computation | BigInt implementation exists; tests and adapter normalization must establish correctness. Parameters remain experimental. |
| Session/calendar | No verified full exchange calendar integrated at this documentation checkpoint. UNKNOWN is truthful; no weekday-only completion claim. |
| Policy contracts | Registry and non-custodial guard source exists; isolated compilation/testing underway. Deployment is not established by artifacts. |
| Historical evidence | Optional. Actual logs/rounds/archive coverage must be demonstrated before any chart or retrospective calculation ships. |
| Hosting | Single Next app is compatible in principle with conventional Node hosting. Inspect Hatchway setup and actual environment before deployment. |

## Stop conditions

If denomination, issuer multiplier, source freshness or quote validity cannot be established, financial permission is unavailable. If external deployment cannot proceed, keep a tested local artifact and document the unmet public-execution gate. Do not call that competition-ready completion.

Priority: valid one-asset live path → tested policy mapping → real authorized publication → responsive terminal and evidence. Extra assets, lending analytics and historical comparisons must not displace these.
