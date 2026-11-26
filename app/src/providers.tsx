import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { Toaster } from 'sonner'
import { WagmiProvider } from 'wagmi'
import { TooltipProvider } from '@/components/ui/overlays'
import { wagmiConfig } from '@/config/wagmi'
import { ThemeProvider, useTheme } from '@/lib/theme'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, refetchOnWindowFocus: true, retry: 1 },
  },
})

function ThemedToaster() {
  const { resolved } = useTheme()
  return (
    <Toaster
      theme={resolved}
      position="bottom-right"
      gap={10}
      toastOptions={{
        classNames: {
          toast: '!rounded-xl !border-line !bg-surface-raised !text-fg !shadow-lg !font-sans',
          description: '!text-fg-muted',
        },
      }}
    />
  )
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <MotionConfig reducedMotion="user">
            <TooltipProvider>
              {children}
              <ThemedToaster />
            </TooltipProvider>
          </MotionConfig>
        </QueryClientProvider>
      </WagmiProvider>
    </ThemeProvider>
  )
}
