// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası — raster işlemleri (arayüz ve ana süreç ortak kullanır): gürültü, yükseklik üretimi, yeniden örnekleme,
// fırçalar, nehir yatağı, göl / deniz suyu, eğim, görünüm (gölgeli kabartma + bölge / yükseklik renkleri), Unreal boya
// katmanları, renkli çizim haritadan yükseklik, erişim ızgarası ve hikâye yolu (A*), harita denetimi.
import type { BiomeType, MapPoint, WorldMap } from './types'
import {
  BIOME_COLOR,
  BIOME_LAYER,
  GROUND_LAYER_ORDER,
  PAINT_RES,
  POI_KINDS,
  accessAt,
  breakersOf,
  pointInPolygon,
  polylineLengthM,
  riverLine,
  smoothLine,
  stageIndex,
  storyPois,
  zoneOpen,
  type GroundLayer
} from './worldMap'
import { L } from './i18n'

/** Kare yükseklik ızgarası: değerler 0-1 (0 en alçak, 1 = heightM), satır satır (y * res + x) */
export interface HeightGrid {
  res: number
  h: Float32Array
}

// ---------------------------------------------------------------------------
// Gürültü

function mulberry(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 2B gradyan gürültü (yaklaşık -1..1), tohuma göre kararlı */
export function makeNoise(seed: number): (x: number, y: number) => number {
  const rnd = mulberry(seed)
  const perm = new Uint16Array(512)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
  const gx = new Float32Array(256)
  const gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const a = rnd() * Math.PI * 2
    gx[i] = Math.cos(a)
    gy[i] = Math.sin(a)
  }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const xf = x - xi
    const yf = y - yi
    const X = xi & 255
    const Y = yi & 255
    const g = (ix: number, iy: number, dx: number, dy: number) => {
      const k = perm[perm[ix] + iy]
      return gx[k] * dx + gy[k] * dy
    }
    const n00 = g(X, Y, xf, yf)
    const n10 = g(X + 1, Y, xf - 1, yf)
    const n01 = g(X, Y + 1, xf, yf - 1)
    const n11 = g(X + 1, Y + 1, xf - 1, yf - 1)
    const u = fade(xf)
    const v = fade(yf)
    return (n00 + u * (n10 - n00) + v * (n01 + u * (n11 - n01) - n00 - u * (n10 - n00))) * 1.41
  }
}

export function fbm(noise: (x: number, y: number) => number, x: number, y: number, octaves: number, gain = 0.5, lac = 2): number {
  let s = 0
  let a = 1
  let f = 1
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    s += a * noise(x * f + o * 17.3, y * f - o * 9.1)
    norm += a
    a *= gain
    f *= lac
  }
  return s / norm
}

// ---------------------------------------------------------------------------
// Üretim ve yeniden örnekleme

export type TerrainStyle = 'hills' | 'mountains' | 'island' | 'coast' | 'archipelago' | 'basin' | 'plains' | 'valley' | 'canyon'

export const TERRAIN_STYLES: Record<TerrainStyle, string> = {
  hills: L('Tepeler', 'Hills', '丘陵'),
  mountains: L('Dağlar', 'Mountains', '山地'),
  island: L('Ada', 'Island', '岛屿'),
  coast: L('Kıyı (bir yanı deniz)', 'Coast (sea on one side)', '海岸（一侧临海）'),
  archipelago: L('Takımada', 'Archipelago', '群岛'),
  basin: L('Havza (ortada göl)', 'Basin (lake in the middle)', '盆地（中央有湖泊）'),
  plains: L('Ova', 'Plains', '平原'),
  valley: L('Vadi (ortadan geçen)', 'Valley (running through)', '河谷（贯穿全图）'),
  canyon: L('Kanyon ve plato', 'Canyon and plateau', '峡谷和高原')
}

/** Biçimin denizi: haritanın bu oranı deniz olur (yoksa biçim denizsiz) */
export const STYLE_SEA: Partial<Record<TerrainStyle, number>> = { island: 0.4, coast: 0.3, archipelago: 0.62 }

/** Yükseklik dağılımında q oranındaki değer (0-1); deniz seviyesini alan oranından seçmek için */
export function heightQuantile(h: ArrayLike<number>, q: number): number {
  const n = h.length
  if (!n) return 0
  const step = Math.max(1, Math.floor(n / 20000))
  const s: number[] = []
  for (let i = 0; i < n; i += step) s.push(h[i])
  s.sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]
}

/**
 * Hidrolik erozyon (yerinde): yağmur damlaları yokuş aşağı akar, hızlı akan su toprağı söküp taşır, yavaşlayınca
 * bırakır. Sonuç: dere yatakları, sırtlar, vadilerin dibinde düzlükler. Değerler 0-1, ızgara n×n.
 */
export function erode(h: Float32Array, n: number, droplets: number, seed = 1, p: { radius?: number; inertia?: number; life?: number } = {}): void {
  const rnd = mulberry(seed * 7919 + 13)
  const inertia = p.inertia ?? 0.05
  const capF = 4
  const minCap = 0.01
  const erodeS = 0.3
  const depositS = 0.3
  const evap = 0.015
  const gravity = 4
  const life = p.life ?? 40
  const rad = Math.max(1, Math.round(((p.radius ?? 3) * n) / 257))
  // fırça: yarıçap içindeki hücreler, merkeze yakın olan daha çok aşınır
  const bx: number[] = []
  const by: number[] = []
  const bw: number[] = []
  let wsum = 0
  for (let y = -rad; y <= rad; y++)
    for (let x = -rad; x <= rad; x++) {
      const d = Math.hypot(x, y)
      if (d > rad) continue
      const w = 1 - d / (rad + 1e-6)
      bx.push(x)
      by.push(y)
      bw.push(w)
      wsum += w
    }
  for (let i = 0; i < bw.length; i++) bw[i] /= wsum
  const hg = (x: number, y: number): [number, number, number] => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const u = x - ix
    const v = y - iy
    const i = iy * n + ix
    const a = h[i]
    const b = h[i + 1]
    const c = h[i + n]
    const d = h[i + n + 1]
    return [a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v, (b - a) * (1 - v) + (d - c) * v, (c - a) * (1 - u) + (d - b) * u]
  }
  for (let k = 0; k < droplets; k++) {
    let x = rnd() * (n - 2)
    let y = rnd() * (n - 2)
    let dx = 0
    let dy = 0
    let speed = 1
    let water = 1
    let sed = 0
    for (let step = 0; step < life; step++) {
      const ix = Math.floor(x)
      const iy = Math.floor(y)
      const u = x - ix
      const v = y - iy
      const [hOld, gx, gy] = hg(x, y)
      dx = dx * inertia - gx * (1 - inertia)
      dy = dy * inertia - gy * (1 - inertia)
      const len = Math.hypot(dx, dy)
      if (len < 1e-9) break
      dx /= len
      dy /= len
      x += dx
      y += dy
      if (x < 0 || y < 0 || x >= n - 1 || y >= n - 1) break
      const dh = hg(x, y)[0] - hOld
      const cap = Math.max(-dh * speed * water * capF, minCap)
      const i = iy * n + ix
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depositS
        sed -= amt
        h[i] += amt * (1 - u) * (1 - v)
        h[i + 1] += amt * u * (1 - v)
        h[i + n] += amt * (1 - u) * v
        h[i + n + 1] += amt * u * v
      } else {
        const amt = Math.min((cap - sed) * erodeS, -dh)
        for (let b = 0; b < bw.length; b++) {
          const xx = ix + bx[b]
          const yy = iy + by[b]
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
          const j = yy * n + xx
          const de = Math.min(h[j], amt * bw[b])
          h[j] -= de
          sed += de
        }
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dh * gravity))
      water *= 1 - evap
    }
  }
}

/** Değerleri 0-1 aralığına yayar; eski en düşük / en yüksek */
export function normalizeHeights(h: Float32Array): { min: number; max: number } {
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < h.length; i++) {
    const v = h[i]
    if (v < min) min = v
    if (v > max) max = v
  }
  const span = max - min || 1
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - min) / span
  return { min, max }
}

/**
 * Yükseklik üretir (0-1). Büyük çözünürlükte önce kaba ızgarada şekil, sonra büyütüp ince ayrıntı eklenir (hızlı).
 */
