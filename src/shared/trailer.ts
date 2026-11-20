// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza fragmanı: açık Unreal seviyesinin kameralarından (yoksa otomatik çekimlerden) Level Sequence ve isteğe bağlı
// Movie Render Queue ile MP4. ue_trailer.py girdisi ve sonuç türleri.
import type { Project } from './types'

export interface TrailerOptions {
  /** Çekim başına saniye (1.5–15) */
  shot: number
  fps: 24 | 30 | 60
  /** '' = otomatik (SC_Music sınıfındaki en uzun ses), 'none' = sessiz, ya da Unreal asset yolu */
  music?: string
  /** En fazla kaç kamera (varsayılan 8) */
  max?: number
  /** Kurduktan sonra MP4'e render et */
  render?: boolean
  width?: number
  height?: number
}

export interface TrailerSound {
  path: string
  name: string
  duration: number
  music: boolean
}

export interface TrailerResult {
  sequence: string
  shots: { label: string; start: number; seconds: number }[]
  duration: number
  fps: number
  music: string | null
  /** Seviyede kamera yoktu: otomatik çekimler */
  auto: boolean
  cameras: number
  video?: string
  warnings: string[]
}

export const TRAILER_NAME = 'LS_AF_Trailer'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** ue_trailer.py'nin TR değişkeni */
export function trailerManifest(p: Project, o: Partial<TrailerOptions>, mode: 'build' | 'render' | 'sounds', extra: Record<string, unknown> = {}) {
  const root = p.bible.technical.ueContentRoot.replace(/\/$/, '')
  return {
    mode,
    root: `${root}/Trailer`,
    name: TRAILER_NAME,
    content_root: root,
    shot: clamp(Number(o.shot) || 4, 1.5, 15),
    fps: o.fps ?? 30,
    max: clamp(Math.round(o.max ?? 8), 1, 30),
    music: o.music ?? '',
    width: clamp(Math.round(o.width ?? 1920), 320, 7680),
    height: clamp(Math.round(o.height ?? 1080), 180, 4320),
    ...extra
  }
}
