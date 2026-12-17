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

## Registry and policy guard deployed

On 11 December 2026, Hatchway deployed the policy registry and the policy guard to Base Sepolia (chain ID 84532), authorized the connected publisher, and enabled the Base Mainnet NVDAc asset identifier. All four receipts and both runtime bytecodes were verified against the Base Sepolia RPC. See [deployment verification](../evidence/deployments/base-sepolia-registry-consumer.json).

The registry accepted the first NVDAc risk report at Base Sepolia block 70298880. It recorded PROTECTION from fresh Base Mainnet block 68956217. The local policy page displayed the confirmed report and its expiry status. At that checkpoint, the reference vault was still local. See [first risk report verification](../evidence/transactions/base-sepolia-first-risk-report.json).

## Judge navigation and public evidence

The primary navigation includes Borrowing preview and Onchain policy. Try Clobell opens the historical borrowing demo without a wallet. The policy page exposes deployment and lifecycle evidence as confirmed state becomes available.

The project issued one capped unit of CLNVDT test collateral through the Base B20 factory on Base Sepolia. The [creation transaction](https://sepolia.basescan.org/tx/0x5eab0b20bb420fa221bc5d577307651445d4c3073eb8031410d167854f19a03b) confirmed at block 70324395. The token has eight decimals and no equity claim. The vault's market evidence refers to verified Base mainnet NVDAc.

See the [judge guide](JUDGE_GUIDE.md) for the verification path, risk assumptions and study limitations.

The Sepolia reference vault and its single-operator proof contract passed the local lifecycle tests. The first two Hatchway deployment requests timed out. A public Base Sepolia check at block 70329107 found no deployment from either request.

## Confirmed Base Sepolia vault and collateral

The retried Hatchway deployment confirmed at block 70335392. A deposit of 0.05 CLNVDT confirmed at block 70336168, and the vault received 0.50 test USDC for borrowing. The [vault evidence file](../evidence/transactions/base-sepolia-vault.json) records these actual events.

The public Vault page reads wallet positions on Base Sepolia. The restricted preview requests wallet approval for transaction writes and uses a separate registry publisher for market and position authorizations. Borrowing preflight blocks when the NVDAc reference exceeds its one-hour freshness limit. The December 16 post-submission wallet test confirmed deposit, borrow, repayment and withdrawal. [Wallet test receipts](../evidence/test-results/sepolia-wallet-test-2026-12-16.json)

## Confirmed Base Sepolia borrowing and repayment

After the NVDAc reference refreshed, the Hatchway operator borrowed 0.25 test USDC in block 70348027 using market evidence from Base mainnet block 69005370. The borrow mined five seconds before the report expired. The same position repaid 0.25 test USDC in block 70348504, leaving zero debt and restoring the reserve to 0.50 test USDC. A separate read-only call for 0.250001 test USDC reproduced `LiquidityCapExceeded` at its pinned Sepolia block.

Both successful receipts appear under **Verify the evidence** on the public landing page and in the [vault evidence](../evidence/transactions/base-sepolia-vault.json). The [independent lifecycle verification](../evidence/test-results/sepolia-vault-live-lifecycle.json) records the receipt, balance and read-only checks.

## December 11 integration into one product

The branches `codex/clobell-build` and `feat/clobell-v1` were merged on `integrate/main`. `apps/web` is the product front end. This branch's original Next.js app now lives in `apps/reference` with its scripts and tests intact; its evidence paths resolve to the repository-root `evidence/` folder. `contracts/` holds both stacks: the Hardhat risk engine and three-mode demo vault in `contracts/contracts`, and this branch's policy registry, guard, reference vault and operator in `contracts/src`.

The product app gained an Evidence page. It reads the deployed registry live on Base Sepolia and lists every lifecycle transaction from the records above. The Vault page shows the pinned-block borrowing preview. A new read-only script, `contracts/scripts/verify-bytecode.mjs`, compared the deployed runtime bytecode with a fresh solc 0.8.39 compile and recorded [the result](../evidence/source-verification/sepolia-bytecode-match.json). The registry matches byte for byte. The guard, vault and operator match in every executable byte; only immutables and the metadata hash differ. All five lifecycle receipts were re-fetched from the Base Sepolia RPC and returned `success`.

After the merge: SDK tests (24), Hardhat tests (10) and the reference app's vitest suite (29) pass, and both apps typecheck. The policy Anvil suite was not run in that environment because Foundry was not installed. The risk-engine contracts and three-mode vault are still undeployed; they need the deployer key set through the Hardhat keystore.
