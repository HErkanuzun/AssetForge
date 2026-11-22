// SPDX-License-Identifier: AGPL-3.0-only
// Windows Authenticode imza durumu (PowerShell Get-AuthenticodeSignature).
// Sonuç dosyanın boyutu + değişme zamanıyla .signature.json'a önbelleğe alınır (arşivde her sürüm için yeniden sorulmasın).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** { status: 'Valid' | 'NotSigned' | 'HashMismatch' | 'UnknownError' | ... | 'unknown', signer?: 'CN=...' } */
export function signatureOf(file) {
  if (!existsSync(file)) return { status: 'missing' }
  if (process.platform !== 'win32') return { status: 'unknown' }
  const cacheFile = join(dirname(file), '.signature.json')
  let cache = {}
  try {
    cache = JSON.parse(readFileSync(cacheFile, 'utf8'))
  } catch {
    /* önbellek yok */
  }
  const st = statSync(file)
  const key = basename(file)
  const stamp = `${st.size}:${Math.round(st.mtimeMs)}`
  if (cache[key]?.stamp === stamp) return cache[key].result
  let result = { status: 'unknown' }
  try {
    const ps = `$s = Get-AuthenticodeSignature -LiteralPath $env:AF_SIG_FILE; [pscustomobject]@{ status = [string]$s.Status; signer = if ($s.SignerCertificate) { $s.SignerCertificate.Subject } else { '' } } | ConvertTo-Json -Compress`
    const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', env: { ...process.env, AF_SIG_FILE: file }, timeout: 60_000 })
    const j = JSON.parse(out.trim())
    result = { status: j.status || 'unknown', ...(j.signer ? { signer: j.signer } : {}) }
  } catch (e) {
    result = { status: 'unknown', error: String(e.message ?? e).split('\n')[0] }
  }
  cache[key] = { stamp, result }
  try {
    writeFileSync(cacheFile, JSON.stringify(cache, null, 2))
  } catch {
    /* salt okunur klasör */
  }
  return result
}

/** NOTES.md / INDEX.md için kısa Türkçe açıklama */
export function signatureLabel(sig) {
  if (sig.status === 'Valid') return `imzalı${sig.signer ? ` (${/CN=([^,]+)/.exec(sig.signer)?.[1] ?? sig.signer})` : ''}`
  if (sig.status === 'NotSigned') return 'imzasız'
  if (sig.status === 'missing') return '—'
  if (sig.status === 'unknown') return 'bilinmiyor'
  return `imza geçersiz (${sig.status})`
}
