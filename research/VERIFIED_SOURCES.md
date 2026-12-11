# Verified source register

Retrieved 2026-12-10. “Read” means source content was inspected; it does not mean every referenced contract is independently verified or currently available. Live numeric evidence belongs in evidence/ with timestamps and block references.

| Source | What it establishes | Limitation |
| --- | --- | --- |
| [Base competition](https://www.base.org/stocksmaxxing) | Track descriptions, aggregate rewards, UTC deadline | Dates may change; conflicts with final form |
| [Official rules](https://www.base.org/stocksmaxxing/rules) | Eligibility, testnet parity, submission and ownership conditions | No concrete rubric found |
| [Final form](https://docs.google.com/forms/d/e/1FAIpQLSfPGlNSUA9Lefkx5VyaX9rYDS1v3Ghw5h2_ZWOuYkyNr6f94g/viewform) | Actual submission fields; EST deadline text | Read via Invoke-WebRequest; not submitted |
| [OFAC index](https://ofac.treasury.gov/sanctions-programs-and-country-information) | Current listed programs | Not individual eligibility clearance |
| [Base stock API](https://docs.base.org/sdks/tokenized-stocks/overview) | API schema, NAV/multiplier semantics, read-only nature | api.coinbase.com DNS unavailable in this environment |
| [Chainlink tokenized feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds) | Reference-feed integration context | Selected address/interface must be RPC-verified |
| [Chainlink 24/7 feeds](https://docs.chain.link/data-feeds/tokenized-equity-feeds/24-7) | Off-hours smoothing, limitations, contact requirement | Not permission to integrate |
| [Chainlink SmartData](https://docs.chain.link/data-feeds/smartdata) | Reserve/NAV/AUM product scope | No Clobell integration established |
| [Chainlink SVR](https://docs.chain.link/data-feeds/svr-feeds) | OEV/liquidation auction scope | Distinct from a risk policy |
| [Aerodrome Slipstream](https://github.com/aerodrome-finance/slipstream) | Protocol interfaces/deployment references | Pool/quoter reads still require validation |
| [Aave governance](https://aave.com/docs/ecosystem/governance) | Current risk-steward model | No adoption of Clobell |
| [Morpho NVDAc market](https://app.morpho.org/base/variable/0xb4b42dd66cef25614b94510a910d54b2c148e7621d22b4271566724beda63d13/usdc-nvdac) | Official stock-lending market discovery | UI totals are not saved RPC evidence |
| [Morpho contracts](https://docs.morpho.org/developers/contracts/) | Contract/source discovery | Actual selected market must be checked |

Do not treat cached search snippets as live prices. Retain source failures and retrieval times. Each integration evidence record must distinguish documentation verification from deployed bytecode/interface checks and successful live calls.
