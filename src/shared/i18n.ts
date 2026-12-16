// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz dili. Türkçe, İngilizce ve Basitleştirilmiş Çince metinler bir arada tutulur.
// Dil süreç başında bir kez belirlenir (modül düzeyindeki etiketler de doğru dilde oluşsun diye);
// dil değişince arayüz yeniden yüklenir.

export type Lang = 'tr' | 'en' | 'zh-CN'
/** Ayarlardaki seçim: 'auto' = sistem dili */
export type LangSetting = Lang | 'auto'

export const LANG_STORAGE_KEY = 'forge.lang'

export function isLang(value: unknown): value is Lang {
  return value === 'tr' || value === 'en' || value === 'zh-CN'
}

/** Sistem yereli → arayüz dili */
export function systemLang(locale: string | undefined): Lang {
  const tag = (locale ?? '').replaceAll('_', '-')
  if (/^tr(?:-|$)/i.test(tag)) return 'tr'
  if (/^zh(?:$|-(?:hans|cn|sg)(?:-|$))/i.test(tag)) return 'zh-CN'
  return 'en'
}

export function resolveLang(setting: LangSetting | undefined, locale: string | undefined): Lang {
  return isLang(setting) ? setting : systemLang(locale)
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
    // FORGE_LANG=tr|en|zh-CN: testler ve otomatik denemeler için sistem dilini ezer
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
    if (isLang(saved)) return saved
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

export function L(tr: string, en: string, zh?: string): string {
  if (current === 'tr') return tr
  if (current === 'zh-CN') return zh ?? en
  return en
}

/** Tarih / sayı biçimi için yerel kodu */
export function locale(): string {
  return L('tr-TR', 'en-US', 'zh-CN')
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

const STATUS_ZH: Record<string, string> = {
  Üretildi: '已生成',
  Bekliyor: '待处理',
  bekliyor: '待处理',
  Taslak: '草稿',
  Üretiliyor: '生成中',
  Hazır: '就绪',
  Tamamlandı: '已完成',
  İptal: '已取消',
  Sırada: '排队中',
  Hata: '错误',
  Başarısız: '失败'
}

export function statusLabel(s: string): string {
  if (current === 'zh-CN') return Object.hasOwn(STATUS_ZH, s) ? STATUS_ZH[s] : s
  return current === 'en' && Object.hasOwn(STATUS_EN, s) ? STATUS_EN[s] : s
}

/** Yapay zekâdan istenen yanıt / içerik dili (istemlerde: "reply in ${aiLang()}") */
export function aiLang(): string {
  return L('Turkish', 'English', 'Simplified Chinese')
}
