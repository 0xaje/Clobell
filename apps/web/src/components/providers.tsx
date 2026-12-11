'use client';

import { darkTheme, lightTheme, RainbowKitProvider, type Theme } from '@rainbow-me/rainbowkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactLenis } from 'lenis/react';
import { MotionConfig } from 'motion/react';
import { ThemeProvider, useTheme } from 'next-themes';
import { useEffect, useState, type ReactNode } from 'react';
import { WagmiProvider } from 'wagmi';
import { wagmiConfig } from '@/lib/wagmi';

const fonts = {
  body: 'var(--font-geist), ui-sans-serif, system-ui',
};

function clobellTheme(mode: 'light' | 'dark'): Theme {
  const t =
    mode === 'dark'
      ? darkTheme({ accentColor: '#ff5a1f', accentColorForeground: '#1a0b04', borderRadius: 'large', overlayBlur: 'small' })
      : lightTheme({ accentColor: '#e6470e', accentColorForeground: '#fff4ec', borderRadius: 'large', overlayBlur: 'small' });
  return {
    ...t,
    fonts,
    colors: {
      ...t.colors,
      modalBackground: mode === 'dark' ? '#0e0e11' : '#fbf9f4',
      modalBorder: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(20,19,17,0.1)',
      profileForeground: mode === 'dark' ? '#0e0e11' : '#fbf9f4',
    },
  };
}

function WalletLayer({ children }: { children: ReactNode }) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const mode = mounted && resolvedTheme === 'light' ? 'light' : 'dark';
  return (
    <RainbowKitProvider theme={clobellTheme(mode)} modalSize="compact" appInfo={{ appName: 'Clobell', learnMoreUrl: '/developers' }}>
      {children}
    </RainbowKitProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 20_000, refetchOnWindowFocus: false, retry: 1 } },
      }),
  );
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <WalletLayer>
            <MotionConfig reducedMotion="user">
              <ReactLenis root options={{ lerp: 0.11, smoothWheel: true }}>
                {children}
              </ReactLenis>
            </MotionConfig>
          </WalletLayer>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  );
}
