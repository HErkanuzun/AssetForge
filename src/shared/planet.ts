// SPDX-License-Identifier: AGPL-3.0-only
// Gezegen üretici: tarif (shared/planetModel.ts) → yükseklik, bölge boyası, deniz, nehir, göl, mağara yerleri, önemli noktalar.
// Sıra: kıta → iklim (güneş + nem, karadaki sıralamaya göre 0-1) → biyom ağırlıkları → her biyomun kendi kalıbı,
// ağırlıkla karışır → yağmur oyması → nehir ve göl → kalın dağların içine mağara. Metre hesaplanır, 0-1'e en sonda çevrilir.
import type { MapPoi, PlanetForm, PlanetRecipe, Region, WorldMap } from './types'
import { carveRivers, downsample, erode, fbm, makeNoise, renderView, resample, sampleHeight, viewDetail, waterDepth, type HeightGrid } from './mapRaster'
import { autoLakes, autoRivers } from './mapNature'
import { PLANET_FORMS, biomeColor, planetLiquid, planetSnow } from './planetModel'
import { PAINT_RES, newMap, rid } from './worldMap'
import { L } from './i18n'

/** Şekil en fazla bu ızgarada hesaplanır; daha büyük harita büyütülüp ince ayrıntı eklenir */
const SHAPE_GRID = 1009
/** Yağmur oyması ızgarası (fark büyük ızgaraya taşınır) */
const ERODE_GRID = 505
/** İklim alanları yavaş değişir: kaba ızgara yeter */
const CLIMATE_GRID = 257

const sm = (a: number, b: number, x: number): number => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a)
  return t * t * (3 - 2 * t)
}

function rng(seed: number): () => number {
  let s = (seed * 2654435761) | 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Hücre karması (0-1) */
function hash(x: number, y: number, salt: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt, 2147483647 - 58)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Kalıbın gürültü araçları; s: 12 km'de kaç dalga */
interface Tools {
  /** Bükülmüş konum (harita kenarının 12 km'ye oranıyla çarpılmış) */
  U: number
  V: number
  seed: number
  /** -1..1 */
  f: (s: number) => number
  /** ince, -1..1 */
  f2: (s: number) => number
  /** 0..1 */
  f01: (s: number) => number
  /** 0..1, sırtta 1 */
  ridge: (s: number) => number
}

interface Cell {
  /** En yakın merkeze uzaklık (hücre birimi) */
  d: number
  /** Merkeze göre yer */
  x: number
  y: number
  /** Hücrenin kimliği (0-1, iki bağımsız sayı) */
  a: number
  b: number
}

/** Dağınık merkezlerden en yakını (Worley) */
function cell(u: number, v: number, s: number, salt: number): Cell {
  const px = u * s
  const py = v * s
  const ix = Math.floor(px)
  const iy = Math.floor(py)
  const out: Cell = { d: 9, x: 0, y: 0, a: 0, b: 0 }
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ix + i
      const cy = iy + j
      const dx = px - (cx + 0.15 + 0.7 * hash(cx, cy, salt))
      const dy = py - (cy + 0.15 + 0.7 * hash(cx, cy, salt + 1))
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < out.d) {
        out.d = d
        out.x = dx
        out.y = dy
        out.a = hash(cx, cy, salt + 2)
        out.b = hash(cx, cy, salt + 3)
      }
    }
  return out
}

/** Göktaşı çukuru: kenarı yüksek, içi çukur */
function crater(t: Tools, s: number, depth: number, salt: number): number {
  const c = cell(t.U, t.V, s, t.seed + salt)
  if (c.b < 0.25) return 0
  const r = 0.16 + 0.24 * c.a
  const x = c.d / r
  if (x > 1.8) return 0
  const size = depth * (0.4 + 0.6 * c.a)
  const rim = 0.42 * size * Math.exp(-(((x - 1) / 0.22) ** 2))
  return x < 1 ? size * (x * x - 1) + rim : rim
}

