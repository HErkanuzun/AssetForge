// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { autoRivers, flowField, traceRiver } from '../src/shared/mapNature'
import { STYLE_SEA, carveRivers, erode, generateHeight, heightQuantile, renderView, viewDetail, waterDepth, type HeightGrid } from '../src/shared/mapRaster'
import { ribbonOutline, riverLine, smoothLine } from '../src/shared/worldMap'

/** Sola doğru alçalan düzlem (x = 0 en alçak) */
function tilted(n: number, extra?: (x: number, y: number) => number): HeightGrid {
  const h = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.1 + 0.8 * (x / (n - 1)) + (extra ? extra(x / (n - 1), y / (n - 1)) : 0)
  return { res: n, h }
}

describe('yumuşak çizgiler ve doğal nehirler', () => {
  it('Catmull-Rom tıklanan her noktadan geçer, köşe yapmaz', () => {
    const pts = [
      { x: 0.1, y: 0.1 },
      { x: 0.5, y: 0.4 },
      { x: 0.9, y: 0.2 }
    ]
    const s = smoothLine(pts, 0.01)
    expect(s.length).toBeGreaterThan(40)
    for (const p of pts) expect(Math.min(...s.map((q) => Math.hypot(q.x - p.x, q.y - p.y)))).toBeLessThan(1e-6)
    for (const q of s) {
      expect(q.x).toBeGreaterThanOrEqual(0)
      expect(q.x).toBeLessThanOrEqual(1)
    }
    // iki nokta düz kalır
    expect(smoothLine(pts.slice(0, 2))).toEqual(pts.slice(0, 2))
  })

  it('nehir kaynakta dar başlar, ağza doğru genişler; kıvrımda uçlar yerinde kalır', () => {
    const r = {
      id: 'rv_test',
      points: [
        { x: 0.1, y: 0.5 },
        { x: 0.9, y: 0.5 }
      ],
      width: 20,
      meander: 0.8
    }
    const line = riverLine(r, 2000)
    expect(line.pts.length).toBe(line.widthM.length)
    expect(line.widthM[0]).toBeLessThan(10)
    expect(line.widthM[line.widthM.length - 1]).toBeCloseTo(20, 5)
    expect(line.pts[0].x).toBeCloseTo(0.1, 5)
    expect(line.pts[0].y).toBeCloseTo(0.5, 5)
    expect(line.pts[line.pts.length - 1].x).toBeCloseTo(0.9, 5)
    // kıvrım: orta kısım düz çizgiden sapar
    const dev = Math.max(...line.pts.map((p) => Math.abs(p.y - 0.5)))
    expect(dev).toBeGreaterThan(0.005)
    // kıvrımsız: düz
    const flat = riverLine({ ...r, meander: 0 }, 2000)
    expect(Math.max(...flat.pts.map((p) => Math.abs(p.y - 0.5)))).toBeLessThan(1e-9)
    // aynı nehir hep aynı çizgi
    expect(riverLine(r, 2000)).toEqual(line)
    // şerit dış çizgisi iki kenardan oluşur
    expect(ribbonOutline(line, 2000).length).toBe(line.pts.length * 2)
  })

  it('kıvrımlı nehrin yatağı kazılır, su derinliği oluşur', () => {
    const g: HeightGrid = { res: 129, h: new Float32Array(129 * 129).fill(0.5) }
    const m = {
      sizeM: 1000,
      heightM: 100,
      rivers: [
        {
          id: 'r',
          name: 'R',
          points: [
            { x: 0.1, y: 0.5 },
            { x: 0.5, y: 0.45 },
            { x: 0.9, y: 0.5 }
          ],
          width: 30,
          depth: 3,
          meander: 0.5
        }
      ]
    }
    const depth = new Float32Array(129 * 129)
    const c = carveRivers(m, g, depth)
    const wet = depth.filter((d) => d > 0.5).length
    expect(wet).toBeGreaterThan(80)
    expect(Math.min(...c.h)).toBeLessThan(0.5)
  })
})

