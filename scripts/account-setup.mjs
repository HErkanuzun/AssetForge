#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik sunucusunu bağlar: Supabase adresini ve yayınlanabilir anahtarı denetleyip account.config.json'a yazar.
//   npm run account:setup -- https://<proje>.supabase.co <publishable / anon key>
//   npm run account:setup -- --off          (üyeliği kapatır)
// Gizli anahtar (service_role / sb_secret_) reddedilir: uygulamaya gömülen anahtarı herkes okuyabilir.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'account.config.json')
const args = process.argv.slice(2)

const write = (cfg) => fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n')
const fail = (msg) => {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

/** Gizli anahtar mı: yeni biçim sb_secret_, eski biçim rolü service_role olan JWT */
export function isSecretKey(key) {
  if (key.startsWith('sb_secret_')) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return payload.role === 'service_role' || payload.role === 'supabase_admin'
  } catch {
    return false
  }
}

async function main() {
  if (args[0] === '--off') {
    write({ url: '', key: '' })
    console.log('✓ Üyelik kapatıldı (account.config.json boş). Sonraki derleme hesap istemez.')
    return
  }
  const [rawUrl, key] = args
  if (!rawUrl || !key) fail('Kullanım: npm run account:setup -- https://<proje>.supabase.co <publishable key>')
  let url
  try {
    url = new URL(rawUrl)
  } catch {
    fail(`Geçersiz adres: ${rawUrl}`)
  }
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') fail('Adres https:// ile başlamalı')
  const base = url.origin
  if (isSecretKey(key))
    fail(
      'Bu GİZLİ anahtar (service_role / sb_secret_). Uygulamaya gömülürse herkes veritabanının tamamına erişir. Supabase → Project Settings → API Keys → "Publishable key" (ya da eski "anon public") anahtarını verin.'
    )

  const get = async (p, init = {}) => {
    try {
      const r = await fetch(base + p, { ...init, headers: { apikey: key, 'content-type': 'application/json', ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15000) })
      const text = await r.text()
      let body = null
      try {
        body = text ? JSON.parse(text) : null
      } catch {
        body = text
      }
      return { status: r.status, body }
    } catch (e) {
      fail(`${base} adresine ulaşılamadı: ${e.message}`)
    }
  }

  const s = await get('/auth/v1/settings')
  if (s.status === 401 || s.status === 403) fail('Anahtar kabul edilmedi: Supabase → Project Settings → API Keys → Publishable key')
  if (s.status !== 200) fail(`Kimlik sunucusu yanıt vermedi (${s.status}): ${JSON.stringify(s.body).slice(0, 200)}`)
  const st = s.body ?? {}
  console.log(`✓ Kimlik sunucusu: ${base}`)
  console.log(`  e-posta ile giriş: ${st.external?.email === false ? 'KAPALI (Authentication → Providers → Email açılmalı)' : 'açık'}`)
  console.log(`  yeni kayıt: ${st.disable_signup ? 'KAPALI' : 'açık'}`)
  console.log(`  e-posta doğrulaması: ${st.mailer_autoconfirm ? 'kapalı (kayıt hemen girer)' : 'açık (6 haneli kod gerekir; e-posta şablonunda {{ .Token }} olmalı)'}`)

  // Şema kurulu mu: işlev varsa giriş yapmamış istek yetki hatası alır, yoksa "bulunamadı"
  const r = await get('/rest/v1/rpc/af_checkin', { method: 'POST', body: JSON.stringify({ p_version: 'setup', p_os: '', p_locale: '', p_open: false }) })
  const code = String(r.body?.code ?? '')
  if (r.status === 404 || code === 'PGRST202') fail('AssetForge tabloları kurulmamış: server/accounts.sql dosyasını Supabase → SQL Editor’da çalıştırın, sonra bu komutu yeniden çalıştırın.')
  if (r.status >= 200 && r.status < 300) fail('af_checkin giriş yapmadan çağrılabiliyor: server/accounts.sql’in sonundaki "revoke" satırları çalışmamış görünüyor.')
  console.log('✓ AssetForge tabloları ve işlevleri kurulu (giriş yapmadan erişim kapalı)')

  // Bulut yedeği (server/cloud.sql) isteğe bağlı: kurulu değilse uygulama bulut kartında bunu söyler
  const c = await get('/rest/v1/rpc/af_projects_list', { method: 'POST', body: '{}' })
  const ccode = String(c.body?.code ?? '')
  if (c.status === 404 || ccode === 'PGRST202') {
    console.log('! Bulut yedeği kurulu değil: server/cloud.sql dosyasını da SQL Editor’da çalıştırın (projeler ve ayarlar hesaba yedeklenir).')
  } else if (c.status >= 200 && c.status < 300) {
    fail('af_projects_list giriş yapmadan çağrılabiliyor: server/cloud.sql’in sonundaki "revoke" satırları çalışmamış görünüyor.')
  } else console.log('✓ Bulut yedeği kurulu (projeler ve ayarlar; giriş yapmadan erişim kapalı)')

  write({ url: base, key })
  console.log(`✓ account.config.json yazıldı. Bundan sonraki derlemeler (npm run dev / release) hesap ister.`)
  console.log('  Uygulamada ilk kayıt olan hesap kendiliğinden yönetici olur: önce siz kayıt olun.')
  console.log("  Başka birini yönetici yapmak için Supabase → SQL Editor: update public.af_profiles set role = 'admin' where email = '<adres>';")
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main()
