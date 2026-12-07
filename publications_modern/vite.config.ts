import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    // publications are imported from ../data (shared with the classic pages)
    fs: { allow: ['..'] },
    proxy: {
      '/pages': 'http://localhost:8000',
      '/Publications': 'http://localhost:8000',
    },
  },
})
