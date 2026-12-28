import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // O repositório é publicado em https://adegasantaines.github.io/gestao/
  base: '/gestao/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Adega Santa Inês - Gestão',
        short_name: 'Adega Gestão',
        description: 'Painel de gestão da Adega Santa Inês',
        theme_color: '#111827',
        background_color: '#0b1020',
        display: 'standalone',
        start_url: '/gestao/',
        scope: '/gestao/',
        icons: [
          { src: '/gestao/pwa-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
          { src: '/gestao/pwa-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' }
        ]
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,ico}']
      }
    })
  ]
})
