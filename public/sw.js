/*
 * Service worker "pembuang shell lama" (diakses lewat /sw.js).
 *
 * Perangkat yang masih memegang service worker LAMA mendaftar di /sw.js, jadi
 * saat browser memeriksa update, skrip inilah yang diterima. Tugasnya satu:
 *   1. melepas diri sendiri dari pendaftaran,
 *   2. memuat ulang halaman yang sedang terbuka.
 * Akibatnya shell basi (JS versi lama) langsung tergantikan oleh build terbaru
 * dari server, tanpa pengguna perlu hard refresh (Ctrl+F5).
 *
 * Aplikasi terbaru mendaftarkan service worker di /sw-v2.js (lihat
 * vite.config.ts dan src/lib/pwa.ts), sehingga skrip ini tidak akan pernah
 * mengganggu perangkat yang sudah normal — hanya dipakai sekali untuk
 * "mengusir" service worker lama, lalu registrasinya dihapus.
 *
 * Tidak ada handler fetch: setelah skrip ini aktif, semua permintaan langsung
 * ke jaringan (halaman selalu segar dari server).
 */

self.addEventListener('install', () => {
  // Aktif segera tanpa menunggu halaman lama ditutup.
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        // 1) Hapus pendaftaran service worker lama ini.
        await self.registration.unregister()
        // 2) Muat ulang semua jendela aplikasi agar memakai shell terbaru.
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        await Promise.all(
          clients.map((client) => client.navigate(client.url).catch(() => null)),
        )
      } catch {
        // Gagal sekalipun tidak berbahaya: kunjungan berikutnya tetap memuat
        // halaman segar dari server karena service worker sudah dilepas.
      }
    })(),
  )
})
