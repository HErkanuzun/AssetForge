// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi üretim teknikleri: görseli piksel ızgarasına indirme (baskın renk / ortalama / en yakın), zemin
// temizleme, düzenli (Bayer) ve Floyd–Steinberg dithering, dış ve iç kontur, tek piksel gürültü temizliği,
// pixel-perfect kalem, dama fırçası, gölgelendirme fırçası, ton kaydırmalı renk rampası, tuval boyutu ve piksel
// yoğunluğu değişimi, animasyon üreticileri (nefes, zıplama, vuruş parlaması, renk döngüsü). Saf TypeScript:
// arayüz, ana süreç ve testler kullanır.
import { hexRgb, nearest, paletteFrom, rgbHex, type Canvas } from './pixel'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------------------------------------------------------------------------
// Görselden piksel ızgarasına

export type DownsampleMethod = 'mode' | 'average' | 'nearest'

export interface Rgba {
  w: number
  h: number
  data: Uint8ClampedArray
}

/** Görseli (en-boy oranını koruyarak) w×h ızgaraya sığdırırken kullanılacak kutu */
export function fitBox(sw: number, sh: number, w: number, h: number, margin = 0): { x: number; y: number; w: number; h: number } {
  const aw = Math.max(1, w - 2 * margin)
  const ah = Math.max(1, h - 2 * margin)
  const k = Math.min(aw / sw, ah / sh)
  const bw = clamp(Math.round(sw * k), 1, aw)
  const bh = clamp(Math.round(sh * k), 1, ah)
  return { x: Math.floor((w - bw) / 2), y: Math.floor((h - bh) / 2), w: bw, h: bh }
}

/**
 * Büyük bir görseli küçük bir piksel ızgarasına indirir. "mode" her hücrenin en sık rengini alır: yapay zekâ
 * görsellerindeki kenar yumuşatmayı ve gürültüyü atar, düz renk alanları korur. "average" kutu ortalaması (yumuşak
 * geçişler), "nearest" hücrenin ortasından örnek alır (zaten piksel sanatı olan büyütülmüş görseller için).
 */
export function downsample(src: Rgba, w: number, h: number, method: DownsampleMethod = 'mode', margin = 0): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4)
  const box = fitBox(src.w, src.h, w, h, margin)
  const sx = src.w / box.w
  const sy = src.h / box.h
  const s = src.data
  for (let ty = 0; ty < box.h; ty++)
    for (let tx = 0; tx < box.w; tx++) {
      const x0 = Math.floor(tx * sx)
      const y0 = Math.floor(ty * sy)
      const x1 = Math.max(x0 + 1, Math.min(src.w, Math.floor((tx + 1) * sx)))
      const y1 = Math.max(y0 + 1, Math.min(src.h, Math.floor((ty + 1) * sy)))
      const o = ((box.y + ty) * w + box.x + tx) * 4
      if (method === 'nearest') {
        const i = (Math.min(src.h - 1, Math.floor((ty + 0.5) * sy)) * src.w + Math.min(src.w - 1, Math.floor((tx + 0.5) * sx))) * 4
        out[o] = s[i]
        out[o + 1] = s[i + 1]
        out[o + 2] = s[i + 2]
        out[o + 3] = s[i + 3]
        continue
      }
      let n = 0
      let opaque = 0
      let r = 0
      let g = 0
      let b = 0
      const counts = method === 'mode' ? new Map<number, number[]>() : null
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * src.w + x) * 4
          n++
          const a = s[i + 3]
          if (a < 128) continue
          opaque++
          if (counts) {
            // 5 bit/kanal kovası: aynı tonun kenar yumuşatma ara renkleri tek renk sayılır
            const key = ((s[i] >> 3) << 10) | ((s[i + 1] >> 3) << 5) | (s[i + 2] >> 3)
            const c = counts.get(key)
            if (c) {
              c[0]++
              c[1] += s[i]
              c[2] += s[i + 1]
              c[3] += s[i + 2]
            } else counts.set(key, [1, s[i], s[i + 1], s[i + 2]])
          } else {
            r += s[i]
            g += s[i + 1]
            b += s[i + 2]
          }
        }
      // Hücrenin yarısından azı doluysa saydam kalır
      if (!opaque || opaque * 2 < n) continue
      if (counts) {
        let best: number[] = [0, 0, 0, 0]
        for (const c of counts.values()) if (c[0] > best[0]) best = c
        r = best[1] / best[0]
        g = best[2] / best[0]
        b = best[3] / best[0]
      } else {
        r /= opaque
        g /= opaque
        b /= opaque
      }
      out[o] = r
      out[o + 1] = g
      out[o + 2] = b
      out[o + 3] = 255
    }
  return out
}

