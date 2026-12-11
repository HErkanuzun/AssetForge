// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası: model, Unreal ölçüleri, hikâye kilitleri, arazi işlemleri, erişim / denetim, PNG ve glTF yazıcıları
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { MapZone, WorldMap } from '../src/shared/types'
import { accessAt, asciiName, newMap, normalizeMap, pointInPolygon, polygonArea, snapRes, storyPois, toUe, ueLandscapeScale, zoneOpen } from '../src/shared/worldMap'
import {
  analyzeMap,
  applyBrush,
  carveRivers,
  downsample,
  fillRegion,
  findPath,
  generateHeight,
  guessClass,
  kmeans,
  navGrid,
  passable,
  reachable,
  synthHeightFromClasses,
  waterDepth,
  type HeightGrid
} from '../src/shared/mapRaster'
import { encodePng, readPng } from '../src/main/world/png'
import { encodeGlb, gridMesh, prismMesh, ribbonMesh, triangulate } from '../src/main/world/glb'

const flat = (res: number, v = 0.3): HeightGrid => ({ res, h: new Float32Array(res * res).fill(v) })

function testMap(o: Partial<WorldMap> = {}): WorldMap {
  const m = newMap('Test', { sizeM: 1000, heightM: 100, res: 505 })
  m.stages = [
    { id: 's1', name: 'Bir' },
    { id: 's2', name: 'İki' }
  ]
  return { ...m, ...o }
}

describe('model', () => {
  it('newMap Unreal çözünürlüğüne oturur', () => {
    expect(snapRes(1000)).toBe(1009)
    expect(snapRes(4096)).toBe(4033)
    expect(newMap('x', { res: 600 }).res).toBe(505)
  })

  it('normalizeMap bozuk girdiyi temizler', () => {
    expect(normalizeMap(null)).toBeNull()
    expect(normalizeMap({ name: 'kimliksiz' })).toBeNull()
    const m = normalizeMap({
      id: 'm1',
      name: 'A',
      sizeM: -5,
      heightM: 'çok',
      res: 777,
      stages: [{ id: 's1', name: 'Bir' }],
      zones: [{ id: 'z', name: 'Z', kind: 'nope', points: [{ x: 2, y: -1 }, { x: 0.5 }, 'x'], opensAt: 'yok' }],
      pois: [{ id: 'p', kind: 'breaking', x: 0.5, y: 0.5, stage: 's1', unlocks: 'yok' }]
    })!
    expect(m).not.toBeNull()
    expect(m.sizeM).toBeGreaterThan(0)
    expect(m.heightM).toBeGreaterThan(0)
    expect([505, 1009, 2017, 4033]).toContain(m.res)
    expect(m.zones[0].points).toEqual([{ x: 1, y: 0 }])
    expect(m.zones[0].opensAt).toBe('')
    expect(m.pois[0].unlocks).toBeUndefined()
    expect(m.rivers).toEqual([])
  })

  it('asciiName Türkçe harfleri çevirir', () => {
    expect(asciiName('Kırık Şehir — güney')).toBe('KirikSehirGuney')
    expect(asciiName('***')).toBe('Map')
  })

  it('çokgen yardımcıları', () => {
    const sq = [
      { x: 0.2, y: 0.2 },
      { x: 0.6, y: 0.2 },
      { x: 0.6, y: 0.6 },
      { x: 0.2, y: 0.6 }
    ]
    expect(pointInPolygon({ x: 0.4, y: 0.4 }, sq)).toBe(true)
    expect(pointInPolygon({ x: 0.7, y: 0.4 }, sq)).toBe(false)
    expect(polygonArea(sq)).toBeCloseTo(0.16, 6)
  })
})

describe('Unreal ölçüleri', () => {
  it('Landscape ölçeği en alçak ve en yüksek noktayı doğru yere koyar', () => {
    const m = { sizeM: 2000, heightM: 300, res: 1009, seaM: 20 }
    const s = ueLandscapeScale(m)
    expect(s.scaleXyCm).toBeCloseTo(200000 / 1008, 6)
    const z = (v: number) => s.locationZCm + ((v - 32768) / 128) * s.scaleZ
    expect(z(0)).toBeCloseTo(-20 * 100, 3)
    expect(z(65535)).toBeCloseTo((300 - 20) * 100, 3)
    // toUe aynı yüksekliği verir; harita ortası dünya merkezinde
    expect(toUe(m, 0.5, 0.5, 1)[2]).toBeCloseTo(z(65535), 3)
    expect(toUe(m, 0.5, 0.5, 0).slice(0, 2)).toEqual([0, 0])
    expect(toUe(m, 1, 0, 0)[0]).toBe(100000)
  })
})

