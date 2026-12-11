# Execution status

Started 2026-12-10. Branch codex/clobell-build. Baseline contains AGENTS.md only; no application to preserve.

- Gate 0: Windows PowerShell; Node/npm/Git/Chrome/Hallmark available; Foundry and solc absent from PATH. No matching RPC/deployment credential environment variables detected (values not inspected).
- Competition research: underway; official deadline timezone conflict under investigation; use earlier UTC deadline.
- Infrastructure verification: underway. Candidate addresses are not yet production configuration.
- Contracts: implementation and tests underway in independent workstream.
- App: pending verified source selection; no fabricated data permitted.
- Deployment: Hatchway preferred. External publication and chain deployment require user authorization after concrete tested artifacts exist.

Plan: verify one asset and executable DEX source; implement typed real adapters and conservative deterministic policy; validate contracts; build Hallmark terminal; integration/security/browser/build checks; accurate evidence and deployment preparation; submission package.

## December 11 borrowing preview

Implemented no-wallet landing entry, pinned market observations and position-bound consumer enforcement. Read docs/BORROWING_PREVIEW.md for exact evidence and reproduction. Existing checkout has no funded vault or Sepolia deployment. Live deployment and public transaction evidence remain open.

### Vault connection

Added a testnet-only reference vault, independent position authorizations and a publisher path that uses the guard's exact commitment. No verified Base Sepolia NVDAc collateral asset or activated Hatchway wallet is recorded. The lending contract has no interest or liquidation implementation. Keep the existing borrowing preview labeled historical and the test setup explicitly local until public receipts are available.
