import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';
import { calendarArgs, DEFAULT_ONCHAIN_PARAMS, e8, et, usd, WAD } from './helpers.ts';

describe('ClobellLendingVault: naive vs frozen vs Clobell on the same inputs', async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner, borrower, liquidator] = await viem.getWalletClients();
  const ownerAddr = owner.account.address;

  const engine = await viem.deployContract('ClobellRiskEngine', [ownerAddr]);
  const feed = await viem.deployContract('ScenarioAggregator', [8, 'Scenario TSLA / USD', ownerAddr]);
  const poolA = await viem.deployContract('ScenarioPriceSource', ['Pool A', ownerAddr]);
  const poolB = await viem.deployContract('ScenarioPriceSource', ['Pool B', ownerAddr]);
  const stock = await viem.deployContract('DemoToken', ['Demo Tesla', 'demoTSLA', 8, 10n ** 9n, ownerAddr]);
  const usdc = await viem.deployContract('DemoToken', ['Demo USD', 'demoUSD', 6, 10n ** 10n, ownerAddr]);
  const [days, statuses] = calendarArgs();
  await engine.write.setCalendar([days, statuses]);
  await engine.write.configureAsset([stock.address, feed.address, [poolA.address, poolB.address], DEFAULT_ONCHAIN_PARAMS]);

  const lltv = (80n * WAD) / 100n;
  const maxLtv = (70n * WAD) / 100n;
  const bonus = (5n * WAD) / 100n;
  const mk = (mode: number) =>
    viem.deployContract('ClobellLendingVault', [stock.address, usdc.address, mode, engine.address, poolA.address, feed.address, lltv, maxLtv, bonus]);
  const naive = await mk(0);
  const frozen = await mk(1);
  const clobell = await mk(2);
  const vaults = { naive, frozen, clobell };

  // Wednesday: live market, everyone opens the same position.
  const wed = et(2027, 1, 13, 11, 0);
  await networkHelpers.time.increaseTo(wed);
  await feed.write.setAnswer([e8(350), BigInt(wed - 60)]);
  await poolA.write.set([usd(350), usd(350), usd(300_000), 0n]);
  await poolB.write.set([usd(350.2), usd(350.2), usd(150_000), 0n]);

  await stock.write.mint([borrower.account.address, 30n * 10n ** 8n]);
  await usdc.write.mint([liquidator.account.address, 10_000_000n * 10n ** 6n]);
  for (const v of Object.values(vaults)) {
    await usdc.write.mint([v.address, 1_000_000n * 10n ** 6n]);
    await stock.write.approve([v.address, 10n * 10n ** 8n], { account: borrower.account });
    await v.write.deposit([10n * 10n ** 8n], { account: borrower.account });
    // 10 tokens * $350 = $3,500; borrow $2,380 (68% LTV): HF = 3500*0.8/2380 = 1.176
    await v.write.borrow([2_380n * 10n ** 6n], { account: borrower.account });
    await usdc.write.approve([v.address, 10_000_000n * 10n ** 6n], { account: liquidator.account });
  }

  it('all three vaults agree on a normal weekday', async () => {
    for (const v of Object.values(vaults)) {
      const hf = await v.read.healthFactor([borrower.account.address]);
      assert.ok(hf > WAD, 'healthy');
    }
  });

  it('a Saturday pool dump liquidates the naive vault but not the Clobell vault', async () => {
    const sat = et(2027, 1, 16, 3, 0);
    await networkHelpers.time.increaseTo(sat);
    // attacker pulls liquidity and dumps Pool A spot 20%; fundamentals unchanged
    await poolA.write.set([usd(347), usd(280), usd(50_000), usd(300_000)]);

    await naive.write.liquidate([borrower.account.address], { account: liquidator.account });
    const [, naiveDebt] = await naive.read.positions([borrower.account.address]);
    assert.equal(naiveDebt, 0n, 'naive vault liquidated a healthy borrower');

    await assert.rejects(clobell.write.liquidate([borrower.account.address], { account: liquidator.account }), /LiquidationsPaused/);
    await assert.rejects(clobell.write.borrow([1n * 10n ** 6n], { account: borrower.account }), /BorrowingPaused/);
    // frozen oracle ignores the pool entirely
    await assert.rejects(frozen.write.liquidate([borrower.account.address], { account: liquidator.account }), /Healthy/);
  });

  it('band-gated liquidation proceeds once a deep move is proven sustained', async () => {
    let t = et(2027, 1, 16, 9, 0);
    await poolA.write.set([usd(255), usd(255), usd(400_000), 0n]);
    await poolB.write.set([usd(256), usd(256), usd(250_000), 0n]);
    for (let h = 0; h <= 5; h++) {
      await networkHelpers.time.increaseTo(t);
      await engine.write.checkpoint([stock.address]);
      t += 3600;
    }
    const r = await engine.read.getRiskReport([stock.address]);
    assert.ok((r.flags & (1 << 10)) !== 0, 'sustained');
    const [, liqPrice] = await clobell.read.quote();
    assert.ok(liqPrice > 0n, 'liquidations enabled');
    await clobell.write.liquidate([borrower.account.address], { account: liquidator.account });
    const [, debtAfter] = await clobell.read.positions([borrower.account.address]);
    assert.equal(debtAfter, 0n);
    // the frozen oracle still sees Friday's price and cannot act
    await assert.rejects(frozen.write.liquidate([borrower.account.address], { account: liquidator.account }), /Healthy/);
  });
});
