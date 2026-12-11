# Context dossier

As of 2026-12-10. Canonical requirements: [AGENTS.md](../AGENTS.md) and [master brief](../MASTER_AGENT_PROMPT.md).

Clobell is a stock-collateral risk decision layer, not a trading terminal or replacement oracle. Target user is an integrator/risk operator; target contest track is Programmable Stock Markets. Selected P0 is one NVDAc quantity-to-evidence-to-policy workflow. Existing repository baseline contained instructions, not an application to preserve.

Windows PowerShell environment; Node/npm/Git/Chrome/Hallmark available. Foundry/solc initially absent from PATH; the contract workstream uses an isolated JavaScript compiler/EVM test setup. Root dependencies pin Next 16.5.1, React 19.3.1 and viem 2.58.11. Public source verification and application implementation are separate workstreams; code presence is not test completion.

Official source research establishes Base tokenized-stock reference data, multiplier semantics and equity-feed infrastructure. Public Coinbase HTTP access is DNS-blocked here; onchain reads are the candidate legitimate alternative. A public API listing alone does not establish usable live data. Historical/lending extensions remain conditional on actual records.

The governing decisions are recorded in [DECISION_LOG.md](../docs/DECISION_LOG.md). [Competition intelligence](HACKATHON_INTELLIGENCE.md) preserves the UTC/EST conflict. [Competitor audit](COMPETITOR_AUDIT.md) establishes existing off-hours pricing, risk stewards and stock lending; no first-of-kind claim is warranted.

External deployment is pending authorization/secure credentials. Hatchway is the preferred hosting workflow; it does not authorize transactions or submission. No detected signing credentials means no key should be invented, printed or requested in chat. Current gate status lives in [PROJECT_STATUS.md](../docs/PROJECT_STATUS.md), avoiding duplicated progress claims here.
