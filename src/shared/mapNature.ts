// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası — su akışı: çukur doldurma (öncelikli taşma), tıklanan kaynaktan yokuş aşağı nehir izi, akış
// birikimiyle araziden otomatik nehirler. Nehir bir çukura düşerse çukur göl olur, nehir göl taşınca devam eder.
import type { MapPoint } from './types'
import { downsample, simplify, type HeightGrid } from './mapRaster'

/** Akış hesabı bu kenardan büyük ızgarada küçültülerek yapılır */
const FLOW_GRID = 257

const DX = [1, -1, 0, 0, 1, 1, -1, -1]
const DY = [0, 0, 1, -1, 1, -1, 1, -1]
const DD = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2]

/** Anahtarı küçük olan önce çıkar (ikili yığın) */
class MinHeap {
  private k: Float64Array
  private v: Int32Array
  size = 0
  constructor(cap: number) {
    this.k = new Float64Array(cap)
    this.v = new Int32Array(cap)
  }
  push(key: number, val: number): void {
    let i = this.size++
    if (i >= this.k.length) {
      const k = new Float64Array(this.k.length * 2)
      const v = new Int32Array(this.v.length * 2)
      k.set(this.k)
      v.set(this.v)
      this.k = k
      this.v = v
    }
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.k[p] <= key) break
      this.k[i] = this.k[p]
      this.v[i] = this.v[p]
      i = p
    }
    this.k[i] = key
    this.v[i] = val
  }
  pop(): number {
    const top = this.v[0]
    const key = this.k[--this.size]
    const val = this.v[this.size]
    let i = 0
    for (;;) {
      let c = 2 * i + 1
      if (c >= this.size) break
      if (c + 1 < this.size && this.k[c + 1] < this.k[c]) c++
      if (this.k[c] >= key) break
      this.k[i] = this.k[c]
      this.v[i] = this.v[c]
      i = c
    }
    this.k[i] = key
    this.v[i] = val
    return top
  }
}

export interface FlowField {
  /** Verilen asıl ızgara: göllerin kapladığı alan bunda ölçülür (Unreal'a giden çözünürlükle tutarlı) */
  src: HeightGrid
  n: number
  /** Çalışma ızgarasının yüksekliği (0-1) */
  h: Float32Array
  /** Çukurları doldurulmuş yükseklik: her hücreden kenara ya da suya inen yol vardır */
  f: Float64Array
  /** Suyun bittiği hücreler: harita kenarı, deniz, göl / nehir */
  sink: Uint8Array
  /** Akış yönü: suyun aktığı komşu hücre (sink'te -1) */
  down: Int32Array
}

/**
 * Akış alanı. Öncelikli taşma (Barnes 2014, ε ile): kenardan ve sudan başlayıp içeri doğru yayılır; çukurlar taşma
 * seviyesine dolar, düzlükler çok hafif eğim kazanır. Su derinliği (m) verilirse 0.3 m'den derin hücreler varış yeridir.
 */
export function flowField(g: HeightGrid, sea01?: number, water?: Float32Array): FlowField {
  const work = g.res > FLOW_GRID ? downsample(g, FLOW_GRID) : g
  const n = work.res
  const h = work.h
  const N = n * n
  const wet = new Uint8Array(N)
  if (water && water.length === g.res * g.res) {
    const s = (g.res - 1) / (n - 1)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (water[Math.round(y * s) * g.res + Math.round(x * s)] > 0.3) wet[y * n + x] = 1
  }
  const f = new Float64Array(N)
  const sink = new Uint8Array(N)
  const done = new Uint8Array(N)
  const heap = new MinHeap(N)
  for (let i = 0; i < N; i++) {
    const x = i % n
    const y = (i / n) | 0
    if (x === 0 || y === 0 || x === n - 1 || y === n - 1 || wet[i] || (sea01 !== undefined && h[i] < sea01)) {
      sink[i] = 1
      done[i] = 1
      f[i] = h[i]
      heap.push(f[i], i)
    }
  }
  const eps = 2e-7
  while (heap.size) {
    const i = heap.pop()
    const x = i % n
    const y = (i / n) | 0
    for (let d = 0; d < 8; d++) {
      const xx = x + DX[d]
      const yy = y + DY[d]
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
      const j = yy * n + xx
      if (done[j]) continue
      done[j] = 1
      f[j] = Math.max(h[j], f[i] + eps)
      heap.push(f[j], j)
    }
  }
  const down = new Int32Array(N).fill(-1)
  for (let i = 0; i < N; i++) {
    if (sink[i]) continue
    const x = i % n
    const y = (i / n) | 0
    let best = -1
    let bs = 0
    for (let d = 0; d < 8; d++) {
      const xx = x + DX[d]
      const yy = y + DY[d]
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
      const j = yy * n + xx
      const sl = (f[i] - f[j]) / DD[d]
      if (sl > bs) {
        bs = sl
        best = j
      }
    }
    down[i] = best
  }
  return { src: g, n, h, f, sink, down }
}

