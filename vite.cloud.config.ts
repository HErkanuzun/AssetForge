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

/**
 * Açılış perdesi: sitenin "uygulamaya git" perdesi (scripts/landing/site.css #wipe) kapalı halde buradan devam eder,
 * uygulama çizilince src/renderer/src/boot.ts açar. İlk boyamada görünsün diye biçimi satır içinde; betik yok (CSP).
 * Aynı kökenli sayfa geçişi (@view-transition) destekleyen tarayıcılarda iki perde birbirine karışarak geçer.
 */
export const BOOT_STYLE = `<style>
@view-transition{navigation:auto}
html,body{margin:0;height:100%;background:#07080c}
#boot{position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden}
#boot .bw{position:absolute;inset:0;display:grid;grid-template-rows:repeat(3,1fr)}
#boot .bw i{display:block;margin:0 -10%;background:linear-gradient(90deg,#ff6a2b,#ff9a4d 40%,#1a1d2b 40.5%,#10121b);transform:translateX(0) skewX(-12deg)}
#boot .bm{position:absolute;left:58%;top:50%;transform:translate(-50%,-50%);display:grid;justify-items:center;gap:12px;color:#fff;font:700 19px/1 'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif;letter-spacing:.01em}
#boot .bm svg{filter:drop-shadow(0 0 22px rgba(255,106,43,.45))}
#boot .bm u{display:block;width:150px;height:3px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
#boot .bm u i{display:block;width:40%;height:100%;background:linear-gradient(90deg,#ff6a2b,#ffc07a);animation:bootBar 1.1s ease-in-out infinite}
#boot.out .bw i{animation:bootOut .55s cubic-bezier(.7,0,.3,1) forwards}
#boot.out .bw i:nth-child(2){animation-delay:.05s}
#boot.out .bw i:nth-child(3){animation-delay:.1s}
#boot.out .bm{animation:bootMark .3s ease forwards}
@keyframes bootOut{to{transform:translateX(101%) skewX(-12deg)}}
@keyframes bootMark{to{opacity:0;transform:translate(-50%,-50%) scale(.92)}}
@keyframes bootBar{from{transform:translateX(-100%)}to{transform:translateX(250%)}}
@media (prefers-reduced-motion:reduce){#boot.out{opacity:0;transition:opacity .25s}#boot.out .bw i,#boot.out .bm{animation:none}}
</style>`
export const BOOT_HTML = `<div id="boot" aria-hidden="true"><div class="bw"><i></i><i></i><i></i></div><div class="bm"><svg width="58" height="58" viewBox="0 0 64 64"><defs><linearGradient id="boot-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb547"/><stop offset=".55" stop-color="#ff6a2b"/><stop offset="1" stop-color="#e2235f"/></linearGradient></defs><path d="M32 3 57 17.5v29L32 61 7 46.5v-29z" fill="url(#boot-g)"/><path d="M17 27h25c0 5 3 7 7 7v3H38l3 9H23l3-9h-4c-3 0-5-3-5-6z" fill="#14070a" fill-opacity=".88"/><path d="M44 15l2-5M49 19l4-3M47 24h5" stroke="#fff6d8" stroke-width="2.4" stroke-linecap="round"/></svg><b>AssetForge</b><u><i></i></u></div></div>`

function cloudHtml(): Plugin {
  return {
    name: 'assetforge-cloud-html',
    transformIndexHtml(html) {
      return html
        .replace(/connect-src [^;]*;/, `connect-src 'self' blob: data:${origin ? ' ' + origin : ''};`)
        .replace(/img-src [^;]*;/, "img-src 'self' data: blob:;")
        .replace(/media-src [^;]*;/, "media-src 'self' blob:;")
        .replace('<title>AssetForge</title>', `<title>AssetForge Web</title>\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    ${BOOT_STYLE}`)
        .replace('<div id="root"></div>', `${BOOT_HTML}\n    <div id="root"></div>`)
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
