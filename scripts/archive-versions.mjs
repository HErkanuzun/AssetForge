// SPDX-License-Identifier: AGPL-3.0-only
// versions/ klasörünü doldurur: her sürüm kendi klasöründe (kurulum, taşınabilir exe, kaynak kodu, notlar).
//   node scripts/archive-versions.mjs             → dist/ içindeki kurulumları ve git etiketlerini arşivler
//   node scripts/archive-versions.mjs --download  → eksik kurulumları GitHub Releases'ten indirir
// Sonunda versions/index.html (çift tıklayınca tarayıcıda açılan arşiv sayfası) ve INDEX.md yazılır.
// versions/ git'e girmez (README.md hariç); bu bilgisayardaki yerel arşivdir.
import { execFileSync } from 'node:child_process'
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { signatureLabel, signatureOf } from './signature.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const VERSIONS = join(root, 'versions')
const DIST = join(root, 'dist')
const REPO = 'HErkanuzun/AssetForge'
const download = process.argv.includes('--download')

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const semver = (v) => v.split('.').map(Number)
const byVersion = (a, b) => {
  const [x, y] = [semver(a), semver(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}
const mb = (f) => `${(statSync(f).size / 1024 / 1024).toFixed(0)} MB`
const files = (v) => ({
  setup: `AssetForge-Setup-${v}.exe`,
  portable: `AssetForge-${v}-Portable.exe`,
  source: `AssetForge-${v}-source.zip`,
  // Otomatik güncelleme için GitHub sürümüne kurulumla birlikte yüklenir
  feed: 'latest.yml',
  blockmap: `AssetForge-Setup-${v}.exe.blockmap`
})
/** dist/latest.yml hangi sürümün (yalnızca o sürümün klasörüne kopyalanır) */
const distFeedVersion = () => {
  try {
    return /^version:\s*(\S+)/m.exec(readFileSync(join(DIST, 'latest.yml'), 'utf8'))?.[1] ?? ''
  } catch {
    return ''
  }
}

/** CHANGELOG.md içindeki "## [x.y.z] - tarih" bölümü: { date, body } */
function changelog(version) {
  const lines = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').split(/\r?\n/)
  const start = lines.findIndex((l) => l.startsWith(`## [${version}]`))
  if (start < 0) return null
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## ['))
  if (end < 0) end = lines.length
  const date = /\]\s*-\s*(\d{4}-\d{2}-\d{2})/.exec(lines[start])?.[1] ?? ''
  return {
    date,
    body: lines
      .slice(start + 1, end)
      .join('\n')
      .trim()
  }
}

/** Bölümün öne çıkanları: "### Added" altındaki en üst düzey maddelerin kalın başlıkları (yoksa tüm bölüm) */
function highlights(body, max = 6) {
  const pick = (lines) => {
    const out = []
    for (const l of lines) {
      const m = /^- \*\*(.+?)\*\*/.exec(l)
      if (m) out.push(m[1].replace(/[.:]$/, ''))
      if (out.length >= max) break
    }
    return out
  }
  const lines = body.split('\n')
  const start = lines.findIndex((l) => /^###\s+Added/i.test(l))
  if (start < 0) return pick(lines)
  const end = lines.findIndex((l, i) => i > start && l.startsWith('### '))
  return pick(lines.slice(start + 1, end < 0 ? lines.length : end))
}

/** Yerel saatle "YYYY-MM-DD" (ve isteğe bağlı "HH:MM") */
function localStamp(withTime = false) {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  return withTime ? `${day} ${p(d.getHours())}:${p(d.getMinutes())}` : day
}

async function fetchInstaller(version, target) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/v${version}`, { headers: { 'User-Agent': 'assetforge-archive' } })
  if (!res.ok) return `GitHub'da v${version} sürümü yok`
  const asset = (await res.json()).assets?.find((a) => a.name.endsWith('.exe') && a.name.includes('Setup'))
  if (!asset) return 'sürümde kurulum dosyası yok'
  const part = target + '.part'
  const dl = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'assetforge-archive' } })
  if (!dl.ok || !dl.body) return `indirme başarısız (${dl.status})`
  await pipeline(Readable.fromWeb(dl.body), createWriteStream(part))
  renameSync(part, target)
  return null
}

// ---------------------------------------------------------------------------
// Basit Markdown → HTML (CHANGELOG'da kullanılanlar: başlık, iç içe madde, kalın, kod, bağlantı)

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const inline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')

