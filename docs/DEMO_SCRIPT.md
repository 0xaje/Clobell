# Demo video script and post drafts

Drafts for the submission video and X posts. Everything here is something the site actually shows; read it against the live pages before recording, because live values (state, prices, the registry read) change.

## Video, about 90 seconds

Record at 1440×900 or larger in dark theme, with the sidebar closed and no wallet connected. Speak over each shot; times are rough.

| # | Time | Screen | Say |
|---|---|---|---|
| 1 | 0:00 | Landing hero, let the week dial animate | "Tokenized stocks trade on Base all weekend. Their reference prices don't. From Friday 8pm to Sunday 8pm Eastern, the official feed freezes, and the only live prices are thin pools." |
| 2 | 0:12 | Scroll to the real worst weekend per asset | "This is what that looked like on real weekends: pools drifting far from where the stock reopened." |
| 3 | 0:20 | `/terminal`, TSLAc | "Clobell is the risk layer in between. It knows whether the market is open, prices the weekend from guarded pool evidence with a confidence band, and gives the lending market one policy: borrow, withdraw, liquidate, or pause." Point at the state pill, the band gauge and the pause signal. |
| 4 | 0:35 | Terminal venues and provenance | "Every number comes from Base mainnet at a recorded block. Pools that are too thin are shown and excluded, with the reason." |
| 5 | 0:43 | `/simulator`, manipulation scenario, press play | "Same weekend, three vaults. The one that trusts the pool liquidates healthy borrowers on a 3am price push. The one that trusts the frozen feed lends through a real crash. Clobell pauses on the push and follows the real move. This part is a labelled simulation." |
| 6 | 0:58 | `/vault#preview` | "At this historical Base block, loan-to-value alone allowed 13.38 USDC. Of the two requests tested, 9.50 passed the liquidity check and 12 failed. The full policy was in Protection and blocked both." |
| 7 | 1:08 | `/evidence`, the live registry, then the lifecycle | "Separately, on Base Sepolia we confirmed a deposit, a 0.25 test-USDC borrow under a published cap, and a full repayment. That loan required no sale under stress. A read-only call above the cap returned LiquidityCapExceeded. The evidence links to the confirmed receipts." |
| 8 | 1:22 | `/developers` quickstart | "Integration is one view call, or a Chainlink-style adapter. Clobell: the market closes, DeFi doesn't." |

If you show `/vault#actions`, show the wallet layout and follow “View confirmed transactions” to the receipts. Say: “The public reference vault shows the position, balances and four action fields. The earlier deposit, borrow and repayment were confirmed on Base Sepolia. Transaction submission and withdrawal verification on this frontend are part of the private test.”

Don't show a wallet address, email, browser profile or `.env` file. Don't say "prevents losses", "audited" or "production-ready".

## X posts (drafts, edit into your own voice)

**Submission post.** Tag @buildonbase and attach the video.

> The stock market closes. DeFi doesn't.
>
> Clobell is a session-aware risk layer for tokenized stocks on Base. When the 24/5 reference freezes, it prices the weekend from guarded pool evidence and tells lending markets when to stop liquidating.
>
> Live on Base Sepolia, with mainnet market data. @buildonbase
> [live URL]

**Build-in-public posts.** Post only if they describe work you actually did, and don't backdate them.

1. > Weekend problem for tokenized stocks on Base: the Chainlink 24/5 feed holds Friday's close until Sunday night, while pools keep trading. We replayed real weekends: thin pools drifting far from the reopen. Building a risk layer for that gap.
2. > Clobell's first on-chain report for NVDAc said PROTECTION. A 1-token sale in the pool quoted about 81% below the reference. So it set borrowing to 0%. That's the point: price what a liquidator can actually sell, not what a chart says.
3. > Full loan cycle on Base Sepolia: deposit, a 0.25 test USDC borrow under a published policy and cap, one unit more refused with LiquidityCapExceeded, repaid. Every receipt is on our Evidence page.

## Form fields this repo can answer

- **Stock integrations:** Coinbase tokenized stocks on Base. Live engine coverage: TSLAc, NVDAc, AAPLc. On-chain policy: NVDAc.
- **Deployment:** Base Sepolia (84532): registry, guard, reference vault and operator; addresses in the README and on `/evidence`. Market inputs are read from Base mainnet (8453).
- **Repository or docs:** the GitHub repository, or `docs/JUDGE_GUIDE.md`.
- **Metrics:** none measured. Say "not measured" rather than estimating.

Fields that only you can fill: Builder Code, socials, contact details, eligibility, partner (None unless one exists), and the live URL once hosted.