describe('hikâye kilitleri', () => {
  const zone = (o: Partial<MapZone>): MapZone => ({
    id: 'z',
    name: 'Z',
    kind: 'story',
    points: [
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0.5, y: 1 }
    ],
    minLevel: 0,
    maxLevel: 0,
    opensAt: 's2',
    hard: true,
    note: '',
    ...o
  })

  it('duvarlı alan açılış aşamasına kadar kapalı', () => {
    const m = testMap({ zones: [zone({})] })
    expect(zoneOpen(m, m.zones[0], 0)).toBe(false)
    expect(accessAt(m, { x: 0.75, y: 0.5 }, 0, 0)).toMatchObject({ open: false, reason: 'story' })
    expect(accessAt(m, { x: 0.75, y: 0.5 }, 1, 0).open).toBe(true)
    expect(accessAt(m, { x: 0.25, y: 0.5 }, 0, 0).open).toBe(true)
  })

  it('duvarsız alan girilebilir ama uyarı verir; geçilmez alan hep kapalı', () => {
    const soft = testMap({ zones: [zone({ hard: false })] })
    expect(accessAt(soft, { x: 0.75, y: 0.5 }, 0, 0)).toMatchObject({ open: true, reason: 'story' })
    const wall = testMap({ zones: [zone({ kind: 'blocked', opensAt: '' })] })
    expect(accessAt(wall, { x: 0.75, y: 0.5 }, 1, 0)).toMatchObject({ open: false, reason: 'blocked' })
  })

  it('seviye yetmezse levelOk false', () => {
    const m = testMap({ zones: [zone({ kind: 'level', opensAt: '', minLevel: 10 })] })
    expect(accessAt(m, { x: 0.75, y: 0.5 }, 0, 5).levelOk).toBe(false)
    expect(accessAt(m, { x: 0.75, y: 0.5 }, 0, 12).levelOk).toBe(true)
    expect(accessAt(m, { x: 0.75, y: 0.5 }, 0, 0).levelOk).toBe(true)
  })

  it('hikâye sırası: başlangıç önce, kırılma noktası aşamasının sonunda', () => {
    const m = testMap({
      pois: [
        { id: 'b', name: 'B', kind: 'breaking', x: 0, y: 0, stage: 's1', unlocks: 's2', note: '' },
        { id: 'c', name: 'C', kind: 'story', x: 0, y: 0, stage: 's2', note: '' },
        { id: 'a', name: 'A', kind: 'story', x: 0, y: 0, stage: 's1', note: '' },
        { id: 'sp', name: 'S', kind: 'spawn', x: 0, y: 0, stage: '', note: '' }
      ]
    })
    expect(storyPois(m).map((p) => p.id)).toEqual(['sp', 'a', 'b', 'c'])
  })
})

