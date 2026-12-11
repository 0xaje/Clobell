import { BASE_SEPOLIA } from '@clobell/sdk';

/**
 * Addresses of Clobell's own contracts. They come from the environment lines
 * that `contracts/scripts/deploy.ts` prints; nothing is hard-coded, so the UI
 * can never point at a contract we did not deploy.
 *
 * NEXT_PUBLIC_* variables must be referenced literally for Next to inline them.
 */
const env = {
  chainId: process.env.NEXT_PUBLIC_CLOBELL_CHAIN_ID,
  engine: process.env.NEXT_PUBLIC_CLOBELL_ENGINE,
  collateral: process.env.NEXT_PUBLIC_CLOBELL_COLLATERAL,
  debtToken: process.env.NEXT_PUBLIC_CLOBELL_DEBT_TOKEN,
  vaultProtected: process.env.NEXT_PUBLIC_CLOBELL_VAULT_PROTECTED,
  vaultNaive: process.env.NEXT_PUBLIC_CLOBELL_VAULT_NAIVE,
  vaultFrozen: process.env.NEXT_PUBLIC_CLOBELL_VAULT_FROZEN,
  scenarioFeed: process.env.NEXT_PUBLIC_CLOBELL_SCENARIO_FEED,
  poolA: process.env.NEXT_PUBLIC_CLOBELL_POOL_A,
  poolB: process.env.NEXT_PUBLIC_CLOBELL_POOL_B,
  aggregatorAdapter: process.env.NEXT_PUBLIC_CLOBELL_AGGREGATOR_ADAPTER,
  morphoOracle: process.env.NEXT_PUBLIC_CLOBELL_MORPHO_ORACLE,
};

type Hex = `0x${string}`;
const isAddress = (v: string | undefined): v is Hex => !!v && /^0x[0-9a-fA-F]{40}$/.test(v);
const opt = (v: string | undefined) => (isAddress(v) ? v : undefined);

export interface Deployment {
  /** Base Sepolia (84532) or Base mainnet (8453): the two chains wagmi is configured for. */
  chainId: 8453 | 84532;
  engine: Hex;
  collateral: Hex;
  debtToken: Hex;
  vaults: { protected: Hex; naive: Hex; frozen: Hex };
  scenarioFeed?: Hex;
  poolA?: Hex;
  poolB?: Hex;
  aggregatorAdapter?: Hex;
  morphoOracle?: Hex;
}

export function getDeployment(): Deployment | null {
  const { engine, collateral, debtToken, vaultProtected, vaultNaive, vaultFrozen } = env;
  if (!isAddress(engine) || !isAddress(collateral) || !isAddress(debtToken)) return null;
  if (!isAddress(vaultProtected) || !isAddress(vaultNaive) || !isAddress(vaultFrozen)) return null;
  const chainId = Number(env.chainId ?? BASE_SEPOLIA);
  if (chainId !== 8453 && chainId !== 84532) return null;
  return {
    chainId,
    engine,
    collateral,
    debtToken,
    vaults: { protected: vaultProtected, naive: vaultNaive, frozen: vaultFrozen },
    scenarioFeed: opt(env.scenarioFeed),
    poolA: opt(env.poolA),
    poolB: opt(env.poolB),
    aggregatorAdapter: opt(env.aggregatorAdapter),
    morphoOracle: opt(env.morphoOracle),
  };
}
