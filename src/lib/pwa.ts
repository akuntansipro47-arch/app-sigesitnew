/**
 * Pendaftaran service worker + pengecekan versi baru.
 *
 * Catatan: halaman TIDAK di-reload otomatis saat service worker baru mengambil
 * alih (event `controllerchange`). Dulu reload otomatis dipasang sejak halaman
 * login dibuka, sehingga login bisa terputus tepat ketika tombol "Masuk"
 * ditekan — form jadi kosong dan pengguna harus refresh manual dahulu.
 *
 * Kesegaran tampilan kini dijamin dari sisi Workbox: permintaan navigasi
 * memakai strategi NetworkFirst (lihat vite.config.ts), jadi index.html selalu
 * diambil dari server saat online tanpa menunggu service worker berganti.
 * Pengecekan di sini tetap berguna agar service worker & cache ikut diperbarui
 * untuk pemakaian offline.
 */

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000
const VERSION_REFRESH_GUARD = 'sigesit.version.refresh'
const VERSION_CHECK_TIMEOUT_MS = 4000

/** AbortSignal.timeout tidak ada di browser lama; sediakan fallback manual. */
function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms)
  }
  if (typeof AbortController === 'undefined') return undefined
  const controller = new AbortController()
  window.setTimeout(() => controller.abort(), ms)
  return controller.signal
}

/**
 * Pastikan bundle yang berjalan sama dengan build terbaru di server.
 *
 * Perangkat yang menyimpan shell PWA lama (service worker versi sebelumnya)
 * bisa tetap menjalankan JavaScript lama walau server sudah diperbarui, sehingga
 * perbaikan di halaman login tidak pernah sampai ke pengguna. Bila versi build
 * berbeda, service worker lama dilepas, cache lama dihapus, lalu halaman dimuat
 * ulang sekali. Setelah itu shell diambil langsung dari server.
 */
export async function ensureFreshBuild(): Promise<void> {
  if (!import.meta.env.PROD) return
  try {
    // Cek versi tidak boleh menahan tampilnya halaman: batasi waktunya, karena
    // koneksi lambat/offline akan melempar error dan app lanjut seperti biasa.
    const response = await fetch(`/version.json?ts=${Date.now()}`, {
      cache: 'no-store',
      signal: timeoutSignal(VERSION_CHECK_TIMEOUT_MS),
    })
    if (!response.ok) return
    const data = (await response.json()) as { version?: string }
    if (!data.version || data.version === __APP_VERSION__) return
    // Satu kali muat ulang per versi server, supaya tidak terjadi reload berulang
    // bila server masih menyajikan bundle lama.
    if (window.sessionStorage.getItem(VERSION_REFRESH_GUARD) === data.version) return
    window.sessionStorage.setItem(VERSION_REFRESH_GUARD, data.version)
    console.info(`[SIGESIT] Bundle lama (${__APP_VERSION__}) terdeteksi; memuat versi ${data.version} dari server.`)

    const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
    await Promise.all(registrations.map((registration) => registration.unregister().catch(() => false)))
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)))
    }
    window.location.replace(window.location.href)
  } catch {
    // Offline atau version.json tidak tersedia: biarkan app berjalan seperti biasa.
  }
}

export function initPwaAutoUpdate(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  const checkForUpdate = () => {
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {})
  }

  void navigator.serviceWorker
    // /sw-v2.js = service worker sungguhan (lihat vite.config.ts).
    // /sw.js kini berisi skrip pembuang untuk mengusir service worker LAMA di
    // perangkat yang masih menyajikan shell basi.
    .register('/sw-v2.js', { scope: '/' })
    .then((registration) => registration.update())
    .catch((err) => console.warn('Gagal mendaftarkan service worker:', err))

  // Cek ulang saat tab kembali aktif dan secara berkala selama app terbuka.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate()
  })
  window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS)
}
