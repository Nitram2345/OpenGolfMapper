import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { TERRAIN_CACHE } from './src/config';

export default defineConfig({
  base: '/OpenGolfMapper/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      pwaAssets: { config: true },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, globPatterns: ['**/*.{js,mjs,css,html,png,svg,ico}'],
        // terrain tiles (Mapterhorn + AWS fallback): once seen, available offline and during an outage
        runtimeCaching: [{
          urlPattern: /^https:\/\/(tiles\.mapterhorn\.com|s3\.amazonaws\.com\/elevation-tiles-prod)\//,
          handler: 'CacheFirst',
          options: { cacheName: 'terrain', cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: TERRAIN_CACHE.maxEntries, maxAgeSeconds: TERRAIN_CACHE.maxAgeDays * 86400 } },
        }],
      },
      manifest: {
        name: 'OpenGolfMapper',
        short_name: 'GolfMapper',
        lang: 'de',
        start_url: '/OpenGolfMapper/',
        scope: '/OpenGolfMapper/',
        display: 'standalone',
        theme_color: '#2e7d32',
        background_color: '#ffffff',
      },
    }),
  ],
  test: { environment: 'node' },
});
