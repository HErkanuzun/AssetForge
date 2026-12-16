// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi: palet tabanlı, kare kare animasyonlu sprite belgeleri. Çizim işlemleri, renk azaltma, sprite
// sheet düzeni, Aseprite uyumlu JSON ve hareketli GIF kodlayıcı. Saf TypeScript (arayüz, ana süreç ve testler).
import type { PixelDoc, PixelTag, TagDirection } from './types'
import { newId } from './design'
import { L } from './i18n'

export const PIXEL_MIN = 4
export const PIXEL_MAX = 256
export const MAX_FRAMES = 64
export const MAX_COLORS = 64
export const PIXEL_SIZES = [16, 24, 32, 48, 64, 96, 128]

export interface PixelPalette {
  id: string
  name: string
  colors: string[]
}

export const PALETTES: PixelPalette[] = [
  {
    id: 'pico8',
    name: 'PICO-8',
    colors: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa']
  },
  {
    id: 'sweetie16',
    name: 'Sweetie 16',
    colors: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57']
  },
  {
    id: 'endesga32',
    name: 'Endesga 32',
    colors: [
      '#be4a2f',
      '#d77643',
      '#ead4aa',
      '#e4a672',
      '#b86f50',
      '#733e39',
      '#3e2731',
      '#a22633',
      '#e43b44',
      '#f77622',
      '#feae34',
      '#fee761',
      '#63c74d',
      '#3e8948',
      '#265c42',
      '#193c3e',
      '#124e89',
      '#0099db',
      '#2ce8f5',
      '#ffffff',
      '#c0cbdc',
      '#8b9bb4',
      '#5a6988',
      '#3a4466',
      '#262b44',
      '#181425',
      '#ff0044',
      '#68386c',
      '#b55088',
      '#f6757a',
      '#e8b796',
      '#c28569'
    ]
  },
  { id: 'gameboy', name: 'Game Boy', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  { id: 'mono', name: L('Siyah beyaz', 'Black and white', '黑白'), colors: ['#000000', '#555555', '#aaaaaa', '#ffffff'] }
]

const HEX = /^#[0-9a-f]{6}$/i
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------------------------------------------------------------------------
// Kare verisi: her piksel bir bayt; 0 saydam, k (1…n) paletin k-1. rengi. Kayıtta RLE + base64.

function toB64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
function fromB64(s: string): Uint8Array {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function encodeFrame(data: Uint8Array): string {
  const runs: number[] = []
  for (let i = 0; i < data.length;) {
    const v = data[i]
    let n = 1
    while (i + n < data.length && data[i + n] === v && n < 255) n++
    runs.push(n, v)
    i += n
  }
  return toB64(Uint8Array.from(runs))
}

export function decodeFrame(s: unknown, size: number, colors: number): Uint8Array {
  const out = new Uint8Array(size)
  if (typeof s !== 'string' || !s) return out
  let runs: Uint8Array
  try {
    runs = fromB64(s)
  } catch {
    return out
  }
  let o = 0
  for (let i = 0; i + 1 < runs.length && o < size; i += 2) {
    const v = runs[i + 1] <= colors ? runs[i + 1] : 0
    const e = Math.min(size, o + runs[i])
    out.fill(v, o, e)
    o = e
  }
  return out
}

export function normalizePalette(v: unknown): string[] {
  const out: string[] = []
  if (Array.isArray(v)) for (const c of v) if (typeof c === 'string' && HEX.test(c.trim()) && out.length < MAX_COLORS) out.push(c.trim().toLowerCase())
  return out.length ? out : [...PALETTES[0].colors]
}

export function normalizePixelDoc(v: unknown): PixelDoc {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const dim = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? clamp(Math.round(x), PIXEL_MIN, PIXEL_MAX) : 32)
  const w = dim(r.w)
  const h = dim(r.h)
  const palette = normalizePalette(r.palette)
  const frames = (Array.isArray(r.frames) ? r.frames.slice(0, MAX_FRAMES) : []).map((f) => encodeFrame(decodeFrame(f, w * h, palette.length)))
  const n = frames.length || 1
  const durations = normalizeDurations(r.durations, n)
  const tags = normalizeTags(r.tags, n)
  return {
    id: typeof r.id === 'string' && /^[\w-]{1,80}$/.test(r.id) ? r.id : newId('px'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : L('Sprite', 'Sprite', '精灵图'),
    w,
    h,
    palette,
    frames: frames.length ? frames : [encodeFrame(new Uint8Array(w * h))],
    fps: typeof r.fps === 'number' && Number.isFinite(r.fps) ? clamp(Math.round(r.fps), 1, 30) : 8,
    ...(durations ? { durations } : {}),
    ...(tags ? { tags } : {}),
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export function newPixelDoc(name: string, w: number, h: number, palette: string[]): PixelDoc {
  return normalizePixelDoc({ name, w, h, palette, frames: [], fps: 8, at: Date.now() })
}

// ---------------------------------------------------------------------------
// Kare süreleri ve animasyon etiketleri

export const TAG_DIRECTIONS: TagDirection[] = ['forward', 'reverse', 'pingpong']

export const MIN_MS = 10
export const MAX_MS = 5000
export const MAX_TAGS = 32

/** Kare süresi (ms); 0 ya da eksikse belgenin FPS'i */
export function frameMs(durations: number[] | undefined, i: number, fps: number): number {
  const d = durations?.[i]
  return d && d > 0 ? d : Math.round(1000 / Math.max(1, fps))
}

export function normalizeDurations(v: unknown, n: number): number[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = Array.from({ length: n }, (_, i) => {
    const d = v[i]
    return typeof d === 'number' && Number.isFinite(d) && d > 0 ? clamp(Math.round(d), MIN_MS, MAX_MS) : 0
  })
  return out.some((d) => d > 0) ? out : undefined
}

export function normalizeTags(v: unknown, n: number): PixelTag[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: PixelTag[] = []
  for (const t of v) {
    if (!t || typeof t !== 'object' || out.length >= MAX_TAGS) continue
    const r = t as Record<string, unknown>
    const name =
      typeof r.name === 'string'
        ? r.name
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .trim()
            .slice(0, 40)
        : ''
    const a = typeof r.from === 'number' && Number.isFinite(r.from) ? Math.round(r.from) : -1
    const b = typeof r.to === 'number' && Number.isFinite(r.to) ? Math.round(r.to) : -1
    if (!name || a < 0 || b < a || b >= n) continue
    out.push({ name, from: a, to: b, dir: TAG_DIRECTIONS.includes(r.dir as TagDirection) ? (r.dir as TagDirection) : 'forward' })
  }
  return out.length ? out : undefined
}

/**
 * Zaman çizelgesinde kare ekleme/silme: süreler karelerle birlikte kayar, etiket aralıkları yeni dizine göre
 * genişler, daralır ya da (bütün kareleri silinince) düşer.
 */
export function spliceTimeline(
  t: { n: number; durations?: number[]; tags?: PixelTag[] },
  at: number,
  remove: number,
  insert: number,
  insertMs: number[] = []
): { durations?: number[]; tags?: PixelTag[] } {
  const d = Array.from({ length: t.n }, (_, i) => t.durations?.[i] ?? 0)
  d.splice(at, remove, ...Array.from({ length: insert }, (_, i) => insertMs[i] ?? 0))
  const n = t.n - remove + insert
  const map = (i: number, end: boolean): number => {
    if (i < at) return i
    if (i >= at + remove) return i - remove + insert
    // Silinen kare: başlangıç ileri, bitiş geri kayar
    return end ? at - 1 : at + insert
  }
  const tags: PixelTag[] = []
  for (const g of t.tags ?? []) {
    let from = map(g.from, false)
    let to = map(g.to, true)
    // Etiketin hemen sonuna eklenen kareler etikete katılır (ör. yürüyüşe yeni kare)
    if (insert && !remove && at === g.to + 1) to += insert
    from = Math.max(0, from)
    to = Math.min(n - 1, to)
    if (to >= from) tags.push({ ...g, from, to })
  }
  return { durations: normalizeDurations(d, n), tags: tags.length ? tags : undefined }
}

/** Oynatma sırası: etiketin yönüne göre kare dizinleri (pingpong uçları tekrarlamaz) */
export function playOrder(n: number, tag?: PixelTag | null): number[] {
  const a = tag ? clamp(tag.from, 0, n - 1) : 0
  const b = tag ? clamp(tag.to, a, n - 1) : n - 1
  const fwd = Array.from({ length: b - a + 1 }, (_, i) => a + i)
  if (!tag || tag.dir === 'forward') return fwd
  if (tag.dir === 'reverse') return fwd.reverse()
  return fwd.length > 2 ? [...fwd, ...fwd.slice(1, -1).reverse()] : fwd
}

// ---------------------------------------------------------------------------
// Çizim

export interface Canvas {
  w: number
  h: number
  data: Uint8Array
}

export function setPx(c: Canvas, x: number, y: number, v: number, mirror = false): void {
  if (x >= 0 && y >= 0 && x < c.w && y < c.h) c.data[y * c.w + x] = v
  if (mirror) {
    const mx = c.w - 1 - x
    if (mx >= 0 && y >= 0 && mx < c.w && y < c.h) c.data[y * c.w + mx] = v
  }
}

/** Bresenham çizgisi */
export function line(c: Canvas, x0: number, y0: number, x1: number, y1: number, v: number, mirror = false): void {
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (let i = 0; i < 4 * PIXEL_MAX; i++) {
    setPx(c, x0, y0, v, mirror)
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
  }
}

export function rect(c: Canvas, x0: number, y0: number, x1: number, y1: number, v: number, filled: boolean, mirror = false): void {
  const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0]
  const [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0]
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (filled || x === ax || x === bx || y === ay || y === by) setPx(c, x, y, v, mirror)
}

/** Bitişik aynı renkli alanı doldurur (4 yön) */
export function fill(c: Canvas, x: number, y: number, v: number): void {
  if (x < 0 || y < 0 || x >= c.w || y >= c.h) return
  const from = c.data[y * c.w + x]
  if (from === v) return
  const stack = [y * c.w + x]
  while (stack.length) {
    const i = stack.pop()!
    if (c.data[i] !== from) continue
    c.data[i] = v
    const px = i % c.w
    if (px > 0) stack.push(i - 1)
    if (px < c.w - 1) stack.push(i + 1)
    if (i >= c.w) stack.push(i - c.w)
    if (i < c.w * (c.h - 1)) stack.push(i + c.w)
  }
}

/** Kareyi kaydırır (kenardan taşan karşıdan girer) */
export function shift(src: Uint8Array, w: number, h: number, dx: number, dy: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = (((x - dx) % w) + w) % w
      const sy = (((y - dy) % h) + h) % h
      out[y * w + x] = src[sy * w + sx]
    }
  return out
}

export function flipX(src: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = src[y * w + (w - 1 - x)]
  return out
}

// ---------------------------------------------------------------------------
// Renk

export function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const rgbHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')

/** Algısal ağırlıklı uzaklık (kırmızı-mavi düzeltmeli) */
function dist(a: [number, number, number], b: [number, number, number]): number {
  const rm = (a[0] + b[0]) / 2
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db
}

export function nearest(rgb: [number, number, number], pal: [number, number, number][]): number {
  let best = 0
  let bd = Infinity
  for (let i = 0; i < pal.length; i++) {
    const d = dist(rgb, pal[i])
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best
}

/** RGBA görüntüden k renkli palet (k-ortalama, en sık renklerle başlar) */
export function paletteFrom(rgba: Uint8ClampedArray | Uint8Array, k: number): string[] {
  const counts = new Map<number, number>()
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    const key = ((rgba[i] >> 2) << 12) | ((rgba[i + 1] >> 2) << 6) | (rgba[i + 2] >> 2)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const keys = [...counts.entries()].sort((a, b) => b[1] - a[1])
  if (!keys.length) return ['#000000']
  const pts = keys.map(([key, n]) => ({ c: [((key >> 12) & 63) * 4 + 2, ((key >> 6) & 63) * 4 + 2, (key & 63) * 4 + 2] as [number, number, number], n }))
  // Başlangıç: en sık renkten başlayıp birbirinden uzak olanları seç
  const cent: [number, number, number][] = [pts[0].c]
  while (cent.length < Math.min(k, pts.length)) {
    let far = pts[0]
    let fd = -1
    let raw = 0
    for (const p of pts.slice(0, 600)) {
      const d0 = Math.min(...cent.map((c) => dist(c, p.c)))
      const d = d0 * Math.sqrt(p.n)
      if (d > fd) {
        fd = d
        far = p
        raw = d0
      }
    }
    // Neredeyse aynı tonları (kenar yumuşatma ara renkleri) ayrı renk sayma
    if (fd <= 0 || raw < 1600) break
    cent.push([...far.c])
  }
  for (let it = 0; it < 10; it++) {
    const acc = cent.map(() => [0, 0, 0, 0])
    for (const p of pts) {
      const j = nearest(p.c, cent)
      acc[j][0] += p.c[0] * p.n
      acc[j][1] += p.c[1] * p.n
      acc[j][2] += p.c[2] * p.n
      acc[j][3] += p.n
    }
    for (let j = 0; j < cent.length; j++) if (acc[j][3]) cent[j] = [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]]
  }
  return [...new Set(cent.map((c) => rgbHex(c[0], c[1], c[2])))]
}

/** RGBA → palet indeksleri (yarı saydam altı saydam olur) */
export function quantize(rgba: Uint8ClampedArray | Uint8Array, palette: string[]): Uint8Array {
  const pal = palette.map(hexRgb)
  const out = new Uint8Array(rgba.length / 4)
  const cache = new Map<number, number>()
  for (let i = 0; i < out.length; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2]
    let v = cache.get(key)
    if (v === undefined) {
      v = nearest([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], pal) + 1
      cache.set(key, v)
    }
    out[i] = v
  }
  return out
}

/** Paleti değiştirince pikselleri yeni paletin en yakın rengine taşır */
export function remap(data: Uint8Array, from: string[], to: string[]): Uint8Array {
  const pal = to.map(hexRgb)
  const map = [0, ...from.map((c) => nearest(hexRgb(c), pal) + 1)]
  return data.map((v) => map[v] ?? 0)
}

/** Paletten k. rengi (0 tabanlı) siler: o renkli pikseller en yakın kalan renge geçer, sonraki indeksler kayar */
export function removeColor(data: Uint8Array, palette: string[], k: number): { data: Uint8Array; palette: string[] } {
  const rest = palette.filter((_, i) => i !== k)
  if (!rest.length) return { data, palette }
  const target = nearest(hexRgb(palette[k]), rest.map(hexRgb)) + 1
  return { data: data.map((v) => (v === k + 1 ? target : v > k + 1 ? v - 1 : v)), palette: rest }
}

/** Kareyi RGBA'ya çevirir; ölçek tam sayı (en yakın komşu) */
export function frameRgba(data: Uint8Array, w: number, h: number, palette: string[], scale = 1): Uint8ClampedArray {
  const pal = palette.map(hexRgb)
  const W = w * scale
  const out = new Uint8ClampedArray(W * h * scale * 4)
  for (let y = 0; y < h * scale; y++)
    for (let x = 0; x < W; x++) {
      const v = data[Math.floor(y / scale) * w + Math.floor(x / scale)]
      if (!v) continue
      const c = pal[v - 1]
      if (!c) continue
      const i = (y * W + x) * 4
      out[i] = c[0]
      out[i + 1] = c[1]
      out[i + 2] = c[2]
      out[i + 3] = 255
    }
  return out
}

// ---------------------------------------------------------------------------
// Sprite sheet

export interface SheetLayout {
  cols: number
  rows: number
  width: number
  height: number
  rects: { x: number; y: number; w: number; h: number }[]
}

export function sheetLayout(n: number, w: number, h: number, scale: number, grid: boolean): SheetLayout {
  const cols = grid ? Math.ceil(Math.sqrt(n)) : n
  const rows = Math.ceil(n / cols)
  const fw = w * scale
  const fh = h * scale
  return { cols, rows, width: cols * fw, height: rows * fh, rects: Array.from({ length: n }, (_, i) => ({ x: (i % cols) * fw, y: Math.floor(i / cols) * fh, w: fw, h: fh })) }
}

export function sheetRgba(frames: Uint8Array[], doc: { w: number; h: number; palette: string[] }, scale: number, grid: boolean): { layout: SheetLayout; rgba: Uint8ClampedArray } {
  const layout = sheetLayout(frames.length, doc.w, doc.h, scale, grid)
  const rgba = new Uint8ClampedArray(layout.width * layout.height * 4)
  frames.forEach((f, i) => {
    const px = frameRgba(f, doc.w, doc.h, doc.palette, scale)
    const r = layout.rects[i]
    for (let y = 0; y < r.h; y++) rgba.set(px.subarray(y * r.w * 4, (y + 1) * r.w * 4), ((r.y + y) * layout.width + r.x) * 4)
  })
  return { layout, rgba }
}

/** Aseprite "array" biçiminde JSON (Godot, Phaser, Unity içe aktarıcıları okur); kare süreleri ve etiketlerle */
export function sheetJson(name: string, image: string, layout: SheetLayout, fps: number, scale: number, durations?: number[], tags?: PixelTag[]) {
  const frameTags = tags?.length
    ? tags.filter((t) => t.to < layout.rects.length).map((t) => ({ name: t.name, from: t.from, to: t.to, direction: t.dir }))
    : [{ name, from: 0, to: layout.rects.length - 1, direction: 'forward' }]
  return {
    frames: layout.rects.map((r, i) => ({
      filename: `${name} ${i}`,
      frame: r,
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h },
      sourceSize: { w: r.w, h: r.h },
      duration: frameMs(durations, i, fps)
    })),
    meta: {
      app: 'AssetForge Pixel Studio',
      version: '1',
      image,
      format: 'RGBA8888',
      size: { w: layout.width, h: layout.height },
      scale: String(scale),
      frameTags
    }
  }
}

