// SPDX-License-Identifier: AGPL-3.0-only
// Herkese açık web sürümü: arayüz, masaüstü yerine doğrudan Supabase'e (account.config.json) bağlanan statik bir site
// olarak derlenir. npm run build:cloud → out/cloud (herhangi bir statik barındırmaya konur), npm run dev:cloud → yerel.
// Sayfanın güvenlik politikası yalnızca hesap sunucusuna bağlantıya izin verir.
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json'
import account from './account.config.json'

const server = (process.env.VITE_FORGE_ACCOUNT_URL || (account as { url?: string }).url || '').trim()
const origin = /^https?:\/\//.test(server) ? new URL(server).origin : ''

function cloudHtml(): Plugin {
  return {
    name: 'assetforge-cloud-html',
    transformIndexHtml(html) {
      return html
        .replace(/connect-src [^;]*;/, `connect-src 'self'${origin ? ' ' + origin : ''};`)
        .replace(/img-src [^;]*;/, "img-src 'self' data: blob:;")
        .replace(/media-src [^;]*;/, "media-src 'self' blob:;")
        .replace('<title>AssetForge</title>', '<title>AssetForge Web</title>\n    <meta name="viewport" content="width=device-width, initial-scale=1" />')
    }
  }
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [react(), cloudHtml()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    'import.meta.env.VITE_FORGE_CLOUD': JSON.stringify('1')
  },
  build: { outDir: resolve(__dirname, 'out/cloud'), emptyOutDir: true, chunkSizeWarningLimit: 5000 },
  server: { port: 5190, strictPort: true }
})
