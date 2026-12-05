// SPDX-License-Identifier: AGPL-3.0-only
// Unreal klasör düzeni: AssetForge'un bir Unreal projesine eklediği her şey nereye gider.
//
// Düzenli (yeni projelerde varsayılan): her asset kendi klasöründe, türüne ve kategorisine göre:
//   /Game/AssetForge/Vehicles/Arac/V01_PasliKamyonet/   SM_, T_, MI_, Blueprint, fizik…
//   /Game/AssetForge/Vehicles/Arac/V01_PasliKamyonet/Audio/   kitteki motor, kapı, çarpma sesleri
//   /Game/AssetForge/Vehicles/Arac/V01_PasliKamyonet/VFX/     kitteki toz efekti
// Kit üyeleri (ana asset'e bağlı sesler, efektler, animasyonlar) ana asset'in klasörüne, türlerinin alt klasörüne gider;
// böylece bir aracın, karakterin ya da silahın her şeyi tek yerde durur.
//
// Klasik (bu düzenden önceki projeler): <kök>/<kategori>/, kit ve montaj için <kök>/<kategori>/<asset>/. Var olan bir
// projenin Unreal'daki asset'leri yer değiştirmesin diye eski projeler klasikte kalır; Proje Kitabı'ndan değiştirilir.
//
// Klasör adları Unreal'ın kabul ettiği biçimdedir (boşluk, virgül, & gibi karakterler paket yolunda geçersizdir).
import { assetBaseName, safeName } from './templates'
import type { AssetKind, AssetSpec, Project } from './types'

type ProjectBible = Project['bible']

export type UeLayout = 'organized' | 'classic'

/** Düzenli düzende türün üst klasörü */
export const KIND_GROUP: Record<AssetKind, string> = {
  model: 'Props',
  character: 'Characters',
  creature: 'Creatures',
  vehicle: 'Vehicles',
  weapon: 'Weapons',
  texture: 'Materials',
  image: 'Images',
  sfx: 'Audio/SFX',
  music: 'Audio/Music',
  vfx: 'VFX',
  animation: 'Animations',
  icon: 'UI/Icons',
  ui: 'UI',
  sprite: 'Sprites',
  tileset: 'Sprites/Tilesets'
}

/** Kit üyesi ana asset'in klasöründe hangi alt klasöre gider */
export const KIT_SUB: Record<AssetKind, string> = {
  model: 'Parts',
  character: 'Parts',
  creature: 'Parts',
  vehicle: 'Parts',
  weapon: 'Parts',
  texture: 'Materials',
  image: 'Images',
  sfx: 'Audio',
  music: 'Audio',
  vfx: 'VFX',
  animation: 'Animations',
  icon: 'UI',
  ui: 'UI',
  sprite: 'Sprites',
  tileset: 'Sprites'
}

/** Unreal paket yolunda geçerli bir klasör adı (ASCII, boşluksuz); boşsa yedek ad */
export function ueFolderName(s: string, fallback = 'Misc'): string {
  return safeName(s ?? '') || fallback
}

/** Klasik düzende kategori klasörü: Unreal'ın kabul etmediği karakter yoksa ad olduğu gibi kalır (var olan klasörler bozulmasın) */
function classicCategory(cat: string): string {
  const c = (cat || 'Misc').trim()
  return /^[^\\:*?"<>|' ,.&!~@#$%^()[\]{};=+]+$/.test(c) ? c : ueFolderName(c)
}

const trim = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

export const layoutOf = (b: Pick<ProjectBible, 'technical'>): UeLayout => (b.technical.ueLayout === 'organized' ? 'organized' : 'classic')

export interface UePaths {
  /** Tek dosyalı içeriğin gittiği klasör (doku, ses, sprite…) */
  flat: string
  /** Asset'in kendi klasörü (kit parçaları, montaj, araç Blueprint'i) */
  own: string
}

/**
 * Asset'in Unreal'daki klasörleri. parent: kit üyesinin ana asset'i (varsa). override: düğümdeki "İçerik yolu" ayarı
 * (verilirse klasik anlamıyla kullanılır).
 */
export function uePaths(
  b: Pick<ProjectBible, 'technical'>,
  asset: Pick<AssetSpec, 'id' | 'name' | 'kind' | 'category'>,
  parent?: Pick<AssetSpec, 'id' | 'name' | 'kind' | 'category'> | null,
  override?: string
): UePaths {
  const root = trim(b.technical.ueContentRoot || '/Game/AssetForge')
  const base = assetBaseName(asset)
  if (override && override.trim()) {
    const flat = trim(override.trim())
    return { flat, own: `${flat}/${base}` }
  }
  if (layoutOf(b) === 'classic') {
    const flat = `${root}/${classicCategory(asset.category)}`
    return { flat, own: `${flat}/${base}` }
  }
  if (parent) {
    const home = uePaths(b, parent).own
    const sub = `${home}/${KIT_SUB[asset.kind] ?? 'Parts'}`
    // kitteki bir model (ör. tekerlek) kendi alt klasörüne; ses, efekt, animasyon doğrudan türünün klasörüne
    return KIT_SUB[asset.kind] === 'Parts' ? { flat: `${sub}/${base}`, own: `${sub}/${base}` } : { flat: sub, own: `${sub}/${base}` }
  }
  const own = `${root}/${KIND_GROUP[asset.kind] ?? 'Props'}/${ueFolderName(asset.category)}/${base}`
  return { flat: own, own }
}
