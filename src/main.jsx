import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/** Kill leftover PWA workers/caches that freeze Chrome on an old build while Vite is running. */
async function clearDevServiceWorkers() {
  if (!('serviceWorker' in navigator)) return

  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* ignore registration errors (e.g. private mode) */
      })
    })
    return
  }

  const hadController = Boolean(navigator.serviceWorker.controller)
  const regs = await navigator.serviceWorker.getRegistrations()
  await Promise.all(regs.map((r) => r.unregister()))
  if ('caches' in window) {
    const keys = await caches.keys()
    await Promise.all(keys.map((k) => caches.delete(k)))
  }
  // One reload after unregister so the page is no longer controlled by the stale worker.
  if (hadController && !sessionStorage.getItem('ft-sw-cleared')) {
    sessionStorage.setItem('ft-sw-cleared', '1')
    window.location.reload()
  }
}

clearDevServiceWorkers()
