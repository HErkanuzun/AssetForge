// SPDX-License-Identifier: AGPL-3.0-only
// CHANGELOG.md'den bir sürümün GitHub sürüm notunu çıkarır.
//   node scripts/release-notes.mjs 0.24.1                   → yalnızca o sürümün bölümü
//   node scripts/release-notes.mjs 0.24.1 --since 0.6.0     → o bölüm + aradaki (GitHub'da yayınlanmamış) sürümlerin özeti
// Göreli bağlantılar (docs/…) etikete bağlı tam GitHub adresine çevrilir: sürüm sayfasında göreli bağlantı çalışmaz.
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = args.indexOf('--since')
const since = flag >= 0 ? (args[flag + 1] ?? '').replace(/^v/, '') : ''
const version = (args.find((a, i) => !a.startsWith('--') && (flag < 0 || i !== flag + 1)) ?? '').replace(/^v/, '')
if (!version) {
  console.error('Kullanım: node scripts/release-notes.mjs <sürüm> [--since <önceki yayınlanan sürüm>]')
  process.exit(1)
}

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const repo = (process.env.GITHUB_REPOSITORY ? `https://github.com/${process.env.GITHUB_REPOSITORY}` : pkg.homepage).replace(/\/$/, '')
const blob = `${repo}/blob/v${version}/`

const lines = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split(/\r?\n/)
/** "## [x.y.z] - tarih" başlıkları sırayla (en yeni üstte) */
const heads = lines.flatMap((l, i) => {
  const m = /^## \[(\d+\.\d+\.\d+)\]/.exec(l)
  return m ? [{ v: m[1], i }] : []
})
const section = (v) => {
  const k = heads.findIndex((h) => h.v === v)
  if (k < 0) return null
  const end = heads[k + 1]?.i ?? lines.length
  return lines
    .slice(heads[k].i + 1, end)
    .join('\n')
    .trim()
}
const absolute = (md) => md.replace(/\]\((?!https?:|#|mailto:)([^)]+)\)/g, (_, p) => `](${blob}${p.replace(/^\.\//, '')})`)

/** Ön sürüm (0.52.0-dev.1): kendi bölümü yoksa [Unreleased] maddeleri */
const pre = /^\d+\.\d+\.\d+-/.test(version)
const unreleased = () => {
  const k = lines.findIndex((l) => /^## \[Unreleased\]/.test(l))
  if (k < 0) return ''
  const end = heads.find((h) => h.i > k)?.i ?? lines.length
  return lines
    .slice(k + 1, end)
    .join('\n')
    .trim()
}
const body = section(version) ?? (pre ? unreleased() : null)
if (body === null) {
  console.error(`CHANGELOG.md içinde [${version}] bölümü yok`)
  process.exit(1)
}

/** Bir sürümün öne çıkanları: kalın başlıklı maddeler, yoksa ilk maddenin ilk cümlesi */
function highlights(md) {
  const top = md.split('\n').filter((l) => l.startsWith('- '))
  const bold = top.map((l) => /^- \*\*(.+?)\*\*/.exec(l)?.[1]).filter(Boolean)
  const picked = (bold.length ? bold : top.slice(0, 1).map((l) => l.slice(2))).slice(0, 4)
  return picked.map((t) => {
    const plain = t
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*/g, '')
      .trim()
    const first = plain.split(/(?<=[.!?])\s/)[0].replace(/[.:]$/, '')
    return first.length > 110 ? `${first.slice(0, 107).trimEnd()}…` : first
  })
}

const out = pre
  ? [
      `> **Development pre-release** from the \`development\` branch, for testing. It may be unstable. Installed apps on the stable channel do not update to it; the stable version is always [the latest release](${repo}/releases/latest).`,
      '',
      absolute(body) || '_No changes listed yet since the last stable release._'
    ]
  : [absolute(body)]
if (since) {
  const k = heads.findIndex((h) => h.v === version)
  const stop = heads.findIndex((h) => h.v === since)
  const between = heads.slice(k + 1, stop < 0 ? undefined : stop)
  if (between.length) {
    out.push('', `## Also new since v${since}`, '', `These versions were not published here one by one. Their highlights (details in [CHANGELOG.md](${blob}CHANGELOG.md)):`, '')
    for (const h of between) {
      const items = highlights(section(h.v) ?? '')
      if (items.length) out.push(`- **v${h.v}**: ${items.join('; ')}`)
    }
  }
}
console.log(out.join('\n'))
