// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi: docs/ altındaki Markdown sayfalarını bağımlılıksız statik HTML'e çevirir → site/
//
//   node scripts/docs-site.mjs [çıkış klasörü] [--versions] [--i18n-status]
//
// Adresler uzantısızdır: guide/install.md → <dil>/guide/install/ (klasör + index.html, her statik sunucuda çalışır).
//   <dil>/…           en güncel sürüm (kök)
//   v/<x.y>/<dil>/…   belirli bir sürümün belgesi (--versions: git geçmişindeki her "Release vX.Y.Z" işlemesinden)
// Diller: docs/i18n/<dil>/<sayfa>.md çevirisi varsa o, yoksa İngilizce metin + "henüz çevrilmedi" notu. Çevirinin ilk
// satırı İngilizce kaynağın özetini taşır (<!-- source: abc123 -->); kaynak değiştiyse sayfada "çeviri eski" notu çıkar.
// Eski adresler (guide/install.html) yeni adrese yönlenir; 404 sayfası bilinmeyen sürüm / dil / sayfayı en yakına götürür.
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeLanding } from './landing.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DOCS = path.join(ROOT, 'docs')
export const REPO = 'https://github.com/HErkanuzun/AssetForge'
export const SITE_URL = 'https://herkanuzun.github.io/AssetForge/'

/** Kenar çubuğu; sıra = önceki / sonraki bağlantılarının sırası. Yollar docs/ köküne göredir (CHANGELOG.md depo kökünden) */
export const NAV = [
  { id: 'start', title: 'Get started', pages: ['guide/index.md', 'guide/install.md', 'guide/workshop.md', 'guide/game-style.md', 'guide/shortcuts.md', 'guide/pipelines.md'] },
  {
    id: 'build',
    title: 'Build a game',
    pages: [
      'guide/animation.md',
      'guide/sound.md',
      'guide/texture-lab.md',
      'guide/vfx-lab.md',
      'guide/music-room.md',
      'guide/ui-studio.md',
      'guide/pixel-studio.md',
      'guide/external-tools.md',
      'guide/world.md',
      'guide/map-designer.md',
      'guide/game.md',
      'guide/story.md',
      'guide/release.md'
    ]
  },
  { id: 'tools', title: 'Connect tools', pages: ['guide/unreal.md', 'guide/comfyui.md', 'guide/agents.md', 'guide/team.md', 'guide/accounts.md'] },
  { id: 'reference', title: 'Reference', pages: ['reference/nodes.md', 'reference/mcp.md', 'FORMAT.md', 'guide/troubleshooting.md', 'RELEASING.md', 'CHANGELOG.md'] }
]
export const PAGES = NAV.flatMap((s) => s.pages)
const CHANGELOG = 'CHANGELOG.md'

/** Sitenin dilleri (README'lerle aynı); İngilizce kaynak dildir */
export const LANGS = { en: 'English', tr: 'Türkçe', es: 'Español', 'zh-CN': '简体中文' }
const LANG_IDS = Object.keys(LANGS)