export function generateHeight(res: number, seed: number, style: TerrainStyle, roughness = 0.5, erosion = 0): Float32Array {
  const base = Math.min(res, 513)
  const n1 = makeNoise(seed)
  const n2 = makeNoise(seed + 101)
  const n3 = makeNoise(seed + 202)
  const g = new Float32Array(base * base)
  const gain = 0.38 + roughness * 0.24
  const ang = mulberry(seed + 404)() * Math.PI * 2
  const cosA = Math.cos(ang)
  const sinA = Math.sin(ang)
  for (let y = 0; y < base; y++)
    for (let x = 0; x < base; x++) {
      const u = x / (base - 1)
      const v = y / (base - 1)
      const wx = u * 3 + 0.6 * fbm(n2, u * 2, v * 2, 3)
      const wy = v * 3 + 0.6 * fbm(n3, u * 2 + 5, v * 2 + 5, 3)
      const f = fbm(n1, wx, wy, 6, gain) * 0.5 + 0.5
      const ridge = 1 - Math.abs(fbm(n2, wx * 1.3 + 7, wy * 1.3 + 7, 5, gain))
      const dx = u - 0.5
      const dy = v - 0.5
      const r = Math.sqrt(dx * dx + dy * dy) * 2
      let h: number
      switch (style) {
        case 'mountains':
          h = 0.35 * f + 0.65 * Math.pow(ridge, 2.2)
          break
        case 'island':
          h = (0.55 * f + 0.45 * ridge * f) * Math.max(0, 1 - Math.pow(r / 0.95, 2.2)) + 0.02
          break
        case 'basin':
          h = 0.25 * f + 0.15 * ridge + 0.6 * Math.min(1, Math.pow(r / 0.9, 1.6))
          break
        case 'plains':
          h = 0.3 * f + 0.05 * ridge
          break
        case 'valley': {
          const d = Math.abs(dx + 0.12 * fbm(n3, v * 3, 1.7, 3))
          h = 0.3 * f + 0.2 * ridge + 0.55 * Math.min(1, Math.pow(d / 0.35, 1.4))
          break
        }
        case 'coast': {
          // kıyı yönü tohuma bağlı; kara içeri doğru yükselir, kıyı çizgisi girintili
          const t = (dx * cosA + dy * sinA) * 1.4 + 0.22 * fbm(n3, u * 2.5 + 3, v * 2.5 + 3, 4)
          const land = Math.min(1, Math.max(0, (t + 0.18) / 0.75))
          h = (0.12 + 0.55 * f + 0.33 * ridge * f) * (0.15 + 0.85 * land * land * (3 - 2 * land)) + 0.04 * f
          break
        }
        case 'archipelago': {
          const fi = fbm(n1, u * 2.4 + 9, v * 2.4 + 9, 5, gain) * 0.5 + 0.5
          const fall = Math.max(0, 1 - Math.pow(r / 1.25, 6))
          h = 0.3 * fi + 0.7 * Math.max(0, fi - 0.5) * 2 * (0.55 + 0.45 * ridge) * fall
          break
        }
        case 'canyon': {
          const d = Math.abs(v - 0.5 - 0.22 * fbm(n3, u * 1.6, 3.3, 4) - 0.08 * Math.sin(u * 9 + seed))
          const c = Math.min(1, Math.max(0, (d - 0.015) / 0.2))
          const k = c * 3
          const terr = (Math.floor(k) + Math.pow(Math.min(1, Math.max(0, (k - Math.floor(k) - 0.55) / 0.45)), 2)) / 3
          h = (0.12 + 0.88 * Math.min(1, terr)) * (0.86 + 0.14 * f) + 0.04 * ridge
          break
        }
        default:
          h = 0.7 * f + 0.3 * ridge * f
      }
      g[y * base + x] = h
    }
  normalizeHeights(g)
  if (erosion > 0) erodeAt(g, base, seed, erosion)
  if (base === res) return styleRange(g, style)
  const out = resample(g, base, base, res)
  // ince ayrıntı: kaba ızgaranın taşıyamadığı küçük tümsekler
  const n4 = makeNoise(seed + 303)
  const amp = 0.012 + roughness * 0.012
  const k = res / 64
  for (let y = 0; y < res; y++)
    for (let x = 0; x < res; x++) {
      const i = y * res + x
      out[i] += amp * fbm(n4, x / k, y / k, 3) * (0.3 + out[i])
    }
  normalizeHeights(out)
  return styleRange(out, style)
}

/** Ova yükseklik aralığının yalnız alt kısmını kullanır: aynı yükseklik farkında tepe değil, hafif dalgalı düzlük olur */
function styleRange(h: Float32Array, style: TerrainStyle): Float32Array {
  if (style === 'plains') for (let i = 0; i < h.length; i++) h[i] = 0.05 + 0.3 * Math.pow(h[i], 1.3)
  return h
}

/** Erozyonu üretim ızgarasında (≤513²) yapar; çok hafif yumuşatma tek hücrelik pürüzü alır, dere yatakları kalır */
function erodeAt(g: Float32Array, n: number, seed: number, amount: number): void {
  erode(g, n, Math.round(n * n * 0.45 * Math.min(1, amount)), seed)
  const b = g.slice()
  blur(b, n, 1, 1)
  for (let i = 0; i < g.length; i++) g[i] = g[i] * 0.75 + b[i] * 0.25
  normalizeHeights(g)
}

/** İki doğrusal örnekleme ile sw×sh → dst×dst (kare olmayan kaynak gerilir) */
export function resample(src: ArrayLike<number>, sw: number, sh: number, dst: number): Float32Array {
  const out = new Float32Array(dst * dst)
  for (let y = 0; y < dst; y++) {
    const fy = dst > 1 ? (y / (dst - 1)) * (sh - 1) : 0
    const y0 = Math.floor(fy)
    const y1 = Math.min(sh - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < dst; x++) {
      const fx = dst > 1 ? (x / (dst - 1)) * (sw - 1) : 0
      const x0 = Math.floor(fx)
      const x1 = Math.min(sw - 1, x0 + 1)
      const tx = fx - x0
      const a = src[y0 * sw + x0] + (src[y0 * sw + x1] - src[y0 * sw + x0]) * tx
      const b = src[y1 * sw + x0] + (src[y1 * sw + x1] - src[y1 * sw + x0]) * tx
      out[y * dst + x] = a + (b - a) * ty
    }
  }
  return out
}

/** Küçültülmüş kopya (alan ortalaması; çalışma ızgarası ve analiz için) */
export function downsample(g: HeightGrid, n: number): HeightGrid {
  if (n >= g.res) return { res: g.res, h: g.h.slice() }
  const out = new Float32Array(n * n)
  const s = (g.res - 1) / (n - 1)
  const r = Math.max(0, Math.floor(s / 2))
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const cx = Math.round(x * s)
      const cy = Math.round(y * s)
      let sum = 0
      let c = 0
      for (let yy = Math.max(0, cy - r); yy <= Math.min(g.res - 1, cy + r); yy++)
        for (let xx = Math.max(0, cx - r); xx <= Math.min(g.res - 1, cx + r); xx++) {
          sum += g.h[yy * g.res + xx]
          c++
        }
      out[y * n + x] = sum / c
    }
  return { res: n, h: out }
}

/** 0-1 konumda iki doğrusal yükseklik */
export function sampleHeight(g: HeightGrid, x: number, y: number): number {
  const fx = Math.min(1, Math.max(0, x)) * (g.res - 1)
  const fy = Math.min(1, Math.max(0, y)) * (g.res - 1)
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(g.res - 1, x0 + 1)
  const y1 = Math.min(g.res - 1, y0 + 1)
  const tx = fx - x0
  const ty = fy - y0
  const r = g.res
  const a = g.h[y0 * r + x0] + (g.h[y0 * r + x1] - g.h[y0 * r + x0]) * tx
  const b = g.h[y1 * r + x0] + (g.h[y1 * r + x1] - g.h[y1 * r + x0]) * tx
  return a + (b - a) * ty
}

/** Eğim (derece) */
export function slopeAt(g: HeightGrid, x: number, y: number, sizeM: number, heightM: number): number {
  const d = 1 / (g.res - 1)
  const dzdx = (sampleHeight(g, x + d, y) - sampleHeight(g, x - d, y)) * heightM
  const dzdy = (sampleHeight(g, x, y + d) - sampleHeight(g, x, y - d)) * heightM
  const run = 2 * d * sizeM
  return (Math.atan(Math.hypot(dzdx, dzdy) / run) * 180) / Math.PI
}

// ---------------------------------------------------------------------------
// Fırçalar

export type BrushMode = 'raise' | 'lower' | 'smooth' | 'flatten' | 'noise'

export interface DirtyRect {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * Fırça darbesi (yerinde değiştirir). radius: 0-1 (harita kenarına göre), strength: 0-1, flatten için hedef yükseklik.
 * Döner: değişen piksel dikdörtgeni (geri alma ve yeniden çizim için).
 */
export function applyBrush(g: HeightGrid, cx: number, cy: number, radius: number, strength: number, mode: BrushMode, target = 0.5, noise?: (x: number, y: number) => number): DirtyRect {
  const r = g.res
  const R = Math.max(1, radius * (r - 1))
  const px = cx * (r - 1)
  const py = cy * (r - 1)
  const x0 = Math.max(0, Math.floor(px - R))
  const x1 = Math.min(r - 1, Math.ceil(px + R))
  const y0 = Math.max(0, Math.floor(py - R))
  const y1 = Math.min(r - 1, Math.ceil(py + R))
  const step = strength * 0.02
  let src: Float32Array | null = null
  if (mode === 'smooth') {
    src = new Float32Array((x1 - x0 + 3) * (y1 - y0 + 3))
    const w = x1 - x0 + 3
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) src[(y - y0 + 1) * w + (x - x0 + 1)] = g.h[Math.min(r - 1, Math.max(0, y)) * r + Math.min(r - 1, Math.max(0, x))]
  }
  const w = x1 - x0 + 3
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - px, y - py) / R
      if (d >= 1) continue
      const f = 0.5 + 0.5 * Math.cos(Math.PI * d)
      const i = y * r + x
      const v = g.h[i]
      let nv = v
      if (mode === 'raise') nv = v + step * f
      else if (mode === 'lower') nv = v - step * f
      else if (mode === 'flatten') nv = v + (target - v) * Math.min(1, strength * 0.25 * f)
      else if (mode === 'noise' && noise) nv = v + step * f * noise(x / 24, y / 24)
      else if (mode === 'smooth' && src) {
        const sx = x - x0 + 1
        const sy = y - y0 + 1
        let s = 0
        for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) s += src[(sy + yy) * w + sx + xx]
        nv = v + (s / 9 - v) * Math.min(1, strength * 0.8 * f)
      }
      g.h[i] = Math.min(1, Math.max(0, nv))
    }
  return { x0, y0, x1, y1 }
}

