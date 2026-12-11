# Engineering decisions

Recorded 2026-12-10; revisable with evidence. These decisions do not certify delivery.

1. **One NVDAc path first.** Preserve enough time for source verification, contract tests, browser inspection and authorized deployment. Additional assets/history/lending UI require genuine evidence.
2. **Earlier deadline.** Use December 12 23:59 UTC despite final-form EST text. Keep conflict explicit, rather than assuming five extra hours.
3. **Complement existing oracles.** Use verified reference values; focus on quantity-specific executable value and consumable policies. No claim to be the first risk layer or weekend oracle.
4. **One Next.js server application.** Pin Next 16.5.1, React 19.3.1 and viem 2.58.11; keep financial adapters/calculation separate from presentation without unnecessary services.
5. **Fixed-point engine.** Use BigInt at 1e8 internal scale; reject invalid critical inputs. In current risk.ts: reference age 3,600s, block age 120s, sequencer grace 3,600s; caution 200bps, protection 1,000bps; USDC caution/protection 50/200bps; base/caution LTV 5,000/2,500bps; report TTL 300s. These are experimental settings, not calibrated safety guarantees.
6. **UNKNOWN calendar is explicit.** Current engine uses CAUTION for non-regular or unknown sessions with otherwise valid critical inputs. Do not imply an exchange calendar has been verified. Revisit if evidence establishes a stricter requirement.
7. **Separate raw haircut and borrowing parameter.** Integrator mapping must apply haircut once. Registry PROTECTION/UNAVAILABLE must enforce zero borrowing/full restriction, while the terminal may still display the measured discount separately. Verify mapping before publication.
8. **Publisher-trusted, non-custodial contracts.** Registry and consumer demonstrate authorization and expiry, not trustless cross-chain data validation or external lending adoption. No customer funds, fabricated positions or blanket liquidation freeze.
9. **Honest source failure.** Coinbase HTTP DNS failure does not justify synthetic fallback. Verified onchain equivalents may supply specific fields; missing data remains unavailable.
10. **Deployment separation.** Hatchway is preferred for hosting; external publication, keys/gas and chain deployment require concrete tested artifacts and authorization. User submits competition form manually.

Reconcile this file to final code before release; test reports and deployment records, not this log, establish successful execution.
