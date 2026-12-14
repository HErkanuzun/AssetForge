// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { generatePlanet, planetToMap, planetView, type PlanetResult } from '../src/shared/planet'
import { PLANET_FORMS, PLANET_TYPES, PLANET_TYPE_ORDER, normalizePlanet, peakFor, planetRecipe } from '../src/shared/planetModel'
import { autoLakes } from '../src/shared/mapNature'
import { renderView, sampleHeight } from '../src/shared/mapRaster'
import { normalizeMap } from '../src/shared/worldMap'
import type { PlanetRecipe, PlanetType } from '../src/shared/types'

const RES = 253
const cache = new Map<string, PlanetResult>()
const make = (type: PlanetType, seed = 7): { r: PlanetRecipe; p: PlanetResult } => {
  const r = planetRecipe(type, seed)
  const key = `${type}${seed}`
  if (!cache.has(key)) cache.set(key, generatePlanet(r, RES, { paintSize: 256 }))
  return { r, p: cache.get(key)! }
}

describe('gezegen üretici', () => {
  it('aynı tarif aynı dünyayı verir, başka tohum başka dünya', () => {
    const r = planetRecipe('living', 5)
    const a = generatePlanet(r, 129, { paintSize: 128 })
    const b = generatePlanet(r, 129, { paintSize: 128 })
    expect(Buffer.from(a.h.buffer).equals(Buffer.from(b.h.buffer))).toBe(true)
    expect(a.places).toEqual(b.places)
    const c = generatePlanet({ ...r, seed: 6 }, 129, { paintSize: 128 })
    expect(Buffer.from(a.h.buffer).equals(Buffer.from(c.h.buffer))).toBe(false)
  })

  it.each(PLANET_TYPE_ORDER)('%s: yükseklik 0-1, deniz payı tarifteki kadar, her biyoma yer var', (type) => {
    const { r, p } = make(type)
    expect(p.h.length).toBe(RES * RES)
    expect(p.h.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(Math.abs(1 - p.stats.land - r.water)).toBeLessThan(0.06)
    expect(p.seaM === undefined).toBe(r.water === 0)
    const land = p.stats.areaKm2 * p.stats.land
    p.stats.biomesKm2.forEach((km2, i) => expect(km2 / land, `${type} ${r.biomes[i].form}`).toBeGreaterThan(0.02))
    expect(p.stats.peakM).toBeGreaterThan(r.peakM * 0.6)
    expect(p.stats.peakM).toBeLessThan(r.peakM * 1.1)
  })

  it('her tohumda her biyom çıkar', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const p = generatePlanet(planetRecipe('living', seed), 129, { paintSize: 128, places: false })
      expect(Math.min(...p.stats.biomesKm2), `tohum ${seed}`).toBeGreaterThan(1)
    }
  })

  it('mağaranın üstünde kaya vardır, ağzı suyun dışındadır', () => {
    for (const type of ['living', 'heavy', 'ice'] as const) {
      const { p } = make(type)
      expect(p.caves.length).toBeGreaterThan(5)
      for (const c of p.caves) {
        expect(c.roofM).toBeGreaterThan(20)
        expect(c.widthM).toBeGreaterThanOrEqual(70)
        expect(sampleHeight({ res: RES, h: p.h }, c.mouthX, c.mouthY) * p.heightM).toBeGreaterThan(p.seaM ?? 0)
      }
      for (const c of p.caves) if (c.link) expect(p.caves[c.link.to]).toBeTruthy()
    }
  })

  it('iniş yeri ilk biyomda, karada ve düzdür', () => {
    for (const type of PLANET_TYPE_ORDER) {
      const { p } = make(type)
      const spawn = p.places.filter((x) => x.kind === 'spawn')
      expect(spawn).toHaveLength(1)
      const v = p.paint[Math.round(spawn[0].y * 255) * 256 + Math.round(spawn[0].x * 255)]
      expect(v, type).toBe(1)
      expect(p.places.filter((x) => x.kind === 'landmark').length).toBeGreaterThanOrEqual(PLANET_TYPES[type].biomes.length - 1)
    }
  })

  it('haritaya dönüşür: bölgeler boya sırasında, tarif kayıtta kalır', () => {
    const { r, p } = make('living')
    const { map, regions } = planetToMap(r, p)
    expect(regions).toHaveLength(r.biomes.length + 1)
    expect(map.regionIds).toEqual(regions.map((x) => x.id))
    regions.slice(0, -1).forEach((x, i) => expect(x.biome).toBe(PLANET_FORMS[r.biomes[i].form].biome))
    expect(Math.max(...p.paint)).toBeLessThanOrEqual(regions.length)
    const back = normalizeMap(JSON.parse(JSON.stringify(map)))!
    expect(back.planet).toEqual(r)
    expect(back.pois).toHaveLength(map.pois.length)
    expect(back.seaM).toBe(map.seaM)
    expect(new Set(map.pois.map((x) => x.id)).size).toBe(map.pois.length)
  })

  it('bozuk tarif onarılır, tarifsiz harita etkilenmez', () => {
    expect(normalizePlanet(undefined)).toBeNull()
    expect(normalizePlanet({ type: 'yok' })).toBeNull()
    const d = normalizePlanet({ type: 'desert', sizeM: 1e9, water: 5, biomes: [{ form: 'reef' }, { form: 'dunes', temp: 9 }], sea: { form: 'dunes' } })!
    expect(d.sizeM).toBe(32000)
    expect(d.water).toBe(0.9)
    expect(d.biomes).toEqual([{ form: 'dunes', name: PLANET_FORMS.dunes.label, temp: 1, wet: 0.5 }])
    expect(d.sea).toBeUndefined()
    expect(normalizeMap({ id: 'm' })!.planet).toBeUndefined()
  })

  it('küçük haritada dağ alçalır', () => {
    expect(peakFor('living', 12000)).toBe(1300)
    expect(peakFor('living', 4000)).toBeLessThan(800)
    expect(peakFor('living', 2000)).toBeGreaterThan(300)
  })

  it('önizleme boyar; bölgenin kendi rengi biyom renginden baskındır', () => {
    const { r, p } = make('crystal')
    const px = planetView(r, p, 64)
    expect(px.length).toBe(64 * 64 * 4)
    const g = { res: 2, h: new Float32Array(4).fill(0.5) }
    const paint = new Uint8Array(4).fill(1)
    const one = (tint?: [number, number, number]) =>
      renderView({ map: { sizeM: 100, heightM: 10 }, g, paint, paintSize: 2, biomeOf: () => 'grassland', tintOf: () => tint, size: 2, mode: 'regions' }).slice(0, 3)
    expect(one([250, 20, 20])[0]).toBeGreaterThan(one()[0])
    expect(one([250, 20, 20])[1]).toBeLessThan(one()[1])
  })
})