/** Boya fırçası (bölge boyası, PAINT_RES²) */
export function paintRegion(paint: Uint8Array, size: number, cx: number, cy: number, radius: number, value: number): DirtyRect {
  const R = Math.max(0.5, radius * (size - 1))
  const px = cx * (size - 1)
  const py = cy * (size - 1)
  const x0 = Math.max(0, Math.floor(px - R))
  const x1 = Math.min(size - 1, Math.ceil(px + R))
  const y0 = Math.max(0, Math.floor(py - R))
  const y1 = Math.min(size - 1, Math.ceil(py + R))
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Math.hypot(x - px, y - py) <= R) paint[y * size + x] = value
  return { x0, y0, x1, y1 }
}

/** Kova: aynı değerdeki bitişik alanı doldurur */
export function fillRegion(paint: Uint8Array, size: number, cx: number, cy: number, value: number): number {
  const sx = Math.round(cx * (size - 1))
  const sy = Math.round(cy * (size - 1))
  const from = paint[sy * size + sx]
  if (from === value) return 0
  const stack = [sy * size + sx]
  let n = 0
  while (stack.length) {
    const i = stack.pop()!
    if (paint[i] !== from) continue
    paint[i] = value
    n++
    const x = i % size
    const y = (i / size) | 0
    if (x > 0) stack.push(i - 1)
    if (x < size - 1) stack.push(i + 1)
    if (y > 0) stack.push(i - size)
    if (y < size - 1) stack.push(i + size)
  }
  return n
}

// ---------------------------------------------------------------------------
// Su: nehir yatağı, göller, deniz

interface RiverSample {
  x: number
  y: number
  /** Su yüzeyi ve yatak tabanı (0-1) */
  surface: number
  bed: number
  /** Bu noktadaki genişlik (m) */
  widthM: number
}

type RiverInput = { id?: string; points: MapPoint[]; width: number; depth: number; meander?: number }

/** Nehir boyunca örnekler (yumuşak, kıvrımlı çizgi): yüzey akış yönünde hiç yükselmez (su yokuş çıkmaz) */
function riverSamples(g: HeightGrid, river: RiverInput, sizeM: number, heightM: number): RiverSample[] {
  const line = riverLine(river, sizeM)
  const out: RiverSample[] = []
  const step = 0.5 / (g.res - 1)
  let surface = Infinity
  const drop = 0.3 / heightM
  const { pts, widthM } = line
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const n = Math.max(1, Math.ceil(len / step))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n
      const x = a.x + (b.x - a.x) * t
      const y = a.y + (b.y - a.y) * t
      const wm = widthM[i - 1] + (widthM[i] - widthM[i - 1]) * t
      surface = Math.min(surface, sampleHeight(g, x, y) - drop)
      const dep = river.depth * (0.55 + 0.45 * (wm / Math.max(1e-6, river.width)))
      out.push({ x, y, surface, bed: surface - dep / heightM, widthM: wm })
    }
  }
  return out
}

/** Nehir yüzeyinin çizgisi (Unreal'da su şeridi): 0-1 konum, yüzey yüksekliği (m, en alçak noktaya göre) ve genişlik (m), ~stepM aralıkla */
export function riverSurface(m: Pick<WorldMap, 'heightM' | 'sizeM'>, g: HeightGrid, river: RiverInput, stepM = 8): { x: number; y: number; surfaceM: number; widthM: number }[] {
  if (river.points.length < 2) return []
  const s = riverSamples(g, river, m.sizeM, m.heightM)
  const out: { x: number; y: number; surfaceM: number; widthM: number }[] = []
  let last: RiverSample | null = null
  for (let i = 0; i < s.length; i++) {
    const p = s[i]
    if (last && i < s.length - 1 && Math.hypot(p.x - last.x, p.y - last.y) * m.sizeM < stepM) continue
    out.push({ x: p.x, y: p.y, surfaceM: p.surface * m.heightM, widthM: p.widthM })
    last = p
  }
  return out
}

/**
 * Nehir yataklarını kazar (yeni ızgara; kaynak değişmez) ve su derinliği (m) ızgarasına ekler.
 * Kanal kesiti parabol, kıyıda yumuşak geçiş; kaynakta dar ve sığ, ağza doğru geniş ve derin.
 */
export function carveRivers(m: Pick<WorldMap, 'rivers' | 'sizeM' | 'heightM'>, g: HeightGrid, depth?: Float32Array): HeightGrid {
  if (!m.rivers.length) return g
  const out = g.h.slice()
  const r = g.res
  for (const river of m.rivers) {
    if (river.points.length < 2) continue
    const samples = riverSamples(g, river, m.sizeM, m.heightM)
    for (const s of samples) {
      const half = s.widthM / 2 / m.sizeM
      const bank = half * 1.6 + 1.5 / (r - 1)
      const R = (half + bank) * (r - 1)
      const px = s.x * (r - 1)
      const py = s.y * (r - 1)
      const x0 = Math.max(0, Math.floor(px - R))
      const x1 = Math.min(r - 1, Math.ceil(px + R))
      const y0 = Math.max(0, Math.floor(py - R))
      const y1 = Math.min(r - 1, Math.ceil(py + R))
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const d = Math.hypot(x - px, y - py) / (r - 1)
          const i = y * r + x
          let nv: number
          if (d <= half) {
            const t = half > 0 ? d / half : 1
            nv = s.bed + (s.surface - s.bed) * t * t
          } else if (d <= half + bank) {
            const t = (d - half) / bank
            const sm = t * t * (3 - 2 * t)
            nv = s.surface + (out[i] - s.surface) * sm
            if (nv > out[i]) continue
          } else continue
          if (nv < out[i]) out[i] = nv
          if (depth && d <= half) {
            const dm = (s.surface - out[i]) * m.heightM
            if (dm > depth[i]) depth[i] = dm
          }
        }
    }
  }
  return { res: r, h: out }
}

/** Gölün kapladığı hücreler: tohumdan, su seviyesinin altındaki bitişik hücreler */
export function lakeCells(g: HeightGrid, x: number, y: number, levelM: number, heightM: number): Uint32Array {
  const r = g.res
  const lv = levelM / heightM
  const sx = Math.round(Math.min(1, Math.max(0, x)) * (r - 1))
  const sy = Math.round(Math.min(1, Math.max(0, y)) * (r - 1))
  if (g.h[sy * r + sx] >= lv) return new Uint32Array(0)
  const seen = new Uint8Array(r * r)
  const out: number[] = []
  const stack = [sy * r + sx]
  seen[sy * r + sx] = 1
  while (stack.length) {
    const i = stack.pop()!
    out.push(i)
    const cx = i % r
    const cy = (i / r) | 0
    const nb = [cx > 0 ? i - 1 : -1, cx < r - 1 ? i + 1 : -1, cy > 0 ? i - r : -1, cy < r - 1 ? i + r : -1]
    for (const j of nb) {
      if (j < 0 || seen[j]) continue
      seen[j] = 1
      if (g.h[j] < lv) stack.push(j)
    }
  }
  return Uint32Array.from(out)
}

/**
 * Su derinliği ızgarası (m): deniz, göller ve (verilirse) nehirler. flood verilirse göllerin yayıldığı yer ona göre
 * bulunur (nehirler kazılmadan önceki zemin): göl, kendisinden çıkan nehrin yatağından aşağı akmaz.
 */
export function waterDepth(m: Pick<WorldMap, 'seaM' | 'lakes' | 'heightM'>, g: HeightGrid, rivers?: Float32Array, flood?: HeightGrid): Float32Array {
  const d = rivers ? rivers.slice() : new Float32Array(g.res * g.res)
  if (m.seaM !== undefined) {
    const s = m.seaM / m.heightM
    for (let i = 0; i < d.length; i++) if (g.h[i] < s) d[i] = Math.max(d[i], (s - g.h[i]) * m.heightM)
  }
  const fg = flood && flood.res === g.res ? flood : g
  for (const lake of m.lakes) {
    const cells = lakeCells(fg, lake.x, lake.y, lake.level, m.heightM)
    const lv = lake.level / m.heightM
    for (const i of cells) d[i] = Math.max(d[i], (lv - g.h[i]) * m.heightM)
  }
  return d
}

/** Gölün sınır kutusu (0-1) ve kapladığı alan oranı; Unreal'da su düzlemi bu kutuya göre konur */
export function lakeBounds(g: HeightGrid, lake: { x: number; y: number; level: number }, heightM: number): { x0: number; y0: number; x1: number; y1: number; cells: number } | null {
  const cells = lakeCells(g, lake.x, lake.y, lake.level, heightM)
  if (!cells.length) return null
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const i of cells) {
    const x = i % g.res
    const y = (i / g.res) | 0
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  const k = g.res - 1
  return { x0: x0 / k, y0: y0 / k, x1: x1 / k, y1: y1 / k, cells: cells.length }
}

// ---------------------------------------------------------------------------
// Görünüm

export type ViewMode = 'terrain' | 'height' | 'slope' | 'regions'

export interface ViewInput {
  map: Pick<WorldMap, 'sizeM' | 'heightM' | 'seaM'>
  /** Çalışma ızgarası (nehirler kazılmış) */
  g: HeightGrid
  /** Su derinliği (m), g ile aynı ızgara. Deniz her pikselde yeniden hesaplanır: kıyının keskin kalması için burada yalnız göl ve nehir olması yeter */
  water?: Float32Array
  /** Ayrıntı alanları (g ile aynı ızgara; viewDetail): vadi / sırt gölgesi ve suya yakınlık */
  detail?: ViewDetail
  /** Bölge boyası (PAINT_RES²) ve boya değeri → biyom */
  paint?: Uint8Array
  paintSize?: number
  biomeOf?: (value: number) => BiomeType | undefined
  /** Boya değerinin kendi rengi (Region.color); varsa biyom renginin yerine ve daha baskın */
  tintOf?: (value: number) => [number, number, number] | undefined
  /** Yüksek zirvelere kendiliğinden kar (varsayılan açık; karsız gezegenlerde kapalı) */
  snowcaps?: boolean
  /** Su yerine başka bir sıvı (gezegenin denizi): sığ, derin, kıyı çizgisi ve kıyı zemini renkleri */
  liquid?: LiquidLook
  /** Çıktı kenarı (piksel) */
  size: number
  mode: ViewMode
  /** Eş yükselti eğrisi aralığı (m; 0 = yok) */
  contourM?: number
}