/**
 * Kenardan başlayarak zemini saydam yapar: kenarlarda en sık görülen renge yakın, kenara bağlı bütün pikseller
 * silinir. Ortadaki aynı renkli alanlar (gözün beyazı gibi) kenara değmediği sürece kalır.
 */
export function knockoutBackground(img: Rgba, tolerance = 40): Uint8ClampedArray {
  const { w, h } = img
  const d = new Uint8ClampedArray(img.data)
  const counts = new Map<number, number>()
  const edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1)
  for (const p of edge) {
    if (d[p * 4 + 3] < 128) continue
    const key = ((d[p * 4] >> 4) << 8) | ((d[p * 4 + 1] >> 4) << 4) | (d[p * 4 + 2] >> 4)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  if (!counts.size) return d
  let top = 0
  let tn = 0
  for (const [k, n] of counts) if (n > tn) [top, tn] = [k, n]
  // Kenarın en az dörtte biri aynı renk değilse ortada bir zemin yok demektir
  if (tn * 4 < edge.length) return d
  const bg = [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8]
  const t2 = tolerance * tolerance * 3
  const near = (p: number) => {
    const dr = d[p * 4] - bg[0]
    const dg = d[p * 4 + 1] - bg[1]
    const db = d[p * 4 + 2] - bg[2]
    return dr * dr + dg * dg + db * db <= t2
  }
  const seen = new Uint8Array(w * h)
  const stack = edge.filter((p) => d[p * 4 + 3] < 128 || near(p))
  while (stack.length) {
    const p = stack.pop()!
    if (seen[p]) continue
    seen[p] = 1
    if (d[p * 4 + 3] >= 128 && !near(p)) continue
    d[p * 4 + 3] = 0
    const x = p % w
    if (x > 0) stack.push(p - 1)
    if (x < w - 1) stack.push(p + 1)
    if (p >= w) stack.push(p - w)
    if (p < w * (h - 1)) stack.push(p + w)
  }
  return d
}

// ---------------------------------------------------------------------------
// Dithering

export type DitherMode = 'none' | 'ordered' | 'floyd'

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/**
 * RGBA → palet indeksleri. "ordered" 4×4 Bayer eşiğiyle düzenli desen verir (klasik 8/16 bit görünüm, animasyonda
 * titremez); "floyd" hatayı komşulara dağıtır (yumuşak geçişler, fotoğraf benzeri). strength 0…1.
 */
