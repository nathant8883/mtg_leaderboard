import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Each build's own mark: the saved API cache is thrown away when it changes (services/queryCache.ts)
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // src/sw.ts is the service worker: the same caching the plugin generated before, plus push
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt', // Changed from 'autoUpdate' to require user consent
      // logo.png is the live game's centre button: without it Quick Play offline has a hole in the middle.
      // learn/*.jpg are How PodPal works' pictures
      includeAssets: ['favicon.ico', 'robots.txt', 'manifest.json', 'icons/*.png', 'fonts/*.woff2', 'logo.png', 'learn/*.jpg'],
      // public/manifest.json is the app's one manifest (index.html links it); the plugin writes none
      manifest: false,
      injectManifest: {
        // The app shell
        globPatterns: ['**/*.{js,css,html}'],
      },
      devOptions: {
        enabled: false, // Disabled: SW intercepts Vite proxy in dev mode
        type: 'module',
        /* To test PWA/caching features:
         * 1. npm run build
         * 2. npm run preview (serves production build on localhost:4173)
         * 3. Test offline functionality, cache warmup, install prompt, etc.
         */
      }
    })
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:7777',
        changeOrigin: true,
      }
    }
  },
  preview: {
    port: 5173, // Use same port as dev for consistency
    proxy: {
      '/api': {
        target: 'http://localhost:7777',
        changeOrigin: true,
      }
    }
  }
})
