// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz dili. Kaynak metin Türkçe, İngilizcesi hemen yanında: L('Kaydet', 'Save').
// Böylece eksik çeviri olmaz ve değişkenli metinler iki dilde de doğal yazılır.
// Dil süreç başında bir kez belirlenir (modül düzeyindeki etiketler de doğru dilde oluşsun diye);
// dil değişince arayüz yeniden yüklenir.

export type Lang = 'tr' | 'en'
/** Ayarlardaki seçim: 'auto' = sistem dili (Türkçe ise Türkçe, değilse İngilizce) */
export type LangSetting = Lang | 'auto'

export const LANG_STORAGE_KEY = 'forge.lang'

/** Sistem yereli → arayüz dili */
export function systemLang(locale: string | undefined): Lang {
  return /^tr\b/i.test(locale ?? '') ? 'tr' : 'en'
}

export function resolveLang(setting: LangSetting | undefined, locale: string | undefined): Lang {
  return setting === 'tr' || setting === 'en' ? setting : systemLang(locale)
}

/**
 * Sistem dili tek kaynaktan gelir: masaüstünde ana süreç bunu Windows'un tercih edilen (ekran) dilinden bir kez
 * belirler (setSystemLocale) ve pencereye aktarır (preload → window.forgeSystemLocale). Böylece arayüz ile ana
 * sürecin hata mesajları aynı dilde olur; eskiden arayüz ekran dilini, ana süreç bölge ayarını okuyordu.
 */
let systemOverride = ''
export function setSystemLocale(locale: string | undefined): void {
  systemOverride = locale ?? ''
}

export function systemLocale(): string {
  try {
    // FORGE_LANG=tr|en: testler ve otomatik denemeler için sistem dilini ezer
    const forced = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.FORGE_LANG
    if (forced) return forced
    if (systemOverride) return systemOverride
    const fromMain = (globalThis as { forgeSystemLocale?: unknown }).forgeSystemLocale
    if (typeof fromMain === 'string' && fromMain) return fromMain
    const nav = (globalThis as { navigator?: { language?: string } }).navigator
    return nav?.language || Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return ''
  }
}

function initial(): Lang {
  try {
    // Yalnız tarayıcı / renderer: son seçilen dil, ayarlar gelmeden ilk çizimde de doğru olsun
    const w = (globalThis as { window?: { localStorage?: { getItem(k: string): string | null } } }).window
    const saved = w?.localStorage?.getItem(LANG_STORAGE_KEY)
    if (saved === 'tr' || saved === 'en') return saved
  } catch {
    /* depolama kapalı */
  }
  return systemLang(systemLocale())
}

let current: Lang = initial()

export function setLang(l: Lang): void {
  current = l
}

export function getLang(): Lang {
  return current
}

/** Ayardaki seçimi bu sürecin sistem diliyle çözer */
export function langFromSetting(setting: LangSetting | undefined): Lang {
  return resolveLang(setting, systemLocale())
}

/** Türkçe metin, İngilizce karşılığı */
/** İngilizce sayılı ad: 1 → tekil, diğerleri -s (yalnızca düzenli çoğullar) */
export function enPlural(n: number, word: string): string {
  return n === 1 ? word : `${word}s`
}

export function L(tr: string, en: string): string {
  return current === 'en' ? en : tr
}

/** Tarih / sayı biçimi için yerel kodu */
export function locale(): string {
  return current === 'en' ? 'en-US' : 'tr-TR'
}

/** Asset listelerinden gelen serbest durum metinleri; bilinenlerin İngilizcesi gösterilir (veri değişmez) */
const STATUS_EN: Record<string, string> = {
  Üretildi: 'Generated',
  Bekliyor: 'Pending',
  bekliyor: 'pending',
  Taslak: 'Draft',
  Üretiliyor: 'Generating',
  Hazır: 'Ready',
  Tamamlandı: 'Done',
  İptal: 'Canceled',
  Sırada: 'Queued',
  Hata: 'Error',
  Başarısız: 'Failed'
}

export function statusLabel(s: string): string {
  return current === 'en' ? (STATUS_EN[s] ?? s) : s
}

/** Yapay zekâdan istenen yanıt / içerik dili (istemlerde: "reply in ${aiLang()}") */
export function aiLang(): string {
  return current === 'en' ? 'English' : 'Turkish'
}
