// SPDX-License-Identifier: AGPL-3.0-only
// Bölge dağıtımı: kararlı rastgele, eğim / maske / su kuralları, aralık; PNG okuyucu (süzgeç türleri, 16 bit);
// plan: arazi + üretilmiş modeller → katmanlar, mesh yolları, üretilmemişler
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { rng, scatterPoints, SCATTER_RULES, sizedRule, type HeightField, type ScatterRule } from '../src/shared/scatter'
import { readPng } from '../src/main/world/png'
import { planScatter } from '../src/main/world/scatter'
import { defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-scatter-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

/** Test PNG yazıcı: satır başına seçilen süzgeç (0 yok, 1 Sub, 2 Up) */
function writePng(file: string, w: number, h: number, ch: number, bits: 8 | 16, px: number[], filters: number[] = [0]) {
  const bpp = (ch * bits) / 8
  const stride = w * bpp
  const raw = Buffer.alloc(stride * h)
  px.forEach((v, i) => (bits === 16 ? raw.writeUInt16BE(v, i * 2) : raw.writeUInt8(v, i)))
  const rows: Buffer[] = []
  for (let y = 0; y < h; y++) {
    const f = filters[y % filters.length]
    const row = raw.subarray(y * stride, (y + 1) * stride)
    const out = Buffer.alloc(stride + 1)
    out[0] = f
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0
      const c = y > 0 ? raw[(y - 1) * stride + i] : 0
      out[i + 1] = (row[i] - (f === 1 ? a : f === 2 ? c : 0)) & 0xff
    }
    rows.push(out)
  }
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(d.length)
    const td = Buffer.concat([Buffer.from(t, 'latin1'), d])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(zlib.crc32(td))
    return Buffer.concat([len, td, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = bits
  ihdr[9] = { 1: 0, 3: 2, 4: 6 }[ch]!
  fs.writeFileSync(
    file,
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
  )
}

const field = (res: number, fn: (u: number, v: number) => number, extra: Partial<HeightField> = {}): HeightField => {
  const h = new Float32Array(res * res)
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) h[y * res + x] = fn(x / (res - 1), y / (res - 1))
  return { res, sizeM: 400, heightM: 100, h, ...extra }
}
const plant: ScatterRule = { ...SCATTER_RULES.Bitki, mask: undefined, maskMin: 0 }

describe('dağıtım kuralları', () => {
  it('kararlı rastgele', () => {
    const a = rng(5)
    const b = rng(5)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(rng(6)()).not.toBe(rng(5)())
  })
  it('düz arazi: hedef sayı, aralık, sınırlar, gömme', () => {
    const f = field(65, () => 0.5)
    const pts = scatterPoints(f, plant, 1)
    expect(pts.length).toBe(Math.round(16 * plant.density)) // 400 m × 400 m = 16 ha
    // hücre başına en fazla bir nokta (hücre = kenar / floor(kenar / aralık))
    const cell = 400 / Math.floor(400 / plant.spacing)
    const cells = new Set(pts.map(([x, y]) => `${Math.floor((x / 100 + 200) / cell)}:${Math.floor((y / 100 + 200) / cell)}`))
    expect(cells.size).toBeGreaterThanOrEqual(pts.length - 2) // cm yuvarlaması sınırda kaydırabilir
    for (const [x, y, z, yaw, s] of pts) {
      expect(Math.abs(x)).toBeLessThanOrEqual(20000)
      expect(Math.abs(y)).toBeLessThanOrEqual(20000)
      expect(z).toBeCloseTo((50 - plant.sink * s) * 100, -1)
      expect(yaw).toBeGreaterThanOrEqual(0)
      expect(s).toBeGreaterThanOrEqual(plant.scale[0])
    }
    expect(scatterPoints(f, plant, 1)).toEqual(pts)
  })
  it('eğim: dik yarıya bitki konmaz', () => {
    // sol yarı düz, sağ yarı 200 m'de 400 m yükselen rampa (≈ 63°)
    const f = field(129, (u) => (u < 0.5 ? 0 : (u - 0.5) * 2), { heightM: 400 })
    const pts = scatterPoints(f, plant, 2)
    expect(pts.length).toBeGreaterThan(100)
    expect(pts.every(([x]) => x < 400)).toBe(true) // sınır hücresi payı
  })
  it('maske ve su', () => {
    const res = 33
    const splat = new Uint8Array(res * res * 4)
    for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) splat[(y * res + x) * 4] = y < res / 2 ? 255 : 0 // üst yarı çimen
    const f = field(res, () => 0.5, { splat })
    const pts = scatterPoints(f, { ...plant, mask: 'grass', maskMin: 0.4 }, 3)
    expect(pts.length).toBeGreaterThan(50)
    expect(pts.every(([, y]) => y < 700)).toBe(true) // sınır satırı payı (1 hücre = 12,5 m)
    // alt yarı deniz seviyesinin altında
    const wet = field(res, (_u, v) => (v < 0.5 ? 0.8 : 0.1), { seaLevelM: 40 })
    const dry = scatterPoints(wet, plant, 4)
    expect(dry.length).toBeGreaterThan(50)
    expect(dry.every(([, y]) => y < 700)).toBe(true)
  })
  it('büyük kaya seyrek, küçük sık', () => {
    const r = SCATTER_RULES.Kaya
    expect(sizedRule(r, 'Kaya (büyük)').density).toBeLessThan(r.density)
    expect(sizedRule(r, 'Kaya (küçük)').spacing).toBeLessThan(r.spacing)
    expect(sizedRule(r, 'Kaya (orta)')).toBe(r)
  })
})

