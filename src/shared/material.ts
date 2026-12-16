// SPDX-License-Identifier: AGPL-3.0-only
// Unreal'a aktarımda AssetForge master materyali seçimi (M_AF_Standard / Masked / Foliage)
import type { MaterialVariant } from './types'

const VARIANTS: MaterialVariant[] = ['Standard', 'Masked', 'Foliage']
/** Rüzgârlı bitki materyali varsayılan olan kategoriler */
export const FOLIAGE_CATEGORIES = new Set(['Bitki', 'Ağaç', 'Çalı', 'Ot', 'Foliage', 'Plant', 'Tree', 'Bush', 'Grass', '植被'])

/** Düğümdeki "Materyal" seçimi: açık bir değişke ya da 'category' (Proje Kitabı kuralı, yoksa Bitki → Foliage) */
export function materialVariant(param: string, category: string, rule?: { material?: MaterialVariant }): MaterialVariant {
  if ((VARIANTS as string[]).includes(param)) return param as MaterialVariant
  return rule?.material ?? (FOLIAGE_CATEGORIES.has(category) ? 'Foliage' : 'Standard')
}
