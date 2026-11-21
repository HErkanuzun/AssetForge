// SPDX-License-Identifier: AGPL-3.0-only
import { getLang, LANG_STORAGE_KEY, langFromSetting, type LangSetting } from '../../shared/i18n'

/**
 * Ayardaki dil bu arayüzün dilinden farklıysa seçimi tarayıcı deposuna yazıp sayfayı yeniden yükler
 * (modül düzeyindeki etiketler de yeni dilde oluşsun diye). Yeniden yükleniyorsa true döner.
 * Depo kullanılamıyorsa döngüye girmemek için yeniden yüklemez; o oturum eski dilde kalır.
 */
export function syncLanguage(setting: LangSetting | undefined): boolean {
  const want = langFromSetting(setting)
  try {
    localStorage.setItem(LANG_STORAGE_KEY, want)
    if (want !== getLang() && localStorage.getItem(LANG_STORAGE_KEY) === want) {
      location.reload()
      return true
    }
  } catch {
    /* depo kapalı */
  }
  return false
}
