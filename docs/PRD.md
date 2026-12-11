# Clobell product requirements

Updated 2026-12-10. Scope and acceptance requirements; not a completion certificate.

**User:** a lending integrator or risk operator evaluating a tokenized-stock collateral amount on Base. **Job:** understand how reference value differs from an executable quote, inspect the evidence and obtain a bounded policy recommendation.

## P0 delivery

One NVDAc institutional Risk Terminal: configurable positive collateral quantity; actual reference, DEX spot and executable quote; USDC/USD normalization; source/block/timestamp/freshness; deterministic assessment; downloadable reproducible evidence. Read-only analytics require no wallet. Invalid or absent inputs cannot produce NORMAL.

A non-custodial policy registry and reference consumer demonstrate report expiry, publisher authorization, replay rejection and borrowing guards. An offchain assessment is not onchain publication. A registry report is not enforcement by Aave, Morpho or another protocol. External deployment and publication remain subject to authorization and evidence.

## Scope boundaries

No trading, fund custody, synthetic lending positions, invented activity, forecast probabilities or prevented-loss claims. Historical analysis, extra stocks and lending dashboards enter scope only after real records and units are verified. A missing calendar remains UNKNOWN; never substitute weekday arithmetic for a verified exchange schedule. Read-only source failures appear explicitly, without mock fallback.

## Acceptance

Each exposed action works; a user can reproduce its calculation from units and provenance. Same-input risk evaluation is deterministic. Quote labels distinguish estimates from execution. Policy publication binds the exact input evidence and methodology. Contract tests and integration checks have retained actual output. Responsive screenshots are inspected through Hallmark; accessibility and overflow defects are addressed. A deployed URL/address is reported only after verification. Unavailable external deployment does not make that acceptance criterion complete.

## Priority

Finish one honest data-to-policy path before optional routes. Target Programmable Stock Markets, using the earlier UTC deadline in [competition research](../research/HACKATHON_INTELLIGENCE.md). UI quality supports technical evidence; it does not replace it.
