// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi: docs/ altındaki Markdown sayfalarını bağımlılıksız statik HTML'e çevirir → site/
// Kullanım: node scripts/docs-site.mjs [çıkış klasörü]   (npm install gerekmez; GitHub Pages iş akışı da bunu çalıştırır)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DOCS = path.join(ROOT, 'docs')
export const REPO = 'https://github.com/HErkanuzun/AssetForge'
export const SITE_URL = 'https://herkanuzun.github.io/AssetForge/'

/** Kenar çubuğu; sıra = önceki / sonraki bağlantılarının sırası. Yollar docs/ köküne göredir */
export const NAV = [
  { title: 'Get started', pages: ['guide/index.md', 'guide/install.md', 'guide/workshop.md', 'guide/pipelines.md'] },
  {
    title: 'Build a game',
    pages: ['guide/animation.md', 'guide/sound.md', 'guide/texture-lab.md', 'guide/pixel-studio.md', 'guide/external-tools.md', 'guide/world.md', 'guide/game.md', 'guide/story.md', 'guide/release.md']
  },
  { title: 'Connect tools', pages: ['guide/unreal.md', 'guide/comfyui.md', 'guide/agents.md', 'guide/team.md', 'guide/accounts.md'] },
  { title: 'Reference', pages: ['reference/nodes.md', 'reference/mcp.md', 'FORMAT.md', 'guide/troubleshooting.md', 'RELEASING.md'] }
]
export const PAGES = NAV.flatMap((s) => s.pages)

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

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

const toHtml = (p) => p.replace(/\.md$/, '.html')