export function quantizeDither(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, palette: string[], mode: DitherMode = 'none', strength = 0.5): Uint8Array {
  const pal = palette.map(hexRgb)
  const out = new Uint8Array(w * h)
  const k = clamp(strength, 0, 1)
  if (mode === 'none' || k === 0 || pal.length < 2) {
    const cache = new Map<number, number>()
    for (let i = 0; i < w * h; i++) {
      if (rgba[i * 4 + 3] < 128) continue
      const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2]
      let v = cache.get(key)
      if (v === undefined) cache.set(key, (v = nearest([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]], pal) + 1))
      out[i] = v
    }
    return out
  }
  if (mode === 'ordered') {
    // Desen genliği paletteki ortalama komşu renk aralığına göre: seyrek palette daha geniş
    const spread = 96 * k * Math.min(1.5, 4 / Math.sqrt(pal.length))
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (rgba[i * 4 + 3] < 128) continue
        const t = (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5
        out[i] = nearest([rgba[i * 4] + t * spread, rgba[i * 4 + 1] + t * spread, rgba[i * 4 + 2] + t * spread], pal) + 1
      }
    return out
  }
  const buf = new Float32Array(w * h * 3)
  for (let i = 0; i < w * h; i++) {
    buf[i * 3] = rgba[i * 4]
    buf[i * 3 + 1] = rgba[i * 4 + 1]
    buf[i * 3 + 2] = rgba[i * 4 + 2]
  }
  const push = (x: number, y: number, e: number[], f: number) => {
    if (x < 0 || x >= w || y >= h) return
    const j = y * w + x
    if (rgba[j * 4 + 3] < 128) return
    buf[j * 3] += e[0] * f
    buf[j * 3 + 1] += e[1] * f
    buf[j * 3 + 2] += e[2] * f
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (rgba[i * 4 + 3] < 128) continue
      const c: [number, number, number] = [clamp(buf[i * 3], 0, 255), clamp(buf[i * 3 + 1], 0, 255), clamp(buf[i * 3 + 2], 0, 255)]
      const v = nearest(c, pal)
      out[i] = v + 1
      const e = [(c[0] - pal[v][0]) * k, (c[1] - pal[v][1]) * k, (c[2] - pal[v][2]) * k]
      push(x + 1, y, e, 7 / 16)
      push(x - 1, y + 1, e, 3 / 16)
      push(x, y + 1, e, 5 / 16)
      push(x + 1, y + 1, e, 1 / 16)
    }
  return out
}

// ---------------------------------------------------------------------------
// Kontur ve temizlik

export type OutlineMode = 'outer4' | 'outer8' | 'inner'

/** Dış kontur: dolu piksele komşu saydam pikselleri boyar (4 ya da 8 yön). İç kontur: kenardaki dolu pikselleri boyar. */
export function outline(data: Uint8Array, w: number, h: number, v: number, mode: OutlineMode = 'outer4'): Uint8Array {
  const out = data.slice()
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[y * w + x] !== 0
  const diag = mode === 'outer8'
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const n4 = solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)
      if (mode === 'inner') {
        if (data[i] && !(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) out[i] = v
      } else if (!data[i] && (n4 || (diag && (solid(x - 1, y - 1) || solid(x + 1, y - 1) || solid(x - 1, y + 1) || solid(x + 1, y + 1))))) out[i] = v
    }
  return out
}

/**
 * Tek piksel gürültüyü temizler: 8 komşusunun hiçbiri kendi renginde olmayan ve dört yan komşusundan en az üçü aynı
 * olan piksel, o komşu rengini alır. Görselden dönüştürmede kalan kırıntıları siler; çizgi ve köşelere dokunmaz.
 */
export function cleanOrphans(data: Uint8Array, w: number, h: number): Uint8Array {
  const out = data.slice()
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const v = data[i]
      let alone = true
      const side: number[] = []
      for (let dy = -1; dy <= 1 && alone; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const nx = x + dx
          const ny = y + dy
          const n = nx >= 0 && ny >= 0 && nx < w && ny < h ? data[ny * w + nx] : 0
          if (n === v) {
            alone = false
            break
          }
          if (!dx || !dy) side.push(n)
        }
      if (!alone || side.length < 4) continue
      const counts = new Map<number, number>()
      for (const n of side) counts.set(n, (counts.get(n) ?? 0) + 1)
      for (const [n, c] of counts) if (c >= 3) out[i] = n
    }
  return out
}

// ---------------------------------------------------------------------------
// Fırçalar

