// SPDX-License-Identifier: AGPL-3.0-only
// Unreal'da arama: Unreal Export her asset'e AssetForge.<anahtar> metaverisi yazar (resources/python/ue_import.py META).
// "Unreal'da aranabilir yap" bu anahtarları Asset Registry etiketi yapar (resources/python/ue_search.py); sonra Content
// Browser'ın arama kutusunda "AssetForge.Id=P01" ya da "AssetForge.Kind=sfx" gibi aranır.
import type { AssetSpec, Project } from './types'

/** Unreal Export'un yazdığı metaveri anahtarları (sırası önemsiz) */
export const UE_META_KEYS = ['Id', 'Name', 'Kind', 'Category', 'Parent', 'Project'] as const
export type UeMetaKey = (typeof UE_META_KEYS)[number]

export const UE_SEARCH_TAGS = UE_META_KEYS.map((k) => `AssetForge.${k}`)

/** Asset Registry etiketleri bu projede açıldı mı (Proje Kitabı'nda "Unreal'da aranabilir yap" başarıyla çalıştı) */
export const searchOn = (b: Pick<Project['bible'], 'technical'>): boolean => b.technical.ueSearchTags === true

/** Content Browser arama kutusuna yazılacak sorgu: asset'in kendisi ve (kit ana asset'iyse) kit üyeleri */
export function ueSearchQuery(asset: Pick<AssetSpec, 'id'>): string {
  return `AssetForge.Id=${asset.id} OR AssetForge.Parent=${asset.id}`
}