describe('arazi', () => {
  it('generateHeight 0-1 aralığında ve doğru boyutta', () => {
    for (const style of ['hills', 'island', 'valley'] as const) {
      const h = generateHeight(129, 5, style, 0.5)
      expect(h.length).toBe(129 * 129)
      let lo = 1
      let hi = 0
      for (const v of h) {
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
      expect(lo).toBeGreaterThanOrEqual(0)
      expect(hi).toBeLessThanOrEqual(1)
      expect(hi - lo).toBeGreaterThan(0.3)
    }
  })

  it('aynı tohum aynı araziyi verir', () => {
    expect(generateHeight(65, 9, 'hills')).toEqual(generateHeight(65, 9, 'hills'))
  })

  it('fırça yükseltir, değişen dikdörtgeni döndürür', () => {
    const g = flat(101, 0.5)
    const r = applyBrush(g, 0.5, 0.5, 0.1, 1, 'raise')
    expect(g.h[50 * 101 + 50]).toBeGreaterThan(0.5)
    expect(g.h[0]).toBe(0.5)
    expect(r.x0).toBeGreaterThan(30)
    expect(r.x1).toBeLessThan(70)
  })

  it('kova yalnız bitişik aynı değeri doldurur', () => {
    const p = new Uint8Array(10 * 10)
    for (let y = 0; y < 10; y++) p[y * 10 + 5] = 9
    expect(fillRegion(p, 10, 0.1, 0.1, 3)).toBe(50)
    expect(p[9]).toBe(0)
  })

  it('nehir yatağı kazılır ve su derinliği oluşur', () => {
    const m = testMap({
      rivers: [
        {
          id: 'r',
          name: 'R',
          points: [
            { x: 0.1, y: 0.5 },
            { x: 0.9, y: 0.5 }
          ],
          width: 20,
          depth: 3
        }
      ]
    })
    const g = flat(129, 0.5)
    const depth = new Float32Array(129 * 129)
    const c = carveRivers(m, g, depth)
    expect(c.h[64 * 129 + 64]).toBeLessThan(0.5)
    expect(g.h[64 * 129 + 64]).toBe(0.5)
    const w = waterDepth(m, c, depth)
    expect(w[64 * 129 + 64]).toBeGreaterThan(1)
    expect(w[10 * 129 + 64]).toBe(0)
  })

  it('deniz seviyesinin altı su olur', () => {
    const g = flat(33, 0.1)
    const w = waterDepth({ heightM: 100, seaM: 15, lakes: [] }, g)
    expect(w[0]).toBeCloseTo(5, 4)
  })
})

describe('erişim ve denetim', () => {
  const zoneWall: MapZone = {
    id: 'wall',
    name: 'Kapı',
    kind: 'story',
    points: [
      { x: 0.45, y: 0 },
      { x: 0.55, y: 0 },
      { x: 0.55, y: 1 },
      { x: 0.45, y: 1 }
    ],
    minLevel: 0,
    maxLevel: 0,
    opensAt: 's2',
    hard: true,
    note: ''
  }

  it('duvarlı alan aşama 1de yolu keser, aşama 2de açar', () => {
    const m = testMap({ zones: [zoneWall] })
    const g = flat(61, 0.3)
    const nav = navGrid(m, g, null)
    const left = { x: 0.1, y: 0.5 }
    const right = { x: 0.9, y: 0.5 }
    const r1 = reachable(nav, passable(m, nav, 0), [left])
    expect(r1[30 * 61 + 54]).toBe(0)
    expect(findPath(nav, passable(m, nav, 0), left, right)).toBeNull()
    const p2 = findPath(nav, passable(m, nav, 1), left, right)
    expect(p2).not.toBeNull()
    expect(p2!.length).toBeGreaterThanOrEqual(2)
  })

  it('başlangıç yoksa hata; kilit arkasındaki hikâye noktası raporlanır', () => {
    const empty = analyzeMap(testMap(), flat(61), null)
    expect(empty.issues.some((i) => i.level === 'error')).toBe(true)

    const m = testMap({
      zones: [zoneWall],
      pois: [
        { id: 'sp', name: 'Başlangıç', kind: 'spawn', x: 0.1, y: 0.5, stage: '', note: '' },
        // aşama 1 noktası duvarın arkasında: ulaşılamaz
        { id: 'st', name: 'Kule', kind: 'story', x: 0.9, y: 0.5, stage: 's1', note: '' },
        { id: 'br', name: 'Kırılma', kind: 'breaking', x: 0.2, y: 0.5, stage: 's1', unlocks: 's2', note: '' }
      ]
    })
    const r = analyzeMap(m, flat(61), null)
    expect(r.issues.some((i) => i.ref === 'st')).toBe(true)
    expect(r.issues.some((i) => /Başlangıç noktası yok|No spawn point/.test(i.text))).toBe(false)
    expect(r.legs.length).toBeGreaterThan(0)
  })

  it('kendini ya da önceki aşamayı açan kırılma noktası uyarılır', () => {
    const m = testMap({
      pois: [
        { id: 'sp', name: 'S', kind: 'spawn', x: 0.1, y: 0.5, stage: '', note: '' },
        { id: 'br', name: 'K', kind: 'breaking', x: 0.3, y: 0.5, stage: 's2', unlocks: 's1', note: '' }
      ]
    })
    expect(analyzeMap(m, flat(61), null).issues.some((i) => i.ref === 'br')).toBe(true)
  })

  it('downsample alan ortalaması alır', () => {
    const g = flat(9, 0.2)
    expect(downsample(g, 5).h.every((v) => Math.abs(v - 0.2) < 1e-6)).toBe(true)
  })
})

describe('çizim haritadan yükseklik', () => {
  it('renk kümeleri ve sınıflar', () => {
    const w = 40
    const rgba = new Uint8Array(w * w * 4)
    for (let i = 0; i < w * w; i++) {
      const water = i % w < 20
      rgba.set(water ? [30, 80, 200, 255] : [60, 140, 50, 255], i * 4)
    }
    const k = kmeans(rgba, 2, 1)
    expect(k.counts.sort((a, b) => a - b)).toEqual([800, 800])
    expect(guessClass([30, 80, 200])).toBe('water')
    expect(guessClass([245, 245, 248])).toBe('peak')
    const labels = Uint8Array.from({ length: w * w }, (_, i) => (i % w < 20 ? 0 : 1))
    const { h, seaLevel } = synthHeightFromClasses(labels, w, w, (l) => (l === 0 ? 'water' : 'mountain'), 65)
    expect(h[32 * 65 + 2]).toBeLessThan(seaLevel)
    expect(h[32 * 65 + 62]).toBeGreaterThan(seaLevel)
  })
})

describe('PNG', () => {
  it('16 bit gri gidiş-dönüş', () => {
    const data = Uint16Array.from({ length: 17 * 9 }, (_, i) => (i * 3989) % 65536)
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'afmap-')), 'h.png')
    fs.writeFileSync(f, encodePng(17, 9, 16, 1, data))
    const p = readPng(f)
    expect([p.width, p.height, p.bits, p.channels]).toEqual([17, 9, 16, 1])
    expect(Array.from(p.data)).toEqual(Array.from(data))
  })

  it('8 bit RGB gidiş-dönüş', () => {
    const data = Uint8Array.from({ length: 5 * 4 * 3 }, (_, i) => (i * 37) & 255)
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'afmap-')), 'c.png')
    fs.writeFileSync(f, encodePng(5, 4, 8, 3, data))
    const p = readPng(f)
    expect(p.channels).toBe(3)
    expect(Array.from(p.data)).toEqual(Array.from(data))
  })
})