/** Sayfa çerçevesinin metinleri */
const UI = {
  en: {
    docs: 'AssetForge docs',
    search: 'Search the docs (press /)',
    none: 'No results for',
    prev: 'Previous',
    next: 'Next',
    edit: 'Edit this page',
    translate: 'Help translate this page',
    download: 'Download',
    menu: 'Menu',
    version: 'Version',
    language: 'Language',
    latest: 'latest',
    toc: 'On this page',
    old: (v, l) => `You are reading the documentation for AssetForge ${v}. The latest version is ${l}.`,
    goLatest: 'Open this page in the latest docs',
    changes: 'What changed since then',
    untranslated: 'This page has not been translated into English yet, so it is shown in English.',
    outdated: 'The English page has changed since this translation was made, so some details may be missing.',
    readEnglish: 'Read the English page',
    changelog: 'Release notes',
    nav: { start: 'Get started', build: 'Build a game', tools: 'Connect tools', reference: 'Reference' }
  },
  tr: {
    docs: 'AssetForge belgeleri',
    search: 'Belgelerde ara (/ tuşu)',
    none: 'Sonuç yok:',
    prev: 'Önceki',
    next: 'Sonraki',
    edit: 'Bu sayfayı düzenle',
    translate: 'Bu sayfanın çevirisine yardım et',
    download: 'İndir',
    menu: 'Menü',
    version: 'Sürüm',
    language: 'Dil',
    latest: 'güncel',
    toc: 'Bu sayfada',
    old: (v, l) => `AssetForge ${v} sürümünün belgesini okuyorsunuz. En güncel sürüm ${l}.`,
    goLatest: 'Bu sayfanın güncel halini aç',
    changes: 'O sürümden bu yana neler değişti',
    untranslated: 'Bu sayfa henüz Türkçeye çevrilmedi; İngilizcesi gösteriliyor.',
    outdated: 'Bu çeviri yapıldıktan sonra İngilizce sayfa değişti; bazı ayrıntılar eksik olabilir.',
    readEnglish: 'İngilizcesini oku',
    changelog: 'Sürüm notları',
    nav: { start: 'Başlarken', build: 'Oyun yap', tools: 'Araçları bağla', reference: 'Başvuru' }
  },
  es: {
    docs: 'Documentación de AssetForge',
    search: 'Buscar en la documentación (/)',
    none: 'Sin resultados para',
    prev: 'Anterior',
    next: 'Siguiente',
    edit: 'Editar esta página',
    translate: 'Ayuda a traducir esta página',
    download: 'Descargar',
    menu: 'Menú',
    version: 'Versión',
    language: 'Idioma',
    latest: 'actual',
    toc: 'En esta página',
    old: (v, l) => `Estás leyendo la documentación de AssetForge ${v}. La versión más reciente es la ${l}.`,
    goLatest: 'Abrir esta página en la documentación actual',
    changes: 'Qué ha cambiado desde entonces',
    untranslated: 'Esta página aún no está traducida al español, así que se muestra en inglés.',
    outdated: 'La página en inglés ha cambiado desde que se hizo esta traducción; puede faltar algún detalle.',
    readEnglish: 'Leer la página en inglés',
    changelog: 'Notas de la versión',
    nav: { start: 'Primeros pasos', build: 'Crea un juego', tools: 'Conecta herramientas', reference: 'Referencia' }
  },
  'zh-CN': {
    docs: 'AssetForge 文档',
    search: '搜索文档（按 /）',
    none: '没有找到',
    prev: '上一页',
    next: '下一页',
    edit: '编辑此页',
    translate: '帮助翻译此页',
    download: '下载',
    menu: '菜单',
    version: '版本',
    language: '语言',
    latest: '最新',
    toc: '本页内容',
    old: (v, l) => `你正在阅读 AssetForge ${v} 的文档。最新版本是 ${l}。`,
    goLatest: '在最新文档中打开此页',
    changes: '此后有哪些变化',
    untranslated: '此页尚未翻译成中文，暂以英文显示。',
    outdated: '此译文完成后英文原页已有更新，部分细节可能缺失。',
    readEnglish: '阅读英文原页',
    changelog: '更新日志',
    nav: { start: '入门', build: '制作游戏', tools: '连接工具', reference: '参考' }
  }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** GitHub ile aynı başlık bağlantısı: küçük harf, noktalama atılır, boşluk → tire */
export function slug(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

/** Sayfanın adresi (dil köküne göre): guide/install.md → guide/install/, guide/index.md → guide/, FORMAT.md → format/ */
export function pageUrl(page) {
  const parts = page.replace(/\.md$/i, '').split('/')
  const last = parts.pop().toLowerCase()
  const dirs = parts.map((x) => x.toLowerCase())
  if (last !== 'index') dirs.push(last)
  return dirs.length ? dirs.join('/') + '/' : ''
}

/** İki sayfa adresi arasındaki göreli bağlantı (ikisi de "/" ile biten klasör adresi) */
export function relUrl(from, to) {
  const r = path.posix.relative(from || '.', to || '.')
  return r ? r + '/' : './'
}

/** İngilizce kaynağın kısa özeti (çevirinin hangi metinden yapıldığını işaretler) */
export const sourceHash = (md) => crypto.createHash('sha1').update(md.replace(/\r\n/g, '\n')).digest('hex').slice(0, 10)
const SOURCE_MARK = /<!--\s*source:\s*([0-9a-f]{6,40})\b[^>]*-->/

// Dönüştürülen sürümün sayfa kümesi (bağlantılar bu kümeye göre çözülür)
let ACTIVE = new Set(PAGES)

/** Bağlantı hedefi: sitedeki sayfa → göreli klasör adresi; görsel → img: (sonra paylaşılan dosyaya bağlanır);
 *  docs/ dışındaki dosya → GitHub'daki hali */
function href(target, page) {
  if (/^([a-z]+:|#|\/\/)/i.test(target)) return target
  const [file, hash] = target.split('#')
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(page), file))
  const h = hash ? '#' + hash : ''
  if (ACTIVE.has(resolved)) return relUrl(pageUrl(page), pageUrl(resolved)) + h
  // Depo kökündeki sürüm notları da sitenin sayfası
  if (resolved === '../' + CHANGELOG && ACTIVE.has(CHANGELOG)) return relUrl(pageUrl(page), pageUrl(CHANGELOG)) + h
  if (resolved.startsWith('../')) return `${REPO}/blob/main/${resolved.slice(3)}${h}`
  if (/\.(png|jpe?g|gif|svg|webp)$/i.test(file)) return 'img:' + resolved
  return `${REPO}/blob/main/docs/${resolved}${h}`
}

/** Satır içi: kaçış, `kod`, ![resim](), [bağlantı](), **kalın**, *eğik* */
export function inline(s, page = 'guide/index.md') {
  const codes = []
  let out = s.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(`<code>${esc(c)}</code>`)
    return `\u0000${codes.length - 1}\u0000`
  })
  out = esc(out)
    .replace(/\\\|/g, '|')
    .replace(/&lt;(https?:\/\/[^\s&]+)&gt;/g, (_, u) => `<a href="${u}"${u.startsWith(SITE_URL) ? '' : ' rel="noreferrer"'}>${u}</a>`)
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${esc(href(src, page))}" alt="${alt}" loading="lazy">`)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, to) => {
    const h = href(to.replace(/&amp;/g, '&'), page)
    const ext = /^https?:/.test(h) && !h.startsWith(SITE_URL)
    return `<a href="${esc(h)}"${ext ? ' rel="noreferrer"' : ''}>${text}</a>`
  })
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)])
}

const LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/
const FENCE = /^\s*```/
const TABLE_SEP = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/

function cells(line) {
  const t = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  const out = []
  let cur = ''
  let code = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (c === '\\' && t[i + 1] === '|') {
      cur += '\\|'
      i++
    } else if (c === '`') {
      code = !code
      cur += c
    } else if (c === '|' && !code) {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  out.push(cur.trim())
  return out
}

const isBlockStart = (l, next) => /^#{1,6}\s/.test(l) || FENCE.test(l) || LIST.test(l) || /^\s*>/.test(l) || (/^\s*\|/.test(l) && TABLE_SEP.test(next ?? ''))

// Çince/Japonca metinde satır sonu boşluğa dönüşmez: iki taraf da CJK ise satırlar bitişik birleşir
const CJK = /[　-〿぀-ヿ㐀-鿿豈-﫿＀-￯]/
const softBreak = (a, b) => (CJK.test(a.trim().slice(-1)) && CJK.test((b ?? '').trim().charAt(0)) ? '' : ' ')
const joinLines = (ls) => ls.map((x, k) => x.trim() + (k < ls.length - 1 ? softBreak(x, ls[k + 1]) : '')).join('')

/** Blok düzeyi Markdown → HTML. ctx.headings başlıkları toplar (sayfa içi gezinme ve arama için).
 *  Başlık sonundaki {#kimlik} bağlantıyı sabitler (çeviriler İngilizce başlık bağlantılarını korur). */