type Rgb = [number, number, number]
export interface LiquidLook {
  shallow: Rgb
  deep: Rgb
  edge: Rgb
  shore: Rgb
}

export interface ViewDetail {
  /** Zemin ile çevresinin ortalaması arasındaki fark (m): eksi vadi, artı sırt */
  cavity: Float32Array
  /** Suya yakınlık (0-1): kıyı ve dere kenarı yeşilliği */
  wet: Float32Array
}

/** Görüntünün ayrıntı alanları; yükseklik ya da su değişince yeniden hesaplanır */
export function viewDetail(m: Pick<WorldMap, 'sizeM' | 'heightM'>, g: HeightGrid, water?: Float32Array): ViewDetail {
  const n = g.res
  const cell = m.sizeM / (n - 1)
  const avg = g.h.slice()
  blur(avg, n, Math.max(2, Math.min(24, Math.round(40 / cell))), 2)
  const cavity = new Float32Array(n * n)
  for (let i = 0; i < cavity.length; i++) cavity[i] = (g.h[i] - avg[i]) * m.heightM
  const wet = new Float32Array(n * n)
  if (water) {
    for (let i = 0; i < wet.length; i++) wet[i] = water[i] > 0.05 ? 1 : 0
    blur(wet, n, Math.max(1, Math.min(16, Math.round(14 / cell))), 2)
  }
  return { cavity, wet }
}

/** Yükseklik renkleri: deniz kıyısından zirveye (deniz yoksa en alçaktan) */
const HYPSO: [number, [number, number, number]][] = [
  [0, [88, 124, 70]],
  [0.16, [112, 140, 80]],
  [0.36, [148, 150, 98]],
  [0.56, [146, 128, 100]],
  [0.76, [132, 118, 104]],
  [0.9, [146, 134, 120]],
  [1, [162, 152, 140]]
]

/** Su rengi derinliğe göre (m) */
const WATER: [number, [number, number, number]][] = [
  [0, [104, 184, 190]],
  [1.5, [72, 160, 182]],
  [4, [50, 128, 168]],
  [12, [34, 94, 146]],
  [40, [20, 56, 106]]
]

function ramp(stops: [number, [number, number, number]][], t: number): [number, number, number] {
  if (t <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++)
    if (t <= stops[i][0]) {
      const [a, ca] = stops[i - 1]
      const [b, cb] = stops[i]
      const k = (t - a) / (b - a)
      return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]
    }
  return stops[stops.length - 1][1]
}

/** Renk tablosu: count adımda 0..max aralığı (r, g, b sırayla) */
function lut(stops: [number, [number, number, number]][], max: number, count: number): Float32Array {
  const out = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) out.set(ramp(stops, (i / (count - 1)) * max), i * 3)
  return out
}
const HYPSO_LUT = lut(HYPSO, 1, 256)
const WATER_LUT = lut(WATER, 40, 161)

const sstep = (e0: number, e1: number, x: number) => {
  const t = x <= e0 ? 0 : x >= e1 ? 1 : (x - e0) / (e1 - e0)
  return t * t * (3 - 2 * t)
}

/**
 * Haritanın görüntüsü (RGBA, size×size). Izgara iki doğrusal örneklenir (kıyılar ve dere kenarları yumuşak);
 * çok yönlü gölgeli kabartma, vadi / sırt gölgesi, dik yamaçta kaya, yüksek haritada zirve karı, deniz kıyısında kum,
 * suya yakın yerde yeşillik; su derinliğe göre turkuazdan laciverte, sığda dip görünür, kıyıda köpük çizgisi.
 */
