// SPDX-License-Identifier: AGPL-3.0-only
// development dalında bir sonraki ön sürümü hazırlar (npm run release:pre):
//   0.51.1        → 0.52.0-dev.0   (kararlı sürümden sonraki ilk ön sürüm)
//   0.52.0-dev.0  → 0.52.0-dev.1
// package.json ve package-lock.json sürümünü yazar, "Pre-release vX" commit'i ve vX etiketi oluşturur.
// README, ROADMAP ve CHANGELOG değişmez: ön sürümün notu [Unreleased] maddelerinden çıkar.
// Yayınlamak için: git push origin development && git push origin vX  (etiketi tek başına gönder: GitHub tek seferde üçten fazla etiket gelirse derlemeyi başlatmaz)
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim()
const fail = (m) => {
  console.error(m)
  process.exit(1)
}

/** Bir sonraki ön sürüm numarası */
export function nextPrerelease(version, id = 'dev') {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z]+)\.(\d+))?$/.exec(version)
  if (!m) throw new Error(`Anlaşılmayan sürüm: ${version}`)
  const [, major, minor, patch, pre, n] = m
  if (pre === id) return `${major}.${minor}.${patch}-${id}.${Number(n) + 1}`
  if (pre) return `${major}.${minor}.${patch}-${id}.0`
  return `${major}.${Number(minor) + 1}.0-${id}.0`
}

// Doğrudan çalıştırıldıysa (testler yalnız nextPrerelease'i içe aktarır)
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  if (branch !== 'development') fail(`Ön sürüm yalnız development dalından çıkar (şu an: ${branch})`)
  if (git('status', '--porcelain')) fail('Önce değişiklikleri commit et: çalışma ağacı temiz değil')

  const pkgUrl = new URL('package.json', root)
  const pkg = JSON.parse(readFileSync(pkgUrl, 'utf8'))
  const next = nextPrerelease(pkg.version)
  writeFileSync(pkgUrl, readFileSync(pkgUrl, 'utf8').replace(`"version": "${pkg.version}"`, `"version": "${next}"`))
  const lockUrl = new URL('package-lock.json', root)
  const lock = JSON.parse(readFileSync(lockUrl, 'utf8'))
  lock.version = next
  if (lock.packages?.['']) lock.packages[''].version = next
  writeFileSync(lockUrl, `${JSON.stringify(lock, null, 2)}\n`)

  git('add', 'package.json', 'package-lock.json')
  git('commit', '-q', '-m', `Pre-release v${next}`)
  git('tag', '-a', `v${next}`, '-m', `Pre-release v${next}`)
  console.log(`v${next} hazır. Yayınlamak için: git push origin development && git push origin v${next}`)
}