export function blocks(md, ctx) {
  const lines = md.split(/\r?\n/)
  const out = []
  for (let i = 0; i < lines.length;) {
    const l = lines[i]
    if (!l.trim()) {
      i++
      continue
    }
    if (FENCE.test(l)) {
      const lang = l.trim().slice(3).trim()
      const code = []
      while (++i < lines.length && !FENCE.test(lines[i])) code.push(lines[i])
      i++
      out.push(`<pre><code${lang ? ` class="lang-${esc(lang)}"` : ''}>${esc(code.join('\n'))}</code></pre>`)
      continue
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l)
    if (h) {
      const level = h[1].length
      const fixed = /\s*\{#([\w.-]+)\}\s*$/.exec(h[2])
      const html = inline(fixed ? h[2].slice(0, fixed.index) : h[2], ctx.page)
      let id = fixed ? fixed[1] : slug(html)
      if (ctx.ids.has(id)) {
        let n = 1
        while (ctx.ids.has(`${id}-${n}`)) n++
        id = `${id}-${n}`
      }
      ctx.ids.add(id)
      ctx.headings.push({ level, id, text: html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') })
      out.push(level === 1 ? `<h1 id="${id}">${html}</h1>` : `<h${level} id="${id}">${html}<a class="anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>`)
      i++
      continue
    }
    if (/^\s*\|/.test(l) && TABLE_SEP.test(lines[i + 1] ?? '')) {
      const head = cells(l)
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''))
      i += 2
      const rows = []
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]))
      const td = (tag, c, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ''}>${inline(c.replace(/\\\|/g, '|'), ctx.page)}</${tag}>`
      out.push(
        `<div class="table"><table><thead><tr>${head.map((c, k) => td('th', c, k)).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => td('td', r[k] ?? '', k)).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      )
      continue
    }
    if (/^\s*>/.test(l)) {
      const quote = []
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ''))
      out.push(`<blockquote>${blocks(quote.join('\n'), ctx)}</blockquote>`)
      continue
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) {
      out.push('<hr>')
      i++
      continue
    }
    const m = LIST.exec(l)
    if (m) {
      const indent = m[1].length
      const ordered = /\d/.test(m[2])
      const start = ordered ? Number.parseInt(m[2], 10) : 1
      const items = []
      while (i < lines.length) {
        const lm = LIST.exec(lines[i])
        if (lm && lm[1].length === indent && /\d/.test(lm[2]) === ordered) {
          items.push([lm[3]])
          i++
        } else if (items.length && lines[i].trim() && (/^\s/.test(lines[i]) ? lines[i].search(/\S/) > indent : !isBlockStart(lines[i], lines[i + 1]))) {
          items[items.length - 1].push(lines[i].slice(Math.min(lines[i].search(/\S/), indent + 2)))
          i++
        } else if (!lines[i].trim() && LIST.exec(lines[i + 1] ?? '')?.[1].length === indent && /^\s*\d/.test(lines[i + 1]) === ordered) i++
        else if (!lines[i].trim() && items.length && (lines[i + 1] ?? '').search(/\S/) > indent && !LIST.exec(lines[i + 1] ?? '')) i++
        else break
      }
      const body = items.map((it) => {
        const nested = it.slice(1).some((x) => LIST.test(x) || FENCE.test(x))
        if (!nested) return inline(joinLines(it).replace(/\s+/g, ' ').trim(), ctx.page)
        const firstBlock = []
        let k = 0
        for (; k < it.length && !LIST.test(it[k]) && !FENCE.test(it[k]); k++) firstBlock.push(it[k])
        return inline(joinLines(firstBlock).trim(), ctx.page) + blocks(it.slice(k).join('\n'), ctx)
      })
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>${body.map((b) => `<li>${b}</li>`).join('')}</${tag}>`)
      continue
    }
    const para = []
    while (i < lines.length && lines[i].trim() && !(para.length && isBlockStart(lines[i], lines[i + 1]))) para.push(lines[i++])
    const joined = para.map((x, k) => x.trim() + (k < para.length - 1 ? (/ {2}$/.test(x) ? '\u0001' : softBreak(x, para[k + 1])) : '')).join('')
    out.push(`<p>${inline(joined, ctx.page).replace(/\u0001/g, '<br>')}</p>`)
  }
  return out.join('\n')
}

/** Bir sayfayı çevirir: { title, html, headings, text }. pages: bağlantıların çözüldüğü sayfa kümesi */
export function renderMarkdown(md, page = 'guide/index.md', pages = PAGES) {
  ACTIVE = new Set(pages)
  const ctx = { page, ids: new Set(), headings: [] }
  const html = blocks(md.replace(/<!--[\s\S]*?-->/g, ''), ctx)
  const title = ctx.headings.find((h) => h.level === 1)?.text ?? page
  const text = html
    .replace(/<pre>[\s\S]*?<\/pre>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return { title, html, headings: ctx.headings, text }
}

/** Sürüm notları (depo kökündeki CHANGELOG.md) site sayfası olarak: docs/ bağlantıları siteye, diğerleri GitHub'a */
function changelogMd(md) {
  return md.replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (_, to) => (to.startsWith('docs/') ? `](${to.slice(5)})` : `](../${to})`))
}

// ---------------------------------------------------------------------------------------------------------------
// Görünüm

const CSS = `:root{--bg:#f7f7f5;--panel:#fff;--text:#1d1f23;--muted:#5d636e;--line:#e2e3e0;--accent:#c2410c;--accent-soft:#fff1e8;--warn:#fff7d6;--warn-line:#ecd77a;--code:#f0f0ed;--side:260px}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#111214;--panel:#17191c;--text:#e6e7e9;--muted:#9aa0aa;--line:#2a2d32;--accent:#fb923c;--accent-soft:#2a1c12;--warn:#2a2412;--warn-line:#5c4d1c;--code:#202328}}
:root[data-theme=dark]{--bg:#111214;--panel:#17191c;--text:#e6e7e9;--muted:#9aa0aa;--line:#2a2d32;--accent:#fb923c;--accent-soft:#2a1c12;--warn:#2a2412;--warn-line:#5c4d1c;--code:#202328}
*{box-sizing:border-box}html{scroll-padding-top:72px}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif}
a{color:var(--accent)}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}header{position:sticky;top:0;z-index:5;display:flex;gap:10px;align-items:center;height:56px;padding:0 16px;background:var(--panel);border-bottom:1px solid var(--line)}
header .brand{display:flex;gap:10px;align-items:center;font-weight:650;color:var(--text);text-decoration:none;white-space:nowrap}header .brand img{width:28px;height:28px;border:0}
header .grow{flex:1}.pick select{appearance:none;-webkit-appearance:none;padding:5px 26px 5px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23888' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 9px center;color:var(--text);font:inherit;font-size:13.5px;cursor:pointer}
.search{position:relative;width:min(320px,40vw)}.search input{width:100%;padding:7px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit;font-size:14px}
.results{position:absolute;right:0;top:40px;width:min(440px,92vw);max-height:70vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.18);display:none}
.results.open{display:block}.results a{display:block;padding:9px 14px;color:var(--text);text-decoration:none;border-bottom:1px solid var(--line)}.results a:hover,.results a.sel{background:var(--accent-soft)}
.results small{display:block;color:var(--muted);font-size:12.5px}.results .none{padding:12px 14px;color:var(--muted);font-size:14px}
.menu{display:none;border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:8px;padding:6px 10px;font:inherit;font-size:14px}
.layout{display:grid;grid-template-columns:var(--side) minmax(0,1fr) 230px;max-width:1440px;margin:0 auto}
nav.side{position:sticky;top:56px;align-self:start;height:calc(100vh - 56px);overflow:auto;padding:20px 16px 40px;border-right:1px solid var(--line)}
nav.side h4{margin:18px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}nav.side h4:first-child{margin-top:0}
nav.side a{display:block;padding:5px 10px;border-radius:6px;color:var(--text);text-decoration:none;font-size:14.5px}nav.side a:hover{background:var(--code)}nav.side a.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
nav.side a.en::after{content:"EN";margin-left:6px;padding:0 4px;border:1px solid var(--line);border-radius:4px;font-size:10px;color:var(--muted);vertical-align:1px}
main{min-width:0;padding:28px 40px 80px}article{max-width:820px}h1{font-size:2rem;line-height:1.25;margin:0 0 18px}h2{margin:40px 0 12px;font-size:1.4rem;padding-top:6px;border-top:1px solid var(--line)}h3{margin:28px 0 8px;font-size:1.12rem}
h2 .anchor,h3 .anchor,h4 .anchor{margin-left:8px;color:var(--muted);text-decoration:none;opacity:0;font-weight:400}h2:hover .anchor,h3:hover .anchor,h4:hover .anchor{opacity:1}
code{background:var(--code);padding:1px 5px;border-radius:4px;font:13.5px/1.5 ui-monospace,"Cascadia Code",Consolas,monospace;overflow-wrap:anywhere}
pre{background:var(--code);padding:14px 16px;border-radius:8px;overflow:auto}pre code{padding:0;background:none;overflow-wrap:normal}
.table{overflow-x:auto;margin:14px 0}table{border-collapse:collapse;font-size:14.5px;min-width:60%}th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}th{background:var(--code)}
blockquote{margin:14px 0;padding:6px 16px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:0 8px 8px 0}img{max-width:100%;border-radius:8px;border:1px solid var(--line)}
.banner{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;margin:0 0 22px;padding:11px 15px;border:1px solid var(--warn-line);border-radius:10px;background:var(--warn);font-size:14.5px}.banner b{flex-basis:100%;font-weight:600}.banner.info{border-color:var(--line);background:var(--code)}
.toc{position:sticky;top:56px;align-self:start;max-height:calc(100vh - 56px);overflow:auto;padding:28px 16px 40px 8px;font-size:13.5px}.toc h4{margin:0 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.toc a{display:block;padding:3px 0 3px 10px;border-left:2px solid var(--line);color:var(--muted);text-decoration:none;line-height:1.4}.toc a.l3{padding-left:22px}.toc a:hover{color:var(--text)}.toc a.on{color:var(--accent);border-left-color:var(--accent)}
.pager{display:flex;gap:12px;justify-content:space-between;margin-top:48px;padding-top:18px;border-top:1px solid var(--line)}.pager a{display:block;padding:10px 14px;border:1px solid var(--line);border-radius:8px;text-decoration:none;background:var(--panel);max-width:48%}
.pager small{display:block;color:var(--muted);font-size:12px}.pager .next{margin-left:auto;text-align:right}footer{margin-top:28px;color:var(--muted);font-size:13.5px}footer a{color:var(--muted)}
@media (max-width:1200px){.layout{grid-template-columns:var(--side) minmax(0,1fr)}.toc{display:none}}
@media (max-width:860px){.layout{grid-template-columns:minmax(0,1fr)}nav.side{display:none;position:fixed;inset:56px 0 0 0;z-index:4;background:var(--panel);height:auto;border:0}body.nav-open nav.side{display:block}.menu{display:block}main{padding:20px 16px 60px}header .brand span{display:none}.search{width:auto;flex:1}}
@media (max-width:560px){.pick.lang{display:none}}`

// Tarayıcı tarafı: arama (aksanlar ve Türkçe harfler fark etmez), sürüm / dil seçimi, içindekiler vurgusu, mobil menü
const JS = String.raw`(()=>{const $=s=>document.querySelector(s);const q=$('#q'),box=$('#results');let idx=null,sel=-1;
const fold=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i');
const load=()=>idx?Promise.resolve(idx):fetch(ROOT+'search.json').then(r=>r.json()).then(j=>idx=j.map(p=>Object.assign(p,{f:fold(p.title+' '+p.text),ft:fold(p.title),hs:p.headings.map(h=>Object.assign(h,{f:fold(h.text)}))})));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const show=(items,raw)=>{sel=-1;box.innerHTML=items.length?items.map(i=>'<a href="'+ROOT+i.url+'">'+esc(i.title)+'<small>'+esc(i.where)+'</small></a>').join(''):'<div class="none">'+esc(NONE)+' “'+esc(raw)+'”</div>';box.classList.add('open')};
q.addEventListener('input',async()=>{const raw=q.value.trim();const v=fold(raw);if(v.length<2){box.classList.remove('open');return}const terms=v.split(/\s+/);const data=await load();const hits=[];
for(const p of data){if(!terms.every(t=>p.f.includes(t)))continue;hits.push({url:p.url,title:p.title,where:p.section,score:1+terms.reduce((s,t)=>s+(p.ft.includes(t)?10:0),0)});
for(const h of p.hs){const n=terms.filter(t=>h.f.includes(t)).length;if(n)hits.push({url:p.url+'#'+h.id,title:h.text,where:p.title,score:n*6+(n===terms.length?6:0)})}}
hits.sort((a,b)=>b.score-a.score);show(hits.slice(0,12),raw)});
q.addEventListener('keydown',e=>{const a=[...box.querySelectorAll('a')];if(!a.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+a.length)%a.length;a.forEach((x,i)=>x.classList.toggle('sel',i===sel))}else if(e.key==='Enter'){(a[sel]||a[0]).click()}else if(e.key==='Escape'){box.classList.remove('open');q.blur()}});
document.addEventListener('click',e=>{if(!e.target.closest('.search'))box.classList.remove('open')});
document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement!==q&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)){e.preventDefault();q.focus()}});
document.getElementById('menu').addEventListener('click',()=>document.body.classList.toggle('nav-open'));
for(const s of document.querySelectorAll('select[data-go]'))s.addEventListener('change',()=>{location.href=s.value});
const links=[...document.querySelectorAll('.toc a')];if(links.length&&'IntersectionObserver' in window){const map=new Map(links.map(a=>[decodeURIComponent(a.hash.slice(1)),a]));
const io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){links.forEach(a=>a.classList.remove('on'));const a=map.get(e.target.id);if(a)a.classList.add('on')}},{rootMargin:'-70px 0px -70% 0px'});
for(const id of map.keys()){const el=document.getElementById(id);if(el)io.observe(el)}}})()`

/** Tarayıcının dil tercihinden sitenin bir dilini seçen satır içi betik parçası */
const pickLangJs = (langs) =>
  `var L=${JSON.stringify(langs)};var pick=(navigator.languages||[navigator.language||'en']).map(function(x){x=String(x).toLowerCase();return x.indexOf('zh')===0?'zh-CN':x.split('-')[0]}).filter(function(x){return L.indexOf(x)>=0})[0]||'en';`

function layout(o) {
  const ui = UI[o.lang]
  const segs = (s) => s.split('/').filter(Boolean).length
  const root = '../'.repeat(segs(o.prefix + o.lang + '/' + o.url))
  const home = '../'.repeat(segs(o.url))
  const rel = (p) => relUrl(o.url, pageUrl(p))
  const nav = o.nav
    .map(
      (s) =>
        `<h4>${esc(ui.nav[s.id] ?? s.title)}</h4>${s.pages
          .map((p) => `<a href="${rel(p)}"${p === o.page ? ' class="on" aria-current="page"' : o.fallback.has(p) ? ' class="en" title="English"' : ''}>${esc(o.titles.get(p) ?? p)}</a>`)
          .join('')}`
    )
    .join('')
  const pager = `<div class="pager">${o.prev ? `<a href="${rel(o.prev)}"><small>${ui.prev}</small>${esc(o.titles.get(o.prev))}</a>` : ''}${o.next ? `<a class="next" href="${rel(o.next)}"><small>${ui.next}</small>${esc(o.titles.get(o.next))}</a>` : ''}</div>`
  const toc = o.headings.filter((h) => h.level === 2 || h.level === 3)
  const versions = o.versions.map((v) => `<option value="${esc(root + v.target)}"${v.current ? ' selected' : ''}>${esc(v.label)}</option>`).join('')
  const langs = o.langs.map((l) => `<option value="${esc(root + l.target)}"${l.id === o.lang ? ' selected' : ''}>${esc(LANGS[l.id])}</option>`).join('')
  const banners = o.banners.map((b) => `<div class="banner${b.kind === 'info' ? ' info' : ''}">${b.html}</div>`).join('')
  return `<!doctype html>
