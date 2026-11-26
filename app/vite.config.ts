/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// The app is published to X Layer DeWEB through Frontline itself, so the build must be fully
// self-contained: no CDN, no remote fonts, no analytics. The only network traffic is RPC.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': r('./src'), '@core': r('../core'), '@deployments': r('../deployments') },
    dedupe: ['viem', 'react', 'react-dom'],
  },
  server: { port: 5180, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 5180, strictPort: true },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // libraries change far less often than the app: give them their own long-cached chunks
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'web3', test: /node_modules[\\/](viem|wagmi|@wagmi|ox|abitype|@noble|@scure|@tanstack)[\\/]/ },
            { name: 'ui', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils|radix-ui|@radix-ui|sonner|lucide-react)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    globals: true,
  },
})