/** Kara kalıpları: deniz seviyesinden metre (12 km'lik dünyada, zirve ölçeklenmeden önce) */
const SHAPE: Record<PlanetForm, (t: Tools) => number> = {
  meadow: (t) => 60 + 55 * t.f(5) + 10 * t.f2(16),
  swamp: (t) => 3 + 9 * t.f(9) + 5 * t.f2(22),
  forest: (t) => 80 + 130 * t.f01(4.5) + 26 * t.f2(13),
  giantForest: (t) => 120 + 190 * Math.pow(t.f01(5), 1.2) + 60 * t.ridge(9),
  terraces: (t) => {
    const k = (t.f01(6) * 0.6 + t.ridge(6) * 0.4) * 5
    const a = Math.floor(k)
    return 70 + 72 * (a + sm(0.72, 1, k - a))
  },
  canyons: (t) => 330 * sm(0.03, 0.2, Math.abs(t.f(3.2))) * (0.8 + 0.2 * t.f01(8)) + 18,
  badlands: (t) => 60 + 170 * Math.pow(t.ridge(15), 2.2) * (0.5 + 0.5 * t.f01(4)),
  crystal: (t) => 50 + 80 * t.f01(6) + 260 * Math.pow(t.ridge(13), 7),
  dunes: (t) => 45 + 46 * Math.pow(0.5 + 0.5 * Math.sin((t.U * 0.8 + t.V) * 95 + 5 * t.f(5)), 1.6) + 40 * t.f(3),
  saltFlats: (t) => 24 + 3 * t.f2(10) + 170 * sm(0.66, 0.74, t.f01(6)),
  pillars: (t) => {
    const c = cell(t.U + 0.004 * t.f2(30), t.V + 0.004 * t.f2(31), 26, t.seed + 40)
    const r = 0.26 + 0.16 * c.b
    const wall = c.a > 0.28 ? 1 - sm(r * 0.78, r, c.d) : 0
    return 46 + 40 * t.f01(6) + (110 + 190 * c.a) * wall * (0.6 + 0.4 * t.f01(4))
  },
  plates: (t) => {
    const c = cell(t.U + 0.03 * t.f(6), t.V + 0.03 * t.f(6.5), 9, t.seed + 60)
    const ang = c.b * Math.PI * 2
    return 170 + 110 * c.a + 300 * (c.x * Math.cos(ang) + c.y * Math.sin(ang)) + 12 * t.f2(14)
  },
  peaks: (t) => 260 + 900 * Math.pow(t.ridge(5), 2.2) * (0.5 + 0.5 * t.f01(3)),
  snowPeaks: (t) => 380 + 1150 * Math.pow(t.ridge(5), 2.1) * (0.55 + 0.45 * t.f01(3)),
  iceField: (t) => 560 + 40 * t.f(4) - 46 * Math.pow(t.ridge(11), 9),
  iceShell: (t) => 60 + 26 * t.f(5) - 60 * Math.pow(t.ridge(7), 14),
  volcano: (t) => {
    const c = cell(t.U, t.V, 4.6, t.seed + 80)
    const r = 0.34 + 0.2 * c.a
    const k = Math.max(0, 1 - c.d / r)
    const cone = 860 * (0.45 + 0.55 * c.a) * Math.pow(k, 1.5)
    return 100 + 80 * t.f01(5) + 26 * t.f2(16) + cone - 300 * Math.max(0, k - 0.86)
  },
  lava: (t) => 30 + 190 * Math.pow(t.ridge(8), 4),
  craters: (t) => 170 + 46 * t.f(4) + crater(t, 4, 260, 100) + crater(t, 9, 120, 110) + crater(t, 22, 46, 120),
  // deniz tabanı: 0 = yüzey, 1 = en derin (bkz. seaFloor)
  reef: () => 0,
  abyss: () => 0
}

/** Deniz tabanı (metre, eksi); k: kıyıdan uzaklık 0-1 */
function seaFloor(form: PlanetForm | undefined, t: Tools, depth: number, k: number): number {
  if (form === 'abyss') return -depth * k * (0.55 + 0.25 * t.f01(5) + 0.2 * Math.pow(t.ridge(6), 6))
  if (form === 'reef') {
    const deep = depth * k * (0.6 + 0.4 * t.f01(6))
    // resif sırtları yüzeye 4 m kalana dek yükselir
    const wall = sm(0.78, 0.94, t.ridge(9))
    return -(deep + (Math.min(deep, 4) - deep) * wall)
  }
  return -depth * k * (0.65 + 0.35 * t.f01(6))
}

