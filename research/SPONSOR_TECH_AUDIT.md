# Sponsor and ecosystem technology audit

Reviewed 2026-12-10. Public documentation does not imply partnership, endorsement or adoption.

**Base:** intended source chain is Mainnet (8453), with experimental policy deployment intended for Sepolia (84532), verified again by eth_chainId before reads/writes. [Tokenized Stocks API](https://docs.base.org/sdks/tokenized-stocks/overview) is read-only and public; NAV is reference value, not a bid/ask. Its multiplier converts token units to share exposure and changes with corporate actions. [Competition rules](https://www.base.org/stocksmaxxing/rules) allow testnet without judging penalty.

**Chainlink:** select officially published feed metadata and verify decimals, denomination and timestamps onchain. [24/7 smoothed equity documentation](https://docs.chain.link/data-feeds/tokenized-equity-feeds/24-7) requires developer contact before integration; this project must not assume permission. Its off-hours methodology already exists, so Clobell complements pricing through executable valuation/policy rather than claiming to invent continuous reference pricing.

**Aerodrome:** [Slipstream repository](https://github.com/aerodrome-finance/slipstream) documents concentrated-liquidity contracts and deployment references. Validate the selected pool against factory/token ordering and the quoter against official deployment metadata and bytecode. Public quote access does not grant execution certainty or indicate partnership. Preserve required licenses if code is reused.

**Other providers:** Aave, Morpho, Gauntlet and Chaos are research comparators or possible data consumers, not integrated partners. Lending evidence needs independently verified contracts/events. See [competitor audit](COMPETITOR_AUDIT.md).

**Hatchway:** user-selected [deployment repository](https://github.com/successaje/hatchway); inspect and prepare the actual deployment before requesting final authorization. Hosting setup is separate from blockchain signing, secrets, gas, contract verification and competition submission.
