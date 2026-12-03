import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    proxy: {
      // During `npm run dev` the broadcast API is served by `wrangler dev`.
      // If wrangler isn't running, the client falls back to its offline carousel.
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
