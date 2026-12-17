
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),

    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
        globIgnores: ['**/SoldierEncyclopedia-*.js'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/SoldierEncyclopedia-[^/]+\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'paper-army-lazy-assets-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60 * 24 * 180,
              },
            },
          },
          {
            urlPattern: /\/audio\/[^/]+\.mp3$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'paper-army-audio-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 2,
                maxAgeSeconds: 60 * 60 * 24 * 180,
              },
            },
          },
        ],
      },
      manifest: {
        name: 'PAPER ARMY',
        short_name: 'PAPER ARMY',
        description: 'Draw to Defend',
        theme_color: '#f5efe3',
        background_color: '#f5efe3',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/webicon-192.webp',
            sizes: '192x192',
            type: 'image/webp',
            purpose: 'any',
          },
          {
            src: '/webicon.webp',
            sizes: '512x512',
            type: 'image/webp',
            purpose: 'any',
          },
        ],
      },
    })
  ],

  server: {
    host: '0.0.0.0',

    allowedHosts: [
      'tracks-gst-assistance-rounds.trycloudflare.com',
    ],
  },
})
