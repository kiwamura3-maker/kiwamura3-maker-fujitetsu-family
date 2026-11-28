import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: ['es2022', 'safari16.4'],
    rollupOptions: { output: { manualChunks: { react:['react','react-dom/client'], validation:['zod'] } } },
  },
  server: { allowedHosts: ['.codex.site','.onrender.com'] },
  preview: { allowedHosts: true },
})