export interface FlowRivers {
  rivers: { points: MapPoint[]; width: number; depth: number }[]
  /** Nehrin düştüğü çukurlar: göl (seviye m) */
  lakes: { x: number; y: number; level: number }[]
}

/** Akış hücresinin asıl ızgaradaki en alçak hücresi (göl tohumu) */
function srcCell(ff: FlowField, cell: number): number {
  const { src, n } = ff
  const r = src.res
  const s = (r - 1) / (n - 1)
  const cx = Math.round((cell % n) * s)
  const cy = Math.round(((cell / n) | 0) * s)
  const R = Math.max(1, Math.ceil(s))
  let best = cy * r + cx
  for (let y = Math.max(0, cy - R); y <= Math.min(r - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(r - 1, cx + R); x++) if (src.h[y * r + x] < src.h[best]) best = y * r + x
  return best
}

/** Göl alanı: asıl ızgarada tohumdan seviyenin altındaki bitişik hücre sayısı (en fazla limit + 1); lakeCells ile aynı komşuluk */
function poolArea(src: HeightGrid, seed: number, level01: number, limit: number): number {
  const n = src.res
  const h = src.h
  if (h[seed] >= level01) return 0
  const seen = new Uint8Array(n * n)
  const stack = [seed]
  seen[seed] = 1
  let count = 0
  while (stack.length && count <= limit) {
    const i = stack.pop()!
    count++
    const x = i % n
    const y = (i / n) | 0
    for (let d = 0; d < 4; d++) {
      const xx = x + DX[d]
      const yy = y + DY[d]
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
      const j = yy * n + xx
      if (seen[j] || h[j] >= level01) continue
      seen[j] = 1
      stack.push(j)
    }
  }
  return count
}

/** Göl seviyesi (m): alan sınırı aşılıyorsa sığacağı en yüksek seviyeye iner */
function poolLevel(src: HeightGrid, seed: number, want: number, heightM: number, maxCells: number): number {
  if (poolArea(src, seed, want / heightM, maxCells) <= maxCells) return want
  let lo = src.h[seed] * heightM
  let hi = want
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2
    if (poolArea(src, seed, mid / heightM, maxCells) > maxCells) hi = mid
    else lo = mid
  }
  return lo
}

/**
 * Hücre yolunu nehir parçalarına ve göllere ayırır. Sığ çukurları nehir oyup geçer; derin çukur (≥ minLakeM) göl
 * olur: nehir göle girer, gölün taştığı yerden devam eder. Göl haritanın %2.5'inden büyük ya da maxLakeM'den derin
 * olacaksa alçak tutulur; o zaman taşmaz ve nehir gölde biter.
 */