function mdToHtml(md) {
  const out = []
  let depth = 0 // açık <ul> sayısı
  const closeTo = (d) => {
    while (depth > d) {
      out.push('</li></ul>')
      depth--
    }
  }
  for (const raw of md.split('\n')) {
    const h = /^(#{2,4})\s+(.*)$/.exec(raw)
    const li = /^(\s*)- (.*)$/.exec(raw)
    if (h) {
      closeTo(0)
      out.push(`<h4>${inline(h[2])}</h4>`)
    } else if (li) {
      const d = Math.floor(li[1].length / 2) + 1
      if (d > depth) {
        while (depth < d) {
          out.push('<ul><li>')
          depth++
        }
      } else {
        closeTo(d)
        out.push('</li><li>')
      }
      out.push(inline(li[2]))
    } else if (raw.trim()) {
      out.push(depth ? ' ' + inline(raw.trim()) : `<p>${inline(raw.trim())}</p>`)
    }
  }
  closeTo(0)
  return out.join('')
}

// ---------------------------------------------------------------------------

const tags = git('tag', '--list', 'v*')
  .split('\n')
  .map((t) => t.replace(/^v/, ''))
  .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
const built = existsSync(DIST)
  ? readdirSync(DIST)
      .map((f) => /^AssetForge-Setup-(\d+\.\d+\.\d+)\.exe$/.exec(f)?.[1])
      .filter(Boolean)
  : []
// Etiketler, dist/ içindeki derlemeler ve versions/ altında zaten klasörü olan sürümler (ör. etiketsiz v0.1.0)
const archived = existsSync(VERSIONS)
  ? readdirSync(VERSIONS)
      .map((d) => /^v(\d+\.\d+\.\d+)$/.exec(d)?.[1])
      .filter(Boolean)
  : []
const all = [...new Set([...tags, ...built, ...archived])].sort(byVersion)

mkdirSync(VERSIONS, { recursive: true })
const entries = []
for (const v of all) {
  const dir = join(VERSIONS, `v${v}`)
  mkdirSync(dir, { recursive: true })
  const f = files(v)
  const has = (k) => existsSync(join(dir, f[k]))
  const status = []

  for (const k of ['setup', 'portable']) {
    if (!has(k) && existsSync(join(DIST, f[k]))) {
      copyFileSync(join(DIST, f[k]), join(dir, f[k]))
      status.push(`${k === 'setup' ? 'kurulum' : 'taşınabilir exe'} dist/ klasöründen kopyalandı`)
    }
  }
  // Güncelleme bilgisi: yalnızca dist/ bu sürümün derlemesini taşıyorsa (latest.yml'de sürüm ve SHA-512 var)
  if (distFeedVersion() === v && existsSync(join(DIST, f.blockmap))) {
    for (const k of ['feed', 'blockmap']) {
      const src = join(DIST, f[k])
      const dst = join(dir, f[k])
      if (!existsSync(dst) || statSync(dst).mtimeMs < statSync(src).mtimeMs) {
        copyFileSync(src, dst)
        status.push(`${f[k]} kopyalandı`)
      }
    }
  }
  const sig = has('setup') ? signatureOf(join(dir, f.setup)) : { status: 'missing' }
  if (!has('setup') && download && tags.includes(v)) {
    process.stdout.write(`v${v}: kurulum indiriliyor… `)
    const err = await fetchInstaller(v, join(dir, f.setup))
    console.log(err ?? 'tamam')
    if (!err) status.push('kurulum GitHub’dan indirildi')
  }
  if (tags.includes(v) && !has('source')) {
    git('archive', '--format=zip', `--prefix=AssetForge-${v}/`, '-o', join(dir, f.source), `v${v}`)
    status.push('kaynak kodu arşivlendi')
  }

  const cl = changelog(v)
  const tagInfo = tags.includes(v) ? git('log', '-1', '--format=%h %cs', `v${v}`) : ''
  const date = cl?.date || tagInfo.split(' ')[1] || ''
  const inFolder = [
    has('setup') && `- \`${f.setup}\` — **kurulum.** Çift tıkla. Kurulu AssetForge'un yerine bu sürüm kurulur; ayarların, şifreli anahtarların ve projelerin korunur.`,
    has('portable') && `- \`${f.portable}\` — **kurmadan çalıştır.** Kurulu sürüme dokunmaz; ilk açılış birkaç saniye sürer.`,
    has('source') && `- \`${f.source}\` — bu sürümün kaynak kodu (\`npm install\` ve \`npm run dev\` ile çalışır).`,
    has('feed') && `- \`${f.feed}\`, \`${f.blockmap}\` — otomatik güncelleme bilgisi (sürüm, SHA-512, parça haritası).`
  ].filter(Boolean)
  const sigNote =
    sig.status === 'missing'
      ? []
      : sig.status === 'Valid'
        ? ['', `İmza: **${signatureLabel(sig)}**. Windows yayıncıyı gösterir; otomatik güncelleme indirilen kurulumun aynı yayıncıdan geldiğini de denetler.`]
        : [
            '',
            `İmza: **${signatureLabel(sig)}**. Windows SmartScreen ilk açılışta "Windows bilgisayarınızı korudu" diyebilir: **Ek bilgi → Yine de çalıştır**. Otomatik güncelleme yine de SHA-512 ile doğrular.`
          ]
  const publishNote = has('feed')
    ? [
        '',
        '## GitHub’da yayımlarken',
        '',
        `Sürüme şu dosyaları yükle: \`${f.setup}\`, \`${f.blockmap}\`, \`${f.feed}\`${has('portable') ? ` ve \`${f.portable}\`` : ''}. \`${f.feed}\` olmadan kurulu uygulamalar yeni sürümü göremez.`
      ]
    : []
  writeFileSync(
    join(dir, 'NOTES.md'),
    [
      `# AssetForge v${v}`,
      '',
      date ? `Yayın tarihi: ${date}${tagInfo ? ` · git etiketi \`v${v}\` (${tagInfo.split(' ')[0]})` : ''}` : 'Bu sürümün git etiketi yok (yerel derleme).',
      '',
      '## Bu klasörde',
      '',
      ...(inFolder.length ? inFolder : ['- Bu sürümün kurulum dosyası bu bilgisayarda yok.']),
      ...sigNote,
      ...publishNote,
      '',
      '## Bu sürümde neler var',
      '',
      cl?.body || 'CHANGELOG.md içinde bu sürüm için not yok.',
      ''
    ].join('\n')
  )
  if (status.length) console.log(`v${v}: ${status.join(', ')}`)
  entries.push({ v, date, f, has: { setup: has('setup'), portable: has('portable'), source: has('source') }, dir, verified: existsSync(join(dir, '.smoke-ok')), cl, sig })
}

const latest = entries.at(-1)?.v
const size = (e, k) => (e.has[k] ? mb(join(e.dir, e.f[k])) : '')
const newestFirst = [...entries].reverse()

writeFileSync(
  join(VERSIONS, 'INDEX.md'),
  [
    '# AssetForge sürüm arşivi',
    '',
    `Son güncelleme: ${localStamp(true)}. Tarayıcıda görmek için \`index.html\` dosyasını aç; geri dönme yolları README.md'de.`,
    '',
    '| Sürüm | Tarih | Kurulum | Kurmadan çalıştır | Kaynak kodu | İmza | Notlar |',
    '|---|---|---|---|---|---|---|',
    ...newestFirst.map(
      (e) =>
        `| v${e.v}${e.v === latest ? ' (en yeni)' : ''} | ${e.date} | ${e.has.setup ? `[kurulum](v${e.v}/${e.f.setup}) (${size(e, 'setup')})` : '—'} | ${e.has.portable ? `[taşınabilir](v${e.v}/${e.f.portable}) (${size(e, 'portable')})` : '—'} | ${e.has.source ? `[kaynak](v${e.v}/${e.f.source})` : '—'} | ${signatureLabel(e.sig)} | [notlar](v${e.v}/NOTES.md) |`
    ),
    ''
  ].join('\n')
)

