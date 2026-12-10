// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası çizim motoru: tam çözünürlüklü yükseklik ızgarası + bölge boyası, fırça darbeleri, geri al / yinele,
// ekran görüntüsü (≤1025² çalışma ızgarasında nehir + su + kabartma) ve denetim ızgarası (≈161²).
import type { BiomeType, WorldMap } from '../../../../shared/types'
import { PAINT_RES } from '../../../../shared/worldMap'
import {
  applyBrush,
  carveRivers,
  downsample,
  fillRegion,
  makeNoise,
  paintRegion,
  renderView,
  waterDepth,
  type BrushMode,
  type DirtyRect,
  type HeightGrid,
  type ViewMode
} from '../../../../shared/mapRaster'

/** Ekranda kullanılan çalışma ızgarası en fazla bu kenarda */
export const VIEW_GRID = 1025
/** Denetim ve erişim ızgarası */
export const NAV_GRID = 161

interface UndoEntry {
  layer: 'height' | 'paint'
  rect: DirtyRect
  before: Float32Array | Uint8Array
  after?: Float32Array | Uint8Array
}

export class MapSession {
  g: HeightGrid
  paint: Uint8Array
  readonly paintSize = PAINT_RES
  /** Yükseklik / boya değişti (kaydedilmedi) */
  dirtyHeight = false
  dirtyPaint = false
  /** Görüntü yeniden hesaplanmalı */
  stale = true
  private view: { g: HeightGrid; water: Float32Array } | null = null
  private undo: UndoEntry[] = []
  private redo: UndoEntry[] = []
  private stroke: { layer: 'height' | 'paint'; base: Float32Array | Uint8Array; rect: DirtyRect | null } | null = null
  private noise = makeNoise(91)

  constructor(res: number, height: Float32Array | null, paint: Uint8Array | null) {
    this.g = { res, h: height && height.length === res * res ? height : new Float32Array(res * res).fill(0.2) }
    this.paint = paint && paint.length === PAINT_RES * PAINT_RES ? paint : new Uint8Array(PAINT_RES * PAINT_RES)
  }

  static fromSaved(res: number, h16: Uint16Array | null, paint: Uint8Array | null, paintSize: number): MapSession {
    const h = h16 && h16.length === res * res ? Float32Array.from(h16, (v) => v / 65535) : null
    return new MapSession(res, h, paint && paintSize === PAINT_RES ? paint : null)
  }