/** Bağlantı hedefi: sitedeki sayfa → .html; docs/ dışındaki dosya → GitHub'daki hali */
function href(target, page) {
  if (/^([a-z]+:|#|\/\/)/i.test(target)) return target
  const [file, hash] = target.split('#')
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(page), file))
  if (PAGES.includes(resolved)) return toHtml(file) + (hash ? '#' + hash : '')
  if (resolved.startsWith('../')) return `${REPO}/blob/main/${resolved.slice(3)}${hash ? '#' + hash : ''}`
  if (/\.(png|jpe?g|gif|svg|webp)$/i.test(file)) return file
  return `${REPO}/blob/main/docs/${resolved}${hash ? '#' + hash : ''}`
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

/** Blok düzeyi Markdown → HTML. ctx.headings başlıkları toplar (sayfa içi gezinme ve arama için) */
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
      const html = inline(h[2], ctx.page)
      let id = slug(html)
      if (ctx.ids.has(id)) {
        let n = 1
        while (ctx.ids.has(`${id}-${n}`)) n++
        id = `${id}-${n}`
      }
      ctx.ids.add(id)
      ctx.headings.push({ level, id, text: html.replace(/<[^>]+>/g, '') })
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
        if (!nested) return inline(it.join(' ').replace(/\s+/g, ' ').trim(), ctx.page)
        const firstBlock = []
        let k = 0
        for (; k < it.length && !LIST.test(it[k]) && !FENCE.test(it[k]); k++) firstBlock.push(it[k])
        return inline(firstBlock.join(' ').trim(), ctx.page) + blocks(it.slice(k).join('\n'), ctx)
      })
      const tag = ordered ? 'ol' : 'ul'
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>${body.map((b) => `<li>${b}</li>`).join('')}</${tag}>`)
      continue
    }
    const para = []
    while (i < lines.length && lines[i].trim() && !(para.length && isBlockStart(lines[i], lines[i + 1]))) para.push(lines[i++])
    const joined = para.map((x, k) => x.trim() + (k < para.length - 1 ? (/ {2}$/.test(x) ? '\u0001' : ' ') : '')).join('')
    out.push(`<p>${inline(joined, ctx.page).replace(/\u0001/g, '<br>')}</p>`)
  }
  return out.join('\n')
}

/** Bir sayfayı çevirir: { title, html, headings, text } */
export function renderMarkdown(md, page = 'guide/index.md') {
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

const CSS = `:root{--bg:#f7f7f5;--panel:#fff;--text:#1d1f23;--muted:#5d636e;--line:#e2e3e0;--accent:#c2410c;--accent-soft:#fff1e8;--code:#f0f0ed;--side:260px}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#111214;--panel:#17191c;--text:#e6e7e9;--muted:#9aa0aa;--line:#2a2d32;--accent:#fb923c;--accent-soft:#2a1c12;--code:#202328}}
:root[data-theme=dark]{--bg:#111214;--panel:#17191c;--text:#e6e7e9;--muted:#9aa0aa;--line:#2a2d32;--accent:#fb923c;--accent-soft:#2a1c12;--code:#202328}
*{box-sizing:border-box}html{scroll-padding-top:72px}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--accent)}header{position:sticky;top:0;z-index:5;display:flex;gap:12px;align-items:center;height:56px;padding:0 16px;background:var(--panel);border-bottom:1px solid var(--line)}
header .brand{display:flex;gap:10px;align-items:center;font-weight:650;color:var(--text);text-decoration:none;white-space:nowrap}header .brand img{width:28px;height:28px}
header .grow{flex:1}.search{position:relative;width:min(340px,48vw)}.search input{width:100%;padding:7px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit;font-size:14px}
.results{position:absolute;right:0;top:40px;width:min(440px,92vw);max-height:70vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.18);display:none}
.results.open{display:block}.results a{display:block;padding:9px 14px;color:var(--text);text-decoration:none;border-bottom:1px solid var(--line)}.results a:hover,.results a.sel{background:var(--accent-soft)}
.results small{display:block;color:var(--muted);font-size:12.5px}.results .none{padding:12px 14px;color:var(--muted);font-size:14px}
.menu{display:none;border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:8px;padding:6px 10px;font:inherit;font-size:14px}
.layout{display:grid;grid-template-columns:var(--side) minmax(0,1fr);max-width:1240px;margin:0 auto}
nav.side{position:sticky;top:56px;align-self:start;height:calc(100vh - 56px);overflow:auto;padding:20px 16px 40px;border-right:1px solid var(--line)}
nav.side h4{margin:18px 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}nav.side h4:first-child{margin-top:0}
nav.side a{display:block;padding:5px 10px;border-radius:6px;color:var(--text);text-decoration:none;font-size:14.5px}nav.side a:hover{background:var(--code)}nav.side a.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
main{min-width:0;padding:28px 40px 80px}article{max-width:820px}h1{font-size:2rem;line-height:1.25;margin:0 0 18px}h2{margin:40px 0 12px;font-size:1.4rem;padding-top:6px;border-top:1px solid var(--line)}h3{margin:28px 0 8px;font-size:1.12rem}
h2 .anchor,h3 .anchor,h4 .anchor{margin-left:8px;color:var(--muted);text-decoration:none;opacity:0;font-weight:400}h2:hover .anchor,h3:hover .anchor,h4:hover .anchor{opacity:1}
code{background:var(--code);padding:1px 5px;border-radius:4px;font:13.5px/1.5 ui-monospace,"Cascadia Code",Consolas,monospace;overflow-wrap:anywhere}
pre{background:var(--code);padding:14px 16px;border-radius:8px;overflow:auto}pre code{padding:0;background:none;overflow-wrap:normal}
.table{overflow-x:auto;margin:14px 0}table{border-collapse:collapse;font-size:14.5px;min-width:60%}th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}th{background:var(--code)}
blockquote{margin:14px 0;padding:6px 16px;border-left:3px solid var(--accent);background:var(--accent-soft);border-radius:0 8px 8px 0}img{max-width:100%;border-radius:8px;border:1px solid var(--line)}
.pager{display:flex;gap:12px;justify-content:space-between;margin-top:48px;padding-top:18px;border-top:1px solid var(--line)}.pager a{display:block;padding:10px 14px;border:1px solid var(--line);border-radius:8px;text-decoration:none;background:var(--panel);max-width:48%}
.pager small{display:block;color:var(--muted);font-size:12px}.pager .next{margin-left:auto;text-align:right}footer{margin-top:28px;color:var(--muted);font-size:13.5px}footer a{color:var(--muted)}
@media (max-width:860px){.layout{grid-template-columns:minmax(0,1fr)}nav.side{display:none;position:fixed;inset:56px 0 0 0;z-index:4;background:var(--panel);height:auto;border:0}body.nav-open nav.side{display:block}.menu{display:block}main{padding:20px 16px 60px}header .brand span{display:none}.search{width:auto;flex:1}}`

const JS = `(()=>{const q=document.getElementById('q'),box=document.getElementById('results');let idx=null,sel=-1;
const load=()=>idx?Promise.resolve(idx):fetch(ROOT+'search.json').then(r=>r.json()).then(j=>idx=j);
const show=(items,terms)=>{sel=-1;box.innerHTML=items.length?items.map(i=>'<a href="'+ROOT+i.url+'">'+i.title+'<small>'+i.where+'</small></a>').join(''):'<div class="none">No results for “'+terms.join(' ').replace(/</g,'&lt;')+'”</div>';box.classList.add('open')};
q.addEventListener('input',async()=>{const v=q.value.trim().toLowerCase();if(v.length<2){box.classList.remove('open');return}const terms=v.split(/\\s+/);const data=await load();const hits=[];
for(const p of data){const hay=(p.title+' '+p.text).toLowerCase();if(!terms.every(t=>hay.includes(t)))continue;let score=terms.reduce((s,t)=>s+(p.title.toLowerCase().includes(t)?10:0),0);hits.push({url:p.url,title:p.title,where:p.section,score:score+1});
for(const h of p.headings){const ht=h.text.toLowerCase();const n=terms.filter(t=>ht.includes(t)).length;if(n)hits.push({url:p.url+'#'+h.id,title:h.text,where:p.title,score:n*6+(n===terms.length?6:0)})}}
hits.sort((a,b)=>b.score-a.score);show(hits.slice(0,12),terms)});
q.addEventListener('keydown',e=>{const a=[...box.querySelectorAll('a')];if(!a.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+a.length)%a.length;a.forEach((x,i)=>x.classList.toggle('sel',i===sel))}else if(e.key==='Enter'){(a[sel]||a[0]).click()}else if(e.key==='Escape'){box.classList.remove('open');q.blur()}});
document.addEventListener('click',e=>{if(!e.target.closest('.search'))box.classList.remove('open')});
document.addEventListener('keydown',e=>{if(e.key==='/'&&document.activeElement!==q){e.preventDefault();q.focus()}});
document.getElementById('menu').addEventListener('click',()=>document.body.classList.toggle('nav-open'))})()`

function layout({ page, title, html, prev, next, version }) {
  const depth = page.split('/').length - 1
  const root = '../'.repeat(depth)
  const rel = (p) => toHtml(path.posix.relative(path.posix.dirname(page), p))
  const nav = NAV.map((s) => `<h4>${s.title}</h4>${s.pages.map((p) => `<a href="${rel(p)}"${p === page ? ' class="on" aria-current="page"' : ''}>${esc(TITLES.get(p) ?? p)}</a>`).join('')}`).join('')
  const pager = `<div class="pager">${prev ? `<a href="${rel(prev)}"><small>Previous</small>${esc(TITLES.get(prev))}</a>` : ''}${next ? `<a class="next" href="${rel(next)}"><small>Next</small>${esc(TITLES.get(next))}</a>` : ''}</div>`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · AssetForge docs</title>
<meta name="description" content="AssetForge documentation: ${esc(title)}">
<link rel="icon" href="${root}icon.png">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<header><button class="menu" id="menu" aria-label="Menu">☰</button><a class="brand" href="${root}guide/index.html"><img src="${root}icon.png" alt=""><span>AssetForge docs</span></a><div class="grow"></div>
<div class="search"><input id="q" type="search" placeholder="Search the docs (press /)" autocomplete="off" aria-label="Search"><div class="results" id="results"></div></div></header>
<div class="layout"><nav class="side" aria-label="Documentation">${nav}</nav>
<main><article>
${html}
</article>
${pager}
<footer>AssetForge ${esc(version)} · <a href="${REPO}/edit/main/docs/${page}">Edit this page</a> · <a href="${REPO}">GitHub</a> · <a href="${REPO}/releases/latest">Download</a></footer>
</main></div>
<script>const ROOT=${JSON.stringify(root)}</script><script src="${root}search.js"></script>
</body>
</html>
`
}

