import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    // Hidden source maps: .map files are generated but not referenced in the
    // bundle, so they can be uploaded to an error tracker without being
    // publicly accessible. Enables stack traces with original names on prod.
    sourcemap: 'hidden',
  },
})
