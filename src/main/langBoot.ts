// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz dilini, başka hiçbir modül yüklenmeden önce ayar dosyasından okur.
// Paylaşılan modüllerdeki etiketler içe aktarılırken oluştuğu için bu dosya index.ts'te ilk içe aktarımdır.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { langFromSetting, setLang } from '../shared/i18n'

try {
  const s = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')) as { language?: 'tr' | 'en' | 'auto' }
  setLang(langFromSetting(s.language))
} catch {
  setLang(langFromSetting('auto'))
}