export function renderView(v: ViewInput): Uint8ClampedArray {
  const { g, size, map } = v
  const out = new Uint8ClampedArray(size * size * 4)
  const n = g.res
  const H = g.h
  const k = (n - 1) / Math.max(1, size - 1)
  const cell = map.sizeM / (n - 1)
  const zs = map.heightM / cell
  const pSize = v.paintSize ?? PAINT_RES
  const sea01 = map.seaM !== undefined ? map.seaM / map.heightM : undefined
  const W = v.water
  const cav = v.detail?.cavity
  const wet = v.detail?.wet
  const step = v.contourM && v.contourM > 0 ? v.contourM / map.heightM : 0
  const snowK = v.snowcaps === false ? 0 : sstep(350, 1400, map.heightM)
  const terrain = v.mode === 'terrain'
  const liq = v.liquid
  const waterLut = liq
    ? lut(
        [
          [0, liq.shallow],
          [14, liq.deep],
          [40, liq.deep.map((c) => c * 0.82) as Rgb]
        ],
        40,
        161
      )
    : WATER_LUT
  const edge = liq?.edge ?? [236, 244, 244]
  const shore = liq?.shore ?? [214, 198, 152]
  const tinted = v.mode === 'terrain' || v.mode === 'regions'
  const regionMix = v.mode === 'regions' ? 0.85 : 0.55
  // boya değeri → renk ve karışım payı
  const tints: ([number, number, number, number] | null)[] = Array.from({ length: 256 }, (_, i) => {
    if (!i || !v.paint) return null
    const own = v.tintOf?.(i)
    if (own) return [...own, Math.max(regionMix, 0.82)]
    const bio = v.biomeOf?.(i)
    return bio ? [...BIOME_COLOR[bio], regionMix] : null
  })
  // eğim ızgarası (hücre başına yükseklik farkı)
  const GX = new Float32Array(n * n)
  const GY = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      GX[i] = (H[y * n + Math.min(n - 1, x + 1)] - H[y * n + Math.max(0, x - 1)]) * 0.5
      GY[i] = (H[Math.min(n - 1, y + 1) * n + x] - H[Math.max(0, y - 1) * n + x]) * 0.5
    }
  // ışık: kuzeybatı (ana), batı ve kuzey (dolgu)
  const l1x = -0.5
  const l1y = -0.5
  const l1z = Math.SQRT1_2
  const l2x = -0.8
  const l2y = 0.1
  const l2z = 0.59
  const l3x = 0.1
  const l3y = -0.8
  const l3z = 0.59
  const kk = Math.max(0.5, k)
  for (let y = 0; y < size; y++) {
    const fy = y * k
    const y0 = Math.min(n - 1, Math.floor(fy))
    const ty = fy - y0
    const dy1 = y0 < n - 1 ? n : 0
    const py = v.paint && tinted ? Math.min(pSize - 1, Math.round((y / Math.max(1, size - 1)) * (pSize - 1))) * pSize : 0
    for (let x = 0; x < size; x++) {
      const fx = x * k
      const x0 = Math.min(n - 1, Math.floor(fx))
      const tx = fx - x0
      const dx1 = x0 < n - 1 ? 1 : 0
      const i00 = y0 * n + x0
      const i10 = i00 + dx1
      const i01 = i00 + dy1
      const i11 = i01 + dx1
      const w00 = (1 - tx) * (1 - ty)
      const w10 = tx * (1 - ty)
      const w01 = (1 - tx) * ty
      const w11 = tx * ty
      const h = H[i00] * w00 + H[i10] * w10 + H[i01] * w01 + H[i11] * w11
      const dhx = GX[i00] * w00 + GX[i10] * w10 + GX[i01] * w01 + GX[i11] * w11
      const dhy = GY[i00] * w00 + GY[i10] * w10 + GY[i01] * w01 + GY[i11] * w11
      const nx = -dhx * zs
      const ny = -dhy * zs
      const nl = Math.sqrt(nx * nx + ny * ny + 1)
      const d1 = (nx * l1x + ny * l1y + l1z) / nl
      const d2 = (nx * l2x + ny * l2y + l2z) / nl
      const d3 = (nx * l3x + ny * l3y + l3z) / nl
      const shade = 0.62 * (d1 > 0 ? d1 : 0) + 0.19 * (d2 > 0 ? d2 : 0) + 0.19 * (d3 > 0 ? d3 : 0)
      let wd = W ? W[i00] * w00 + W[i10] * w10 + W[i01] * w01 + W[i11] * w11 : 0
      if (sea01 !== undefined && h < sea01) {
        const sd = (sea01 - h) * map.heightM
        if (sd > wd) wd = sd
      }
      let r: number
      let gg: number
      let b: number
      if (v.mode === 'height') {
        r = gg = b = 30 + 225 * h
      } else if (v.mode === 'slope') {
        const slope = (Math.atan(Math.sqrt(nx * nx + ny * ny)) * 180) / Math.PI
        if (slope < 15) [r, gg, b] = [96, 160, 96]
        else if (slope < 30) [r, gg, b] = [214, 196, 92]
        else if (slope < 42) [r, gg, b] = [224, 128, 64]
        else [r, gg, b] = [200, 64, 64]
      } else {
        const t = sea01 !== undefined ? Math.max(0, (h - sea01) / Math.max(1e-6, 1 - sea01)) : h
        const li = Math.min(255, Math.max(0, Math.round(t * 255))) * 3
        r = HYPSO_LUT[li]
        gg = HYPSO_LUT[li + 1]
        b = HYPSO_LUT[li + 2]
        if (v.paint) {
          const bc = tints[v.paint[py + Math.min(pSize - 1, Math.round((x / Math.max(1, size - 1)) * (pSize - 1)))]]
          if (bc) {
            r += (bc[0] - r) * bc[3]
            gg += (bc[1] - gg) * bc[3]
            b += (bc[2] - b) * bc[3]
          }
        }
        if (terrain) {
          const slope = (Math.atan(Math.sqrt(nx * nx + ny * ny)) * 180) / Math.PI
          if (wet && !liq && wd <= 0.05) {
            const m = (wet[i00] * w00 + wet[i10] * w10 + wet[i01] * w01 + wet[i11] * w11) * 0.45 * (1 - sstep(0.4, 0.8, t))
            r += (66 - r) * m
            gg += (112 - gg) * m
            b += (58 - b) * m
          }
          const rk = sstep(30, 46, slope) * 0.85
          if (rk > 0) {
            r += (122 - r) * rk
            gg += (114 - gg) * rk
            b += (106 - b) * rk
          }
          if (snowK > 0) {
            const sn = snowK * sstep(0.84, 0.95, t) * (1 - sstep(36, 50, slope))
            r += (240 - r) * sn
            gg += (243 - gg) * sn
            b += (247 - b) * sn
          }
          if (sea01 !== undefined && wd <= 0.05) {
            const sa = (1 - sstep(0.6, 3, (h - sea01) * map.heightM)) * (1 - sstep(14, 26, slope))
            r += (shore[0] - r) * sa
            gg += (shore[1] - gg) * sa
            b += (shore[2] - b) * sa
          }
        }
      }
      if (v.mode !== 'height') {
        let lit = 0.42 + 0.78 * shade
        if (cav) {
          const cv = (cav[i00] * w00 + cav[i10] * w10 + cav[i01] * w01 + cav[i11] * w11) / 30
          lit *= 1 + (cv < -0.22 ? -0.22 : cv > 0.12 ? 0.12 : cv)
        }
        r *= lit
        gg *= lit
        b *= lit
      }
      if (wd > 0.05) {
        if (v.mode === 'height') {
          r = r * 0.5 + 40
          gg = gg * 0.5 + 80
          b = b * 0.5 + 120
        } else {
          const wi = Math.min(160, Math.round(wd * 4)) * 3
          // sığ suda dip görünür; derinleştikçe su rengi
          const a = 0.5 + 0.5 * sstep(0, 5, wd)
          const sun = (0.9 + 0.1 * shade) * a
          r = r * (1 - a) + waterLut[wi] * sun
          gg = gg * (1 - a) + waterLut[wi + 1] * sun
          b = b * (1 - a) + waterLut[wi + 2] * sun
          // kıyı köpüğü
          const foam = (1 - sstep(0.06, 0.45, wd)) * 0.55
          if (foam > 0) {
            r += (edge[0] - r) * foam
            gg += (edge[1] - gg) * foam
            b += (edge[2] - b) * foam
          }
        }
      } else if (step) {
        const band = Math.floor(h / step)
        const hr = h + dhx * kk
        const hd = h + dhy * kk
        if (band !== Math.floor(hr / step) || band !== Math.floor(hd / step)) {
          const f = Math.floor(Math.max(h, hr, hd) / step) % 5 === 0 ? 0.7 : 0.84
          r *= f
          gg *= f
          b *= f
        }
      }
      const o = (y * size + x) * 4
      out[o] = r
      out[o + 1] = gg
      out[o + 2] = b
      out[o + 3] = 255
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Unreal boya katmanları

export interface LayerWeights {
  layers: GroundLayer[]
  /** layers[i] için res×res ağırlık (0-255); her pikselde toplam 255 */
  data: Uint8Array[]
}

/**
 * Landscape boya katmanları: bölgenin biyom zemini, dik yamaçta kaya, kıyıda kum, su altında çamur, nehir yatağında çakıl,
 * yollarda çakıl. Bölge sınırları yumuşak geçer (boya ızgarasından iki doğrusal örnekleme).
 */
export function layerWeights(
  m: Pick<WorldMap, 'sizeM' | 'heightM' | 'seaM' | 'paths'>,
  g: HeightGrid,
  water: Float32Array | null,
  paint: Uint8Array | null,
  paintSize: number,
  biomeOf: (value: number) => BiomeType | undefined
): LayerWeights {
  const r = g.res
  const idx = new Map<GroundLayer, number>()
  const acc: Float32Array[] = []
  const layerOf = (l: GroundLayer) => {
    let i = idx.get(l)
    if (i === undefined) {
      i = acc.length
      idx.set(l, i)
      acc.push(new Float32Array(r * r))
    }
    return i
  }
  const fallback: GroundLayer = 'Grass'
  const cell = m.sizeM / (r - 1)
  const shoreM = 3
  const roadCells = new Uint8Array(r * r)
  for (const p of m.paths) {
    const half = Math.max(0.5, p.width / 2) / cell
    const line = smoothLine(p.points, 1 / (r - 1))
    for (let s = 1; s < line.length; s++) {
      const a = line[s - 1]
      const b = line[s]
      const len = Math.hypot(b.x - a.x, b.y - a.y) * (r - 1)
      const n = Math.max(1, Math.ceil(len))
      for (let k = 0; k <= n; k++) {
        const px = (a.x + (b.x - a.x) * (k / n)) * (r - 1)
        const py = (a.y + (b.y - a.y) * (k / n)) * (r - 1)
        for (let y = Math.max(0, Math.floor(py - half)); y <= Math.min(r - 1, Math.ceil(py + half)); y++)
          for (let x = Math.max(0, Math.floor(px - half)); x <= Math.min(r - 1, Math.ceil(px + half)); x++) if (Math.hypot(x - px, y - py) <= half) roadCells[y * r + x] = 1
      }
    }
  }
  const zs = m.heightM / cell
  const sea = m.seaM
  for (let y = 0; y < r; y++)
    for (let x = 0; x < r; x++) {
      const i = y * r + x
      // bölge zemini: boya ızgarasında 2×2 komşu, iki doğrusal ağırlıkla
      const fx = (x / (r - 1)) * (paintSize - 1)
      const fy = (y / (r - 1)) * (paintSize - 1)
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const tx = fx - x0
      const ty = fy - y0
      const w = new Map<GroundLayer, number>()
      const add = (l: GroundLayer, v: number) => v > 0 && w.set(l, (w.get(l) ?? 0) + v)
      for (const [dx, dy, f] of [
        [0, 0, (1 - tx) * (1 - ty)],
        [1, 0, tx * (1 - ty)],
        [0, 1, (1 - tx) * ty],
        [1, 1, tx * ty]
      ] as const) {
        const v = paint ? paint[Math.min(paintSize - 1, y0 + dy) * paintSize + Math.min(paintSize - 1, x0 + dx)] : 0
        const b = v ? biomeOf(v) : undefined
        add(b ? BIOME_LAYER[b] : fallback, f)
      }
      // eğim → kaya (30°-45° arası geçiş)
      const hl = g.h[y * r + Math.max(0, x - 1)]
      const hr = g.h[y * r + Math.min(r - 1, x + 1)]
      const hu = g.h[Math.max(0, y - 1) * r + x]
      const hd = g.h[Math.min(r - 1, y + 1) * r + x]
      const slope = (Math.atan(Math.hypot((hr - hl) * zs * 0.5, (hd - hu) * zs * 0.5)) * 180) / Math.PI
      const rock = Math.min(1, Math.max(0, (slope - 30) / 15))
      const wd = water ? water[i] : 0
      const hm = g.h[i] * m.heightM
      const shore = sea !== undefined && wd <= 0.05 ? Math.max(0, 1 - Math.abs(hm - sea) / shoreM) : 0
      const under = wd > 0.05 ? Math.min(1, wd / 1.5) : 0
      const road = roadCells[i] ? 0.85 : 0
      const keep = (1 - rock) * (1 - shore) * (1 - under) * (1 - road)
      for (const [l, v] of w) acc[layerOf(l)][i] += v * keep
      if (rock) acc[layerOf('Rock')][i] += rock * (1 - under)
      if (shore) acc[layerOf('Sand')][i] += shore * (1 - rock) * (1 - under)
      if (under) acc[layerOf(sea !== undefined && hm < sea ? 'Sand' : 'Mud')][i] += under
      if (road) acc[layerOf('Gravel')][i] += road * (1 - rock) * (1 - shore) * (1 - under)
    }
  const layers = [...idx.keys()].sort((a, b) => GROUND_LAYER_ORDER.indexOf(a) - GROUND_LAYER_ORDER.indexOf(b))
  const order = layers.map((l) => idx.get(l)!)
  const data = layers.map(() => new Uint8Array(r * r))
  for (let i = 0; i < r * r; i++) {
    let sum = 0
    for (const j of order) sum += acc[j][i]
    if (sum <= 0) {
      data[0][i] = 255
      continue
    }
    // 255'e tam tamamlanır: yuvarlama farkı en büyük katmana
    let used = 0
    let big = 0
    let bigV = -1
    for (let k = 0; k < order.length; k++) {
      const v = Math.floor((acc[order[k]][i] / sum) * 255)
      data[k][i] = v
      used += v
      if (v > bigV) {
        bigV = v
        big = k
      }
    }
    data[big][i] += 255 - used
  }
  return { layers, data }
}

// ---------------------------------------------------------------------------
// Renkli çizim haritadan yükseklik

export type PaintClass = 'water' | 'lowland' | 'hill' | 'mountain' | 'peak' | 'ignore'

export const PAINT_CLASSES: Record<PaintClass, { label: string; height: number }> = {
  water: { label: L('Su', 'Water', '水域'), height: 0.02 },
  lowland: { label: L('Ova / düzlük', 'Lowland / plain', '低地 / 平原'), height: 0.22 },
  hill: { label: L('Tepe', 'Hills', '丘陵'), height: 0.42 },
  mountain: { label: L('Dağ', 'Mountain', '山地'), height: 0.72 },
  peak: { label: L('Zirve / kar', 'Peak / snow', '山峰 / 积雪'), height: 0.95 },
  ignore: { label: L('Yok say (yazı, çizgi)', 'Ignore (text, lines)', '忽略（文字、线条）'), height: -1 }
}

/** Renk kümeleri (k-ortalama, sRGB); görsel 256 kenara küçültülmüş verilmeli */
export function kmeans(rgba: Uint8ClampedArray | Uint8Array, k: number, seed = 1, iters = 12): { centers: [number, number, number][]; labels: Uint8Array; counts: number[] } {
  const n = rgba.length / 4
  const rnd = mulberry(seed)
  const centers: [number, number, number][] = []
  // k-means++ başlangıcı
  const first = Math.floor(rnd() * n)
  centers.push([rgba[first * 4], rgba[first * 4 + 1], rgba[first * 4 + 2]])
  const d2 = new Float32Array(n).fill(Infinity)
  while (centers.length < k) {
    const c = centers[centers.length - 1]
    let total = 0
    for (let i = 0; i < n; i++) {
      const d = (rgba[i * 4] - c[0]) ** 2 + (rgba[i * 4 + 1] - c[1]) ** 2 + (rgba[i * 4 + 2] - c[2]) ** 2
      if (d < d2[i]) d2[i] = d
      total += d2[i]
    }
    let t = rnd() * total
    let pick = n - 1
    for (let i = 0; i < n; i++) {
      t -= d2[i]
      if (t <= 0) {
        pick = i
        break
      }
    }
    centers.push([rgba[pick * 4], rgba[pick * 4 + 1], rgba[pick * 4 + 2]])
  }
  const labels = new Uint8Array(n)
  const counts: number[] = Array.from({ length: k }, () => 0)
  for (let it = 0; it < iters; it++) {
    const sums = centers.map(() => [0, 0, 0])
    counts.fill(0)
    for (let i = 0; i < n; i++) {
      let best = 0
      let bd = Infinity
      for (let c = 0; c < k; c++) {
        const d = (rgba[i * 4] - centers[c][0]) ** 2 + (rgba[i * 4 + 1] - centers[c][1]) ** 2 + (rgba[i * 4 + 2] - centers[c][2]) ** 2
        if (d < bd) {
          bd = d
          best = c
        }
      }
      labels[i] = best
      counts[best]++
      sums[best][0] += rgba[i * 4]
      sums[best][1] += rgba[i * 4 + 1]
      sums[best][2] += rgba[i * 4 + 2]
    }
    for (let c = 0; c < k; c++) if (counts[c]) centers[c] = [sums[c][0] / counts[c], sums[c][1] / counts[c], sums[c][2] / counts[c]]
  }
  return { centers, labels, counts }
}

/** Renk kümesine kendiliğinden sınıf önerisi (mavimsi → su, beyaz → zirve, koyu yeşil → ova ...) */
export function guessClass(c: [number, number, number]): PaintClass {
  const [r, g, b] = c
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (b > r + 18 && b >= g - 6) return 'water'
  if (l > 215 && max - min < 30) return 'peak'
  if (l < 40) return 'ignore'
  if (r > g && r > b && l > 120) return 'mountain'
  if (g >= r && g >= b) return l > 140 ? 'hill' : 'lowland'
  return 'hill'
}

/** Kutu bulanıklığı (yerinde, birkaç geçiş ≈ Gauss) */
export function blur(h: Float32Array, n: number, radius: number, passes = 3): void {
  const tmp = new Float32Array(h.length)
  const R = Math.max(1, Math.round(radius))
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < n; y++) {
      let s = 0
      for (let x = -R; x <= R; x++) s += h[y * n + Math.min(n - 1, Math.max(0, x))]
      for (let x = 0; x < n; x++) {
        tmp[y * n + x] = s / (2 * R + 1)
        s += h[y * n + Math.min(n - 1, x + R + 1)] - h[y * n + Math.max(0, x - R)]
      }
    }
    for (let x = 0; x < n; x++) {
      let s = 0
      for (let y = -R; y <= R; y++) s += tmp[Math.min(n - 1, Math.max(0, y)) * n + x]
      for (let y = 0; y < n; y++) {
        h[y * n + x] = s / (2 * R + 1)
        s += tmp[Math.min(n - 1, y + R + 1) * n + x] - tmp[Math.max(0, y - R) * n + x]
      }
    }
  }
}

