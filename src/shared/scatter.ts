// SPDX-License-Identifier: AGPL-3.0-only
// Bölge dağıtımı: arazinin yükseklik haritası ve katman maskesine göre kaya / bitki / dekor yerleşimi.
// Saf ve kararlı (seed); Unreal tarafı noktaları araziye ışınla oturtur ve eğimi yeniden denetler.
import type { AssetSpec } from './types'

export type MaskLayer = 'grass' | 'rock' | 'sand' | 'snow'
const MASK_INDEX: Record<MaskLayer, number> = { grass: 0, rock: 1, sand: 2, snow: 3 }

export interface ScatterRule {
  /** Hektar başına hedef sayı */
  density: number
  /** Izgara hücresi (m): hücre başına en fazla bir nokta */
  spacing: number
  /** En dik eğim (derece) */
  slopeMax: number
  /** Tercih edilen katman ve en az ağırlığı (0-1) */
  mask?: MaskLayer
  maskMin?: number
  /** Maske ağırlığı düşükken bile en az bu olasılık (kaya: yamaçta sık, düzlükte seyrek) */
  maskFloor?: number
  /** Su altına koyma */
  aboveWater: boolean
  /** Ölçek aralığı */
  scale: [number, number]
  /** Yüzey normaline hizala */
  align: boolean
  /** Gömme (m): taşlar toprağa otursun */
  sink: number
}

/** Evren kategorisine göre kural (world.ts entries: Kaya, Bitki, Dekor) */
export const SCATTER_RULES: Record<string, ScatterRule> = {
  Kaya: { density: 6, spacing: 6, slopeMax: 55, mask: 'rock', maskMin: 0, maskFloor: 0.2, aboveWater: false, scale: [0.7, 1.4], align: true, sink: 0.3 },
  Bitki: { density: 30, spacing: 3, slopeMax: 28, mask: 'grass', maskMin: 0.4, aboveWater: true, scale: [0.8, 1.25], align: false, sink: 0.05 },
  Dekor: { density: 0.6, spacing: 20, slopeMax: 12, aboveWater: true, scale: [0.95, 1.05], align: true, sink: 0 }
}
// İngilizce arayüzle oluşturulan dünya asset'lerinin kategori adları
SCATTER_RULES.Rock = SCATTER_RULES.Kaya
SCATTER_RULES.Foliage = SCATTER_RULES.Bitki
SCATTER_RULES.Props = SCATTER_RULES.Dekor
SCATTER_RULES.岩石 = SCATTER_RULES.Kaya
SCATTER_RULES.植被 = SCATTER_RULES.Bitki
SCATTER_RULES.道具 = SCATTER_RULES.Dekor

export interface HeightField {
  /** Kare çözünürlük (ör. 1009) */
  res: number
  sizeM: number
  heightM: number
  /** Normalize yükseklik 0-1, satır 0 = görüntünün üstü */
  h: Float32Array
  /** RGBA katman maskesi (res² × 4), yoksa maske kuralı yok sayılır */
  splat?: Uint8Array
  seaLevelM?: number
}

/** x, y, z (cm, Unreal), yaw (derece), ölçek */
export type ScatterPoint = [number, number, number, number, number]

/** Kararlı rastgele (mulberry32) */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sampleH(f: HeightField, u: number, v: number): number {
  const n = f.res - 1
  const x = Math.min(n - 1e-6, Math.max(0, u * n))
  const y = Math.min(n - 1e-6, Math.max(0, v * n))
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const i = y0 * f.res + x0
  const a = f.h[i] * (1 - fx) + f.h[i + 1] * fx
  const b = f.h[i + f.res] * (1 - fx) + f.h[i + f.res + 1] * fx
  return a * (1 - fy) + b * fy
}

