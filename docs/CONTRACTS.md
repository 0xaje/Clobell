# Noncustodial policy contracts

Implementation: `contracts/src/ClobellPolicyRegistry.sol` and `ClobellPolicyConsumer.sol`.

These contracts are experimental, unaudited policy infrastructure. They hold no collateral, create no financial positions, and execute no liquidations. They do not prove that a third-party protocol adopted Clobell. There is no public deployment until an actual authorized transaction and its receipt have been recorded.

## Responsibilities and trust

The registry accepts reports only from explicitly authorized publishers. The owner controls publishers, supported asset identifiers, emergency mode and two-step ownership handover. The owner does not automatically receive publishing rights. A publisher is trusted to derive its report correctly from real observations. The contract does **not** cryptographically validate RPC results, oracle readings, market sessions, token-to-share conversion or source-chain finality. `evidenceHash` is a commitment to source evidence, not a proof of its truth. Publication on Base Sepolia does not constitute trustless verification of Base mainnet observations.

Report fields:

| Field | Meaning |
| --- | --- |
| `sequence` | Strictly increasing uint64 per asset; zero is never a published sequence |
| `observedAt` | Source observation Unix seconds; no future timestamp or age above 300 seconds at publication |
| `validUntil` | Unix seconds; must be future at publication and no more than 900 seconds after observation |
| `sourceBlock`, `sourceChainId` | Nonzero source-chain identifiers; source block cannot regress within the same source chain |
| `maxBorrowBps` | Base borrowing fraction, 0–8000 basis points, before application of the separate haircut |
| `haircutBps` | Collateral recovery discount, 0–10000 basis points |
| `state` | NORMAL=0, CAUTION=1, PROTECTION=2, REOPENING=3, UNAVAILABLE=4 |
| `evidenceHash` | Nonzero keccak256 commitment to the source evidence file bytes |

The freshness bounds and 80% absolute ceiling are experimental safety constraints, not statistically calibrated financial parameters. Source-specific freshness can and should be stricter offchain. Reports expire independently of publisher availability. The registry's sequence history survives asset disable/re-enable. Source-chain finality and reorg handling remain publisher responsibilities.

`latestReport(asset)` exposes raw report history, including an expired or revoked report. Consumers **must** use `effectivePolicy(asset)`. Missing, expired, disabled, revoked-publisher, pre-emergency and emergency policies return UNAVAILABLE, zero borrowing, 100% haircut, and `valid=false`. Entering emergency mode permanently invalidates prior reports: clearing the emergency does not reactivate them. Revoking then reauthorizing a publisher also does not reactivate prior reports. A fresh higher-sequence report is required.

Published PROTECTION and UNAVAILABLE reports must have zero borrowing and a 100% haircut. A published UNAVAILABLE report can be temporally valid; its state still prohibits borrowing. CAUTION/REOPENING parameter choices are made by the transparent offchain policy, not inferred by the contract. The current product may elect stricter zero-borrowing behavior for REOPENING.

## Consumer calculation

The reference consumer checks a proposed risk-increasing action against the registry:

```
recoveryValue = floor(verifiedCollateralValue * (10000 - haircutBps) / 10000)
borrowingLimit = floor(recoveryValue * maxBorrowBps / 10000)
existingDebt + additionalDebt <= borrowingLimit
```

All value and debt arguments must be independently verified by the integrating application and expressed in the same denomination and precision. The consumer accepts uint128 inputs so intermediate products fit uint256. Both divisions round down. The haircut is applied exactly once. For collateral value 1,000,000, a 20% haircut and base 50% LTV, the limit is 400,000, not 320,000. These numbers are controlled arithmetic test examples, not measured market data.

`assertBorrowAllowed` reverts for missing/expired policy, zero borrowing limit, zero requested additional debt or exceeded debt limit. The function is a composable guard; it does not originate a loan, custody funds or verify collateral itself. Integrating protocols must call it atomically before their own risk-increasing action and preserve their own security checks. Repayment and collateral addition are not blocked by this guard. Liquidations are intentionally not controlled.

## Reproducible tests

From the repository root (one npm workspace install covers `contracts/`):

```
npm install
npm run compile:policy -w @clobell/contracts
npm run test:policy -w @clobell/contracts
npm run verify:policy:bytecode -w @clobell/contracts   # read-only Base Sepolia check
```

