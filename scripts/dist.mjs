// SPDX-License-Identifier: AGPL-3.0-only
// Windows derlemesi: electron-vite build → electron-builder (kurulum + taşınabilir) → imza denetimi → versions/ arşivi.
//
// İmzalama (isteğe bağlı; sertifika yoksa imzasız derlenir ve NOTES.md'de "imzasız" yazar):
//   Sertifika dosyası (.pfx / .p12):  CSC_LINK=<dosya yolu ya da base64>  CSC_KEY_PASSWORD=<parola>
//   Azure Trusted Signing:            AZURE_SIGN_ENDPOINT, AZURE_SIGN_ACCOUNT, AZURE_SIGN_PROFILE, AZURE_SIGN_PUBLISHER
//                                     (+ AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET kimlik bilgileri)
//   FORGE_REQUIRE_SIGNING=1           → imza geçerli değilse derleme hata verir (yayın makinesi için)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { signatureOf } from './signature.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
// .cmd kabukları yerine doğrudan Node ile: argümanlar (boşluklu yayıncı adı) kabukta bölünmesin
const cli = { 'electron-vite': 'node_modules/electron-vite/bin/electron-vite.js', 'electron-builder': 'node_modules/electron-builder/cli.js' }
const node = (args) => execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' })

const azure = ['AZURE_SIGN_ENDPOINT', 'AZURE_SIGN_ACCOUNT', 'AZURE_SIGN_PROFILE', 'AZURE_SIGN_PUBLISHER'].every((k) => process.env[k])
const pfx = !!(process.env.CSC_LINK || process.env.WIN_CSC_LINK)
const extra = azure
  ? [
      `-c.win.azureSignOptions.endpoint=${process.env.AZURE_SIGN_ENDPOINT}`,
      `-c.win.azureSignOptions.codeSigningAccountName=${process.env.AZURE_SIGN_ACCOUNT}`,
      `-c.win.azureSignOptions.certificateProfileName=${process.env.AZURE_SIGN_PROFILE}`,
      `-c.win.azureSignOptions.publisherName=${process.env.AZURE_SIGN_PUBLISHER}`
    ]
  : []
console.log(`[dist] v${version} · imza: ${azure ? 'Azure Trusted Signing' : pfx ? 'sertifika dosyası (CSC_LINK)' : 'yok (imzasız derleme)'}`)

node([join(root, cli['electron-vite']), 'build'])
node([join(root, cli['electron-builder']), '--win', '--publish', 'never', ...extra])

const setup = join(root, 'dist', `AssetForge-Setup-${version}.exe`)
const sig = signatureOf(setup)
console.log(`[dist] kurulum imzası: ${sig.status}${sig.signer ? ` (${sig.signer})` : ''}`)
if (process.env.FORGE_REQUIRE_SIGNING === '1' && sig.status !== 'Valid') {
  console.error('[dist] FORGE_REQUIRE_SIGNING=1 ama kurulum geçerli bir imza taşımıyor')
  process.exit(1)
}

node([join(root, 'scripts', 'archive-versions.mjs')])