const card = (e) => {
  const hl = e.cl ? highlights(e.cl.body) : []
  const link = (k, label, cls) => (e.has[k] ? `<a class="btn ${cls}" href="v${e.v}/${e.f[k]}">${label}<span>${size(e, k)}</span></a>` : '')
  return `<article class="card${e.v === latest ? ' latest' : ''}" id="v${e.v}">
  <header>
    <div><h2>v${e.v}</h2><div class="date">${e.date ? esc(e.date) : 'tarih yok'}</div></div>
    <div class="badges">${e.v === latest ? '<span class="badge new">En yeni</span>' : ''}${e.verified ? '<span class="badge ok" title="Derlenen uygulama açılıp ekran görüntüsü alındı">Açılış testi geçti</span>' : ''}${e.sig.status === 'Valid' ? `<span class="badge ok" title="${esc(e.sig.signer ?? '')}">İmzalı</span>` : e.sig.status === 'missing' ? '' : '<span class="badge" title="SmartScreen uyarabilir: Ek bilgi → Yine de çalıştır">İmzasız</span>'}</div>
  </header>
  ${hl.length ? `<ul class="hl">${hl.map((h) => `<li>${inline(h)}</li>`).join('')}</ul>` : ''}
  <div class="actions">${link('setup', 'Kur', 'primary')}${link('portable', 'Kurmadan çalıştır', '')}${link('source', 'Kaynak kodu', 'ghost')}<a class="btn ghost" href="v${e.v}/">Klasörü aç</a></div>
  ${e.has.setup || e.has.portable ? '' : '<p class="muted">Bu sürümün kurulum dosyası bu bilgisayarda yok.</p>'}
  ${e.cl?.body ? `<details><summary>Tüm değişiklikler</summary><div class="notes">${mdToHtml(e.cl.body)}</div></details>` : ''}
</article>`
}

