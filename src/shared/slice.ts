// SPDX-License-Identifier: AGPL-3.0-only
// Oynanabilir deneme haritası (dikey dilim): resources/python/ue_slice.py girdisi ve sonucu.
// Harita <UE kökü>/Maps/L_AF_Slice; oynanış şablonları <kök>/Gameplay, arayüz <kök>/UI (BP_AF_GameMode) altından gelir.
import { getLang, type Lang } from './i18n'
import type { Project } from './types'

export const SLICE_MAP = 'L_AF_Slice'

export interface SliceOptions {
  /** Project Settings → Maps & Modes: paketli oyun ve editör bu haritayla açılsın (Config/DefaultEngine.ini yazılır) */
  defaultMap?: boolean
  /** Sergi sırasına dizilecek en çok statik mesh */
  props?: number
}

export interface SliceManifest {
  map: string
  content: string
  gameplay: string
  ui: string
  game_mode: string
  skip: string[]
  props: number
  default_map: boolean
  /** Sonuç iletilerinin dili */
  lang: Lang
}

export interface SliceResult {
  map: string
  /** created | updated | '' (kurulamadı) */
  status: string
  /** Yerleştirilen oynanış Blueprint'leri: ad → adet */
  actors: Record<string, number>
  /** Sergi sırasına dizilen statik mesh yolları */
  props: string[]
  /** World Settings → GameMode (boş = projenin varsayılanı) */
  game_mode: string
  /** Gezinme ağı kuruldu mu (düşman devriyesi için) */
  nav: boolean
  errors: string[]
  notes: string[]
  /** Kurulumdan önce açık olan seviye */
  previous: string
  via: string
}

const root = (p: Project) => p.bible.technical.ueContentRoot.replace(/\/+$/, '')

export const sliceMapPath = (p: Project): string => `${root(p)}/Maps/${SLICE_MAP}`

export function sliceManifest(p: Project, o: SliceOptions = {}): SliceManifest {
  const r = root(p)
  const folders = ['Gameplay', 'UI', 'Data', 'Maps'].map((f) => `${r}/${f}`)
  return {
    map: sliceMapPath(p),
    content: r,
    gameplay: folders[0],
    ui: folders[1],
    game_mode: 'BP_AF_GameMode',
    skip: folders,
    props: Math.max(0, Math.min(32, Math.round(o.props ?? 12))),
    default_map: !!o.defaultMap,
    lang: getLang()
  }
}