export interface PlanetCave {
  /** Salonun ortası ve yamaçtaki ağzı (0-1) */
  x: number
  y: number
  mouthX: number
  mouthY: number
  /** Salonun genişliği, yüksekliği, tabanının deniz seviyesinden yüksekliği, üstündeki en ince kaya (m) */
  widthM: number
  tallM: number
  floorM: number
  roofM: number
  /** En yakın komşu salon (caves dizisindeki sırası) ve aradaki tünelin uzunluğu (m) */
  link?: { to: number; lengthM: number }
}

export interface PlanetStats {
  areaKm2: number
  /** Karanın payı (0-1) */
  land: number
  /** Deniz seviyesinden en yüksek ve en derin nokta (m) */
  peakM: number
  deepestM: number
  /** Biyomların kara alanı (km²), recipe.biomes sırasıyla */
  biomesKm2: number[]
}

export interface PlanetResult {
  res: number
  /** 0-1, heightM ile çarpılınca metre */
  h: Float32Array
  heightM: number
  seaM?: number
  paintSize: number
  /** 0 boş; i = recipe.biomes[i - 1]; biomes.length + 1 = deniz bölgesi (recipe.sea varsa) */
  paint: Uint8Array
  rivers: { points: { x: number; y: number }[]; width: number; depth: number }[]
  lakes: { x: number; y: number; level: number }[]
  caves: PlanetCave[]
  places: Omit<MapPoi, 'id' | 'stage'>[]
  stats: PlanetStats
}

/** Alanı sıralamasına çevirir: karanın yarısı 0.5'in altında kalır. Tablo 512 basamak, arası doğrusal */
function ranked(f: Float32Array, use: Uint8Array): Float32Array {
  const s: number[] = []
  for (let i = 0; i < f.length; i++) if (use[i]) s.push(f[i])
  if (s.length < 2) return f.map(() => 0.5)
  const a = Float32Array.from(s).sort()
  const Q = 512
  const q = new Float32Array(Q + 1)
  for (let k = 0; k <= Q; k++) q[k] = a[Math.round((k / Q) * (a.length - 1))]
  return f.map((v) => {
    if (v <= q[0]) return 0
    if (v >= q[Q]) return 1
    let lo = 0
    let hi = Q
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (q[mid] <= v) lo = mid
      else hi = mid
    }
    return (lo + (q[hi] > q[lo] ? (v - q[lo]) / (q[hi] - q[lo]) : 0)) / Q
  })
}

/** Biyom geçişinin keskinliği: büyüdükçe sınır daralır */
const SHARP = 110