function splitAtPools(ff: FlowField, cells: number[], heightM: number, o: { maxLakeM: number; minLakeM: number; lakeShare: number }, width: number, depth: number): FlowRivers {
  const { n, h, f } = ff
  const pt = (i: number): MapPoint => ({ x: (i % n) / (n - 1), y: ((i / n) | 0) / (n - 1) })
  const out: FlowRivers = { rivers: [], lakes: [] }
  const push = (seg: number[]) => {
    if (seg.length < 4) return
    const line = simplify(seg.map(pt), 0.7 / (n - 1))
    out.rivers.push({ points: line, width, depth })
  }
  const maxCells = Math.round(ff.src.res * ff.src.res * o.lakeShare)
  let seg: number[] = []
  let i = 0
  while (i < cells.length) {
    const c = cells[i]
    if ((f[c] - h[c]) * heightM < 0.5) {
      seg.push(c)
      i++
      continue
    }
    // çukur boyunca ilerle, en derin hücreyi bul
    let j = i
    let best = c
    let bd = 0
    while (j < cells.length && (f[cells[j]] - h[cells[j]]) * heightM >= 0.5) {
      const dd = (f[cells[j]] - h[cells[j]]) * heightM
      if (dd > bd) {
        bd = dd
        best = cells[j]
      }
      j++
    }
    if (bd < o.minLakeM) {
      for (let k = i; k < j; k++) seg.push(cells[k])
      i = j
      continue
    }
    seg.push(c)
    push(seg)
    seg = []
    const seed = srcCell(ff, best)
    const r = ff.src.res
    const spill = f[best] * heightM - 0.15
    const bottom = ff.src.h[seed] * heightM
    const level = poolLevel(ff.src, seed, Math.min(spill, bottom + o.maxLakeM), heightM, maxCells)
    if (level - bottom >= 1) out.lakes.push({ x: (seed % r) / (r - 1), y: ((seed / r) | 0) / (r - 1), level: Math.floor(level * 10) / 10 })
    // göl taşmıyorsa nehir burada biter
    if (level < spill - 0.5) return out
    i = j
  }
  push(seg)
  return out
}

/** Göl sınırları: en derin (m), göl sayılacak en sığ çukur (m) ve haritanın en fazla ne kadarını kaplayabileceği */
export interface LakeLimits {
  maxLakeM?: number
  minLakeM?: number
  lakeShare?: number
}
const lakeLimits = (heightM: number, o: LakeLimits) => ({
  maxLakeM: o.maxLakeM ?? Math.max(4, heightM * 0.06),
  minLakeM: o.minLakeM ?? Math.max(3, heightM * 0.025),
  lakeShare: Math.min(0.4, Math.max(0.002, o.lakeShare ?? 0.025))
})

/**
 * Tıklanan kaynaktan yokuş aşağı: su en dik inişi izler; çukurlar göl olur, nehir harita kenarına, denize ya da var
 * olan suya varınca biter. Kaynak zaten sudaysa null.
 */
export function traceRiver(g: HeightGrid, from: MapPoint, o: { heightM: number; seaM?: number; water?: Float32Array; width?: number; depth?: number } & LakeLimits): FlowRivers | null {
  const ff = flowField(g, o.seaM !== undefined ? o.seaM / o.heightM : undefined, o.water)
  const n = ff.n
  let cur = Math.round(Math.min(1, Math.max(0, from.y)) * (n - 1)) * n + Math.round(Math.min(1, Math.max(0, from.x)) * (n - 1))
  if (ff.sink[cur]) return null
  const cells = [cur]
  for (let k = 0; k < n * n && !ff.sink[cur] && ff.down[cur] >= 0; k++) {
    cur = ff.down[cur]
    cells.push(cur)
  }
  if (cells.length < 4) return null
  return splitAtPools(ff, cells, o.heightM, lakeLimits(o.heightM, o), o.width ?? 10, o.depth ?? 2)
}

/**
 * Araziden nehirler: her hücreye bir damla yağar, akış yönünde toplanır (akış birikimi). En çok suyun döküldüğü
 * ağızlardan yukarı, en büyük kolu izleyerek ana kollar çıkarılır. Genişlik, nehrin topladığı alana göre.
 */