/**
 * Sınıflanmış çizim haritadan yükseklik (0-1, res×res): sınıf yükseklikleri yumuşatılır, üstüne doğal gürültü eklenir;
 * su sınıfı daima deniz seviyesinin altında kalır. "Yok say" pikselleri komşulardan doldurulur.
 */
export function synthHeightFromClasses(labels: Uint8Array, w: number, hgt: number, classOf: (label: number) => PaintClass, res: number, seed = 7): { h: Float32Array; seaLevel: number } {
  const base = new Float32Array(w * hgt)
  const known = new Uint8Array(w * hgt)
  for (let i = 0; i < base.length; i++) {
    const c = classOf(labels[i])
    if (c !== 'ignore') {
      base[i] = PAINT_CLASSES[c].height
      known[i] = 1
    }
  }
  // yok sayılanları en yakın bilinen komşudan doldur (birkaç genişletme turu)
  for (let round = 0; round < 64; round++) {
    let missing = 0
    const next = known.slice()
    for (let y = 0; y < hgt; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (known[i]) continue
        let s = 0
        let c = 0
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1]
        ]) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= hgt) continue
          const j = yy * w + xx
          if (known[j]) {
            s += base[j]
            c++
          }
        }
        if (c) {
          base[i] = s / c
          next[i] = 1
        } else missing++
      }
    known.set(next)
    if (!missing) break
  }
  const isWater = new Uint8Array(w * hgt)
  for (let i = 0; i < labels.length; i++) isWater[i] = classOf(labels[i]) === 'water' ? 1 : 0
  const h = resample(base, w, hgt, res)
  blur(h, res, res / 90, 3)
  const noise = makeNoise(seed)
  const k = res / 8
  for (let y = 0; y < res; y++)
    for (let x = 0; x < res; x++) {
      const i = y * res + x
      const amp = 0.02 + 0.12 * h[i]
      h[i] += amp * fbm(noise, x / k, y / k, 6, 0.5)
    }
  // su: kaynak sınıfı su olan yerler deniz seviyesinin altında
  const sea = 0.08
  const water = resample(isWater, w, hgt, res)
  for (let i = 0; i < h.length; i++) if (water[i] > 0.5) h[i] = Math.min(h[i], sea - 0.02 - 0.04 * (water[i] - 0.5))
  for (let i = 0; i < h.length; i++) h[i] = Math.min(1, Math.max(0, h[i]))
  return { h, seaLevel: sea }
}

// ---------------------------------------------------------------------------
// Erişim ızgarası, hikâye yolu ve denetim

export const WALK_SLOPE = 42
export const DEEP_WATER_M = 1.5
/** Hikâye yolu için koşu hızı (m/s) */
export const RUN_MS = 6

export interface NavGrid {
  n: number
  /** Hücre yürünebilir mi (arazi: eğim ve derin su; alanlar hariç) */
  walk: Uint8Array
  /** Hücre maliyeti çarpanı (eğim) */
  cost: Float32Array
}

/** Analiz ızgarası: g zaten küçültülmüş olmalı (n ≈ 128-200) */
export function navGrid(m: Pick<WorldMap, 'sizeM' | 'heightM'>, g: HeightGrid, water: Float32Array | null): NavGrid {
  const n = g.res
  const walk = new Uint8Array(n * n)
  const cost = new Float32Array(n * n)
  const cell = m.sizeM / (n - 1)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const hl = g.h[y * n + Math.max(0, x - 1)]
      const hr = g.h[y * n + Math.min(n - 1, x + 1)]
      const hu = g.h[Math.max(0, y - 1) * n + x]
      const hd = g.h[Math.min(n - 1, y + 1) * n + x]
      const s = (Math.atan(Math.hypot(((hr - hl) * m.heightM) / (2 * cell), ((hd - hu) * m.heightM) / (2 * cell))) * 180) / Math.PI
      const deep = water ? water[i] > DEEP_WATER_M : false
      walk[i] = s < WALK_SLOPE && !deep ? 1 : 0
      cost[i] = 1 + (s / WALK_SLOPE) ** 2 * 3
    }
  return { n, walk, cost }
}

/** Aşamada erişilebilir hücreler (alan kilitleri dahil) */
export function passable(m: Pick<WorldMap, 'stages' | 'zones'>, nav: NavGrid, stage: number): Uint8Array {
  const { n } = nav
  const out = nav.walk.slice()
  const shut = m.zones.filter((z) => z.points.length >= 3 && (z.kind === 'blocked' || (z.hard && !zoneOpen(m, z, stage))))
  if (!shut.length) return out
  const half = 0.5 / (n - 1)
  for (const z of shut) {
    let x0 = 1
    let y0 = 1
    let x1 = 0
    let y1 = 0
    for (const p of z.points) {
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x)
      y1 = Math.max(y1, p.y)
    }
    for (let y = Math.floor(y0 * (n - 1)); y <= Math.ceil(y1 * (n - 1)); y++)
      for (let x = Math.floor(x0 * (n - 1)); x <= Math.ceil(x1 * (n - 1)); x++) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue
        // kenar hücreleri yarım hücre içeriden sınanır: harita kenarına kadar çizilen alan kenarda boşluk bırakmasın
        if (pointInPolygon({ x: Math.min(1 - half, Math.max(half, x / (n - 1))), y: Math.min(1 - half, Math.max(half, y / (n - 1))) }, z.points)) out[y * n + x] = 0
      }
  }
  return out
}