/** Tariften dünya. res: Unreal Landscape boyutu (önizlemede küçük herhangi bir sayı olabilir) */
export function generatePlanet(r: PlanetRecipe, res: number, o: { paintSize?: number; places?: boolean } = {}): PlanetResult {
  const n = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => makeNoise(r.seed * 1000 + i * 101 + 1))
  const B = r.biomes
  const paintSize = o.paintSize ?? PAINT_RES
  // aynı kalıp küçük haritada da aynı boyda kalsın: dalga sayısı kenar uzunluğuyla orantılı
  const q = Math.min(2.4, Math.max(0.35, r.sizeM / 12000))
  const hasSea = r.water > 0.001
  const contF = (r.water > 0.55 ? 3.6 : 2.3) * Math.min(1.5, Math.max(0.7, Math.sqrt(q)))

  // kıta ve iklim (kaba ızgara)
  const c = Math.min(CLIMATE_GRID, Math.max(33, res))
  const warpU = new Float32Array(c * c)
  const warpV = new Float32Array(c * c)
  const temp0 = new Float32Array(c * c)
  const wet0 = new Float32Array(c * c)
  const cont = new Float32Array(c * c)
  const continent = (u: number, v: number, U: number, V: number) => 0.75 * fbm(n[5], U * contF, V * contF, 6) + 0.22 * (1 - Math.hypot(u - 0.5, v - 0.5) * 2)
  for (let y = 0; y < c; y++)
    for (let x = 0; x < c; x++) {
      const u = x / (c - 1)
      const v = y / (c - 1)
      const i = y * c + x
      const U = u + 0.11 * fbm(n[1], u * 3, v * 3, 4)
      const V = v + 0.11 * fbm(n[2], u * 3 + 9, v * 3 + 9, 4)
      warpU[i] = U - u
      warpV[i] = V - v
      temp0[i] = r.sun === 'fixed' ? -Math.hypot(U - r.sunX, V - r.sunY) + 0.12 * fbm(n[3], u * 4, v * 4, 3) : V * 0.9 + 0.5 * fbm(n[3], U * 2 + 5, V * 2 + 5, 3)
      wet0[i] = fbm(n[4], U * 2.6 + 3, V * 2.6 + 3, 3)
      cont[i] = continent(u, v, U, V)
    }
  const sorted = cont.slice().sort()
  const shore = hasSea ? sorted[Math.min(sorted.length - 1, Math.floor(r.water * sorted.length))] : -Infinity
  const onLand = Uint8Array.from(cont, (v) => (v >= shore ? 1 : 0))
  const temp = ranked(temp0, onLand)
  const wet = ranked(wet0, onLand)
  const gamma = Math.pow(2, -r.warmth * 1.3)
  for (let i = 0; i < temp.length; i++) temp[i] = Math.pow(temp[i], gamma)

  /** Kaba alanlardan iki doğrusal örnek */
  const at = (f: Float32Array, u: number, v: number): number => {
    const fx = u * (c - 1)
    const fy = v * (c - 1)
    const x0 = Math.min(c - 2, Math.floor(fx))
    const y0 = Math.min(c - 2, Math.floor(fy))
    const tx = fx - x0
    const ty = fy - y0
    const i = y0 * c + x0
    return (f[i] * (1 - tx) + f[i + 1] * tx) * (1 - ty) + (f[i + c] * (1 - tx) + f[i + c + 1] * tx) * ty
  }
  const dist = (k: number, t: number, w: number) => (t - B[k].temp) ** 2 + ((w - B[k].wet) * 0.8) ** 2
  const biomeAt = (u: number, v: number): number => {
    const jitter = 0.035 * n[6](u * 40 * q, v * 40 * q)
    const t = at(temp, u, v) + jitter
    const w = at(wet, u, v) - jitter
    let best = 0
    let bd = Infinity
    for (let k = 0; k < B.length; k++) {
      const d = dist(k, t, w)
      if (d < bd) {
        bd = d
        best = k
      }
    }
    return best
  }

  // yükseklik (metre)
  const base = Math.min(res, SHAPE_GRID)
  const z = new Float32Array(base * base)
  const weight = new Float64Array(B.length)
  const tools: Tools = {
    U: 0,
    V: 0,
    seed: r.seed,
    f: (s) => fbm(n[0], tools.U * s + 1, tools.V * s + 1, 5),
    f2: (s) => fbm(n[6], tools.U * s, tools.V * s, 3),
    f01: (s) => fbm(n[0], tools.U * s + 1, tools.V * s + 1, 5) * 0.5 + 0.5,
    ridge: (s) => 1 - Math.abs(fbm(n[7], tools.U * s + 4, tools.V * s + 4, 5))
  }
  let top = 1
  let low = hasSea ? 0 : Infinity
  for (let y = 0; y < base; y++)
    for (let x = 0; x < base; x++) {
      const u = x / (base - 1)
      const v = y / (base - 1)
      const U = u + at(warpU, u, v)
      const V = v + at(warpV, u, v)
      tools.U = U * q
      tools.V = V * q
      const i = y * base + x
      const co = hasSea ? continent(u, v, U, V) - shore : 1
      if (co < 0) {
        z[i] = seaFloor(r.sea?.form, tools, r.depthM, sm(0, 0.2, -co)) - 0.5
        continue
      }
      const t = at(temp, u, v)
      const w = at(wet, u, v)
      let sum = 0
      let best = 0
      let bd = Infinity
      for (let k = 0; k < B.length; k++) {
        const d = dist(k, t, w)
        if (d < bd) {
          bd = d
          best = k
        }
      }
      for (let k = 0; k < B.length; k++) sum += weight[k] = Math.exp((bd - dist(k, t, w)) * SHARP)
      let m = 0
      let used = 0
      for (let k = 0; k < B.length; k++) {
        const p = weight[k] / sum
        if (p <= 0.02 && k !== best) continue
        m += p * SHAPE[B[k].form](tools)
        used += p
      }
      // kıyıdan içeri: önce kumsal, sonra biyomun kendi yüksekliği
      const land = hasSea ? sm(0, 0.16, co) : 1
      z[i] = hasSea ? Math.max(1.2 * sm(0, 0.02, co), (m / used) * land + 3 * sm(0, 0.03, co)) : m / used
      if (z[i] > top) top = z[i]
      if (z[i] < low) low = z[i]
    }
  const k = Math.min(1.4, Math.max(0.1, r.peakM / Math.max(1, top - low)))
  for (let i = 0; i < z.length; i++) if (z[i] > 0 || !hasSea) z[i] *= k

  // yağmur oyması: küçük ızgarada yapılır, yalnız fark taşınır (ince ayrıntı kaybolmaz)
  if (r.erosion > 0 && base >= 65) {
    const e = Math.min(base, ERODE_GRID)
    const coarse = e < base ? resample(z, base, base, e) : z.slice()
    let lo = Infinity
    let hi = -Infinity
    for (const v of coarse) {
      if (v < lo) lo = v
      if (v > hi) hi = v
    }
    const span = hi - lo || 1
    const before = Float32Array.from(coarse, (v) => (v - lo) / span)
    const after = before.slice()
    erode(after, e, Math.round(150000 * r.erosion * (e / ERODE_GRID) ** 2), r.seed)
    for (let i = 0; i < after.length; i++) after[i] = (after[i] - before[i]) * span
    const diff = e < base ? resample(after, e, e, base) : after
    for (let i = 0; i < z.length; i++) {
      const was = z[i]
      let now = was + diff[i]
      // kıyı çizgisi yerinde kalır: kara denize, deniz karaya dönmez
      if (hasSea) now = was > 0 ? Math.max(0.3, now) : Math.min(-0.3, now)
      z[i] = now
    }
  }

  // büyük harita: büyüt, kaba ızgaranın taşıyamadığı küçük tümsekleri ekle
  let full: Float32Array = z
  if (res > base) {
    full = resample(z, base, base, res)
    const amp = Math.min(3, (r.sizeM / base) * 0.22)
    for (let y = 0; y < res; y++)
      for (let x = 0; x < res; x++) {
        const i = y * res + x
        const v = full[i]
        if (v > 0 || !hasSea) full[i] = v + amp * sm(0, 60, Math.abs(v)) * fbm(n[6], (x / res) * 320 * q, (y / res) * 320 * q, 2)
      }
  }

  // 0-1
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < full.length; i++) {
    if (full[i] < min) min = full[i]
    if (full[i] > max) max = full[i]
  }
  const seaM = hasSea ? Math.ceil(Math.max(1, -min)) + 1 : undefined
  const floor = seaM !== undefined ? -seaM : Math.floor(min) - 2
  const heightM = Math.max(5, Math.ceil(max - floor) + 2)
  const h = new Float32Array(res * res)
  for (let i = 0; i < h.length; i++) h[i] = Math.min(1, Math.max(0, (full[i] - floor) / heightM))
  const g: HeightGrid = { res, h }
  const metres = (x: number, y: number) => sampleHeight(g, x, y) * heightM + floor

  // bölge boyası
  const paint = new Uint8Array(paintSize * paintSize)
  const seaValue = r.sea && hasSea ? B.length + 1 : 0
  const count = new Float64Array(B.length)
  let landCells = 0
  for (let y = 0; y < paintSize; y++)
    for (let x = 0; x < paintSize; x++) {
      const u = x / (paintSize - 1)
      const v = y / (paintSize - 1)
      const e = metres(u, v)
      if (hasSea && e < -3) {
        paint[y * paintSize + x] = seaValue
        continue
      }
      const b = biomeAt(u, v)
      paint[y * paintSize + x] = b + 1
      if (!hasSea || e > 0) {
        count[b]++
        landCells++
      }
    }
  const areaKm2 = (r.sizeM / 1000) ** 2
  const stats: PlanetStats = {
    areaKm2,
    land: landCells / paint.length,
    peakM: Math.round(hasSea ? max : max - min),
    deepestM: hasSea ? Math.round(-min) : 0,
    biomesKm2: Array.from(count, (v) => (v / paint.length) * areaKm2)
  }

  const out: PlanetResult = { res, h, heightM, seaM, paintSize, paint, rivers: [], lakes: [], caves: [], places: [], stats }
  if (o.places === false) return out
  if (r.rivers > 0) {
    const work = res > 1025 ? downsample(g, 1025) : g
    const lakes = { minLakeM: 6, maxLakeM: 45, lakeShare: 0.012 }
    const ar = autoRivers(work, { sizeM: r.sizeM, heightM, seaM, count: r.rivers, ...lakes })
    out.rivers = ar.rivers
    out.lakes = [...ar.lakes, ...autoLakes(work, { heightM, seaM, count: Math.max(0, r.rivers - ar.lakes.length), except: ar.lakes, ...lakes })]
  }
  // göl içine nokta düşmesin
  const lakeGrid = res > ERODE_GRID ? downsample(g, ERODE_GRID) : g
  const lake = out.lakes.length ? waterDepth({ heightM, lakes: out.lakes.map((l, i) => ({ id: String(i), name: '', ...l })) }, lakeGrid) : null
  const wetAt = (x: number, y: number) => !!lake && lake[Math.round(y * (lakeGrid.res - 1)) * lakeGrid.res + Math.round(x * (lakeGrid.res - 1))] > 0.05
  out.caves = findCaves(r, metres, wetAt, hasSea)
  out.places = findPlaces(r, out, metres, wetAt, biomeAt)
  return out
}

