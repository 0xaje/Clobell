import { connectorsForWallets } from '@rainbow-me/rainbowkit';
import {
  baseAccount,
  coinbaseWallet,
  injectedWallet,
  metaMaskWallet,
  rabbyWallet,
  rainbowWallet,
  walletConnectWallet,
} from '@rainbow-me/rainbowkit/wallets';
import { createConfig, http } from 'wagmi';
import { base, baseSepolia } from 'wagmi/chains';

/**
 * Wallet support degrades honestly: without a WalletConnect project id we only
 * offer wallets that do not need the WalletConnect relay (Base Account,
 * Coinbase Wallet, any injected browser wallet).
 */
export const walletConnectProjectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '';
export const hasWalletConnect = walletConnectProjectId.length > 0;

const connectors = connectorsForWallets(
  hasWalletConnect
    ? [
        { groupName: 'Recommended', wallets: [baseAccount, coinbaseWallet, metaMaskWallet] },
        { groupName: 'More', wallets: [rainbowWallet, rabbyWallet, walletConnectWallet, injectedWallet] },
      ]
    : [{ groupName: 'Available', wallets: [baseAccount, coinbaseWallet, injectedWallet] }],
  {
    appName: 'Clobell',
    appDescription: 'Market-session-aware risk for tokenized stocks on Base',
    appUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
    // Unused unless a WalletConnect-based wallet is listed above.
    projectId: hasWalletConnect ? walletConnectProjectId : 'walletconnect-disabled',
  },
);

export const wagmiConfig = createConfig({
  chains: [baseSepolia, base],
  connectors,
  transports: {
    [baseSepolia.id]: http(process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL || undefined),
    [base.id]: http(process.env.NEXT_PUBLIC_BASE_RPC_URL || undefined),
  },
  ssr: true,
});

declare module 'wagmi' {
  interface Register {
    config: typeof wagmiConfig;
  }
}