const cellOf = (n: number, p: MapPoint) => Math.round(Math.min(1, Math.max(0, p.y)) * (n - 1)) * n + Math.round(Math.min(1, Math.max(0, p.x)) * (n - 1))

/** Başlangıçtan ulaşılabilen hücreler (taşma) */
export function reachable(nav: NavGrid, open: Uint8Array, from: MapPoint[]): Uint8Array {
  const { n } = nav
  const seen = new Uint8Array(n * n)
  const q: number[] = []
  for (const p of from) {
    const s = nearestOpen(n, open, cellOf(n, p))
    if (s >= 0 && !seen[s]) {
      seen[s] = 1
      q.push(s)
    }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h]
    const x = i % n
    const y = (i / n) | 0
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
        const j = yy * n + xx
        if (!seen[j] && open[j]) {
          seen[j] = 1
          q.push(j)
        }
      }
  }
  return seen
}

/** Nokta yürünemez bir hücredeyse (kayalık, kıyı) yakındaki ilk açık hücre; 3 hücre içinde yoksa -1 */
function nearestOpen(n: number, open: Uint8Array, i: number): number {
  if (open[i]) return i
  const x = i % n
  const y = (i / n) | 0
  for (let r = 1; r <= 3; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
        if (open[yy * n + xx]) return yy * n + xx
      }
  return -1
}

/** A* yol (0-1 noktaları); yoksa null */
export function findPath(nav: NavGrid, open: Uint8Array, a: MapPoint, b: MapPoint): MapPoint[] | null {
  const { n, cost } = nav
  const s = nearestOpen(n, open, cellOf(n, a))
  const t = nearestOpen(n, open, cellOf(n, b))
  if (s < 0 || t < 0) return null
  const g = new Float32Array(n * n).fill(Infinity)
  const from = new Int32Array(n * n).fill(-1)
  const closed = new Uint8Array(n * n)
  const tx = t % n
  const ty = (t / n) | 0
  const hfn = (i: number) => Math.hypot((i % n) - tx, ((i / n) | 0) - ty)
  // ikili yığın
  const heap: number[] = []
  const f = new Float32Array(n * n).fill(Infinity)
  const push = (i: number) => {
    heap.push(i)
    let c = heap.length - 1
    while (c > 0) {
      const p = (c - 1) >> 1
      if (f[heap[p]] <= f[heap[c]]) break
      ;[heap[p], heap[c]] = [heap[c], heap[p]]
      c = p
    }
  }
  const pop = () => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      let c = 0
      for (;;) {
        const l = c * 2 + 1
        const r = l + 1
        let m = c
        if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l
        if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r
        if (m === c) break
        ;[heap[m], heap[c]] = [heap[c], heap[m]]
        c = m
      }
    }
    return top
  }
  g[s] = 0
  f[s] = hfn(s)
  push(s)
  while (heap.length) {
    const i = pop()
    if (closed[i]) continue
    if (i === t) break
    closed[i] = 1
    const x = i % n
    const y = (i / n) | 0
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const xx = x + dx
        const yy = y + dy
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
        const j = yy * n + xx
        if (!open[j] || closed[j]) continue
        const ng = g[i] + (dx && dy ? Math.SQRT2 : 1) * (cost[i] + cost[j]) * 0.5
        if (ng < g[j]) {
          g[j] = ng
          f[j] = ng + hfn(j)
          from[j] = i
          push(j)
        }
      }
  }
  if (!Number.isFinite(g[t])) return null
  const cells: number[] = []
  for (let c = t; c >= 0; c = from[c]) cells.push(c)
  cells.reverse()
  const line = cells.map((c) => ({ x: (c % n) / (n - 1), y: ((c / n) | 0) / (n - 1) }))
  return simplify([a, ...line.slice(1, -1), b], 0.6 / (n - 1))
}

/** Douglas-Peucker sadeleştirme */
export function simplify(line: MapPoint[], eps: number): MapPoint[] {
  if (line.length < 3) return line
  const keep = new Uint8Array(line.length)
  keep[0] = keep[line.length - 1] = 1
  const stack: [number, number][] = [[0, line.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    let best = -1
    let bd = eps
    for (let i = a + 1; i < b; i++) {
      const A = line[a]
      const B = line[b]
      const P = line[i]
      const dx = B.x - A.x
      const dy = B.y - A.y
      const l2 = dx * dx + dy * dy
      const t = l2 ? Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / l2)) : 0
      const d = Math.hypot(P.x - (A.x + t * dx), P.y - (A.y + t * dy))
      if (d > bd) {
        bd = d
        best = i
      }
    }
    if (best >= 0) {
      keep[best] = 1
      stack.push([a, best], [best, b])
    }
  }
  return line.filter((_, i) => keep[i])
}

export interface MapIssue {
  level: 'error' | 'warn' | 'info'
  text: string
  at?: MapPoint
  /** İlgili nokta / alan kimliği (tıklayınca seçilir) */
  ref?: string
}

export interface StoryLeg {
  /** Hedef noktanın aşaması */
  stage: number
  from: string
  to: string
  points: MapPoint[]
  lengthM: number
  ok: boolean
}

export interface MapReport {
  issues: MapIssue[]
  legs: StoryLeg[]
  /** Aşama başına toplam hikâye yolu (m) */
  stageLengthM: number[]
}

export interface AnalyzeContext {
  /** Boya değeri → bölge adı (bilgi metinleri için) */
  regionName?: (value: number) => string | undefined
  /** Bölge boyası (PAINT_RES²) */
  paint?: Uint8Array
  paintSize?: number
  /** Bölgedeki düşmanların seviyeleri: bölge kimliği yerine boya değeri */
  enemyLevels?: (value: number) => number[]
}

/**
 * Harita denetimi ve hikâye yolu: aşama aşama oyuncunun başlangıçtan nereye ulaşabildiği (eğim, derin su, kilitli alanlar),
 * hikâye noktalarına ve kırılma noktalarına ulaşılıp ulaşılamadığı, seviye sıçramaları, su altı / uçurumdaki noktalar.
 * g analiz ızgarası olmalı (≈160²), water aynı ızgarada.
 */