/** Bresenham çizgisinin noktaları (pixel-perfect kalem için sırayla) */
export function linePoints(x0: number, y0: number, x1: number, y1: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = []
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (let i = 0; i < 2048; i++) {
    pts.push({ x: x0, y: y0 })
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
  return pts
}

/** a→b→c bir "L" köşesi mi: a ile c çapraz komşu, b ikisine de yandan komşu. Pixel-perfect kalem b'yi siler. */
export function isLCorner(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): boolean {
  if (Math.abs(a.x - c.x) !== 1 || Math.abs(a.y - c.y) !== 1) return false
  const side = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === 1
  return side(a, b) && side(b, c)
}

/** Dama fırçası: yalnızca (x+y) çift olan pikselleri boyar; aynada yansıyan nokta da aynı kurala uyar */
export function ditherPx(c: Canvas, x: number, y: number, v: number, mirror = false): void {
  const put = (px: number) => {
    if (px >= 0 && y >= 0 && px < c.w && y < c.h && (px + y) % 2 === 0) c.data[y * c.w + px] = v
  }
  put(x)
  if (mirror) put(c.w - 1 - x)
}

/**
 * Gölgelendirme fırçası: pikseli paletteki bir sonraki (dir 1, açık) ya da önceki (dir -1, koyu) renge taşır.
 * Fırça darbesi boyunca her piksel bir kez değişir: değer darbe başındaki (base) kareden hesaplanır.
 */
export function shadePx(c: Canvas, base: Uint8Array, x: number, y: number, dir: 1 | -1, colors: number, mirror = false): void {
  const put = (px: number) => {
    if (px < 0 || y < 0 || px >= c.w || y >= c.h) return
    const i = y * c.w + px
    if (base[i]) c.data[i] = clamp(base[i] + dir, 1, colors)
  }
  put(x)
  if (mirror) put(c.w - 1 - x)
}

// ---------------------------------------------------------------------------
// Renk rampası

function rgbHsl([r, g, b]: [number, number, number]): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  if (mx === mn) return [0, 0, l]
  const d = mx - mn
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  const hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [hh * 60, s, l]
}

function hslHex(hh: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + hh / 30) % 12
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return rgbHex(f(0) * 255, f(8) * 255, f(4) * 255)
}

/** Tonu hedefe doğru en kısa yoldan en çok `deg` derece döndürür */
function towards(hh: number, target: number, deg: number): number {
  const diff = ((target - hh + 540) % 360) - 180
  return (hh + Math.sign(diff) * Math.min(Math.abs(diff), deg) + 360) % 360
}

/**
 * Ton kaydırmalı rampa (koyudan açığa): gölgeler maviye/mora, ışıklar sarıya kayar, uçlarda doygunluk biraz düşer.
 * Piksel sanatında düz koyulaştırmanın verdiği çamurlu görünümü önleyen klasik teknik.
 */
export function hueRamp(hex: string, steps = 5, hueShift = 20, range = 0.6): string[] {
  const n = clamp(Math.round(steps), 2, 9)
  const [h0, s0, l0] = rgbHsl(hexRgb(hex))
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5
    const l = clamp(l0 + t * range, 0.06, 0.95)
    const hh = s0 < 0.04 ? h0 : t < 0 ? towards(h0, 240, -t * 2 * hueShift) : towards(h0, 60, t * 2 * hueShift)
    const s = clamp(s0 * (1 - 0.3 * (2 * t) * (2 * t)) + (t < 0 ? 0.05 : 0), 0, 1)
    out.push(hslHex(hh, s0 < 0.04 ? s0 : s, l))
  }
  return [...new Set(out)]
}

// ---------------------------------------------------------------------------
// Tuval boyutu ve piksel yoğunluğu

/** Tuvali büyütür ya da kırpar; içerik ölçeklenmez. ax, ay: 0 sol/üst, 0.5 orta, 1 sağ/alt */
export function resizeCanvas(data: Uint8Array, w: number, h: number, nw: number, nh: number, ax = 0.5, ay = 0.5): Uint8Array {
  const out = new Uint8Array(nw * nh)
  const ox = Math.round((nw - w) * ax)
  const oy = Math.round((nh - h) * ay)
  for (let y = 0; y < h; y++) {
    const ty = y + oy
    if (ty < 0 || ty >= nh) continue
    for (let x = 0; x < w; x++) {
      const tx = x + ox
      if (tx >= 0 && tx < nw) out[ty * nw + tx] = data[y * w + x]
    }
  }
  return out
}

