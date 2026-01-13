import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './', // Use relative paths for assets
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5174'
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Generate relative paths in the built files
    rollupOptions: {
      output: {
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      }
    }
  }
})
