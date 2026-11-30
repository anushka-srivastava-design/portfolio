import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    // Mirrors the "@/*" path in tsconfig.app.json.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Only VITE_* variables are exposed to client code, and every one of them
  // ends up in the public JavaScript bundle. Never put secrets in them.
  envPrefix: 'VITE_',
  build: {
    // Don't publish source maps for the production build.
    sourcemap: false,
  },
})
