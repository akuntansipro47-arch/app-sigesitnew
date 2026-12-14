import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { TranslationProvider } from './i18n/context'
import { initPwaAutoUpdate, ensureFreshBuild } from './lib/pwa'
import './index.css'
import App from './App.tsx'

// Pastikan bundle yang berjalan adalah build terbaru, lalu daftarkan service
// worker + cek versi baru sejak halaman dibuka (termasuk halaman login), supaya
// user tidak tertahan di bundle lama dari cache PWA.
void ensureFreshBuild().then(() => initPwaAutoUpdate())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TranslationProvider>
      <App />
    </TranslationProvider>
  </StrictMode>,
)