The tests require an installed `anvil` executable, `ANVIL_PATH`, or the local Windows binary at `contracts/.tools/bin/anvil.exe`. Install Foundry using the [official installer](https://www.getfoundry.sh/introduction/installation/). This workspace installed Foundry v1.10.1 through official Windows foundryup; its Sigstore bundle and binary attestation checks succeeded. The tools directory is ignored by Git and is not portable deployment evidence.

The test runner starts a fresh Anvil instance on a dynamically selected loopback port, chain ID 31337, Shanghai EVM, and stops it after tests. It never connects to a public network and never uses a real private key. Solidity compilation uses pinned solc 0.8.39, optimizer 200, Shanghai target. Ethers is pinned at 6.17.0; patched `ws` and `tmp` dependency overrides are pinned in the lockfile. In this monorepo, `contracts/` also holds the Hardhat risk-engine stack (`contracts/contracts`); the policy compiler writes to `contracts/policy-artifacts/` so the two never share an artifacts folder. Current logs are in `contracts/test-results/` and are engineering evidence only. Neither local EVM receipts nor controlled test inputs are displayed as actual financial activity.

## Authorized Base Sepolia deployment through Hatchway

Scripts use an existing Hatchway JSON-RPC wallet connection with `eth_accounts`, `eth_chainId`, `eth_sendTransaction` and normal read RPC support. They never accept or read a private key. The bridge must be connected to Base Sepolia (84532); scripts reject all other networks. Compatibility with a live bridge must be verified before deployment; prepared scripts are not evidence of deployed functionality.

Configure locally:

- `HATCHWAY_RPC_URL`: running wallet bridge endpoint.
- `CLOBELL_DEPLOYER`: optional connected account address; otherwise first exposed account.
- `CLOBELL_ASSET`: independently verified Base mainnet asset address, used as an identifier on Sepolia.
- `CLOBELL_PUBLISHER`: authorized report publisher account address.
- `CLOBELL_REGISTRY`: actual deployed Sepolia registry address, for publication only.

```
npm run deploy:policy:sepolia -w @clobell/contracts
# After explicit deployment authorization and funding of the selected testnet wallet:
npm run deploy:policy:sepolia -w @clobell/contracts -- --broadcast
```

Without `--broadcast`, deployment prints a preflight plan and sends no transactions. Broadcasting deploys the registry with the connected account as owner, authorizes the specified publisher, enables the source asset identifier and deploys the consumer. Each successful transaction is recorded immediately under `contracts/deployments/`, so partial progress remains identifiable. Do not rerun a partially completed deployment blindly: inspect existing receipts and finish configuration of the existing registry. Source-code explorer verification is separate and is never claimed automatically.

For publication, prepare a real captured evidence envelope:

```
{ "asset": "<verified address>", "report": {
    "observedAt": "<actual Unix seconds>", "validUntil": "<expiry Unix seconds>",
    "sourceBlock": "<actual block>", "sourceChainId": 8453,
    "maxBorrowBps": "<calculated base policy fraction>",
    "haircutBps": "<calculated haircut>", "state": "<state enum integer>"
  }, "observations": { "<source-specific provenance>": "<actual captured observations>" }
}
```

The schema above documents input fields; it is not a usable market report. Use the implemented data and risk engines to populate actual values. `publish.mjs` loads the current onchain sequence, hashes exact input bytes, validates publication with an eth_call, and sends only with `--broadcast`:

```
npm run publish:policy:sepolia -w @clobell/contracts -- <actual-evidence.json>
npm run publish:policy:sepolia -w @clobell/contracts -- <actual-evidence.json> --broadcast
```

Keep the exact original evidence bytes to reproduce its hash. The recorded publication includes its source envelope and exact UTF-8 content. Expired observations must be refreshed, not restamped. Wallet approval, network gas, publisher authorization, actual bridge compatibility and source verification remain deployment gates. No mainnet or customer-fund deployment is authorized by these scripts.

## Reference vault and independent position authorization

`ClobellReferenceVault` is a Base Sepolia and local Anvil reference integration with a prefunded debt-token reserve. It takes collateral, transfers the settlement token on permitted borrowing, records actual debt, accepts repayments and returns collateral after full repayment. Repayment and top-ups remain available in registry emergency mode. It has no interest or liquidation implementation. Its stress scenario is an offchain policy assumption. Use only controlled engineering tokens locally or independently verified testnet assets. Customer funds are out of scope.

The vault reads collateral, debt and a position revision from its own storage. The authorized publisher supplies the valuation and liquidity evidence. A borrow calls the consumer before increasing debt and transferring the settlement token. The authorization binds the chain, consumer, vault, borrower, asset, position revision, cap and evidence digest. A state change requires a new quote even if the balances later return to the same values. Position authorizations coexist for multiple borrowers and still depend on a valid asset-level report. Expiry, emergency mode, asset disablement, publisher revocation and one-time consumption can invalidate authorization.

1. Verify issuer-published Base Sepolia collateral and settlement contracts before setting `CLOBELL_SEPOLIA_COLLATERAL` and `CLOBELL_SEPOLIA_SETTLEMENT`. The deployment verifies that the contracts are present and use eight and six decimals respectively. Those checks do not establish issuer identity.
2. With a connected Base Sepolia Hatchway session, run `npm run deploy:policy:sepolia -w @clobell/contracts -- --with-vault` to inspect the configuration and then add `--broadcast` only for an authorized deployment.
3. After a real vault position exists, collect fresh evidence with `npx tsx scripts/quote-position.ts VAULT BORROWER AMOUNT_USDC [AMOUNT_USDC ...]` from `apps/reference`. The command reads the vault state and retrieves Base Mainnet market observations. Save its output without editing the evidence. Quotes retain their original short expiry, so an expired quote needs to be regenerated.
4. Publish an asset-level policy using the existing publisher and run `node contracts/scripts/publish.mjs EVIDENCE.json --position` to check the position-specific commitment. Add `--broadcast` for an authorized publication. The publisher checks the current position and rejects stale or historical artifacts. The borrower calls `borrow` with the amount, quoted collateral value, approved cap and published market digest before expiration.
5. Verify success with the actual receipt and balances. Retain the rejection as an explicitly identified read-only call or reverted transaction, as applicable.

The local Anvil integration uses controlled ERC-20 tokens and exercises transfers, two concurrent positions, rejected borrowing, replay protection, and repayment and collateral additions under emergency conditions. No local receipt is evidence of a Base Sepolia transaction.
