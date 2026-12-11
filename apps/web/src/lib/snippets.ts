export const SNIPPETS = {
  sdk: `import { getAsset, canLiquidate, borrowCapacity } from '@clobell/sdk';
import { createBaseClient, buildLiveSnapshot } from '@clobell/sdk/onchain';

const client = createBaseClient(process.env.BASE_RPC_URL);
const { report, reopening } = await buildLiveSnapshot(client, getAsset('TSLAc')!);

report.state;                     // 'NORMAL' | 'CAUTION' | 'PROTECTION' | 'REOPENING'
report.estimatedPrice;            // guarded estimate, USD
report.lowerBound;                // value collateral here for new borrows
report.actions.pauseLiquidations; // the weekend circuit breaker
reopening.downsideP95Bps;         // how bad Monday could open

if (canLiquidate(report, position, 0.8)) await liquidate(position);
const headroom = borrowCapacity(report, position, 0.7);`,

  solidity: `import {IClobellRiskEngine} from "@clobell/contracts/interfaces/IClobellRiskEngine.sol";

contract StockLendingMarket {
    IClobellRiskEngine public immutable clobell;
    uint8 constant PAUSE_LIQUIDATIONS = 16;

    function _liquidationPrice(address stock) internal view returns (uint256) {
        (, uint256 liqPrice, uint8 actions,) = clobell.getPolicyPrices(stock);
        if (actions & PAUSE_LIQUIDATIONS != 0) revert LiquidationsPaused();
        // Upper bound of the band: only liquidate what is underwater
        // even on the most generous reading of the weekend.
        return liqPrice;
    }

    function _borrowPrice(address stock) internal view returns (uint256 price, uint16 haircutBps) {
        uint8 actions;
        (price,, actions, haircutBps) = clobell.getPolicyPrices(stock);
        if (actions & 1 == 0) revert BorrowingPaused();
    }
}`,

  morpho: `// Drop-in for Morpho Blue markets: price() scaled to 1e36 * loan / collateral.
ClobellMorphoOracle oracle = new ClobellMorphoOracle(engine, TSLAc, 8, 6);

// Or anywhere an AggregatorV3 is expected (side 1 = lower bound).
ClobellAggregatorAdapter feed = new ClobellAggregatorAdapter(engine, TSLAc, 1, "Clobell TSLAc / USD (lower)");`,

  http: `curl -s https://<your-deployment>/api/snapshot | jq '.assets[] | {symbol, state: .report.state, est: .report.estimatedPrice, band: .report.bandBps}'`,

  install: `npm install @clobell/sdk viem`,
};
