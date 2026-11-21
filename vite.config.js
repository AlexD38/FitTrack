import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** Dev-only: force no-store + Clear-Site-Data on HTML (Vite overwrites early setHeader). */
function clearSiteDataOnHtml() {
  return {
    name: 'clear-site-data-on-html',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '/').split('?')[0]
        const accept = req.headers.accept || ''
        const isHtmlNav =
          req.method === 'GET' &&
          (path === '/' || path === '/index.html' || accept.includes('text/html'))

        const origEnd = res.end
        res.end = function patchedEnd(...args) {
          if (!res.headersSent) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
            res.setHeader('Pragma', 'no-cache')
            // "cache" only — wiping "storage" would clear the one-shot bust cookie and loop.
            if (isHtmlNav) res.setHeader('Clear-Site-Data', '"cache"')
          }
          return origEnd.apply(this, args)
        }
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    }),
    clearSiteDataOnHtml(),
  ],
  server: {
    host: true,
    port: 4731,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 4731,
    strictPort: true,
  },
})