<html lang="${o.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}${o.latest ? '' : ` (${esc(o.minor)})`} · ${esc(ui.docs)}</title>
<meta name="description" content="${esc(ui.docs)}: ${esc(o.title)}">
${o.canonical ? `<link rel="canonical" href="${esc(o.canonical)}">\n` : ''}${o.alternates.map((a) => `<link rel="alternate" hreflang="${a.lang}" href="${esc(a.href)}">\n`).join('')}<link rel="icon" href="${root}icon.png">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<header><button class="menu" id="menu" aria-label="${esc(ui.menu)}">☰</button><a class="brand" href="${home}guide/"><img src="${root}icon.png" alt=""><span>${esc(ui.docs)}</span></a>
<div class="pick"><select id="ver" data-go aria-label="${esc(ui.version)}">${versions}</select></div>
<div class="pick lang"><select id="lang" data-go aria-label="${esc(ui.language)}">${langs}</select></div><div class="grow"></div>
<div class="search"><input id="q" type="search" placeholder="${esc(ui.search)}" autocomplete="off" aria-label="${esc(ui.search)}"><div class="results" id="results"></div></div></header>
<div class="layout"><nav class="side" aria-label="${esc(ui.docs)}">${nav}</nav>
<main><article>
${banners}${o.html}
</article>
${pager}
<footer>AssetForge ${esc(o.version)}${o.edit ? ` · <a href="${esc(o.edit.href)}">${esc(o.edit.label)}</a>` : ''} · <a href="${REPO}">GitHub</a> · <a href="${REPO}/releases/latest">${esc(ui.download)}</a></footer>
</main>${toc.length > 1 ? `<aside class="toc" aria-label="${esc(ui.toc)}"><h4>${esc(ui.toc)}</h4>${toc.map((h) => `<a class="l${h.level}" href="#${h.id}">${esc(h.text)}</a>`).join('')}</aside>` : ''}</div>
<script>const ROOT=${JSON.stringify(home)},NONE=${JSON.stringify(ui.none)}</script><script src="${root}search.js"></script>
</body>
</html>
`
}

// ---------------------------------------------------------------------------------------------------------------
// Sürümler

const minorOf = (v) => /^(\d+)\.(\d+)/.exec(v)?.slice(1, 3).join('.') ?? v
const cmpMinor = (a, b) => {
  const [a1, a2] = a.split('.').map(Number)
  const [b1, b2] = b.split('.').map(Number)
  return b1 - a1 || b2 - a2
}

/** Git geçmişindeki sürüm işlemeleri ("Release vX.Y.Z"): her ara sürümün son yamasının belgeleri geçici klasöre çıkarılır */
export function gitSnapshots(skipMinor, tmpRoot) {
  const git = (args, opts = {}) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 512 << 20, stdio: ['ignore', 'pipe', 'ignore'], ...opts })
  let log
  try {
    log = git(['log', '--format=%H%x09%s%x09%cs', '-E', '--grep=^Release v[0-9]+\\.[0-9]+\\.[0-9]+$'], { encoding: 'utf8' })
  } catch {
    return []
  }
  const seen = new Map()
  for (const line of log.split('\n')) {
    const [sha, subject, date] = line.split('\t')
    const m = /^Release v(\d+)\.(\d+)\.(\d+)$/.exec(subject ?? '')
    if (!m) continue
    const minor = `${m[1]}.${m[2]}`
    if (minor === skipMinor || seen.has(minor)) continue
    seen.set(minor, { minor, version: `${m[1]}.${m[2]}.${m[3]}`, sha, date })
  }
  const out = []
  for (const s of seen.values()) {
    const has = (p) => {
      try {
        git(['cat-file', '-e', `${s.sha}:${p}`])
        return true
      } catch {
        return false
      }
    }
    if (!has('docs/guide/index.md')) continue
    const dir = path.join(tmpRoot, s.minor)
    const withLog = has(CHANGELOG)
    // Dosyaları tek bir git sürecinden oku (tar gerekmez, her sistemde aynı)
    const files = git(['ls-tree', '-r', '-z', '--name-only', s.sha, '--', 'docs', ...(withLog ? [CHANGELOG] : [])], { encoding: 'utf8' })
      .split('\0')
      .filter(Boolean)
    const buf = git(['cat-file', '--batch'], { input: files.map((f) => `${s.sha}:${f}`).join('\n') + '\n', stdio: ['pipe', 'pipe', 'ignore'] })
    let pos = 0
    for (const f of files) {
      const nl = buf.indexOf(10, pos)
      const size = Number(buf.subarray(pos, nl).toString('utf8').split(' ')[2])
      const file = path.join(dir, f)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, buf.subarray(nl + 1, nl + 1 + size))
      pos = nl + 1 + size + 1
    }
    out.push({ ...s, docs: path.join(dir, 'docs'), changelog: withLog ? path.join(dir, CHANGELOG) : null })
  }
  return out
}

/** Bir sürümün bir dildeki sayfa kaynağı */
function readSource(src, page, lang) {
  if (page === CHANGELOG) return { md: changelogMd(fs.readFileSync(src.changelog, 'utf8')), kind: 'changelog' }
  const en = fs.readFileSync(path.join(src.docs, page), 'utf8')
  if (lang === 'en') return { md: en, kind: 'source' }
  const tp = path.join(src.docs, 'i18n', lang, page)
  if (!fs.existsSync(tp)) return { md: en, kind: 'fallback' }
  const md = fs.readFileSync(tp, 'utf8')
  const mark = SOURCE_MARK.exec(md)
  return { md, kind: mark && mark[1] === sourceHash(en) ? 'translated' : 'outdated' }
}

/** Çevirilerin durumu: her dil ve sayfa için translated / outdated / missing (ve İngilizce kaynağın güncel özeti) */
export function i18nStatus(docs = DOCS) {
  const rows = []
  for (const lang of LANG_IDS.slice(1))
    for (const page of PAGES) {
      if (page === CHANGELOG || !fs.existsSync(path.join(docs, page))) continue
      const kind = readSource({ docs }, page, lang).kind
      rows.push({ lang, page, status: kind === 'fallback' ? 'missing' : kind, source: sourceHash(fs.readFileSync(path.join(docs, page), 'utf8')) })
    }
  return rows
}

// ---------------------------------------------------------------------------------------------------------------
// Site

/**
 * Siteyi `out` klasörüne yazar. opts.versions: git geçmişindeki sürümleri de ekle; opts.snapshots: elle verilen eski
 * sürümler ({ minor, version, docs, changelog }), testler için. { pages, errors, warnings, versions, langs } döner:
 * errors = güncel belgedeki kırık iç bağlantı / eksik başlık; warnings = eski sürümlerdeki aynı sorunlar.
 */
export function buildSite(out = path.join(ROOT, 'site'), opts = {}) {
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version
  const latestMinor = minorOf(version)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-docs-v-'))
  try {
    const snapshots = [...(opts.snapshots ?? []), ...(opts.versions ? gitSnapshots(latestMinor, tmp) : [])].filter((s) => s.minor !== latestMinor)
    const sources = [{ minor: latestMinor, version, docs: DOCS, changelog: path.join(ROOT, CHANGELOG), latest: true }, ...snapshots.map((s) => ({ ...s, latest: false }))].sort((a, b) =>
      cmpMinor(a.minor, b.minor)
    )
    // Her sürümün sayfaları ve dilleri
    for (const s of sources) {
      s.pages = PAGES.filter((p) => (p === CHANGELOG ? !!s.changelog && fs.existsSync(s.changelog) : fs.existsSync(path.join(s.docs, p))))
      s.nav = NAV.map((n) => ({ ...n, pages: n.pages.filter((p) => s.pages.includes(p)) })).filter((n) => n.pages.length)
      s.langs = LANG_IDS.filter((l) => l === 'en' || fs.existsSync(path.join(s.docs, 'i18n', l)))
      s.prefixes = s.latest ? ['', `v/${s.minor}/`] : [`v/${s.minor}/`]
    }
    const latest = sources.find((s) => s.latest)

    fs.rmSync(out, { recursive: true, force: true })
    fs.mkdirSync(out, { recursive: true })
    const errors = []
    const warnings = []
    const images = new Map()
    const image = (file) => {
      if (!images.has(file)) {
        const bytes = fs.readFileSync(file)
        const name = `_img/${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 12)}${path.extname(file).toLowerCase()}`
        fs.mkdirSync(path.join(out, '_img'), { recursive: true })
        fs.writeFileSync(path.join(out, name), bytes)
        images.set(file, name)
      }
      return images.get(file)
    }
    const segs = (x) => x.split('/').filter(Boolean).length

    for (const s of sources) {
      for (const lang of s.langs) {
        const ui = UI[lang]
        // Önce tüm sayfaları çevir (başlıklar menü ve önceki / sonraki için lazım)
        const rendered = s.pages.map((p) => {
          const src = readSource(s, p, lang)
          const r = renderMarkdown(src.md, p, s.pages)
          return { page: p, url: pageUrl(p), kind: src.kind, ...r, title: p === CHANGELOG ? ui.changelog : r.title }
        })
        const titles = new Map(rendered.map((r) => [r.page, r.title]))
        const fallback = new Set(rendered.filter((r) => r.kind === 'fallback').map((r) => r.page))
        const anchors = new Map(rendered.map((r) => [r.url, new Set(r.headings.map((h) => h.id))]))

        for (const prefix of s.prefixes) {
          const copyOfLatest = s.latest && prefix !== ''
          rendered.forEach((r, k) => {
            const missing = []
            const toRoot = '../'.repeat(segs(prefix + lang + '/' + r.url))
            const html = r.html.replace(/(href|src)="img:([^"]+)"/g, (_, attr, file) => {
              const abs = path.join(s.docs, file)
              if (!fs.existsSync(abs)) {
                missing.push(`missing image ${file}`)
                return `${attr}=""`
              }
              return `${attr}="${toRoot}${image(abs)}"`
            })
            for (const [, to] of html.matchAll(/href="([^"]+)"/g)) {
              if (/^([a-z]+:|\/\/)/i.test(to) || to.startsWith(toRoot + '_img/')) continue
              const [f, hash] = to.split('#')
              const target = f ? relUrl('', path.posix.normalize(path.posix.join(r.url || '.', f))).replace(/^\.\/$/, '') : r.url
              if (!anchors.has(target)) missing.push(`broken link ${to}`)
              else if (hash && !anchors.get(target).has(hash)) missing.push(`missing anchor ${to}`)
            }
            if (prefix === '') errors.push(...missing.map((m) => `${lang}/${r.page}: ${m}`))
            else if (!s.latest) warnings.push(...missing.map((m) => `v${s.minor} ${lang}/${r.page}: ${m}`))

            const banners = []
            if (!s.latest)
              banners.push({
                html: `<b>${esc(ui.old(s.minor, latest.minor))}</b><a href="${toRoot}${lang}/${latest.pages.includes(r.page) ? r.url : 'guide/'}">${esc(ui.goLatest)}</a><a href="${toRoot}${lang}/${pageUrl(CHANGELOG)}">${esc(ui.changes)}</a>`
              })
            if (r.kind === 'fallback') banners.push({ kind: 'info', html: esc(ui.untranslated) })
            if (r.kind === 'outdated') banners.push({ kind: 'info', html: `${esc(ui.outdated)} <a href="${toRoot}${prefix}en/${r.url}">${esc(ui.readEnglish)}</a>` })

            const edit = !s.latest
              ? null
              : r.page === CHANGELOG
                ? { href: `${REPO}/edit/main/${CHANGELOG}`, label: ui.edit }
                : lang === 'en'
                  ? { href: `${REPO}/edit/main/docs/${r.page}`, label: ui.edit }
                  : r.kind === 'fallback'
                    ? { href: `${REPO}/new/main/docs/i18n/${lang}/${path.posix.dirname(r.page)}?filename=${path.posix.basename(r.page)}`, label: ui.translate }
                    : { href: `${REPO}/edit/main/docs/i18n/${lang}/${r.page}`, label: ui.edit }

            const vOptions = sources.map((w) => {
              const l = w.langs.includes(lang) ? lang : 'en'
              return {
                label: w.latest ? `${w.minor} (${ui.latest})` : w.minor,
                current: w === s,
                target: `${w.latest ? '' : `v/${w.minor}/`}${l}/${w.pages.includes(r.page) ? r.url : 'guide/'}`
              }
            })
            const file = path.join(out, prefix, lang, r.url, 'index.html')
            fs.mkdirSync(path.dirname(file), { recursive: true })
            fs.writeFileSync(
              file,
              layout({
                ...r,
                html,
                lang,
                prefix,
                minor: s.minor,
                version: s.version,
                latest: s.latest,
                nav: s.nav,
                titles,
                fallback,
                prev: s.pages[k - 1],
                next: s.pages[k + 1],
                banners,
                edit,
                versions: vOptions,
                langs: s.langs.map((l) => ({ id: l, target: `${prefix}${l}/${r.url}` })),
                canonical: copyOfLatest ? `${SITE_URL}${lang}/${r.url}` : '',
                alternates: s.latest && prefix === '' ? s.langs.map((l) => ({ lang: l, href: `${SITE_URL}${l}/${r.url}` })) : []
              })
            )
          })
          // Arama dizini (dil kökünde)
          fs.writeFileSync(
            path.join(out, prefix, lang, 'search.json'),
            JSON.stringify(
              rendered.map((r) => ({
                url: r.url,
                title: r.title,
                section: ui.nav[s.nav.find((n) => n.pages.includes(r.page)).id],
                headings: r.headings.filter((h) => h.level > 1).map(({ id, text }) => ({ id, text })),
                text: r.text.slice(0, 20000)
              }))
            )
          )
        }
      }
    }

    fs.writeFileSync(path.join(out, 'style.css'), CSS)
    fs.writeFileSync(path.join(out, 'search.js'), JS)
    fs.copyFileSync(path.join(ROOT, 'build', 'icon.png'), path.join(out, 'icon.png'))
    // Giriş ekranının duyuruları ve planları (uygulama en çok 6 saatte bir okur): docs/news.json → <site>/news.json
    if (fs.existsSync(path.join(ROOT, 'docs', 'news.json'))) fs.copyFileSync(path.join(ROOT, 'docs', 'news.json'), path.join(out, 'news.json'))
    fs.writeFileSync(path.join(out, '.nojekyll'), '')

    // Yönlendirme sayfası: tarayıcının diline göre (betik yoksa İngilizce)
    const redirect = (toJs, fallbackHref) =>
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>AssetForge docs</title><meta name="robots" content="noindex">` +
      `<script>${pickLangJs(latest.langs)}location.replace(${toJs}+location.hash)</script>` +
      `<noscript><meta http-equiv="refresh" content="0; url=${fallbackHref}"></noscript><a href="${fallbackHref}">AssetForge documentation</a></html>`
    // Kök: giriş sayfası (tarayıcıda aç → app/, Windows için indir, belgeler). app/ = npm run build:cloud (Docs iş akışı)
    writeLanding(out, ROOT, version)
    // Dil ve sürüm kökleri (…/tr/, …/v/0.39/, …/v/0.39/tr/) rehberin girişine gider; yoksa 404 olurlardı
    for (const s of sources) {
      for (const prefix of s.prefixes) {
        if (prefix) {
          fs.mkdirSync(path.join(out, prefix), { recursive: true })
          fs.writeFileSync(path.join(out, prefix, 'index.html'), redirect(`(${JSON.stringify(s.langs)}.indexOf(pick)>=0?pick:'en')+'/guide/'`, 'en/guide/'))
        }
        for (const lang of s.langs) fs.writeFileSync(path.join(out, prefix, lang, 'index.html'), redirect(`'guide/'`, 'guide/'))
      }
    }
    // Eski adresler (guide/install.html …; uygulamanın 0.36 ve öncesi bunları açar) → aynı sayfanın yeni adresi
    for (const p of latest.pages) {
      if (p === CHANGELOG) continue
      const old = p.replace(/\.md$/, '.html')
      const up = '../'.repeat(old.split('/').length - 1)
      fs.mkdirSync(path.dirname(path.join(out, old)), { recursive: true })
      fs.writeFileSync(path.join(out, old), redirect(`${JSON.stringify(up)}+pick+${JSON.stringify('/' + pageUrl(p))}`, `${up}en/${pageUrl(p)}`))
    }
    // 404: bilinmeyen sürüm → güncel, olmayan dil → İngilizce, olmayan sayfa → o sürümün girişi
    const map = Object.fromEntries(sources.map((s) => [s.minor, { langs: s.langs, pages: s.pages.map(pageUrl) }]))
    const base = new URL(SITE_URL).pathname
    fs.writeFileSync(
      path.join(out, '404.html'),
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found · AssetForge docs</title><meta name="robots" content="noindex"><body style="font:16px system-ui;padding:40px">` +
        `<p>Page not found. <a id="go" href="${base}en/guide/">AssetForge documentation</a></p><script>${pickLangJs(latest.langs)}` +
        `var B=${JSON.stringify(base)},V=${JSON.stringify(map)},LATEST=${JSON.stringify(latest.minor)};` +
        `var rest=location.pathname.indexOf(B)===0?location.pathname.slice(B.length):location.pathname.replace(/^\\//,'');var ver=LATEST,versioned=false;` +
        `var m=/^v\\/([^/]+)\\/(.*)$/.exec(rest);if(m){rest=m[2];if(V[m[1]]){ver=m[1];versioned=ver!==LATEST}}` +
        `var info=V[ver],lang=pick,lm=/^([A-Za-z]{2}(?:-[A-Za-z]{2})?)\\/(.*)$/.exec(rest);if(lm&&${JSON.stringify(LANG_IDS)}.indexOf(lm[1])>=0){lang=lm[1];rest=lm[2]}` +
        `if(info.langs.indexOf(lang)<0)lang='en';var page=rest.replace(/index\\.html$/,'').replace(/\\.html$/,'/').toLowerCase();if(info.pages.indexOf(page)<0)page='guide/';` +
        `var to=B+(versioned?'v/'+ver+'/':'')+lang+'/'+page;document.getElementById('go').href=to;if(to!==location.pathname)location.replace(to+location.hash)</script></body></html>`
    )
    return { pages: latest.pages.length, errors, warnings, versions: sources.map((s) => s.minor), langs: latest.langs }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.includes('--i18n-status')) {
    const rows = i18nStatus()
    for (const lang of LANG_IDS.slice(1)) {
      const mine = rows.filter((r) => r.lang === lang)
      console.log(`\n${LANGS[lang]} (${lang}): ${mine.filter((r) => r.status === 'translated').length}/${mine.length} up to date`)
      for (const r of mine.filter((x) => x.status !== 'missing')) console.log(`  ${r.status === 'translated' ? '✓' : '!'} ${r.page}  ${r.status}  (source: ${r.source})`)
    }
    console.log('\nA translation starts with <!-- source: <hash> --> using the hash shown for its English page.')
    process.exit(0)
  }
  const outArg = args.find((a) => !a.startsWith('--'))
  const out = path.resolve(outArg ?? path.join(ROOT, 'site'))
  const { pages, errors, warnings, versions, langs } = buildSite(out, { versions: args.includes('--versions') })
  for (const e of errors) console.error('[docs] ' + e)
  if (warnings.length) console.log(`[docs] ${warnings.length} broken links in older versions (kept as they were)`)
  console.log(`[docs] ${pages} pages × ${langs.length} languages (${langs.join(', ')}), versions: ${versions.join(', ')} → ${path.relative(ROOT, out) || out}`)
  if (errors.length) process.exit(1)
}
