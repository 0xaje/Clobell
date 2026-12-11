# Verified infrastructure findings

Research and read-only verification: 2026-12-10 UTC. These are observations, not partnership claims. Reproduce current observations with `npm run test:integration`; the evidence JSON records the exact mainnet block, block hash, source addresses, timestamps, raw integers and decoded units. Snapshot numbers are historical evidence only and are never a fallback for application data.

## Identity and corporate actions

NVDAc is identified by `0xb20000000000000000000078ee7ce2fE4908108C` on Base, chain 8453. Official identity sources: https://www.base.org/assets and https://wallet.coinbase.com/price/nvidia-corporation-base-0xb20000000000000000000078ee7ce2fe4908108c. Read-only calls confirmed name NVIDIA Corporation, symbol NVDAc, eight decimals and positive supply. `eth_getCode` returns `0xef`: this is a Base-native B20 marker, not conventional Solidity bytecode or evidence of an absent token. Official specification: https://docs.base.org/build-on-base/integrate-defi/list-tokenized-stocks.

`uiMultiplier() returns (uint256)` is WAD-scaled. `getOracleParams(address) returns (uint256,bool)` on registry `0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD` returned the same multiplier and false pause status. Raw balances do not rebase. A token is not necessarily one underlying share. The total-return NAV already includes the multiplier. Never apply it twice. Reference: https://docs.chain.link/data-feeds/tokenized-equity-feeds/coinbase. Do not treat oracle pause as transfer pause or assume issuer risk is priced.

## Reference pricing

The configured reference is the 24/5 Coinbase NVDA feed `0x04689a41629776563E6822F76f2e57D148d28513`, not the separate 24/7 smoothed feed. Its name, USD denomination, proxy, eight decimals, 86400-second heartbeat and 0.5% deviation are recorded in Chainlink's reference directory: https://reference-data-directory.vercel.app/feeds-ethereum-mainnet-base-1.json. The relevant metadata is retained in `evidence/source-verification/chainlink-feed-metadata.json`. Aave Labs independently maps that proxy to NVDAc: https://governance.aave.com/t/arfc-deploy-aave-v4-on-base/25427.

USDC/USD uses `0x7e860098F58bBFC8648a4311b374B1D669a2bc6B`, also independently listed by those two sources, with eight decimals and 86400-second heartbeat. It is read dynamically rather than assuming one USDC equals one USD. Chainlink marks this stablecoin feed capped, so it is not a perfect observation of upside deviations.

The adapter calls `decimals`, `description`, and `latestRoundData`, rejects non-positive answers, future update timestamps, incomplete rounds and mismatched descriptions. It marks missed heartbeats stale; application policy may deliberately impose stricter experimental bounds. `updatedAt` is onchain publication time, not necessarily the underlying exchange observation time. The 24/5 reference may hold through closures. A 24-hour heartbeat does not mean a 24-hour-old equity price is suitable for collateral decisions.

The 24/7 feed documentation explicitly requires contact before integrating: https://docs.chain.link/data-feeds/tokenized-equity-feeds/24-7. This implementation does not use that feed. The 24/5 documentation directs developers to review terms and contact Chainlink for integration guidance; read access is not a representation of commercial licensing approval.

## DEX and quotes

Candidate pool `0x853F5f1B92b16714Fe6CDA67CAad0856B83C7ab9` was independently queried. token0 is native USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (six decimals), token1 NVDAc (eight decimals). Its factory is `0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef`, tick spacing 10. Its clone implementation is `0xc770898522D2A9c8Da7A10D63989b6b58305B665`. Those match the official Gauges V3 deployment: https://github.com/aerodrome-finance/slipstream/blob/main/README.md. Dynamic `fee`, `liquidity` and `slot0` are read at the same block.

The corresponding quoter is `0x514c8B5f54112481E28028F1166Bd78501089259`. Do not substitute the older factory's `0x254c...` quoter. ABI source: https://github.com/aerodrome-finance/slipstream/blob/main/contracts/periphery/interfaces/IQuoterV2.sol. Signature: `quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,int24 tickSpacing,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)`.

Quotes use `eth_call` through viem `simulateContract`; no transaction is signed or sent. The input is raw token units, not share-equivalent units. Output is six-decimal USDC. Fee and market impact are already reflected in amountOut and must not be subtracted again. Gas/MEV are excluded. One observed one-token quote returned only 28.516692 USDC at block 68758993 despite a much higher spot reference: this candidate is a thin route. The adapter preserves this result rather than manipulating it into an attractive outcome. It does not claim this pool is the best available liquidation route or that aggregate market depth equals this route's depth.

Spot formula for this verified ordering: USDC/token = `2^192 / sqrtPriceX96^2 * 10^(8-6)`. Computation uses integer arithmetic and formats to 18 decimal places. The raw liquidity number is not USD TVL and is labelled accordingly.

## Network health and unavailable sources

Official sequencer feed: https://docs.chain.link/data-feeds/l2-sequencer-feeds lists `0xBCF85224fc0756B9Fa45aA7892530B47e10b6433`. Read answer 0 means up, 1 down; startedAt is recovery/status-transition time, not a normal price heartbeat. The adapter exposes both values for risk-engine recovery grace periods. A recent head is separately required; host-to-block clock skew tolerance is five seconds and raw age remains visible.

The issuer's public, keyless read-only API is documented at https://docs.base.org/sdks/tokenized-stocks/overview. `GET https://api.coinbase.com/v1/tokenized-stocks?page_size=500` offers metadata, current multiplier and NAV timestamps; `/nav-feeds` maps addresses. Requests here failed DNS resolution (PowerShell: No such host is known; application request fails explicitly). This independent API is marked unavailable, never substituted with synthetic records. Direct Chainlink reads remain independently verifiable. The adapter does not make a missing issuer API mandatory when all required onchain data validate.

No authoritative exchange-session calendar has yet been integrated; session is UNKNOWN. No historical feature or lending metrics are claimed complete. Aave governance describes an equities market, but no deployed lending contracts or loan records were independently read in this workstream. There is no Aave integration claim.

## Differentiation and scope

Chainlink already provides total-return reference pricing and smoothed off-hours feeds. Clobell should complement that work with position-size-dependent route quotes, explicit freshness/corporate-action validation, reproducible risk policies and an enforceable consumer. Do not claim novel 24/7 equity pricing. Existing Base market interfaces and BStocks expose prices, trading and liquidity; visual analytics alone is not a defensible differentiation. A direct adjacent competitor, SlipNope, advertises swap fairness guards (https://github.com/PhiBao/slipnope); this research identified its claims but did not audit its deployments. Clobell's proposed focus is collateral risk-increasing action policy, not an assertion of being first or a replacement trading venue.