/**
 * İçeriği yeni piksel sayısına ölçekler. Büyütmede en yakın komşu (her piksel bloğa dönüşür), küçültmede her
 * hücrenin en sık rengi (ince çizgiler kaybolmasın diye saydamlık eşitlikte dolu renge yenilir).
 */
export function scaleIndexed(data: Uint8Array, w: number, h: number, nw: number, nh: number): Uint8Array {
  const out = new Uint8Array(nw * nh)
  const sx = w / nw
  const sy = h / nh
  for (let ty = 0; ty < nh; ty++)
    for (let tx = 0; tx < nw; tx++) {
      if (sx <= 1 && sy <= 1) {
        out[ty * nw + tx] = data[Math.min(h - 1, Math.floor((ty + 0.5) * sy)) * w + Math.min(w - 1, Math.floor((tx + 0.5) * sx))]
        continue
      }
      const x0 = Math.floor(tx * sx)
      const y0 = Math.floor(ty * sy)
      const x1 = Math.max(x0 + 1, Math.min(w, Math.floor((tx + 1) * sx)))
      const y1 = Math.max(y0 + 1, Math.min(h, Math.floor((ty + 1) * sy)))
      const counts = new Map<number, number>()
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) counts.set(data[y * w + x], (counts.get(data[y * w + x]) ?? 0) + 1)
      let best = 0
      let bn = -1
      for (const [v, n] of counts) if (n > bn || (n === bn && best === 0)) [best, bn] = [v, n]
      out[ty * nw + tx] = best
    }
  return out
}

export function flipY(src: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) out.set(src.subarray((h - 1 - y) * w, (h - y) * w), y * w)
  return out
}

/** Kaydırma (kenardan taşan kaybolur, boşalan yer saydam) */
export function offset(src: Uint8Array, w: number, h: number, dx: number, dy: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const sy = y - dy
    if (sy < 0 || sy >= h) continue
    for (let x = 0; x < w; x++) {
      const sx = x - dx
      if (sx >= 0 && sx < w) out[y * w + x] = src[sy * w + sx]
    }
  }
  return out
}

/** Dolu piksellerin sınır kutusu; boş karede null */
export function bounds(data: Uint8Array, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[y * w + x]) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

// ---------------------------------------------------------------------------
// Animasyon üreticileri (bir temel kareden kareler)

/**
 * Ezme-uzatma: dolu alanı alt ortasından sabitleyerek yeniden ölçekler. amount > 0 ezer (alçak ve geniş),
 * amount < 0 uzatır (uzun ve ince). Hacim korunur gibi davranır.
 */
export function squash(data: Uint8Array, w: number, h: number, amount: number): Uint8Array {
  const b = bounds(data, w, h)
  if (!b || !amount) return data.slice()
  const nh = clamp(Math.round(b.h * (1 - amount)), 1, h)
  const nw = clamp(Math.round(b.w * (1 + amount)), 1, w)
  const out = new Uint8Array(w * h)
  const cx = b.x + b.w / 2
  const bottom = b.y + b.h
  const left = Math.round(cx - nw / 2)
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const tx = left + x
      const ty = bottom - nh + y
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue
      const sx = b.x + Math.min(b.w - 1, Math.floor(((x + 0.5) * b.w) / nw))
      const sy = b.y + Math.min(b.h - 1, Math.floor(((y + 0.5) * b.h) / nh))
      out[ty * w + tx] = data[sy * w + sx]
    }
  return out
}