describe('kapalı çukurlardan göl', () => {
  it('çukur taşma seviyesine dolar; sınırı ve var olan gölü gözetir', () => {
    const n = 101
    const h = new Float32Array(n * n)
    const bowl = (x: number, y: number, cx: number, cy: number) => Math.max(0, 1 - Math.hypot(x - cx, y - cy) / 12) * 0.3
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.6 - bowl(x, y, 25, 25) - 0.6 * bowl(x, y, 75, 70)
    const g = { res: n, h }
    const all = autoLakes(g, { heightM: 100, count: 5, minLakeM: 5, maxLakeM: 50, lakeShare: 0.2 })
    expect(all).toHaveLength(2)
    expect(all[0].x).toBeCloseTo(0.25, 1)
    expect(all[0].level).toBeGreaterThan(55)
    expect(all[0].level).toBeLessThanOrEqual(60)
    expect(autoLakes(g, { heightM: 100, count: 5, minLakeM: 5, except: [{ x: 0.25, y: 0.25 }] })).toHaveLength(1)
    expect(autoLakes(g, { heightM: 100, count: 5, minLakeM: 25 })).toHaveLength(1)
    expect(autoLakes(g, { heightM: 100, count: 0 })).toHaveLength(0)
  })
})

describe('gezegenin sıvısı', () => {
  const at = (liquid?: PlanetRecipe['liquid']) => {
    const r = normalizePlanet({ ...planetRecipe('ocean', 3), liquid })!
    const p = generatePlanet(r, 129)
    const px = planetView(r, p, 129)
    // en derin yerin rengi
    let k = 0
    for (let i = 0; i < p.h.length; i++) if (p.h[i] < p.h[k]) k = i
    return { r, rgb: [px[k * 4], px[k * 4 + 1], px[k * 4 + 2]] }
  }
  it('lav kızıl, su mavi çizilir', () => {
    const water = at().rgb
    const lava = at('lava').rgb
    expect(water[2]).toBeGreaterThan(water[0])
    expect(lava[0]).toBeGreaterThan(lava[2] * 2)
  })
  it('bilinen sıvı kayıtta kalır, bilinmeyen suya döner', () => {
    expect(at('cloud').r.liquid).toBe('cloud')
    expect(at('water').r.liquid).toBeUndefined()
    expect(at('soup' as never).r.liquid).toBeUndefined()
  })
})
