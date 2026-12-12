# Integration notes: `integrate/main` → `main`

Paste-ready description for the pull request that makes `integrate/main` the new `main`.

## Summary

Merges the two parallel builds into one product:

- **`feat/clobell-v1`** gives the front end (landing, Risk Terminal, Gap Lab, Scenario Lab, Vault, Developers, Methodology, Brand), the TypeScript SDK and the Hardhat risk-engine contracts.
- **`codex/clobell-build`** gives the deployed Base Sepolia policy stack (registry, borrowing guard, reference vault, operator), the `evidence/` records and the judge docs.

The merge is a real merge commit, so both histories are kept.

## Layout changes

| Before | After |
|---|---|
| Teammate's Next.js app at the repo root | `apps/reference` (`@clobell/reference`), scripts and tests intact; evidence paths point at the root `evidence/` |
| Policy contracts in `contracts/src`, compiled to `contracts/artifacts` | Same sources; compiled to `contracts/policy-artifacts` so Hardhat's `artifacts/` is never shared |
| `npm --prefix contracts test` (Anvil) | `npm run test:policy` |
| `npm run deploy:sepolia` / `publish:sepolia` (policy) | `deploy:policy:sepolia` / `publish:policy:sepolia` in `@clobell/contracts` |
| Separate lockfiles | One root lockfile; `ws`/`tmp` overrides at the root |

## New in the product app

- **`/evidence`**:
  - reads `effectivePolicy` and `latestReport` from the deployed registry live (revalidated every 60 s);
  - lists the ten lifecycle transactions and the read-only `LiquidityCapExceeded` rejection;
  - shows a contracts table with bytecode results, a real/recorded/simulated matrix, the record files, and a share image.
- **`/vault`**: the pinned-block borrowing preview (13.38 USDC from the LTV rule vs a 9.50 USDC liquidity-checked cap at Base block 68,760,210) and the policy vault's deposit, borrow and repay receipts. Wording was tightened by the teammate in `90dd942`: the confirmed borrow needed no stressed collateral sale, and the read-only rejection shows the published cap is enforced.
- **Landing**: an "Already on chain" section.
- **FAQ, footer and integrations copy**: says exactly what is deployed.
- **Developers**: lists the deployed policy contracts.
- **`contracts/scripts/verify-bytecode.mjs`**: compares deployed runtime code with a fresh compile and records the result in `evidence/source-verification/`.

## Accessibility and polish

- Text colours meet WCAG AA (4.5:1) in both themes. "Faint" text was at 2.6–2.9:1; in light mode, ember, green and amber text were also below 4.5:1.
- Escape closes the mobile menu. The menu scrolls on short screens, and its button is wired with `aria-controls`.
- The current page is marked with `aria-current`.
- The header fits at 320 px, so the Connect button becomes icon-only below 360 px. Every page fits at 320 px with no horizontal scroll.
- Terminal asset buttons sit in one row on phones and expose `aria-pressed`.
- Heading order is fixed on `/gaps`.

## Checked

- Typecheck: web, SDK and reference app.
- Tests: SDK (24), Hardhat (10), reference vitest (29).
- Production builds of `apps/web` and `apps/reference`.
- Browser checks at desktop, 375 px and 320 px, in dark and light themes.
- Live reads from Base Sepolia: the lifecycle receipts all returned `success`. Registry bytecode matches the source byte for byte; the guard, vault and operator match in every executable byte, with only immutables and the metadata hash differing.

## Not done / known limits

- The policy Anvil suite (`npm run test:policy`) has not been re-run after the merge. It needs Foundry's `anvil`.
- The risk-engine contracts and three-mode demo vault are not deployed; they need the deployer key set through the Hardhat keystore.
- Live borrowing from the reference vault needs the publisher key on the server running `apps/reference`. The product app only shows the recorded cycle.
- The last registry report has expired, so `/evidence` shows `UNAVAILABLE` (fail-closed) until a new report is published.
- Evidence-file links are pinned to commit `52b1feb` (teammate's change), so they resolve before and after the merge.