/** Bekleme / nefes: dolu alanın üst kısmı (split oranının üstü) dalga halinde amp piksel aşağı iner, alt kısım sabit */
export function breathe(data: Uint8Array, w: number, h: number, n = 4, amp = 1, split = 0.55): Uint8Array[] {
  const b = bounds(data, w, h)
  const count = clamp(Math.round(n), 2, 16)
  if (!b) return Array.from({ length: count }, () => data.slice())
  const cut = b.y + Math.round(b.h * split)
  const frames: Uint8Array[] = []
  for (let f = 0; f < count; f++) {
    const d = Math.round(((1 - Math.cos((2 * Math.PI * f) / count)) / 2) * amp)
    const out = new Uint8Array(w * h)
    for (let y = cut; y < h; y++) out.set(data.subarray(y * w, (y + 1) * w), y * w)
    for (let y = 0; y < cut; y++) {
      const ty = y + d
      if (ty >= h) continue
      for (let x = 0; x < w; x++) {
        const v = data[y * w + x]
        if (v) out[ty * w + x] = v
      }
    }
    frames.push(out)
  }
  return frames
}

/** Zıplama: hazırlık (ezme), kalkış (uzatma), tepe, iniş (uzatma), konma (ezme) */
export function jump(data: Uint8Array, w: number, h: number, height = 0.2, amount = 0.18): Uint8Array[] {
  const b = bounds(data, w, h)
  if (!b) return [data.slice()]
  const lift = Math.max(1, Math.min(b.y, Math.round(h * height)))
  const up = (d: Uint8Array, k: number) => offset(d, w, h, 0, -Math.round(lift * k))
  return [data.slice(), squash(data, w, h, amount), up(squash(data, w, h, -amount * 0.8), 0.55), up(data, 1), up(squash(data, w, h, -amount * 0.6), 0.45), squash(data, w, h, amount * 0.8)]
}

/** Vuruş parlaması: bütün dolu pikseller tek renge (genelde en açık renk) döner */
export function flash(data: Uint8Array, v: number): Uint8Array {
  return data.map((x) => (x ? v : 0))
}

/**
 * Renk döngüsü (palette cycling): from…to aralığındaki renkler her karede bir adım döner. Su, lav, ateş ve ışık
 * efektleri için çizim değiştirmeden canlanma verir. Kare sayısı aralığın uzunluğu kadardır.
 */
export function paletteCycle(data: Uint8Array, from: number, to: number, reverse = false): Uint8Array[] {
  const a = Math.min(from, to)
  const b = Math.max(from, to)
  const len = b - a + 1
  if (a < 1 || len < 2) return [data.slice()]
  const frames: Uint8Array[] = []
  for (let f = 0; f < len; f++) {
    const step = reverse ? len - f : f
    frames.push(data.map((v) => (v >= a && v <= b ? a + ((v - a + step) % len) : v)))
  }
  return frames
}

// ---------------------------------------------------------------------------
// Görselden sprite: bütün adımlar bir arada

export interface PixelizeOptions {
  w: number
  h: number
  method: DownsampleMethod
  /** Kenara bağlı düz zemini sil */
  knockout: boolean
  /** Hazır palet; boşsa görselden `colors` renk çıkarılır */
  palette?: string[]
  colors: number
  dither: DitherMode
  ditherStrength: number
  /** En koyu renkle dış kontur */
  outline: boolean
  /** Tek piksel gürültüyü temizle */
  clean: boolean
}

/** Paletteki en koyu rengin indeksi (1 tabanlı): kontur rengi */
export function darkest(palette: string[]): number {
  let best = 0
  let bl = Infinity
  palette.forEach((c, i) => {
    const [r, g, b] = hexRgb(c)
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (l < bl) [best, bl] = [i, l]
  })
  return best + 1
}

export function pixelizeImage(src: Rgba, o: PixelizeOptions): { data: Uint8Array; palette: string[] } {
  const w = Math.max(1, Math.round(o.w))
  const h = Math.max(1, Math.round(o.h))
  const clean = o.knockout ? { ...src, data: knockoutBackground(src) } : src
  const small = downsample(clean, w, h, o.method, o.outline ? 1 : 0)
  const palette = o.palette?.length ? o.palette : paletteFrom(small, Math.max(2, Math.min(64, Math.round(o.colors))))
  let data = quantizeDither(small, w, h, palette, o.dither, o.ditherStrength)
  if (o.clean) data = cleanOrphans(data, w, h)
  if (o.outline) data = outline(data, w, h, darkest(palette), 'outer4')
  return { data, palette }
}
