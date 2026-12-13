import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// The API the dev/preview servers proxy /api to (e2e runs point it at an isolated instance).
const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:4000';

/** Preloads the two fonts the first screen uses; their file names are hashed, so they are found in the bundle. */
const preloadFonts = (): Plugin => ({
  name: 'eventra-preload-fonts',
  apply: 'build',
  transformIndexHtml: (_html, ctx) =>
    Object.keys(ctx.bundle ?? {})
      .filter((f) => /(big-shoulders-display|manrope)-latin-wght-normal-.*\.woff2$/.test(f))
      .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' as const })),
});

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFonts()],
  envDir: '..', // one .env at the repo root for backend + frontend
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  preview: {
    port: 4173,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/motion') || id.includes('framer-motion')) return 'motion';
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('react-router')) return 'react';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      reporter: ['text', 'json-summary', 'html'],
      // Ratchet: just under what the suite reaches today (52% statements); raise as coverage grows.
      thresholds: { statements: 50, branches: 50, functions: 40, lines: 50 },
    },
  },
});
