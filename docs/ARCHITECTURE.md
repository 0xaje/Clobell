# Architecture

Updated 2026-12-10. Selected design; individual verification gates are tracked separately.

```text
Base RPC + official source metadata
    -> server-side market adapter (pinned block, units, provenance)
    -> deterministic apps/reference/lib/risk.ts assessment
    -> Risk Terminal + evidence serialization/hash
    -> authorized publisher (separate credential boundary)
    -> ClobellPolicyRegistry -> reference ClobellPolicyConsumer
```

## Application boundary

One Next.js app, with Next 16.5.1, React 19.3.1 and viem 2.58.11 pinned in package.json. The server obtains market inputs; the browser receives serializable observations and results, never credentials. BigInt fixed-point arithmetic uses an internal 1e8 scale; adapters must normalize raw token, feed and quote units before assessment. Amount and numeric range validation belongs at the request boundary and inside the engine. Source failures retain status, not substitute prices.

Selected source path: public Base Mainnet RPC, verified NVDAc metadata/uiMultiplier, Aerodrome concentrated-liquidity pool/quoter, officially identified Chainlink 24/5 token NAV and USDC/USD feeds, sequencer status. Candidate configuration is promoted only after independent metadata and RPC verification. Public Coinbase HTTP reference access currently fails DNS in this environment; its absence must remain visible where needed.

## Policy boundary

The Solidity registry stores publisher-authorized, sequential reports and returns an effective policy after expiry/emergency/revocation checks. The consumer demonstrates a risk-increasing action guard without holding funds or creating loans. It trusts the integrator's collateral valuation and debt units. A sourceChainId field or evidence hash does not cryptographically verify Base Mainnet state from Sepolia.

The evidence hash commits to exact serialized input evidence and methodology; canonical serialization and timestamp semantics must be tested before publication. Feed observation time, snapshot block time and report-generation time are distinct. A publisher may not relabel stale observations as fresh.

## Integration gate

Frontend effective LTV and registry base borrowing parameter must have explicit mapping: apply liquidity haircut once. PROTECTION/UNAVAILABLE report mapping must satisfy the registry's zero borrowing/full restriction requirements. Contract and TypeScript state enums, sequence ordering, source chain and expiry must agree before a live publication is considered verified.

## Deliberate omissions

No microservices, custody, database of invented events or external-protocol enforcement. Persist only genuine evidence. Historical records and deployed-policy reads are added only when backed by real sources. Hatchway is the user's preferred deployment setup, not evidence of an existing deployment or a blockchain wallet.
