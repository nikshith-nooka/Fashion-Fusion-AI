import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { RuntimeCaching } from 'workbox-build';
import { MODEL_CACHE, PHOTO_CACHE } from './services/offline';

// Cache-first for the big files (photos and models), each in its own cache. Exported for tests/offline.test.ts.
export const runtimeCaching: RuntimeCaching[] = [
  {
    urlPattern: /\/catalog\/\d+\.jpg$/,
    handler: 'CacheFirst',
    options: { cacheName: PHOTO_CACHE, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 2500 } }, // 1,904 photos, 18 MB
  },
  {
    // The text and photo models and the ONNX runtime. Not the optional chat model (qwen*), which is never cached.
    // ponytail: files are keyed by path; rename the cache if a model file is replaced in place.
    urlPattern: /\/models\/(?!qwen)|\/assets\/ort-wasm[^/]*\.(mjs|wasm)$/,
    handler: 'CacheFirst',
    options: { cacheName: MODEL_CACHE, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 30 } },
  },
];

export default defineConfig({
  // /api goes to the API server in development (server/, port 4000), so the app and the API share an origin and its cookies.
  server: { port: 3000, host: '0.0.0.0', proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:4000' } },
  plugins: [
    react(),
    // Service worker (Workbox): the app shell is precached, so the app opens without a connection. Catalogue photos and the
    // on-device models are cached on first use; Profile > Offline can download all of them at once (services/offline.ts).
    VitePWA({
      registerType: 'prompt', // a new version waits until you press Refresh (components/AppStatus.tsx)
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'], // the manifest icons are added on their own
      manifest: {
        id: '/',
        name: 'Fashion Fusion',
        short_name: 'Fashion Fusion',
        description: 'Outfit ideas for your day, a wardrobe of your own clothes and a style chat, all on your device.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f3f4f7',
        theme_color: '#f3f4f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // HTML, JS (the catalogue, styles and trends data are inside it), CSS and fonts: about 2 MB.
        globPatterns: ['**/*.{js,css,html,woff2}'],
        globIgnores: ['models/**', 'catalog/**', '**/ort-wasm*'], // big files: cached on use or by the offline download
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/(models|catalog|api)\//, /^\/(sitemap\.xml|robots\.txt)$/],
        clientsClaim: true, // the first visit is controlled straight away, so photos it shows are cached
        cleanupOutdatedCaches: true,
        runtimeCaching,
      },
    }),
  ],
  // transformers.js loads its WASM runtime from /ort/ (copied from node_modules, see services/textModel.ts).
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000, // some tests rank hundreds of lists with the real text model; CI machines are slower
  },
});
