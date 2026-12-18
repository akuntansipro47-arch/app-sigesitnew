import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const BUILD_VERSION = Date.now().toString(36).toUpperCase()

/**
 * Tulis identitas build ke dist/version.json. Halaman membandingkan nilai ini
 * dengan __APP_VERSION__ milik bundle yang sedang berjalan; kalau berbeda,
 * perangkat masih memakai shell PWA lama dan perlu dimuat ulang (lihat
 * ensureFreshBuild di src/lib/pwa.ts).
 */
function emitVersionFile(): Plugin {
  return {
    name: 'sigesit-emit-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: BUILD_VERSION, builtAt: new Date().toISOString() }),
      })
    },
  }
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  plugins: [
    react(),
    emitVersionFile(),
    VitePWA({
      registerType: 'none',
      // Registrasi ditangani sendiri di src/lib/pwa.ts (main.tsx) supaya
      // pengecekan update berjalan sejak halaman login, bukan setelah login.
      injectRegister: false,
      // Nama file diganti ke sw-v2.js agar service worker LAMA (yang mendaftar
      // di /sw.js) bisa "diusir": /sw.js kini berisi skrip pembuang yang
      // melepas dirinya sendiri lalu memuat ulang halaman (lihat public/sw.js).
      filename: 'sw-v2.js',
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Jangan pakai index.html dari precache untuk navigasi. Workbox akan
        // terus menyajikan HTML lama sampai service worker baru aktif, sehingga
        // halaman login bisa tertahan di bundle lama. NetworkFirst membuat
        // HTML selalu diambil dari server saat online (cache hanya dipakai
        // saat offline), tanpa perlu reload paksa dari halaman.
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sigesit-pages',
              networkTimeoutSeconds: 3,
              // Paksa revalidasi ke server (ETag) agar HTML tidak diambil dari
              // cache HTTP browser yang mungkin masih versi lama.
              fetchOptions: { cache: 'no-cache' },
              expiration: {
                maxEntries: 10,
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: `google-fonts-cache-${BUILD_VERSION}`,
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: `gstatic-fonts-cache-${BUILD_VERSION}`,
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      manifest: {
        name: 'SIGESIT Sandas PKM Padasuka',
        short_name: 'SIGESIT',
        description: 'Pendataan sanitasi dan kesehatan lingkungan PKM Padasuka.',
        theme_color: '#123f3d',
        background_color: '#f4f7f5',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: '/sigesit-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/sigesit-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }
        ],
      },
    }),
  ],
})