describe('su akışı', () => {
  it('çukur doldurma: her hücreden suyun bittiği yere inen yol var', () => {
    const g = tilted(65, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.15 ? -0.3 : 0))
    const ff = flowField(g)
    for (let i = 0; i < ff.n * ff.n; i++) {
      if (ff.sink[i]) continue
      expect(ff.down[i]).toBeGreaterThanOrEqual(0)
      expect(ff.f[ff.down[i]]).toBeLessThan(ff.f[i])
      expect(ff.f[i]).toBeGreaterThanOrEqual(ff.h[i])
    }
  })

  it('kaynaktan yokuş aşağı: su en alçak kenara iner', () => {
    const g = tilted(129)
    const r = traceRiver(g, { x: 0.85, y: 0.5 }, { heightM: 200 })
    expect(r).not.toBeNull()
    const pts = r!.rivers.flatMap((x) => x.points)
    expect(pts[0].x).toBeGreaterThan(0.8)
    expect(pts[pts.length - 1].x).toBeLessThan(0.02)
    expect(r!.lakes).toEqual([])
  })

  it('nehir derin bir çukura düşerse çukur göl olur', () => {
    // sağdan sola alçalan arazide ortada derin çanak
    const g = tilted(129, (x, y) => {
      const d = Math.hypot(x - 0.45, y - 0.5)
      return d < 0.12 ? -0.25 * (1 - d / 0.12) : 0
    })
    const r = traceRiver(g, { x: 0.9, y: 0.5 }, { heightM: 200 })
    expect(r).not.toBeNull()
    expect(r!.lakes.length).toBe(1)
    const lake = r!.lakes[0]
    expect(Math.hypot(lake.x - 0.45, lake.y - 0.5)).toBeLessThan(0.08)
    // göl suyu çukurun dibinin üstünde
    const w = waterDepth({ heightM: 200, lakes: [{ ...lake }] }, g)
    expect(Math.max(...w)).toBeGreaterThan(1)
  })

  it('denizde başlayan nehir yok', () => {
    const g = tilted(65)
    expect(traceRiver(g, { x: 0.05, y: 0.5 }, { heightM: 100, seaM: 30 })).toBeNull()
  })

  it('araziden otomatik nehir: vadinin dibinden alçak kenara akar', () => {
    // hafifçe sola alçalan, iki yanı dik vadi: su ortada toplanır
    const g = tilted(129, (x, y) => 1.2 * Math.abs(y - 0.5) - 0.6 * x)
    const r = autoRivers(g, { sizeM: 2000, heightM: 300, count: 2 })
    expect(r.rivers.length).toBeGreaterThan(0)
    const main = r.rivers[0]
    const end = main.points[main.points.length - 1]
    expect(end.x).toBeLessThan(0.05)
    expect(Math.abs(end.y - 0.5)).toBeLessThan(0.1)
    expect(main.width).toBeGreaterThanOrEqual(6)
  })
})

describe('arazi üretimi', () => {
  it('erozyon kararlı, boyutu korur, araziyi değiştirir', () => {
    const a = generateHeight(65, 3, 'mountains', 0.5)
    const b = a.slice()
    const c = a.slice()
    erode(b, 65, 3000, 7)
    erode(c, 65, 3000, 7)
    expect(b).toEqual(c)
    let diff = 0
    for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i])
    expect(diff).toBeGreaterThan(0.01)
  })

  it('yeni biçimler 0-1 aralığında; ova düz kalır', () => {
    for (const style of ['coast', 'archipelago', 'canyon', 'plains'] as const) {
      const h = generateHeight(97, 11, style, 0.5, 0.4)
      expect(h.length).toBe(97 * 97)
      expect(Math.min(...h)).toBeGreaterThanOrEqual(0)
      expect(Math.max(...h)).toBeLessThanOrEqual(1.0001)
    }
    const plains = generateHeight(97, 11, 'plains', 0.5)
    expect(Math.max(...plains) - Math.min(...plains)).toBeLessThan(0.36)
    // denizli biçimler alan oranından deniz seviyesi verir
    const coast = generateHeight(97, 11, 'coast', 0.5)
    const sea = heightQuantile(coast, STYLE_SEA.coast!)
    const below = coast.filter((v) => v < sea).length / coast.length
    expect(below).toBeGreaterThan(0.2)
    expect(below).toBeLessThan(0.4)
  })
})

describe('görünüm', () => {
  it('deniz mavi, kara yeşil-kahve; ayrıntı alanlarıyla çizilir', () => {
    const g = tilted(65)
    const map = { sizeM: 1000, heightM: 100, seaM: 30 }
    const px = renderView({ map, g, detail: viewDetail(map, g), size: 64, mode: 'terrain', contourM: 10 })
    expect(px.length).toBe(64 * 64 * 4)
    const at = (x: number, y: number) => [px[(y * 64 + x) * 4], px[(y * 64 + x) * 4 + 1], px[(y * 64 + x) * 4 + 2]]
    const sea = at(2, 32)
    expect(sea[2]).toBeGreaterThan(sea[0])
    const land = at(60, 32)
    expect(land[1]).toBeGreaterThanOrEqual(land[2])
  })
})
