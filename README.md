<p align="center">
  <img src="apps/web/public/brand/clobell-logo-reversed.svg" alt="Clobell" height="64" />
</p>

<p align="center"><strong>The market closes. DeFi doesn’t.</strong><br/>
A market-session-aware risk engine and price feed for Coinbase tokenized stocks on Base.</p>

---

**Judge demo** · [Clobell](https://clobell.xyz) · [Public Developer documentation](https://clobell.xyz/developers) · [Public Evidence](https://clobell.xyz/evidence) · [Wallet-free borrowing preview](https://clobell.xyz/vault#preview)

The public reference Vault shows four transaction fields and Base Sepolia balances. Use Connect Wallet in the header to read balances for your account. Deposit, borrow, repay, and withdraw transactions are restricted to the private Base Sepolia preview. [Public reference Vault](https://clobell.xyz/vault#actions)

Coinbase’s tokenized stocks (TSLAc, NVDAc, AAPLc and more) trade on Base around the clock, but the Chainlink reference feeds they track publish **24/5**. From Friday 20:00 ET to Sunday 20:00 ET, and on exchange holidays, the reference holds its last value. In that window, the only live prices are thin on-chain pools.

A lending market that reads those pools will liquidate on whatever a single trader prints. One that reads the frozen feed will keep lending at Friday’s price through a real crash. **Clobell sits between the two** and tells the market how much of what the pools say it should act on right now.

## What it does

- **Uses the official reference while it is live.** Freshness is checked against a built-in NYSE calendar, the feed heartbeat and the Base sequencer.
- **Switches to a guarded estimate when the reference freezes.** It takes a liquidity-weighted TWAP across Aerodrome Slipstream and Uniswap v3 pools, capped relative to the last official price by a band that widens with the square root of time closed.
- **Calculates a confidence band.** The risk-engine contracts and simulator use the lower edge for borrowing and the upper edge for band-gated liquidation.
- **Evaluates manipulation signals.** Spot-vs-TWAP jumps, pulled liquidity and disagreement between thin venues contribute to the assessment. The Solidity engine can use checkpoints to evaluate whether a move has persisted for four hours.
- **Runs a four-state machine** (`NORMAL`, `CAUTION`, `PROTECTION`, `REOPENING`). Each state maps to actions: borrows, withdrawals, standard or band-gated liquidations, or **pause liquidations**, plus an LTV haircut.
- **Sizes the Monday gap** before it happens: σ over the closure, plus P95 and P99 downside.

The same maths runs in TypeScript (`@clobell/sdk`) and Solidity (`ClobellRiskEngine`).

## On chain today

The policy registry, borrowing guard, and reference vault are deployed on **Base Sepolia (84532)**. An authorized publisher posts expiring, sequence-checked risk reports that commit to market evidence. The guard enforces the published policy. A test operator confirmed a deposit, borrow, and repayment using Base mainnet market evidence.

| Contract | Address |
|---|---|
| `ClobellPolicyRegistry` | [`0x2790567bCdA65648b89177581A9F95730Ca247dF`](https://sepolia.basescan.org/address/0x2790567bCdA65648b89177581A9F95730Ca247dF) |
| `ClobellPolicyConsumer` (borrowing guard) | [`0x4AF9Fc72A81674bB2E86678906B49DB007EF22De`](https://sepolia.basescan.org/address/0x4AF9Fc72A81674bB2E86678906B49DB007EF22De) |
| `ClobellReferenceVault` | [`0xEb7897b13019c41311f520025E6B18c67de4e73D`](https://sepolia.basescan.org/address/0xEb7897b13019c41311f520025E6B18c67de4e73D) |
| `ClobellSepoliaDemo` (operator) | [`0x0F8E29b86159c363878A06EA98cCEFd1177DD1F9`](https://sepolia.basescan.org/address/0x0F8E29b86159c363878A06EA98cCEFd1177DD1F9) |

- A first NVDAc report published `PROTECTION` with 0% borrowing: a 1 NVDAc sale quoted 23.93 USDC against a $124.84 reference.
- The operator [deposited CLNVDT](https://sepolia.basescan.org/tx/0x499bcfaf55d99eb6f34611c7e6d7f87220790f45b11c5363c7a492b43d2b47a8) and [borrowed 0.25 test USDC](https://sepolia.basescan.org/tx/0xf33ace3df004866da98706ef0af60da9e92e5ca33abdc855f2ca0233f8a2e81c) under a newer `CAUTION` report and the published cap. It required no stressed collateral sale. The loan-to-value limit was 3.155315 USDC. A separate read-only call for 0.250001 USDC returned `LiquidityCapExceeded`.
- The loan was repaid in full ([tx](https://sepolia.basescan.org/tx/0xd391de52dba2db0d9f70390cc0af1eb6e4532ff4544c0dc28ff943294589f2f9)).
- On December 16, 2026, a connected wallet in the private preview deposited 0.05 CLNVDT, borrowed and repaid 0.25 test USDC, then withdrew the full 0.05 CLNVDT. The final vault position had zero debt and zero deposited collateral. [Confirmed receipts and final balances](evidence/test-results/sepolia-wallet-test-2026-12-16.json)
- In the separate historical NVDAc comparison, 9.50 USDC was the largest tested candidate that passed the liquidity check. The 12 USDC request failed that check, and the full `PROTECTION` policy blocked both.
- The registry's runtime bytecode matches a fresh compile of `contracts/src` byte for byte. The other three match in every executable byte; only immutables and the metadata hash differ.

The [public Evidence page](https://clobell.xyz/evidence) links to the confirmed transactions, live registry read, and evidence JSON. The [judge guide](docs/JUDGE_GUIDE.md) walks through verification.

So Clobell can be consumed two ways: **compute on chain** with `ClobellRiskEngine` (reads the feeds and pools itself; tested, Sepolia deploy pending), or **publish and verify** with `ClobellPolicyRegistry` (an authorized publisher posts reports; deployed).

## Repository

| Path | What |
|---|---|
| `packages/sdk` | Pure engine (`computeRiskReport`, `computeReopeningRisk`), NYSE 24/5 calendar, Base mainnet readers (feeds, pools, depth, quotes, sequencer), typed on-chain client, and a scenario simulator. Vitest. |
| `contracts/contracts` | `ClobellRiskEngine`, `MarketCalendar`, a concentrated-liquidity price source, Morpho Blue and AggregatorV3 adapters, and a demo `ClobellLendingVault` with three pricing modes. Hardhat 3. Includes a deploy script and a mainnet-mirror keeper. |
| `contracts/src` | The deployed policy stack: `ClobellPolicyRegistry`, `ClobellPolicyConsumer`, `ClobellReferenceVault`, `ClobellSepoliaDemo`. solc 0.8.39 via `scripts/compile.mjs`, tests on Anvil, deployment records in `contracts/deployments`. |
| `apps/web` | Next.js app: landing page, Risk Terminal, Weekend Gap Lab, Scenario Lab, demo Vault, developer docs, methodology and brand kit. |
| `apps/reference` | The first Clobell app, kept as a workspace: the scripts that pinned the market evidence, its tests, and the publisher-backed `/api/vault-quote` route that authorizes live borrows from the reference vault. |
| `evidence` | Records of every deployment, transaction, pinned market read and verification run. |
| `docs` | Judge guide, architecture, contracts, security model, decision log, submission checklist. |
| `research` | Background research and verified sources. |

## The app

| Route | |
|---|---|
| `/` | The story, the live week dial, the real worst weekend per asset, the engine flow with live values. |
| `/terminal` | Live risk state for each core asset: estimate on a band gauge, scores, recommended actions, reopening risk, venues with exclusion reasons, all 16 flags, and full provenance (feed round, block, token, sequencer). |
| `/gaps` | Real closures replayed through the engine from archived Chainlink rounds and pool samples, with error against the reopen print for pool, Clobell and frozen. |
| `/simulator` | Five controlled weekends (normal, thin, manipulation, crash, Monday gap) with sliders. Naive, frozen and Clobell vaults on the same path, scored against the hidden fundamental. |
| `/vault` | Read-only Base Sepolia reference vault, wallet-free historical borrowing comparison, confirmed deposit, borrow and repayment receipts, and a position sandbox. The three-mode risk-engine vault contracts are tested locally and await testnet deployment. |
| `/evidence` | A live read of the Sepolia registry, every lifecycle transaction, the bytecode checks, a real/recorded/simulated matrix and the record files. |
| `/developers` | SDK and Solidity quickstart, Risk API, state, action, flag and parameter tables, addresses. |
| `/methodology` | Every formula, the ordered state rules, and the backtest with an honest reading. |
| `/brand` | Logo files, colours, type, voice. |
| `/api/snapshot` | JSON snapshot of the live engine output (cached for 45 s). |

Live equity market data uses Base mainnet (8453). Reference-vault balances and registry reads use Base Sepolia (84532). The Scenario Lab and position sandbox are labelled simulations. Missing data is shown as unavailable.

## Run it

Requires Node 22+.

```bash
npm ci
npm run dev            # http://localhost:3000
```

There are no required keys. The app reads `https://mainnet.base.org` by default; set `BASE_RPC_URL` for a faster or private endpoint. Copy `.env.example` to `apps/web/.env.local` for optional settings.

```bash
npm test               # SDK (vitest) + contracts (hardhat)
npm run test:reference # first app's vitest suite
npm run test:policy    # policy contracts on Anvil (needs Foundry's anvil on PATH)
npm run typecheck
npm run build
```

### Hosting (Vercel)

Import the repository with **Root Directory** at the repository root. The checked-in `vercel.json` builds `apps/web` and makes the repository evidence available to it. Set `NEXT_PUBLIC_SITE_URL` to the public origin for canonical and share URLs. The live readers default to public Base endpoints and can use `BASE_RPC_URL` and `BASE_SEPOLIA_RPC_URL` if configured. The restricted wallet preview uses separate publisher settings.

### Contracts on Base Sepolia

```bash
cd contracts
npx hardhat keystore set BASE_SEPOLIA_PRIVATE_KEY        # once; stored encrypted, never in .env
npx hardhat run scripts/deploy.ts --network baseSepolia  # prints NEXT_PUBLIC_CLOBELL_* lines
npx hardhat run scripts/keeper.ts --network baseSepolia  # mirror live TSLAc inputs + checkpoint
```

Paste the printed lines into `apps/web/.env.local`, and the Vault page and docs switch to the deployed addresses.

The policy stack is already deployed. To check it against this source, or to redeploy it through a Hatchway wallet bridge (see [docs/CONTRACTS.md](docs/CONTRACTS.md)):

```bash
npm run verify:policy:bytecode -w @clobell/contracts   # read-only; writes evidence/source-verification/
npm run deploy:policy:sepolia -w @clobell/contracts
```

### Regenerating data

```bash
npm run gaps -w @clobell/web     # re-sample recent weekends into src/data/gaps.json (slow, ~3 min/asset)
node apps/web/scripts/gen-abis.cjs
node apps/web/scripts/build-brand.cjs <bricolage-latin.woff2>
```

## Integrate

```solidity
(uint256 borrowPrice, uint256 liquidationPrice, uint8 actions, uint16 haircutBps)
    = clobell.getPolicyPrices(stock);
// actions & 1  → borrows allowed      actions & 16 → liquidations paused
// liquidationPrice == 0 while paused
```

```ts
import { ClobellClient, createBaseClient } from '@clobell/sdk/onchain';
const clobell = new ClobellClient(createBaseClient(), ENGINE);
await clobell.getMarketState(TSLAc);        // 'NORMAL' | 'CAUTION' | 'PROTECTION' | 'REOPENING'
await clobell.getRecommendedActions(TSLAc); // { allowBorrow, ..., pauseLiquidations, ltvHaircutBps }
```

The full reference is at `/developers`.

## Limits

- Hackathon code, **not audited**. Don’t secure real funds with it.
- The policy registry trusts its publisher. Its evidence hash commits to the inputs but doesn't prove them, and a Sepolia contract can't verify Base mainnet state. The reference vault has no interest or liquidation logic and uses test tokens only.
- Depth is in-range concentrated liquidity within ±2%. It can’t see off-chain liquidity or orders that will arrive at the open.
- The engine doesn’t know about news. It follows real weekend moves at the speed the cap allows.
- A paused market can’t clear a position that really is underwater. The cap, the sustained-move path and band-gated reopening bound that risk; they don’t remove it.
- Chainlink’s 24/7 smoothed stock feeds are shown for comparison only. Chainlink asks integrators to contact them before consuming those.

Base, Coinbase, Chainlink, Aerodrome, Uniswap and Morpho are named only as systems Clobell reads from or is designed to work with. Clobell is not affiliated with or endorsed by any of them.

Built for Base’s **Stocks Maxxing Season**: Programmable Stock Markets.