/** Mağara: üstünde kalın kaya olan yere salon, yamacın alçak yanına ağız; yakın salonlar tünelle bağlanır */
function findCaves(r: PlanetRecipe, metres: (x: number, y: number) => number, wetAt: (x: number, y: number) => boolean, hasSea: boolean): PlanetCave[] {
  const out: PlanetCave[] = []
  if (!r.caves) return out
  const rnd = rng(r.seed + 17)
  const ring = 420 / r.sizeM
  const gap = Math.min(520, r.sizeM * 0.09)
  // kalın kaya kalmayınca daha ince kayayla yetinir
  for (const need of [150, 100, 65])
    for (let k = 0; k < 14000 && out.length < r.caves; k++) {
      const x = 0.05 + rnd() * 0.9
      const y = 0.05 + rnd() * 0.9
      const e = metres(x, y)
      if (hasSea && e < need) continue
      let low = Infinity
      let mx = 0
      let my = 0
      for (let a = 0; a < 16; a++) {
        const X = x + Math.cos((a * Math.PI) / 8) * ring
        const Y = y + Math.sin((a * Math.PI) / 8) * ring
        const v = metres(X, Y)
        if (v < low) {
          low = v
          mx = X
          my = Y
        }
      }
      const rock = e - low
      if (rock < need || (hasSea && low < 4) || mx < 0 || my < 0 || mx > 1 || my > 1 || wetAt(mx, my)) continue
      if (out.some((s) => Math.hypot(s.x - x, s.y - y) * r.sizeM < gap)) continue
      const widthM = Math.round(Math.min(260, 50 + rock * 0.45))
      const tallM = Math.round(Math.min(130, rock * 0.42))
      out.push({ x, y, mouthX: mx, mouthY: my, widthM, tallM, floorM: Math.round(low + 8), roofM: Math.round(rock - 8 - tallM) })
    }
  out.forEach((a, i) => {
    let best = -1
    let bd = Infinity
    out.forEach((b, j) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y) * r.sizeM
      if (j !== i && d < bd) {
        bd = d
        best = j
      }
    })
    if (best >= 0 && bd < 1100 && out[best].link?.to !== i) a.link = { to: best, lengthM: Math.round(bd) }
  })
  return out
}