/** Eğim (derece), merkezi fark */
function slopeAt(f: HeightField, u: number, v: number): number {
  const d = 1 / (f.res - 1)
  const cell = f.sizeM / (f.res - 1)
  const dx = ((sampleH(f, u + d, v) - sampleH(f, u - d, v)) * f.heightM) / (2 * cell)
  const dy = ((sampleH(f, u, v + d) - sampleH(f, u, v - d)) * f.heightM) / (2 * cell)
  return (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI
}

/**
 * Kurala uyan noktalar: aralık ızgarasıyla dart atma (her hücrede en fazla bir nokta), eğim / su / maske süzgeci.
 * Koordinatlar Unreal'da: arazi merkezi orijin, X sütun yönü, Y satır yönü (FBX içe aktarma Y'yi çevirir), z deniz seviyesi 0.
 */
export function scatterPoints(f: HeightField, rule: ScatterRule, seed: number, maxCount = 5000): ScatterPoint[] {
  const r = rng(seed)
  const areaHa = (f.sizeM * f.sizeM) / 10000
  const target = Math.min(maxCount, Math.round(areaHa * rule.density))
  const cellsPerSide = Math.max(1, Math.floor(f.sizeM / Math.max(0.5, rule.spacing)))
  const taken = new Set<number>()
  const out: ScatterPoint[] = []
  const sea = f.seaLevelM ?? 0
  for (let tries = 0; out.length < target && tries < target * 30; tries++) {
    const u = r()
    const v = r()
    const cell = Math.floor(v * cellsPerSide) * cellsPerSide + Math.floor(u * cellsPerSide)
    if (taken.has(cell)) continue
    const zM = sampleH(f, u, v) * f.heightM - sea
    if (rule.aboveWater && f.seaLevelM !== undefined && zM < 0.3) continue
    if (slopeAt(f, u, v) > rule.slopeMax) continue
    if (rule.mask && f.splat) {
      const px = Math.round(v * (f.res - 1)) * f.res + Math.round(u * (f.res - 1))
      const w = f.splat[px * 4 + MASK_INDEX[rule.mask]] / 255
      // Ağırlık hem eşik hem olasılık: seyrek bölgede daha az nokta
      if (w < (rule.maskMin ?? 0) || r() > Math.max(w, rule.maskFloor ?? 0)) continue
    }
    taken.add(cell)
    const s = rule.scale[0] + r() * (rule.scale[1] - rule.scale[0])
    out.push([Math.round((u - 0.5) * f.sizeM * 100), Math.round((v - 0.5) * f.sizeM * 100), Math.round((zM - rule.sink * s) * 100), Math.round(r() * 360), Math.round(s * 1000) / 1000])
  }
  return out
}

export interface ScatterLayerPlan {
  assetId: string
  name: string
  category: string
  mesh: string
  rule: ScatterRule
  points: ScatterPoint[]
}

/** Bölgenin üretilmiş statik modellerinden katmanlar (kategori kuralı olanlar) */
export function regionScatterLayers(regionId: string, assets: AssetSpec[], produced: Set<string>, meshPath: (a: AssetSpec) => string): { asset: AssetSpec; rule: ScatterRule; mesh: string }[] {
  return assets
    .filter((a) => a.extra?.Evren?.startsWith(`${regionId}:`) && a.kind === 'model' && SCATTER_RULES[a.category] && produced.has(a.id))
    .map((a) => ({ asset: a, rule: SCATTER_RULES[a.category], mesh: meshPath(a) }))
}

/** Büyük kaya daha seyrek, küçük daha sık (ad "(büyük)" / "(küçük)" içerir) */
export function sizedRule(rule: ScatterRule, name: string): ScatterRule {
  if (/büyük|large|[（(]大型[）)]/i.test(name)) return { ...rule, density: rule.density * 0.3, spacing: rule.spacing * 2.5, scale: [rule.scale[0] * 1.2, rule.scale[1] * 1.4] }
  if (/küçük|small|[（(]小型[）)]/i.test(name)) return { ...rule, density: rule.density * 2.5, spacing: rule.spacing * 0.5 }
  return rule
}
