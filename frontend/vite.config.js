import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
    // Allow deep-link navigation to any route without 404 on page refresh
    historyApiFallback: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  }
})
