// SPDX-License-Identifier: AGPL-3.0-only
// Hedef platform (Proje Kitabı → Teknik): PC / konsol ya da mobil (Android / iOS). Mobilde Unreal aktarımı Nanite'ı
// kapatır (mobil işleyici Nanite çizmez) ve yerine LOD'lar kurar, dokuların en büyük boyutunu sınırlar, menü ve HUD
// widget'larını SafeZone içine alır (çentik, yuvarlak köşe). Proje Kitabı mobil seçilince bütçe önerisi gösterir.
import type { Project, TextureRes } from './types'
import { L } from './i18n'

export type Platform = 'pc' | 'mobile'

type Tech = Pick<Project['bible'], 'technical'>

export const platformOf = (b: Tech): Platform => (b.technical.platform === 'mobile' ? 'mobile' : 'pc')
export const isMobile = (b: Tech): boolean => platformOf(b) === 'mobile'

/** Mobil hedefin değerleri */
export const MOBILE = {
  /** Nanite yerine kurulan LOD'lar (ekran oranı) */
  lods: [0.5, 0.25, 0.12],
  /** Unreal'da dokuların en büyük boyutu (piksel); kaynak doku değişmez, paket küçülür */
  maxTextureSize: 1024,
  /** Önerilen varsayılan üçgen bütçesi ve doku çözünürlüğü */
  triBudget: 3000,
  textureRes: '1k' as TextureRes,
  /**
   * Arayüz ölçeği: Unreal arayüzü kısa kenarı 1080 birim sayar (DPI eğrisi); bu, PC ekranında ~30 cm, yatay tutulan bir
   * telefonda ~6,5 cm'dir. PC için 18 puntoluk yazı telefonda ~1,5 mm kalır: mobilde yazı ve öğeler 2 kat büyür
   */
  uiScale: 2,
  /** Düğmelerin en küçük dokunma alanı (Unreal birimi): telefonda ≈ 44 pt (Apple) / 48 dp (Android) */
  touchMin: 120
}

const RES_ORDER: TextureRes[] = ['1k', '2k', '4k', '8k']

/** Mobile geçerken önerilen değişiklikler (yalnızca bütçeyi düşürenler; zaten küçükse dokunulmaz) */
export function mobileSuggestions(b: Tech): { patch: Partial<Project['bible']['technical']>; lines: string[] } {
  const t = b.technical
  const patch: Partial<Project['bible']['technical']> = {}
  const lines: string[] = []
  if (t.defaultTriBudget > MOBILE.triBudget) {
    patch.defaultTriBudget = MOBILE.triBudget
    lines.push(L(`Varsayılan üçgen bütçesi ${t.defaultTriBudget} → ${MOBILE.triBudget}`, `Default triangle budget ${t.defaultTriBudget} → ${MOBILE.triBudget}`))
  }
  if (RES_ORDER.indexOf(t.textureRes) > RES_ORDER.indexOf(MOBILE.textureRes)) {
    patch.textureRes = MOBILE.textureRes
    lines.push(L(`Doku çözünürlüğü ${t.textureRes} → ${MOBILE.textureRes}`, `Texture resolution ${t.textureRes} → ${MOBILE.textureRes}`))
  }
  return { patch, lines }
}

/** Dil modeline giden proje özeti için tek satır */
export function platformLine(b: Tech): string {
  return isMobile(b)
    ? `PLATFORM: mobile (Android / iOS): no Nanite, LODs, textures at most ${MOBILE.maxTextureSize}px, small triangle budgets, touch-friendly UI with safe zones`
    : 'PLATFORM: PC / console'
}
