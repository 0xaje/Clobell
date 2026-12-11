import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';
import { getSession } from '../../packages/sdk/src/calendar.ts';
import { computeRiskReport } from '../../packages/sdk/src/engine.ts';
import { calendarArgs, DEFAULT_ONCHAIN_PARAMS, e8, et, KINDS, SDK_PARAMS, STATES, usd, WAD } from './helpers.ts';

const toNum = (x: bigint) => Number(x) / 1e18;

describe('ClobellRiskEngine', async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner] = await viem.getWalletClients();
  const ownerAddr = owner.account.address;

  const engine = await viem.deployContract('ClobellRiskEngine', [ownerAddr]);
  const feed = await viem.deployContract('ScenarioAggregator', [8, 'Scenario TSLA / USD', ownerAddr]);
  const poolA = await viem.deployContract('ScenarioPriceSource', ['Pool A', ownerAddr]);
  const poolB = await viem.deployContract('ScenarioPriceSource', ['Pool B', ownerAddr]);
  const asset = await viem.deployContract('DemoToken', ['Demo Tesla', 'demoTSLA', 8, 10n ** 8n, ownerAddr]);
  const [days, statuses] = calendarArgs();
  await engine.write.setCalendar([days, statuses]);
  await engine.write.configureAsset([asset.address, feed.address, [poolA.address, poolB.address], DEFAULT_ONCHAIN_PARAMS]);

  async function setMarket(ref: number, refAt: number, a: [number, number, number, number], b: [number, number, number, number]) {
    await feed.write.setAnswer([e8(ref), BigInt(refAt)]);
    await poolA.write.set([usd(a[0]), usd(a[1]), usd(a[2]), usd(a[3])]);
    await poolB.write.set([usd(b[0]), usd(b[1]), usd(b[2]), usd(b[3])]);
  }

  async function report() {
    return engine.read.getRiskReport([asset.address]);
  }

  function sdk(now: number, ref: number, refAt: number, a: number[], b: number[], history: Parameters<typeof computeRiskReport>[0]['history'] = []) {
    return computeRiskReport({
      symbol: 'TSLAc',
      now,
      session: getSession(now),
      reference: { price: ref, updatedAt: refAt },
      dex: [
        { id: 'a', venue: 'A', twap: a[0], spot: a[1], liquidityUsd: a[2], baselineLiquidityUsd: a[3] || undefined },
        { id: 'b', venue: 'B', twap: b[0], spot: b[1], liquidityUsd: b[2], baselineLiquidityUsd: b[3] || undefined },
      ],
      history,
      params: SDK_PARAMS,
    });
  }

  it('matches the SDK session model across 2025–2027', async () => {
    const samples: number[] = [];
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const from = Date.UTC(2025, 0, 2) / 1000;
    const to = Date.UTC(2027, 11, 20) / 1000;
    for (let i = 0; i < 300; i++) samples.push(Math.floor(from + rand() * (to - from)));
    // edges: DST switches, Friday close, Sunday reopen, holidays, half days
    samples.push(
      et(2026, 3, 8, 1, 59), et(2026, 3, 8, 3, 0), et(2026, 11, 1, 1, 30), et(2026, 12, 11, 19, 59), et(2026, 12, 11, 20, 0),
      et(2026, 12, 13, 19, 59), et(2026, 12, 13, 20, 0), et(2026, 12, 13, 20, 59), et(2026, 12, 14, 9, 45), et(2026, 12, 24, 12, 59),
      et(2026, 12, 24, 13, 0), et(2026, 12, 24, 17, 0), et(2026, 12, 25, 12, 0), et(2027, 1, 18, 12, 0), et(2027, 1, 18, 20, 30),
      et(2026, 11, 26, 9, 30), et(2026, 11, 27, 16, 30),
    );
    for (const t of samples) {
      const ts = getSession(t);
      const [kind, live, reopening, covStart, nextCov] = await engine.read.sessionAt([BigInt(t)]);
      const ctx = `${new Date(t * 1000).toISOString()} (${ts.etLabel})`;
      assert.equal(KINDS[kind], ts.kind, `kind @ ${ctx}`);
      assert.equal(live, ts.referenceLive, `live @ ${ctx}`);
      assert.equal(reopening, ts.reopening, `reopening @ ${ctx}`);
      assert.equal(Number(covStart), ts.coverageStartedAt ?? 0, `coverage start @ ${ctx}`);
      assert.equal(Number(nextCov), ts.nextCoverageStartAt, `next coverage @ ${ctx}`);
    }
  });

  it('uses the live reference during the week (NORMAL, standard liquidations)', async () => {
    const now = et(2027, 1, 13, 11, 0);
    await networkHelpers.time.increaseTo(now);
    await setMarket(350, now - 600, [349.5, 349.5, 300_000, 0], [350.2, 350.2, 150_000, 0]);
    const r = await report();
    const s = sdk(now, 350, now - 600, [349.5, 349.5, 300_000, 0], [350.2, 350.2, 150_000, 0]);
    assert.equal(STATES[r.state], 'NORMAL');
    assert.equal(STATES[r.state], s.state);
    assert.equal(r.mode, 0);
    assert.equal(r.estimatedPrice, 350n * WAD);
    assert.equal(r.actions & 4, 4); // LIQUIDATE_STANDARD
    assert.equal(r.confidence, s.confidence);
  });

  it('blends deep weekend venues inside the cap and matches the SDK', async () => {
    const refAt = et(2027, 1, 15, 19, 59);
    const now = et(2027, 1, 16, 12, 0);
    await networkHelpers.time.increaseTo(now);
    await setMarket(350, refAt, [353, 353.1, 300_000, 0], [352.4, 352.4, 150_000, 0]);
    const r = await report();
    const s = sdk(now, 350, refAt, [353, 353.1, 300_000, 0], [352.4, 352.4, 150_000, 0]);
    assert.equal(r.mode, 1);
    assert.equal(STATES[r.state], s.state);
    assert.ok(Math.abs(toNum(r.estimatedPrice) - s.estimatedPrice!) / s.estimatedPrice! < 1e-9, 'estimate parity');
    assert.ok(Math.abs(r.bandBps - s.bandBps) <= 1, `band ${r.bandBps} vs ${s.bandBps}`);
    assert.ok(Math.abs(r.capBps - s.capBps) <= 1, `cap ${r.capBps} vs ${s.capBps}`);
    assert.ok(Math.abs(r.confidence - s.confidence) <= 1, `confidence ${r.confidence} vs ${s.confidence}`);
    assert.equal(r.actions & 8, 8); // LIQUIDATE_BAND_GATED
  });

  it('caps a manipulated pool and raises the pause signal', async () => {
    const refAt = et(2027, 1, 15, 19, 59);
    const now = et(2027, 1, 16, 13, 0);
    await networkHelpers.time.increaseTo(now);
    await setMarket(350, refAt, [345, 290, 60_000, 300_000], [350.5, 350.5, 120_000, 0]);
    const r = await report();
    const s = sdk(now, 350, refAt, [345, 290, 60_000, 300_000], [350.5, 350.5, 120_000, 0]);
    assert.equal(STATES[r.state], 'PROTECTION');
    assert.equal(STATES[r.state], s.state);
    assert.equal(r.actions & 16, 16); // PAUSE_LIQUIDATIONS
    assert.equal(r.actions & 1, 0); // no new borrows
    assert.ok((r.flags & (1 << 7)) !== 0, 'spot/twap flag');
    assert.ok((r.flags & (1 << 6)) !== 0, 'liquidity withdrawal flag');
    assert.ok((r.flags & (1 << 15)) !== 0, 'manipulation flag');
    const [borrowPrice, liquidationPrice] = await engine.read.getPolicyPrices([asset.address]);
    assert.equal(liquidationPrice, 0n);
    assert.ok(borrowPrice < r.estimatedPrice);
  });

  it('treats a persistent, deep move as credible: widens the cap and allows band-gated liquidations', async () => {
    const refAt = et(2027, 1, 15, 19, 59);
    let t = et(2027, 1, 16, 14, 0);
    const history: Array<{ t: number; divergenceBps: number; liquidityUsd: number; manipulation: boolean }> = [];
    await setMarket(350, refAt, [297.5, 297.4, 300_000, 0], [297.8, 297.8, 200_000, 0]);
    for (let h = 0; h <= 5; h++) {
      await networkHelpers.time.increaseTo(t);
      await engine.write.checkpoint([asset.address]);
      const rr = await report();
      history.push({ t, divergenceBps: rr.divergenceBps, liquidityUsd: toNum(rr.totalLiquidityUsd), manipulation: false });
      t += 3600;
    }
    const now = t - 3600;
    const r = await report();
    const s = sdk(now, 350, refAt, [297.5, 297.4, 300_000, 0], [297.8, 297.8, 200_000, 0], history.slice(0, -1));
    assert.ok((r.flags & (1 << 10)) !== 0, 'sustained flag');
    assert.equal(STATES[r.state], 'CAUTION');
    assert.equal(STATES[r.state], s.state);
    assert.equal(r.actions & 8, 8);
    assert.ok(Math.abs(toNum(r.estimatedPrice) - s.estimatedPrice!) / s.estimatedPrice! < 1e-6, 'sustained estimate parity');
    const checkpoints = await engine.read.getCheckpoints([asset.address]);
    assert.equal(checkpoints.length, 6);
  });

  it('rate-limits checkpoints', async () => {
    await assert.rejects(engine.write.checkpoint([asset.address]));
  });

  it('enters REOPENING when coverage resumes after the holiday weekend', async () => {
    // Monday 2027-01-18 is Martin Luther King Jr. Day: coverage resumes Monday 20:00 ET.
    const now = et(2027, 1, 18, 20, 20);
    await networkHelpers.time.increaseTo(now);
    await setMarket(331, now - 120, [330, 330, 300_000, 0], [331, 331, 150_000, 0]);
    const r = await report();
    assert.equal(STATES[r.state], 'REOPENING');
    assert.equal(r.actions & 1, 0);
    const [kind, live, reopening] = await engine.read.getSession();
    assert.equal(KINDS[kind], 'OVERNIGHT');
    assert.equal(live, true);
    assert.equal(reopening, true);
  });
});
