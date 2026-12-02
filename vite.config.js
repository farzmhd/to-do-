import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Taskly',
        short_name: 'Taskly',
        description: 'Taskly — your calm, focused productivity space.',
        theme_color: '#7658df',
        background_color: '#f7f7fb',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        // Let the Android app download link reach the real file.
        navigateFallbackDenylist: [/\.apk$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