describe('glTF', () => {
  const tri = (pos: Float32Array, idx: ArrayLike<number>, t: number) => {
    const a = idx[t * 3]
    const b = idx[t * 3 + 1]
    const c = idx[t * 3 + 2]
    const v = (i: number) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
    const [p, q, r] = [v(a), v(b), v(c)]
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
    const w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]
    return { n: [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], c: [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3] }
  }

  it('GLB başlığı ve JSON bölümü geçerli', () => {
    const b = encodeGlb([gridMesh('T', new Float32Array(9).fill(1), 3, 10, { name: 'M', color: [1, 1, 1, 1] })])
    expect(b.toString('ascii', 0, 4)).toBe('glTF')
    expect(b.readUInt32LE(4)).toBe(2)
    expect(b.readUInt32LE(8)).toBe(b.length)
    const jsonLen = b.readUInt32LE(12)
    const json = JSON.parse(b.toString('utf8', 20, 20 + jsonLen))
    expect(json.meshes[0].name).toBe('T')
    expect(json.accessors[json.meshes[0].primitives[0].attributes.POSITION].count).toBe(9)
  })

  it('arazi ağı ve çokgen tabanı yukarı bakar', () => {
    const g = gridMesh('T', new Float32Array(16), 4, 30)
    for (let t = 0; t < g.indices.length / 3; t++) expect(tri(g.positions, g.indices, t).n[1]).toBeGreaterThan(0)
    for (const poly of [
      [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3]
      ],
      [
        [0, 0],
        [0, 3],
        [2, 1],
        [4, 3],
        [4, 0]
      ]
    ] as [number, number][][]) {
      const idx = triangulate(poly)
      expect(idx.length).toBe((poly.length - 2) * 3)
      const pos = Float32Array.from(poly.flatMap(([x, z]) => [x, 0, z]))
      for (let t = 0; t < idx.length / 3; t++) expect(tri(pos, idx, t).n[1]).toBeGreaterThan(0)
    }
  })

  it('prizmanın yan yüzleri dışa bakar', () => {
    const sq: [number, number][] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2]
    ]
    for (const poly of [sq, [...sq].reverse()]) {
      const m = prismMesh('Z', poly, 0, 5)
      let sides = 0
      for (let t = 0; t < m.indices.length / 3; t++) {
        const { n, c } = tri(m.positions, m.indices, t)
        if (Math.abs(n[1]) > 1e-6) continue
        sides++
        // merkezden dışarı: (c - merkez) · n > 0
        expect((c[0] - 1) * n[0] + (c[2] - 1) * n[2]).toBeGreaterThan(0)
      }
      expect(sides).toBe(8)
    }
  })

  it('nehir şeridi yukarı bakar', () => {
    const r = ribbonMesh(
      'R',
      [
        [0, 1, 0],
        [10, 1, 0],
        [20, 1, 5]
      ],
      4
    )
    for (let t = 0; t < r.indices.length / 3; t++) expect(tri(r.positions, r.indices, t).n[1]).toBeGreaterThan(0)
  })

  it('nehir şeridi noktaya göre genişler (kaynakta dar, ağızda geniş)', () => {
    const r = ribbonMesh(
      'R',
      [
        [0, 0, 0],
        [10, 0, 0],
        [20, 0, 0]
      ],
      [2, 4, 8]
    )
    const halfAt = (i: number) => Math.abs(r.positions[i * 6 + 2] - r.positions[i * 6 + 5]) / 2
    expect(halfAt(0)).toBeCloseTo(1, 5)
    expect(halfAt(2)).toBeCloseTo(4, 5)
  })
})
