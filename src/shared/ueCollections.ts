// SPDX-License-Identifier: AGPL-3.0-only
// Unreal koleksiyonları: içe aktarılan her asset, Content Browser'ın Collections panelinde
//   AssetForge → <Proje> → <Proje>_Props / _Characters / _Audio_SFX …
// zincirindeki koleksiyona da eklenir (klasörü değişmez). Bir projenin bütün sesleri, karakterleri ya da efektleri
// klasör aramadan tek tıkla listelenir. Koleksiyonlar yereldir (Saved/Collections): projenin Content klasörüne ve kaynak
// denetimine dosya eklemez. Python tarafı resources/python/ue_collections.py.
import { KIND_GROUP } from './ueLayout'
import { safeName } from './templates'
import type { AssetSpec, Project } from './types'

type ProjectBible = Project['bible']
type Rgb = [number, number, number]

export interface UeCollectionLink {
  name: string
  /** yalnızca koleksiyon ilk kez oluşturulurken uygulanır (kullanıcının seçtiği renk korunur) */
  color?: Rgb
}

export interface UeCollectionPlan {
  share: 'local'
  /** kökten yaprağa; asset'ler sonuncusuna eklenir */
  chain: UeCollectionLink[]
}

export const COLLECTION_ROOT = 'AssetForge'
const ROOT_COLOR: Rgb = [1, 0.42, 0.1]

/** Tür grubunun (KIND_GROUP'un ilk parçası) rengi: panelde türler renginden ayırt edilir */
const GROUP_COLOR: Record<string, Rgb> = {
  Props: [0.55, 0.62, 0.72],
  Characters: [0.35, 0.78, 0.45],
  Creatures: [0.62, 0.8, 0.3],
  Vehicles: [0.95, 0.72, 0.2],
  Weapons: [0.88, 0.3, 0.3],
  Materials: [0.7, 0.48, 0.3],
  Images: [0.72, 0.72, 0.72],
  Audio: [0.62, 0.42, 0.95],
  VFX: [1, 0.55, 0.15],
  Animations: [0.3, 0.7, 0.95],
  UI: [0.2, 0.82, 0.85],
  Sprites: [0.92, 0.45, 0.75]
}

export function collectionsOn(b: Pick<ProjectBible, 'technical'>): boolean {
  return b.technical.ueCollections !== false
}

/** Projenin koleksiyon adı: Unreal'ın kabul ettiği karakterlerle (koleksiyon adı dosya adı da olur) */
export function projectCollection(b: Pick<ProjectBible, 'projectName'>): string {
  return safeName(b.projectName || '') || 'Project'
}

/** Asset'in tür koleksiyonunun adı, ör. "KumYolu_Audio_SFX": adlar Unreal'da tekil olmalı (proje adı önde) ve boşluk,
 *  nokta, virgül gibi karakterler geçersizdir */
export function groupCollection(b: Pick<ProjectBible, 'projectName'>, kind: AssetSpec['kind']): string {
  return `${projectCollection(b)}_${(KIND_GROUP[kind] ?? 'Misc').replace(/\//g, '_')}`
}

export function ueCollectionPlan(b: Pick<ProjectBible, 'projectName' | 'technical'>, asset: Pick<AssetSpec, 'kind'>): UeCollectionPlan | null {
  if (!collectionsOn(b)) return null
  const top = (KIND_GROUP[asset.kind] ?? 'Misc').split('/')[0]
  return {
    share: 'local',
    chain: [{ name: COLLECTION_ROOT, color: ROOT_COLOR }, { name: projectCollection(b) }, { name: groupCollection(b, asset.kind), color: GROUP_COLOR[top] }]
  }
}