// ---------------------------------------------------------------------------
// Hareketli GIF (GIF89a, LZW). İndeks 0 saydam.

function lzw(minCode: number, data: Uint8Array): number[] {
  const clear = 1 << minCode
  const eoi = clear + 1
  let size = minCode + 1
  let next = eoi + 1
  let dict = new Map<number, number>()
  const out: number[] = []
  let acc = 0
  let bits = 0
  const write = (code: number) => {
    acc |= code << bits
    bits += size
    while (bits >= 8) {
      out.push(acc & 255)
      acc >>>= 8
      bits -= 8
    }
  }
  const emit = (code: number) => {
    write(code)
    if (next === 1 << size && size < 12) size++
  }
  write(clear)
  let prefix = data[0]
  for (let i = 1; i < data.length; i++) {
    const k = data[i]
    const key = (prefix << 8) | k
    const hit = dict.get(key)
    if (hit !== undefined) {
      prefix = hit
      continue
    }
    emit(prefix)
    if (next < 4096) dict.set(key, next++)
    else {
      write(clear)
      dict = new Map()
      size = minCode + 1
      next = eoi + 1
    }
    prefix = k
  }
  emit(prefix)
  write(eoi)
  if (bits > 0) out.push(acc & 255)
  return out
}

export function encodeGif(frames: Uint8Array[], w: number, h: number, palette: string[], fps: number, scale = 1, durations?: number[]): Uint8Array {
  const n = palette.length + 1
  let bits = 1
  while (1 << bits < n) bits++
  const minCode = Math.max(2, bits)
  const W = w * scale
  const H = h * scale
  const b: number[] = []
  const u16 = (v: number) => b.push(v & 255, (v >> 8) & 255)
  for (const ch of 'GIF89a') b.push(ch.charCodeAt(0))
  u16(W)
  u16(H)
  b.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0)
  for (let i = 0; i < 1 << bits; i++) {
    const c = i === 0 || i > palette.length ? [0, 0, 0] : hexRgb(palette[i - 1])
    b.push(c[0], c[1], c[2])
  }
  // Sonsuz döngü
  b.push(0x21, 0xff, 0x0b)
  for (const ch of 'NETSCAPE2.0') b.push(ch.charCodeAt(0))
  b.push(0x03, 0x01, 0x00, 0x00, 0x00)
  for (const [fi, f] of frames.entries()) {
    // Grafik denetimi: önceki kareyi sil (2), saydam indeks 0; gecikme yüzde bir saniye
    b.push(0x21, 0xf9, 0x04, (2 << 2) | 1)
    u16(Math.max(2, Math.round(frameMs(durations, fi, fps) / 10)))
    b.push(0, 0)
    b.push(0x2c)
    u16(0)
    u16(0)
    u16(W)
    u16(H)
    b.push(0)
    let px = f
    if (scale > 1) {
      px = new Uint8Array(W * H)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = f[Math.floor(y / scale) * w + Math.floor(x / scale)]
    }
    b.push(minCode)
    const data = lzw(minCode, px)
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.slice(i, i + 255)
      b.push(chunk.length, ...chunk)
    }
    b.push(0)
  }
  b.push(0x3b)
  return Uint8Array.from(b)
}

// ---------------------------------------------------------------------------
// Yapay zekâ: tariften palet

export interface PaletteAiRequest {
  project: import('./types').Project
  engine: import('./aiFill').AiEngine
  prompt: string
  count: number
}
export interface PaletteAiResult {
  name: string
  colors: string[]
  note: string
  usd: number
}
