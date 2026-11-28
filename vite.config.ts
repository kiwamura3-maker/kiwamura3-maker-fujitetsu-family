import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [{
    name:'production-privacy',
    apply:'build',
    transformIndexHtml() {
      return [{ tag:'meta', injectTo:'head-prepend', attrs:{
        'http-equiv':'Content-Security-Policy',
        content:"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; base-uri 'self'; object-src 'none'; form-action 'self'",
      } }]
    },
  }],
  build: {
    target: ['es2022', 'safari16.4'],
    rollupOptions: { output: { manualChunks: { react:['react','react-dom/client'], validation:['zod'] } } },
  },
  server: { allowedHosts: ['.codex.site','.onrender.com'] },
  preview: { allowedHosts: true },
})