export function autoRivers(g: HeightGrid, o: { sizeM: number; heightM: number; seaM?: number; count?: number } & LakeLimits): FlowRivers {
  const ff = flowField(g, o.seaM !== undefined ? o.seaM / o.heightM : undefined)
  const { n, f, sink, down } = ff
  const N = n * n
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => f[b] - f[a])
  const acc = new Float32Array(N).fill(1)
  for (const i of order) if (!sink[i] && down[i] >= 0) acc[down[i]] += acc[i]
  // ağızlar: suyu bir sink'e döken hücreler
  const mouths: number[] = []
  for (let i = 0; i < N; i++) if (!sink[i] && down[i] >= 0 && sink[down[i]]) mouths.push(i)
  mouths.sort((a, b) => acc[b] - acc[a])
  const minAcc = N * 0.004
  const minLen = 0.22 * (n - 1)
  const taken = new Uint8Array(N)
  const want = o.count ?? 3
  const out: FlowRivers = { rivers: [], lakes: [] }
  // yukarı komşular
  const ups = (i: number): number[] => {
    const x = i % n
    const y = (i / n) | 0
    const r: number[] = []
    for (let d = 0; d < 8; d++) {
      const xx = x + DX[d]
      const yy = y + DY[d]
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
      const j = yy * n + xx
      if (down[j] === i) r.push(j)
    }
    return r
  }
  let rivers = 0
  for (const m of mouths) {
    if (rivers >= want || acc[m] < minAcc * 4) break
    if (taken[m]) continue
    const path = [m]
    let cur = m
    for (;;) {
      const u = ups(cur)
      let best = -1
      for (const j of u) if (best < 0 || acc[j] > acc[best]) best = j
      if (best < 0 || acc[best] < minAcc || taken[best]) break
      path.push(best)
      cur = best
    }
    if (path.length < minLen) continue
    // yakın yeni nehir olmasın
    const R = Math.max(3, Math.round(n / 40))
    for (const c of path) {
      const x = c % n
      const y = (c / n) | 0
      for (let yy = Math.max(0, y - R); yy <= Math.min(n - 1, y + R); yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(n - 1, x + R); xx++) taken[yy * n + xx] = 1
    }
    path.reverse()
    const share = Math.sqrt(acc[m] / N)
    const width = Math.round(Math.min(60, Math.max(6, share * o.sizeM * 0.03)))
    const depth = Math.round(Math.min(6, Math.max(1.5, width * 0.15)) * 2) / 2
    const r = splitAtPools(ff, path, o.heightM, lakeLimits(o.heightM, o), width, depth)
    out.rivers.push(...r.rivers)
    out.lakes.push(...r.lakes)
    rivers++
  }
  return out
}

/**
 * Nehre bağlı olmayan göller: arazinin kapalı çukurları taşma seviyesine dek dolar, en genişleri kalır. Var olan göllere
 * (except) ve birbirine yakın olanlar atlanır.
 */
export function autoLakes(g: HeightGrid, o: { heightM: number; seaM?: number; count: number; except?: MapPoint[] } & LakeLimits): FlowRivers['lakes'] {
  const ff = flowField(g, o.seaM !== undefined ? o.seaM / o.heightM : undefined)
  const { n, h, f } = ff
  const lim = lakeLimits(o.heightM, o)
  const maxCells = Math.round(g.res * g.res * lim.lakeShare)
  const deep = (i: number) => (f[i] - h[i]) * o.heightM
  const seen = new Uint8Array(n * n)
  const pools: { cell: number; size: number }[] = []
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || deep(s) < 1) continue
    const stack = [s]
    seen[s] = 1
    let best = s
    let size = 0
    while (stack.length) {
      const i = stack.pop()!
      size++
      if (deep(i) > deep(best)) best = i
      const x = i % n
      const y = (i / n) | 0
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d]
        const yy = y + DY[d]
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
        const j = yy * n + xx
        if (seen[j] || deep(j) < 1) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    if (deep(best) >= lim.minLakeM) pools.push({ cell: best, size })
  }
  pools.sort((a, b) => b.size - a.size)
  const out: FlowRivers['lakes'] = []
  const near = (p: MapPoint) => [...(o.except ?? []), ...out].some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.05)
  const r = g.res
  for (const p of pools) {
    if (out.length >= o.count) break
    const seed = srcCell(ff, p.cell)
    const at = { x: (seed % r) / (r - 1), y: ((seed / r) | 0) / (r - 1) }
    if (near(at)) continue
    const bottom = g.h[seed] * o.heightM
    const level = poolLevel(g, seed, Math.min(f[p.cell] * o.heightM - 0.15, bottom + lim.maxLakeM), o.heightM, maxCells)
    if (level - bottom >= 1) out.push({ ...at, level: Math.floor(level * 10) / 10 })
  }
  return out
}