describe('PNG okuyucu', () => {
  it('16 bit gri ve 8 bit RGBA, süzgeçli satırlar', () => {
    const g = path.join(tmp, 'g.png')
    writePng(g, 3, 3, 1, 16, [0, 1000, 65535, 2, 3, 4, 60000, 5, 6], [0, 1, 2])
    expect(readPng(g)).toMatchObject({ width: 3, height: 3, bits: 16, channels: 1 })
    expect([...readPng(g).data]).toEqual([0, 1000, 65535, 2, 3, 4, 60000, 5, 6])
    const c = path.join(tmp, 'c.png')
    const px = Array.from({ length: 2 * 2 * 4 }, (_, i) => (i * 37) % 256)
    writePng(c, 2, 2, 4, 8, px, [2, 1])
    expect([...readPng(c).data]).toEqual(px)
  })
})

describe('bölge dağıtım planı', () => {
  it('arazi + üretilmiş modeller → katmanlar; üretilmemişler ayrı', () => {
    const res = 33
    const hm = path.join(tmp, 'H.png')
    writePng(
      hm,
      res,
      res,
      1,
      16,
      Array.from({ length: res * res }, () => 30000)
    )
    const p = defaultProject('Evren')
    p.world = { regions: [{ id: 'r1', name: 'Kum Vadisi', biome: 'desert', description: '', time: 'day', density: 'normal' }], factions: [] }
    const a = (id: string, name: string, category: string, key: string, kind = 'model') =>
      ({ id, name, kind, category, subcategory: '', description: '', extra: { Evren: `r1:${key}` } }) as unknown as AssetSpec
    p.assets = [a('T1', 'Kum Vadisi arazisi', 'Arazi', 'terrain'), a('K1', 'Kaya (büyük)', 'Kaya', 'rock0'), a('B1', 'Kaktüs', 'Bitki', 'plant0'), a('S1', 'Rüzgâr', 'Ses', 'sfx0', 'sfx')]
    const job = (assetId: string, art: object): Job => ({
      id: `j${assetId}`,
      pipelineId: 'p',
      pipelineName: '',
      assetId,
      assetName: '',
      status: 'done',
      createdAt: 0,
      finishedAt: 1,
      outDir: '',
      nodes: { n: { status: 'done', progress: 100, logs: [], attempts: 1, outputs: { model: art as never } } },
      cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
      warnings: []
    })
    const terrain = { biome: 'desert', heightmap: hm, splat: '', sizeM: 200, heightM: 100, water: false, landscape: { resolution: res, scaleXyCm: 1, scaleZ: 1, locationZCm: 0 }, coverage: {} }
    const jobs = [job('T1', { kind: 'model', file: 'x.fbx', terrain }), job('K1', { kind: 'model', file: 'k.fbx' })]
    const plan = planScatter(p, jobs, 'r1', { density: 2 })
    const root = p.bible.technical.ueContentRoot.replace(/\/$/, '')
    // düzenli düzen (yeni projeler): her model kendi klasöründe
    expect(plan.terrainMesh).toBe(`${root}/Props/Arazi/T1_KumVadisiArazisi/SM_T1_KumVadisiArazisi`)
    expect(plan.label).toBe('AF_Dagitim_KumVadisi')
    expect(plan.layers.map((l) => [l.name, l.mesh])).toEqual([['Kaya (büyük)', `${root}/Props/Kaya/K1_KayaBuyuk/SM_K1_KayaBuyuk`]])
    // klasik düzen (eski projeler): kategori klasörü
    const classic = planScatter({ ...p, bible: { ...p.bible, technical: { ...p.bible.technical, ueLayout: 'classic' } } }, jobs, 'r1', { density: 2 })
    expect(classic.terrainMesh).toBe(`${root}/Arazi/SM_T1_KumVadisiArazisi`)
    expect(classic.layers[0].mesh).toBe(`${root}/Kaya/SM_K1_KayaBuyuk`)
    expect(plan.layers[0].rule.density).toBeCloseTo(SCATTER_RULES.Kaya.density * 0.3 * 2)
    expect(plan.layers[0].points.length).toBeGreaterThan(0)
    expect(plan.skipped).toEqual(['Kaktüs'])
    expect(() => planScatter(p, [], 'r1')).toThrow(/Önce bölgenin arazisini üretin/)
    expect(() => planScatter(p, jobs, 'yok')).toThrow(/Bölge bulunamadı/)
  })
})
