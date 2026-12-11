# Clobell engineering instructions

Clobell is programmable risk infrastructure for tokenized stocks on Base. The stock market closes. DeFi doesn't.

## Non-negotiable requirements
- Use verified real market data and genuine blockchain execution. No mock APIs, simulated user-facing activity, invented addresses, fake transactions, hardcoded financial metrics or silent synthetic fallbacks.
- Missing or stale data must be explicitly marked unavailable. Record chain ID, source, block, timestamp, units and freshness.
- Historical analysis must use actual records and distinguish retrospective calculations from actual events. Never claim prevented losses without evidence.
- Internal correctness tests may use controlled inputs, never presented as market evidence.
- Verify token metadata, oracle permissions and denomination, pool ordering, liquidity quotes and corporate-action adjustments before integration.
- Start with one verified equity. Read mainnet data; deploy experimental non-custodial policy contracts on Sepolia only with authorization. No customer funds or unauthorized trades.
- Document publisher trust, report expiry, replay protection, access control, sequencer outages and critical safety overrides. Do not blindly freeze liquidations.
- Use globally installed Hallmark for frontend work; read its SKILL.md, inspect rendered pages and test responsive accessibility. Every visible interaction must work.
- Keep original branding and implementation; retain legally required third-party attribution.
- Never commit secrets. Record actual tests, deployments and limitations. Remove unsupported features rather than fake them.

## Execution order
1. Verify live token, reference feed and DEX pool; capture provenance.
2. Implement deterministic risk calculations and executable liquidity estimates.
3. Implement and test onchain policy publication and consumption.
4. Build live Risk Terminal; add historical Evidence Lab only with real records.
5. Run integration, security and browser tests; document actual results.
6. Deploy with authorization and prepare evidence-backed submission.

No feature is complete until verified. Do not claim production readiness or audited security.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
