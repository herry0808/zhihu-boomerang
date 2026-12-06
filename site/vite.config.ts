import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    fs: { allow: ['..'] },
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