/** İniş yeri, her biyoma bir simge yapı ve iki kaynak alanı, en yüksek zirve, mağara ağızları */
function findPlaces(
  r: PlanetRecipe,
  p: PlanetResult,
  metres: (x: number, y: number) => number,
  wetAt: (x: number, y: number) => boolean,
  biomeAt: (u: number, v: number) => number
): PlanetResult['places'] {
  const rnd = rng(r.seed + 31)
  const out: PlanetResult['places'] = []
  const hasSea = p.seaM !== undefined
  const step = 30 / r.sizeM
  const slope = (x: number, y: number) => (Math.atan(Math.hypot(metres(x + step, y) - metres(x - step, y), metres(x, y + step) - metres(x, y - step)) / (2 * step * r.sizeM)) * 180) / Math.PI
  const spots: { x: number; y: number; b: number; e: number; s: number; room: number; sea: number }[] = []
  for (let k = 0; k < 2600; k++) {
    const x = 0.04 + rnd() * 0.92
    const y = 0.04 + rnd() * 0.92
    const e = metres(x, y)
    if ((hasSea && e < 2) || wetAt(x, y)) continue
    const b = biomeAt(x, y)
    // çevre: aynı biyomda ne kadar yer var, deniz ne kadar yakın
    let room = 0
    let sea = 9
    for (const [ri, rr] of [300, 700, 1200].entries())
      for (let a = 0; a < 8; a++) {
        const X = x + (Math.cos((a * Math.PI) / 4) * rr) / r.sizeM
        const Y = y + (Math.sin((a * Math.PI) / 4) * rr) / r.sizeM
        if (X < 0 || Y < 0 || X > 1 || Y > 1) continue
        if (hasSea && metres(X, Y) < 0) sea = Math.min(sea, ri)
        else if (biomeAt(X, Y) === b) room++
      }
    spots.push({ x, y, b, e, s: slope(x, y), room, sea })
  }
  const taken: { x: number; y: number }[] = []
  const pick = (list: typeof spots, score: (s: (typeof spots)[number]) => number, gapM: number) => {
    let best: (typeof spots)[number] | null = null
    let bs = -Infinity
    for (const s of list) {
      const v = score(s)
      if (v > bs && !taken.some((t) => Math.hypot(t.x - s.x, t.y - s.y) * r.sizeM < gapM)) {
        bs = v
        best = s
      }
    }
    if (best) taken.push({ x: best.x, y: best.y })
    return best
  }
  const at = (s: { x: number; y: number }) => ({ x: Math.round(s.x * 1e5) / 1e5, y: Math.round(s.y * 1e5) / 1e5 })
  const gap = r.sizeM * 0.04
  const home = spots.filter((s) => s.b === 0)
  const spawn = pick(home.length ? home : spots, (s) => -Math.abs(s.s - 2) * 2 - (hasSea ? Math.abs(s.sea - 1) * 6 : 0) + s.room * 0.6, 0)
  if (spawn) out.push({ ...at(spawn), kind: 'spawn', name: L('İniş yeri', 'Landing site', '着陆地点'), note: '' })
  // en yüksek nokta
  let hi = 0
  for (let i = 0; i < p.h.length; i++) if (p.h[i] > p.h[hi]) hi = i
  const peak = { x: (hi % p.res) / (p.res - 1), y: ((hi / p.res) | 0) / (p.res - 1) }
  taken.push(peak)
  out.push({ ...at(peak), kind: 'vista', name: L('En yüksek zirve', 'Highest peak', '最高峰'), note: `${p.stats.peakM} m` })
  r.biomes.forEach((b, k) => {
    const mine = spots.filter((s) => s.b === k)
    const mark = pick(mine, (s) => s.room - s.s * 0.25, gap)
    if (mark) out.push({ ...at(mark), kind: 'landmark', name: b.name, note: PLANET_FORMS[b.form].help })
    for (let j = 1; j <= 2; j++) {
      const res = pick(mine, (s) => s.room * 0.3 - s.s * 0.3 + rnd() * 8, gap * 0.7)
      if (res) out.push({ ...at(res), kind: 'resource', name: L(`${b.name}: kaynak ${j}`, `${b.name}: resource ${j}`, `${b.name}：资源 ${j}`), note: '' })
    }
  })
  p.caves.forEach((c, i) => {
    const size = L(
      `Salon ${c.widthM} m geniş, ${c.tallM} m yüksek; üstünde ${c.roofM} m kaya`,
      `Hall ${c.widthM} m wide, ${c.tallM} m tall, under ${c.roofM} m of rock`,
      `大厅宽 ${c.widthM} m、高 ${c.tallM} m，上方有 ${c.roofM} m 厚的岩层`
    )
    const link = c.link
      ? L(`; ${c.link.to + 1}. mağaraya ${c.link.lengthM} m tünel`, `; ${c.link.lengthM} m tunnel to cave ${c.link.to + 1}`, `；通往第 ${c.link.to + 1} 号洞穴的隧道长 ${c.link.lengthM} m`)
      : ''
    out.push({ ...at({ x: c.mouthX, y: c.mouthY }), kind: 'dungeon', name: L(`Mağara ${i + 1}`, `Cave ${i + 1}`, `洞穴 ${i + 1}`), note: size + link })
  })
  return out
}