const CSS = `:root{--bg:#0d0e12;--card:#16181f;--line:#262a35;--text:#e8e9ee;--muted:#9aa0ae;--accent:#ff8a3d;--accent2:#ff4f6d;--ok:#3ecf8e}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 "Segoe UI",system-ui,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:34px;margin:0 0 6px;letter-spacing:-.5px}
h1 span{background:linear-gradient(90deg,var(--accent),var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:var(--muted);margin:0 0 24px}
.info{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:28px}
.info div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;font-size:14px}
.info b{display:block;margin-bottom:4px}
.toc{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:24px}
.toc a{color:var(--muted);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:13px}
.toc a:hover{color:var(--text);border-color:var(--accent)}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:14px}
.card.latest{border-color:var(--accent);box-shadow:0 0 0 1px rgba(255,138,61,.25),0 10px 40px rgba(255,79,109,.08)}
.card header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.card h2{margin:0;font-size:22px}
.date{color:var(--muted);font-size:13px}
.badges{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.badge{font-size:12px;border-radius:999px;padding:2px 10px;border:1px solid var(--line);white-space:nowrap}
.badge.new{background:linear-gradient(90deg,var(--accent),var(--accent2));color:#16110d;border:0;font-weight:600}
.badge.ok{color:var(--ok);border-color:rgba(62,207,142,.4)}
.hl{margin:12px 0 4px;padding-left:18px;color:#cfd2da}
.hl li{margin:2px 0}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.btn{display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:var(--text);border:1px solid var(--line);border-radius:10px;padding:8px 14px;font-weight:600;font-size:14px}
.btn span{font-weight:400;color:var(--muted);font-size:12px}
.btn:hover{border-color:var(--accent)}
.btn.primary{background:linear-gradient(90deg,var(--accent),var(--accent2));color:#16110d;border:0}
.btn.primary span{color:#3a2416}
.btn.ghost{color:var(--muted)}
details{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}
summary{cursor:pointer;color:var(--muted);font-size:14px}
.notes{font-size:14px;color:#cfd2da}
.notes h4{margin:14px 0 4px;color:var(--text)}
.notes ul{padding-left:18px;margin:4px 0}
.notes code{background:#0f1116;border:1px solid var(--line);border-radius:5px;padding:0 4px;font-size:12.5px}
.notes a{color:var(--accent)}
.muted{color:var(--muted)}
footer{color:var(--muted);font-size:13px;margin-top:30px}`

writeFileSync(
  join(VERSIONS, 'index.html'),
  `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AssetForge Sürüm Arşivi</title>
<style>
${CSS}
</style>
</head>
<body>
<div class="wrap">
<h1><span>AssetForge</span> sürüm arşivi</h1>
<p class="sub">${entries.length} sürüm. Her sürüm kendi klasöründe: kurulum, kurmadan çalıştırma, kaynak kodu ve notlar. Son güncelleme ${localStamp()}.</p>
<div class="info">
  <div><b>Kur</b>Kurulu AssetForge'un yerine o sürümü kurar. Ayarların, şifreli anahtarların ve projelerin korunur (kaldırırken "ayarları da sil" sorusuna Hayır de).</div>
  <div><b>Kurmadan çalıştır</b>Tek dosyalık sürüm; kurulu olana dokunmadan açılır ve aynı ayarları kullanır. Eski bir sürümü denemenin en kolay yolu.</div>
  <div><b>Eski sürümle yeni proje</b>Eski bir sürüm, sonraki sürümlerde eklenen proje alanlarını tanımaz. Denerken projenin bir kopyasını aç.</div>
</div>
<nav class="toc">${newestFirst.map((e) => `<a href="#v${e.v}">v${e.v}</a>`).join('')}</nav>
${newestFirst.map(card).join('\n')}
<footer>Tarayıcı bir exe dosyasını açmak yerine indirirse "Klasörü aç" bağlantısını kullan ya da dosyaya Explorer'da çift tıkla. Tüm sürümler internette de: <a class="muted" href="https://github.com/${REPO}/releases">github.com/${REPO}/releases</a>. Bu sayfa <code>npm run versions</code> ile yeniden üretilir.</footer>
</div>
</body>
</html>
`
)
console.log(`versions/: ${all.length} sürüm (index.html ve INDEX.md güncellendi)`)
