import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  test: { environment: 'node' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Kleiderschrank', short_name: 'Kleiderschrank', lang: 'de',
        display: 'standalone', background_color: '#f7f4ee', theme_color: '#f7f4ee',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,woff2,svg,webmanifest}'], maximumFileSizeToCacheInBytes: 30 * 1024 * 1024, runtimeCaching: [
        { urlPattern: /\.(onnx|wasm|json)$/, handler: 'CacheFirst', options: { cacheName: 'models' } },
        { urlPattern: ({ url }: { url: URL }) => url.hostname.includes('staticimgly'), handler: 'CacheFirst', options: { cacheName: 'bg-model' } },
      ] },
    }),
  ],
});
