// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz dilini, başka hiçbir modül yüklenmeden önce ayar dosyasından okur.
// Paylaşılan modüllerdeki etiketler içe aktarılırken oluştuğu için bu dosya index.ts'te ilk içe aktarımdır.
// "Otomatik" dil için sistem dili burada bir kez belirlenir ve pencereye de aynısı verilir (SYSTEM_LOCALE).
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { langFromSetting, setLang, setSystemLocale, type LangSetting } from '../shared/i18n'

// Ayar klasörü, modül düzeyindeki çeviriler oluşmadan önce seçilmeli.
if (process.env.FORGE_USER_DATA) app.setPath('userData', path.resolve(process.env.FORGE_USER_DATA))

/** Windows'un tercih edilen (ekran) dili; alınamazsa Node'un yereli */
function preferredLocale(): string {
  try {
    const list = app.getPreferredSystemLanguages()
    if (list.length && list[0]) return list[0]
  } catch {
    /* eski Electron ya da desteklenmeyen sistem */
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return ''
  }
}

/** Ana süreç ile arayüzün ortak sistem dili (pencereye --forge-sys-locale ile geçer) */
export const SYSTEM_LOCALE = preferredLocale()
setSystemLocale(SYSTEM_LOCALE)

try {
  const s = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')) as { language?: LangSetting }
  setLang(langFromSetting(s.language))
} catch {
  setLang(langFromSetting('auto'))
}
