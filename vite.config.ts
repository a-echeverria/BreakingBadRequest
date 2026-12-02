import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import webExtension from 'vite-plugin-web-extension'
import path from 'path'

// Vite marks built <script type=module> / preload tags with `crossorigin`, which
// forces the whole module graph to be fetched in CORS mode. Normal extension
// pages are exempt, but the DevTools panel document is NOT — so a crossorigin
// panel would fail to load its shared chunks and render blank. Stripping the
// attribute makes those fetches same-origin. It's a no-op for the other pages.
const stripCrossorigin = {
  name: 'strip-crossorigin',
  transformIndexHtml: {
    order: 'post' as const,
    handler(html: string) {
      return html.replace(/\s+crossorigin/g, '')
    },
  },
}

export default defineConfig(({ mode }) => {
  const isFirefox = mode === 'firefox'
  const manifest = isFirefox ? './manifest.firefox.json' : './manifest.chrome.json'

  return {
    plugins: [
      vue(),
      webExtension({
        manifest,
        additionalInputs: [
          'src/injected/interceptor.ts',
          'src/devtools/devtools.html',
          'src/devtools/panel.html',
        ],
        disableAutoLaunch: true,
      }),
      stripCrossorigin,
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      outDir: isFirefox ? 'dist/firefox' : 'dist/chrome',
      emptyOutDir: true,
      // ES2022 keeps class fields native. Lower targets make esbuild emit a
      // `__publicField` helper as top-level `var`s outside the interceptor's
      // IIFE; in the page's MAIN world those become globals that the page's own
      // minified code overwrites (e.g. Google Sheets' `I`), so constructing the
      // patched XMLHttpRequest calls into page code and throws.
      target: 'es2022',
      rollupOptions: {
        output: {
          entryFileNames: (chunk) => {
            if (chunk.facadeModuleId) {
              const srcDir = path.resolve(__dirname, 'src')
              const rel = path.relative(srcDir, chunk.facadeModuleId)
                .replace('.ts', '.js')
                .split(path.sep)
                .join('/')
              return `src/${rel}`
            }
            return 'assets/[name]-[hash].js'
          },
        },
      },
    },
  }
})