export function analyzeMap(m: WorldMap, g: HeightGrid, water: Float32Array | null, ctx: AnalyzeContext = {}): MapReport {
  const issues: MapIssue[] = []
  const nav = navGrid(m, g, water)
  const spawns = m.pois.filter((p) => p.kind === 'spawn')
  const S = m.stages.length
  const legs: StoryLeg[] = []
  const stageLengthM: number[] = Array.from({ length: S }, () => 0)

  if (!spawns.length)
    issues.push({
      level: 'error',
      text: L(
        'Başlangıç noktası yok: oyuncunun nerede başladığını “Başlangıç” noktasıyla işaretleyin.',
        'No spawn point: mark where the player starts with a “Spawn” point.',
        '没有出生点：请用“出生点”标出玩家的起点。'
      )
    })

  // noktalar: su altında, uçurumda
  for (const p of m.pois) {
    const i = cellOf(nav.n, p)
    const wd = water ? water[i] : 0
    if (wd > DEEP_WATER_M)
      issues.push({
        // deniz bölgesi olan gezegende batık ya da dip yeri olağandır
        level: m.planet?.sea ? 'info' : 'warn',
        text: L(
          `“${p.name || POI_KINDS[p.kind].label}” ${wd.toFixed(1)} m su altında.`,
          `“${p.name || POI_KINDS[p.kind].label}” is ${wd.toFixed(1)} m under water.`,
          `“${p.name || POI_KINDS[p.kind].label}”位于水下 ${wd.toFixed(1)} m。`
        ),
        at: p,
        ref: p.id
      })
    // mağara ağzı yamaçta, seyir noktası doruktadır: onlar dik olabilir (hikâye yeri iseler yolları aşağıda denetlenir)
    else if (!nav.walk[i] && p.kind !== 'dungeon' && p.kind !== 'vista')
      issues.push({
        level: 'warn',
        text: L(
          `“${p.name || POI_KINDS[p.kind].label}” çok dik bir yamaçta.`,
          `“${p.name || POI_KINDS[p.kind].label}” is on a very steep slope.`,
          `“${p.name || POI_KINDS[p.kind].label}”位于非常陡峭的斜坡上。`
        ),
        at: p,
        ref: p.id
      })
    if (p.kind === 'breaking' && !p.unlocks)
      issues.push({
        level: 'warn',
        text: L(`Kırılma noktası “${p.name || '?'}” hiçbir aşamayı açmıyor.`, `Breaking point “${p.name || '?'}” opens no stage.`, `转折点“${p.name || '?'}”没有解锁任何阶段。`),
        at: p,
        ref: p.id
      })
    if (p.kind === 'breaking' && p.unlocks && stageIndex(m, p.unlocks) <= stageIndex(m, p.stage))
      issues.push({
        level: 'warn',
        text: L(
          `Kırılma noktası “${p.name || '?'}” kendi aşamasını ya da öncekini açıyor; sonraki bir aşamayı seçin.`,
          `Breaking point “${p.name || '?'}” opens its own or an earlier stage; pick a later one.`,
          `转折点“${p.name || '?'}”解锁的是它自己或更早的阶段；请选择更靠后的阶段。`
        ),
        at: p,
        ref: p.id
      })
  }

  // aşama zinciri: her aşamaya (ilk hariç) geçiren bir kırılma noktası
  for (let s = 1; s < S; s++)
    if (!breakersOf(m, m.stages[s].id).length)
      issues.push({
        level: 'warn',
        text: L(
          `“${m.stages[s].name}” aşamasına geçiren kırılma noktası yok: bu aşamada açılan alanlar hiç açılmaz.`,
          `No breaking point leads to “${m.stages[s].name}”: areas opening at that stage never open.`,
          `没有转折点通向“${m.stages[s].name}”：在该阶段开放的区域永远不会开放。`
        )
      })

  // aşama aşama erişim
  if (spawns.length) {
    const opens: Uint8Array[] = []
    const reach: Uint8Array[] = []
    for (let s = 0; s < S; s++) {
      opens[s] = passable(m, nav, s)
      reach[s] = reachable(nav, opens[s], spawns)
    }
    const story = storyPois(m)
    for (const p of story) {
      if (p.kind === 'spawn') continue
      const s = stageIndex(m, p.stage)
      const i = nearestOpen(nav.n, opens[s], cellOf(nav.n, p))
      if (i < 0 || !reach[s][i]) {
        const acc = accessAt(m, p, s, 0)
        const why =
          acc.reason === 'story' && acc.zone
            ? L(`“${acc.zone.name || 'alan'}” bu aşamada kilitli`, `“${acc.zone.name || 'area'}” is locked at this stage`, `“${acc.zone.name || '区域'}”在此阶段处于锁定状态`)
            : acc.reason === 'blocked' && acc.zone
              ? L(`“${acc.zone.name || 'alan'}” geçilmez`, `“${acc.zone.name || 'area'}” is impassable`, `“${acc.zone.name || '区域'}”无法通行`)
              : L('yol yok: dik yamaç, derin su ya da kilitli alanlar kesiyor', 'no way through: steep slopes, deep water or locked areas cut it off', '无路可通：陡坡、深水或锁定区域阻挡了去路。')
        issues.push({
          level: 'error',
          text: L(
            `“${p.name || POI_KINDS[p.kind].label}” (${m.stages[s]?.name}) başlangıçtan ulaşılamıyor: ${why}.`,
            `“${p.name || POI_KINDS[p.kind].label}” (${m.stages[s]?.name}) can’t be reached from the start: ${why}.`,
            `“${p.name || POI_KINDS[p.kind].label}”（${m.stages[s]?.name}）从起点无法到达：${why}。`
          ),
          at: p,
          ref: p.id
        })
      }
    }
    // hikâye yolu: ardışık hikâye noktaları arasında, hedefin aşamasındaki kilitlerle
    for (let k = 1; k < story.length; k++) {
      const a = story[k - 1]
      const b = story[k]
      const s = b.kind === 'spawn' ? 0 : stageIndex(m, b.stage)
      const path = findPath(nav, opens[s], a, b)
      const points = path ?? [a, b]
      const lengthM = polylineLengthM(points, m.sizeM)
      legs.push({ stage: s, from: a.id, to: b.id, points, lengthM, ok: !!path })
      stageLengthM[s] += lengthM
    }
    // açılan ama ulaşılamayan alanlar
    for (const z of m.zones) {
      if (z.points.length < 3 || z.kind === 'blocked') continue
      const s = stageIndex(m, z.opensAt)
      const n = nav.n
      let inside = 0
      let got = 0
      for (let y = 0; y < n; y += 2)
        for (let x = 0; x < n; x += 2) {
          if (!pointInPolygon({ x: x / (n - 1), y: y / (n - 1) }, z.points)) continue
          inside++
          if (reach[S - 1][y * n + x]) got++
        }
      if (inside > 4 && got === 0)
        issues.push({
          level: 'warn',
          text: L(
            `“${z.name || 'Alan'}” son aşamada bile ulaşılamıyor (${m.stages[s]?.name} aşamasında açılıyor).`,
            `“${z.name || 'Area'}” can’t be reached even at the last stage (opens at ${m.stages[s]?.name}).`,
            `即使到最后一个阶段（在“${m.stages[s]?.name}”开放）也无法到达“${z.name || '区域'}”。`
          ),
          ref: z.id,
          at: z.points[0]
        })
    }
  }

  // seviye: aşama ilerledikçe alan seviyeleri düşmesin; komşu alanlarda büyük sıçrama
  const lv = m.zones.filter((z) => z.minLevel > 0)
  for (const a of lv)
    for (const b of lv) {
      if (a === b) continue
      const sa = stageIndex(m, a.opensAt)
      const sb = stageIndex(m, b.opensAt)
      if (sb > sa && b.minLevel < a.minLevel)
        issues.push({
          level: 'info',
          text: L(
            `“${b.name}” daha sonra açılıyor ama seviyesi (${b.minLevel}) “${a.name}” alanından (${a.minLevel}) düşük.`,
            `“${b.name}” opens later but its level (${b.minLevel}) is below “${a.name}” (${a.minLevel}).`,
            `“${b.name}”开放得更晚，但等级（${b.minLevel}）低于“${a.name}”（${a.minLevel}）。`
          ),
          ref: b.id,
          at: b.points[0]
        })
    }
  for (let i = 0; i < lv.length; i++)
    for (let j = i + 1; j < lv.length; j++) {
      const a = lv[i]
      const b = lv[j]
      const near = a.points.some((p) => b.points.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.03)) || a.points.some((p) => pointInPolygon(p, b.points))
      if (near && Math.abs(a.minLevel - b.minLevel) >= 6)
        issues.push({
          level: 'warn',
          text: L(
            `“${a.name}” (Sv ${a.minLevel}) ile “${b.name}” (Sv ${b.minLevel}) yan yana: oyuncu fark etmeden güçlü düşmanlara girebilir; arada geçiş alanı ya da uyarı koyun.`,
            `“${a.name}” (Lv ${a.minLevel}) and “${b.name}” (Lv ${b.minLevel}) touch: the player can wander into strong enemies unnoticed; add a buffer area or a warning.`,
            `“${a.name}”（Lv ${a.minLevel}）与“${b.name}”（Lv ${b.minLevel}）相邻：玩家可能在不知不觉中走入强敌区域；请添加缓冲区域或警告。`
          ),
          ref: b.id,
          at: b.points[0]
        })
    }

  // düşman seviyeleri bölgeyle uyuşuyor mu
  if (ctx.paint && ctx.enemyLevels) {
    const ps = ctx.paintSize ?? PAINT_RES
    for (const z of lv) {
      const counts = new Map<number, number>()
      for (let y = 0; y < ps; y += 8)
        for (let x = 0; x < ps; x += 8) {
          const v = ctx.paint[y * ps + x]
          if (v && pointInPolygon({ x: x / (ps - 1), y: y / (ps - 1) }, z.points)) counts.set(v, (counts.get(v) ?? 0) + 1)
        }
      const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      if (!main) continue
      const levels = ctx.enemyLevels(main)
      const out = levels.filter((l) => l < z.minLevel - 3 || (z.maxLevel > 0 && l > z.maxLevel + 3))
      if (out.length)
        issues.push({
          level: 'info',
          text: L(
            `“${z.name}” Sv ${z.minLevel}–${z.maxLevel || '?'} ama “${ctx.regionName?.(main) ?? ''}” bölgesindeki düşmanlar: ${[...new Set(out)].sort((a, b) => a - b).join(', ')}.`,
            `“${z.name}” is Lv ${z.minLevel}–${z.maxLevel || '?'} but enemies in “${ctx.regionName?.(main) ?? ''}” are level ${[...new Set(out)].sort((a, b) => a - b).join(', ')}.`,
            `“${z.name}”的等级范围为 ${z.minLevel}–${z.maxLevel || '?'}，但“${ctx.regionName?.(main) ?? ''}”中的敌人为 ${[...new Set(out)].sort((a, b) => a - b).join(', ')} 级。`
          ),
          ref: z.id,
          at: z.points[0]
        })
    }
  }

  // boyanmamış alan
  if (ctx.paint) {
    let empty = 0
    const ps = ctx.paintSize ?? PAINT_RES
    for (let i = 0; i < ctx.paint.length; i += 7) if (!ctx.paint[i]) empty++
    const ratio = empty / Math.ceil(ctx.paint.length / 7)
    if (ratio > 0.2 && ratio < 1)
      issues.push({
        level: 'info',
        text: L(
          `Haritanın %${Math.round(ratio * 100)} kadarı bir bölgeye boyanmamış (çimen sayılır).`,
          `About ${Math.round(ratio * 100)}% of the map isn’t painted to a region (counted as grass).`,
          `地图约有 ${Math.round(ratio * 100)}% 未绘制到任何区域（按草地处理）。`
        )
      })
    void ps
  }

  for (let s = 0; s < S; s++)
    if (stageLengthM[s] > 0) {
      const min = stageLengthM[s] / RUN_MS / 60
      issues.push({
        level: 'info',
        text: L(
          `${m.stages[s].name}: hikâye yolu ${(stageLengthM[s] / 1000).toFixed(2)} km, koşarak ≈ ${min < 1 ? '<1' : Math.round(min)} dk.`,
          `${m.stages[s].name}: story route ${(stageLengthM[s] / 1000).toFixed(2)} km, ≈ ${min < 1 ? '<1' : Math.round(min)} min running.`,
          `${m.stages[s].name}：故事路线 ${(stageLengthM[s] / 1000).toFixed(2)} km，奔跑 ≈ ${min < 1 ? '<1' : Math.round(min)} 分钟。`
        )
      })
    }
  return { issues, legs, stageLengthM }
}
