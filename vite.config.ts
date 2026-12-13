import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/OpenGolfMapper/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      pwaAssets: { config: true },
      workbox: { maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, globPatterns: ['**/*.{js,mjs,css,html,png,svg,ico}'] },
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