const TITLES = new Map()

/** Siteyi `out` klasörüne yazar; { pages, errors } döner (kırık iç bağlantılar errors'a düşer) */
export function buildSite(out = path.join(ROOT, 'site')) {
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version
  const rendered = PAGES.map((p) => ({ page: p, ...renderMarkdown(fs.readFileSync(path.join(DOCS, p), 'utf8'), p) }))
  for (const r of rendered) TITLES.set(r.page, r.title)
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const errors = []
  const anchors = new Map(rendered.map((r) => [toHtml(r.page), new Set(r.headings.map((h) => h.id))]))
  rendered.forEach((r, k) => {
    const file = path.join(out, toHtml(r.page))
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, layout({ ...r, prev: PAGES[k - 1], next: PAGES[k + 1], version }))
    for (const [, to] of r.html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^[a-z]+:/i.test(to)) continue
      const [f, hash] = to.split('#')
      const target = f ? path.posix.normalize(path.posix.join(path.posix.dirname(toHtml(r.page)), f)) : toHtml(r.page)
      if (/\.(png|jpe?g|gif|svg|webp)$/i.test(target)) {
        const src = path.join(DOCS, target)
        if (!fs.existsSync(src)) errors.push(`${r.page}: missing image ${to}`)
        else {
          fs.mkdirSync(path.dirname(path.join(out, target)), { recursive: true })
          fs.copyFileSync(src, path.join(out, target))
        }
        continue
      }
      if (!anchors.has(target)) errors.push(`${r.page}: broken link ${to}`)
      else if (hash && !anchors.get(target).has(hash)) errors.push(`${r.page}: missing anchor ${to}`)
    }
  })
  fs.writeFileSync(path.join(out, 'style.css'), CSS)
  fs.writeFileSync(path.join(out, 'search.js'), JS)
  fs.copyFileSync(path.join(ROOT, 'build', 'icon.png'), path.join(out, 'icon.png'))
  fs.writeFileSync(
    path.join(out, 'search.json'),
    JSON.stringify(
      rendered.map((r) => ({
        url: toHtml(r.page),
        title: r.title,
        section: NAV.find((s) => s.pages.includes(r.page)).title,
        headings: r.headings.filter((h) => h.level > 1).map(({ id, text }) => ({ id, text })),
        text: r.text.slice(0, 20000)
      }))
    )
  )
  const go =
    '<!doctype html><meta charset="utf-8"><title>AssetForge docs</title><meta http-equiv="refresh" content="0; url=guide/index.html"><link rel="canonical" href="guide/index.html"><a href="guide/index.html">AssetForge documentation</a>'
  fs.writeFileSync(path.join(out, 'index.html'), go)
  fs.writeFileSync(path.join(out, '404.html'), go.replace(/guide\/index\.html/g, `${new URL(SITE_URL).pathname}guide/index.html`))
  fs.writeFileSync(path.join(out, '.nojekyll'), '')
  return { pages: rendered.length, errors }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] ?? path.join(ROOT, 'site'))
  const { pages, errors } = buildSite(out)
  for (const e of errors) console.error('[docs] ' + e)
  console.log(`[docs] ${pages} pages → ${path.relative(ROOT, out) || out}`)
  if (errors.length) process.exit(1)
}
