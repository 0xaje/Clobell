import hardhatToolboxViemPlugin from '@nomicfoundation/hardhat-toolbox-viem';
import { configVariable, defineConfig } from 'hardhat/config';

const forkUrl = process.env.BASE_RPC_URL ?? 'https://mainnet.base.org';

export default defineConfig({
  plugins: [hardhatToolboxViemPlugin],
  // test/ also holds the policy stack's solc fixtures (compiled by scripts/compile.mjs, not Hardhat).
  // This project has no Solidity tests, so point Hardhat's Solidity test root at an empty folder.
  paths: { tests: { solidity: './test-sol' } },
  solidity: {
    profiles: {
      default: {
        version: '0.8.28',
        settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true, evmVersion: 'cancun' },
      },
    },
  },
  chainDescriptors: {
    // Lets the simulated network execute on top of a Base mainnet fork.
    8453: { name: 'Base', chainType: 'op', hardforkHistory: { isthmus: { blockNumber: 0 } } },
  },
  networks: {
    // Local simulated chain for unit tests.
    hardhat: { type: 'edr-simulated', chainType: 'op' },
    // Base mainnet fork for read-only integration tests against real feeds and pools.
    baseFork: {
      type: 'edr-simulated',
      chainType: 'op',
      forking: { url: forkUrl },
    },
    baseSepolia: {
      type: 'http',
      chainType: 'op',
      chainId: 84532,
      url: configVariable('BASE_SEPOLIA_RPC_URL'),
      accounts: [configVariable('BASE_SEPOLIA_PRIVATE_KEY')],
    },
  },
});