  height16(): Uint16Array {
    return Uint16Array.from(this.g.h, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535))
  }

  /** Yeni yükseklik (üret / içe aktar): geri alınabilir */
  replaceHeight(h: Float32Array, res = this.g.res): void {
    if (res === this.g.res) this.pushUndo({ layer: 'height', rect: { x0: 0, y0: 0, x1: res - 1, y1: res - 1 }, before: this.g.h.slice(), after: h.slice() })
    else {
      this.undo = []
      this.redo = []
    }
    this.g = { res, h }
    this.dirtyHeight = true
    this.stale = true
  }

  replacePaint(p: Uint8Array): void {
    this.pushUndo({ layer: 'paint', rect: { x0: 0, y0: 0, x1: this.paintSize - 1, y1: this.paintSize - 1 }, before: this.paint.slice(), after: p.slice() })
    this.paint = p
    this.dirtyPaint = true
    this.stale = true
  }

  private pushUndo(e: UndoEntry): void {
    this.undo.push(e)
    if (this.undo.length > 24) this.undo.shift()
    this.redo = []
  }

  beginStroke(layer: 'height' | 'paint'): void {
    this.stroke = { layer, base: layer === 'height' ? this.g.h.slice() : this.paint.slice(), rect: null }
  }

  private grow(r: DirtyRect): void {
    if (!this.stroke) return
    const o = this.stroke.rect
    this.stroke.rect = o ? { x0: Math.min(o.x0, r.x0), y0: Math.min(o.y0, r.y0), x1: Math.max(o.x1, r.x1), y1: Math.max(o.y1, r.y1) } : r
  }

  brush(x: number, y: number, radius: number, strength: number, mode: BrushMode, target: number): void {
    this.grow(applyBrush(this.g, x, y, radius, strength, mode, target, this.noise))
    this.dirtyHeight = true
    this.stale = true
  }

  paintAt(x: number, y: number, radius: number, value: number): void {
    this.grow(paintRegion(this.paint, this.paintSize, x, y, radius, value))
    this.dirtyPaint = true
    this.stale = true
  }

  fillAt(x: number, y: number, value: number): void {
    this.beginStroke('paint')
    if (fillRegion(this.paint, this.paintSize, x, y, value) > 0) {
      this.grow({ x0: 0, y0: 0, x1: this.paintSize - 1, y1: this.paintSize - 1 })
      this.dirtyPaint = true
      this.stale = true
    }
    this.endStroke()
  }

  endStroke(): void {
    const s = this.stroke
    this.stroke = null
    if (!s?.rect) return
    const size = s.layer === 'height' ? this.g.res : this.paintSize
    const cur = s.layer === 'height' ? this.g.h : this.paint
    this.pushUndo({ layer: s.layer, rect: s.rect, before: crop(s.base, size, s.rect), after: crop(cur, size, s.rect) })
  }

  canUndo(): boolean {
    return this.undo.length > 0
  }

  canRedo(): boolean {
    return this.redo.length > 0
  }

  undoStep(): boolean {
    const e = this.undo.pop()
    if (!e) return false
    this.apply(e, 'before')
    this.redo.push(e)
    return true
  }

  redoStep(): boolean {
    const e = this.redo.pop()
    if (!e) return false
    this.apply(e, 'after')
    this.undo.push(e)
    return true
  }

  private apply(e: UndoEntry, which: 'before' | 'after'): void {
    const data = e[which]
    if (!data) return
    if (e.layer === 'height') {
      paste(this.g.h, this.g.res, e.rect, data)
      this.dirtyHeight = true
    } else {
      paste(this.paint, this.paintSize, e.rect, data)
      this.dirtyPaint = true
    }
    this.stale = true
  }

  /** Ekran ızgarası (nehirler kazılmış) ve su derinliği; gerekiyorsa yeniden hesaplar */
  viewGrid(map: WorldMap): { g: HeightGrid; water: Float32Array } {
    if (this.view && !this.stale) return this.view
    const base = this.g.res > VIEW_GRID ? downsample(this.g, VIEW_GRID) : this.g
    const river = new Float32Array(base.res * base.res)
    const g = carveRivers(map, base, river)
    const water = waterDepth(map, g, river)
    this.view = { g, water }
    this.stale = false
    return this.view
  }

  /** Haritayı RGBA olarak çizer */
  render(map: WorldMap, size: number, mode: ViewMode, biomeOf: (v: number) => BiomeType | undefined, contourM: number): Uint8ClampedArray {
    const v = this.viewGrid(map)
    return renderView({ map, g: v.g, water: v.water, paint: this.paint, paintSize: this.paintSize, biomeOf, size, mode, contourM })
  }

  /** Denetim ızgarası (≈161²) */
  navInput(map: WorldMap): { g: HeightGrid; water: Float32Array } {
    const v = this.viewGrid(map)
    const g = downsample(v.g, NAV_GRID)
    const water = new Float32Array(NAV_GRID * NAV_GRID)
    const s = (v.g.res - 1) / (NAV_GRID - 1)
    for (let y = 0; y < NAV_GRID; y++) for (let x = 0; x < NAV_GRID; x++) water[y * NAV_GRID + x] = v.water[Math.round(y * s) * v.g.res + Math.round(x * s)]
    return { g, water }
  }

  /** Noktadaki yükseklik (0-1, nehirler kazılmış ekran ızgarasından) */
  heightAt(map: WorldMap, x: number, y: number): number {
    const v = this.viewGrid(map)
    const n = v.g.res
    const gx = Math.min(n - 1, Math.max(0, Math.round(x * (n - 1))))
    const gy = Math.min(n - 1, Math.max(0, Math.round(y * (n - 1))))
    return v.g.h[gy * n + gx]
  }

  waterAt(map: WorldMap, x: number, y: number): number {
    const v = this.viewGrid(map)
    const n = v.g.res
    const gx = Math.min(n - 1, Math.max(0, Math.round(x * (n - 1))))
    const gy = Math.min(n - 1, Math.max(0, Math.round(y * (n - 1))))
    return v.water[gy * n + gx]
  }

  paintAtPoint(x: number, y: number): number {
    const n = this.paintSize
    return this.paint[Math.min(n - 1, Math.round(y * (n - 1))) * n + Math.min(n - 1, Math.round(x * (n - 1)))]
  }
}

function crop<T extends Float32Array | Uint8Array>(src: T, size: number, r: DirtyRect): T {
  const w = r.x1 - r.x0 + 1
  const h = r.y1 - r.y0 + 1
  const out = new (src.constructor as { new (n: number): T })(w * h)
  for (let y = 0; y < h; y++) out.set(src.subarray((r.y0 + y) * size + r.x0, (r.y0 + y) * size + r.x0 + w), y * w)
  return out
}

function paste(dst: Float32Array | Uint8Array, size: number, r: DirtyRect, data: Float32Array | Uint8Array): void {
  const w = r.x1 - r.x0 + 1
  const h = r.y1 - r.y0 + 1
  for (let y = 0; y < h; y++) dst.set(data.subarray(y * w, (y + 1) * w), (r.y0 + y) * size + r.x0)
}
