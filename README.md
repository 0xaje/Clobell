<p align="center">
  <img src="apps/web/public/brand/clobell-logo-reversed.svg" alt="Clobell" height="64" />
</p>

<p align="center"><strong>The market closes. DeFi doesn’t.</strong><br/>
A market-session-aware risk engine and price feed for Coinbase tokenized stocks on Base.</p>

---

Coinbase’s tokenized stocks (TSLAc, NVDAc, AAPLc and more) trade on Base around the clock, but the Chainlink reference feeds they track publish **24/5**. From Friday 20:00 ET to Sunday 20:00 ET, and on exchange holidays, the reference holds its last value. In that window, the only live prices are thin on-chain pools.

A lending market that reads those pools will liquidate on whatever a single trader prints. One that reads the frozen feed will keep lending at Friday’s price through a real crash. **Clobell sits between the two** and tells the market how much of what the pools say it should act on right now.

## What it does

- **Uses the official reference while it is live.** Freshness is checked against a built-in NYSE calendar, the feed heartbeat and the Base sequencer.
- **Switches to a guarded estimate when the reference freezes.** It takes a liquidity-weighted TWAP across Aerodrome Slipstream and Uniswap v3 pools, capped relative to the last official price by a band that widens with the square root of time closed.
- **Publishes a confidence band.** Markets borrow against the lower edge and liquidate only past the upper.
- **Separates manipulation from real moves.** Spot-vs-TWAP jumps, pulled liquidity and thin venues disagreeing count as evidence of manipulation. A move counts as real once it has held for four hours, recorded in on-chain checkpoints.
- **Runs a four-state machine** (`NORMAL`, `CAUTION`, `PROTECTION`, `REOPENING`). Each state maps to actions: borrows, withdrawals, standard or band-gated liquidations, or **pause liquidations**, plus an LTV haircut.
- **Sizes the Monday gap** before it happens: σ over the closure, plus P95 and P99 downside.

The same maths runs in TypeScript (`@clobell/sdk`) and Solidity (`ClobellRiskEngine`).

## Repository

| Path | What |
|---|---|
| `packages/sdk` | Pure engine (`computeRiskReport`, `computeReopeningRisk`), NYSE 24/5 calendar, Base mainnet readers (feeds, pools, depth, quotes, sequencer), typed on-chain client, and a scenario simulator. Vitest. |
| `contracts` | `ClobellRiskEngine`, `MarketCalendar`, a concentrated-liquidity price source, Morpho Blue and AggregatorV3 adapters, and a demo `ClobellLendingVault` with three pricing modes. Hardhat 3. Includes a deploy script and a mainnet-mirror keeper. |
| `apps/web` | Next.js app: landing page, Risk Terminal, Weekend Gap Lab, Scenario Lab, demo Vault, developer docs, methodology and brand kit. |
| `research` | Background research and verified sources. |

## The app

| Route | |
|---|---|
| `/` | The story, the live week dial, the real worst weekend per asset, the engine flow with live values. |
| `/terminal` | Live risk state for each core asset: estimate on a band gauge, scores, recommended actions, reopening risk, venues with exclusion reasons, all 16 flags, and full provenance (feed round, block, token, sequencer). |
| `/gaps` | Real closures replayed through the engine from archived Chainlink rounds and pool samples, with error against the reopen print for pool, Clobell and frozen. |
| `/simulator` | Five controlled weekends (normal, thin, manipulation, crash, Monday gap) with sliders. Naive, frozen and Clobell vaults on the same path, scored against the hidden fundamental. |
| `/vault` | The demo vault on Base Sepolia via wagmi (faucet, deposit, borrow, repay, withdraw, live quote and health), plus a position sandbox. |
| `/developers` | SDK and Solidity quickstart, Risk API, state, action, flag and parameter tables, addresses. |
| `/methodology` | Every formula, the ordered state rules, and the backtest with an honest reading. |
| `/brand` | Logo files, colours, type, voice. |
| `/api/snapshot` | JSON snapshot of the live engine output (cached for 45 s). |

All live numbers come from Base mainnet at a recorded block. Anything synthetic (the Scenario Lab, the position sandbox) is labelled as a simulation. Data that can’t be read is shown as unavailable, never filled in.

## Run it

Requires Node 22+.

```bash
npm install
npm run dev            # http://localhost:3000
```

There are no required keys. The app reads `https://mainnet.base.org` by default; set `BASE_RPC_URL` for a faster or private endpoint. Copy `.env.example` to `apps/web/.env.local` for optional settings.

```bash
npm test               # SDK (vitest) + contracts (hardhat)
npm run typecheck
npm run build
```

### Contracts on Base Sepolia

```bash
cd contracts
npx hardhat keystore set BASE_SEPOLIA_PRIVATE_KEY        # once; stored encrypted, never in .env
npx hardhat run scripts/deploy.ts --network baseSepolia  # prints NEXT_PUBLIC_CLOBELL_* lines
npx hardhat run scripts/keeper.ts --network baseSepolia  # mirror live TSLAc inputs + checkpoint
```

Paste the printed lines into `apps/web/.env.local`, and the Vault page and docs switch to the deployed addresses.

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
- Depth is in-range concentrated liquidity within ±2%. It can’t see off-chain liquidity or orders that will arrive at the open.
- The engine doesn’t know about news. It follows real weekend moves at the speed the cap allows.
- A paused market can’t clear a position that really is underwater. The cap, the sustained-move path and band-gated reopening bound that risk; they don’t remove it.
- Chainlink’s 24/7 smoothed stock feeds are shown for comparison only. Chainlink asks integrators to contact them before consuming those.

Base, Coinbase, Chainlink, Aerodrome, Uniswap and Morpho are named only as systems Clobell reads from or is designed to work with. Clobell is not affiliated with or endorsed by any of them.

Built for Base’s **Stocks Maxxing Season**: Programmable Stock Markets.
