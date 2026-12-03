// SPDX-License-Identifier: AGPL-3.0-only
// Bu bilgisayardaki kurulu AssetForge'u versions/ altındaki en yeni sürüme günceller (GitHub'a hiçbir şey göndermez).
//   npm run install:local            → en yeni versions/vX.Y.Z/AssetForge-Setup-X.Y.Z.exe
//   npm run install:local -- 0.34.0  → belirli bir sürüm
// Kurulum sessiz çalışır (/S), mevcut klasör, kısayollar ve kullanıcı verileri (hesap, ayarlar, projeler) korunur.
// AssetForge açıksa hiçbir şey yapmaz: kaydedilmemiş iş kaybolmasın diye önce uygulamayı kapatmak gerekir.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32') {
  console.error('Yalnız Windows')
  process.exit(1)
}

const root = fileURLToPath(new URL('../', import.meta.url))
const versions = join(root, 'versions')
const cmp = (a, b) => {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}
const all = readdirSync(versions)
  .map((d) => /^v(\d+\.\d+\.\d+)$/.exec(d)?.[1])
  .filter(Boolean)
  .filter((v) => existsSync(join(versions, `v${v}`, `AssetForge-Setup-${v}.exe`)))
  .sort(cmp)
const want = process.argv[2]?.replace(/^v/, '') || all.at(-1)
if (!want || !all.includes(want)) {
  console.error(`Kurulum bulunamadı: ${want ?? '(versions/ boş)'}`)
  process.exit(1)
}
const setup = join(versions, `v${want}`, `AssetForge-Setup-${want}.exe`)

const ps = (cmd) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { encoding: 'utf8' }).trim()
const installDir = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'AssetForge')
const exe = join(installDir, 'AssetForge.exe')
const installedVersion = () => (existsSync(exe) ? ps(`(Get-Item -LiteralPath '${exe.replace(/'/g, "''")}').VersionInfo.ProductVersion`).replace(/\.0$/, '') : '')

// Yalnız kurulu kopya denetlenir; geliştirme ve test kopyaları (node_modules, dist) engel olmaz
const running = Number(ps(`@(Get-Process AssetForge -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '${installDir.replace(/'/g, "''")}\\*' }).Count`))
if (running > 0) {
  console.error('AssetForge açık. Kaydedilmemiş işin kaybolmaması için uygulamayı kapatıp yeniden deneyin.')
  process.exit(2)
}

const before = installedVersion()
console.log(`Kurulu: ${before || '(yok)'} → kuruluyor: ${want}`)
const r = spawnSync(setup, ['/S', '/currentuser'], { stdio: 'inherit', windowsHide: true })
if (r.status !== 0) {
  console.error(`Kurulum hata verdi (çıkış kodu ${r.status ?? r.signal})`)
  process.exit(1)
}
const after = installedVersion()
if (after !== want) {
  console.error(`Kurulum bitti ama kurulu sürüm ${after || '(bulunamadı)'} görünüyor`)
  process.exit(1)
}
console.log(`Tamam: masaüstündeki AssetForge artık ${after}`)