/** Üretilen dünyanın küçük görüntüsü (RGBA, size×size); Harita Masası'ndaki görünümle aynı boyar */
export function planetView(r: PlanetRecipe, p: PlanetResult, size: number): Uint8ClampedArray {
  const { map } = planetToMap(r, p)
  const g: HeightGrid = { res: p.res, h: p.h }
  const river = new Float32Array(p.res * p.res)
  const carved = carveRivers(map, g, river)
  const water = waterDepth({ ...map, seaM: undefined }, carved, river, g)
  return renderView({
    map,
    g: carved,
    water,
    detail: viewDetail(map, carved, water),
    paint: p.paint,
    paintSize: p.paintSize,
    tintOf: (v) => (v <= r.biomes.length ? biomeColor(r.biomes[v - 1]) : undefined),
    snowcaps: planetSnow(r),
    liquid: planetLiquid(r),
    size,
    mode: 'terrain'
  })
}

const DENSE: PlanetForm[] = ['forest', 'giantForest', 'swamp']
const SPARSE: PlanetForm[] = ['dunes', 'saltFlats', 'iceField', 'iceShell', 'craters', 'lava', 'abyss']

/** Üretilen dünyadan harita ve Evren bölgeleri: bölgeler projeye eklenir, harita onları boya sırasıyla gösterir */
export function planetToMap(r: PlanetRecipe, p: PlanetResult): { map: WorldMap; regions: Region[] } {
  const regions: Region[] = r.biomes.map((b) => ({
    id: rid('reg'),
    name: `${r.name} · ${b.name}`,
    biome: PLANET_FORMS[b.form].biome,
    description: PLANET_FORMS[b.form].help,
    time: r.sun === 'fixed' ? (b.temp > 0.7 ? 'day' : b.temp > 0.3 ? 'sunset' : 'night') : b.form === 'swamp' ? 'overcast' : 'day',
    density: DENSE.includes(b.form) ? 'dense' : SPARSE.includes(b.form) ? 'sparse' : 'normal',
    color: biomeColor(b)
  }))
  if (r.sea && p.seaM !== undefined)
    regions.push({
      id: rid('reg'),
      name: `${r.name} · ${r.sea.name}`,
      biome: PLANET_FORMS[r.sea.form].biome,
      description: PLANET_FORMS[r.sea.form].help,
      time: 'day',
      density: 'sparse',
      color: PLANET_FORMS[r.sea.form].color
    })
  const map: WorldMap = {
    ...newMap(r.name, { sizeM: r.sizeM, heightM: p.heightM, res: p.res, seaM: p.seaM }),
    regionIds: regions.map((x) => x.id),
    rivers: p.rivers.map((v, i) => ({ id: rid('rv'), name: L(`Nehir ${i + 1}`, `River ${i + 1}`, `河流 ${i + 1}`), ...v, meander: 0.45 })),
    lakes: p.lakes.map((v, i) => ({ id: rid('lk'), name: L(`Göl ${i + 1}`, `Lake ${i + 1}`, `湖泊 ${i + 1}`), ...v })),
    pois: p.places.map((v) => ({ id: rid('poi'), stage: '', ...v })),
    planet: r
  }
  return { map, regions }
}
