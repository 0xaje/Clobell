/** Prints the Scenario Lab comparison table (controlled inputs, not market data). */
import { compareStrategies, SCENARIOS, STRATEGIES } from '../src/simulation';

for (const s of SCENARIOS) {
  const r = compareStrategies(s.id);
  const states = r.steps.reduce<Record<string, number>>((acc, x) => ((acc[x.state] = (acc[x.state] ?? 0) + 1), acc), {});
  console.log(`\n${s.index}. ${s.title}  steps=${r.steps.length}  states=${JSON.stringify(states)}`);
  for (const st of STRATEGIES) {
    const o = r.outcomes[st.id];
    console.log(
      `  ${st.name.padEnd(22)} liq ok=${String(o.correctLiquidations).padStart(2)} bad=${String(o.incorrectLiquidations).padStart(2)} missed=${String(o.missedLiquidations).padStart(2)}` +
        ` badDebt=$${o.badDebt.toFixed(0).padStart(7)} borrowerLoss=$${o.borrowerLoss.toFixed(0).padStart(6)} blockedLegit=${o.blockedLegitBorrows} unsafeBorrows=${o.unsafeBorrows} detect=${o.detectionMinutes ?? '-'}`,
    );
  }
}
