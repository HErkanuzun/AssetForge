// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı: her desen ve hazır doku kenarlarda dikişsiz döşenir; alanlar sınırlı ve sağlam; haritalar
// (renk, normal DirectX/OpenGL, ORM, yükseklik) doğru kanallarda; ayar düzeltme; PNG'lerin textures/ altına yazılması
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  TEX_PARAMS,
  TEX_PATTERNS,
  TEX_PRESETS,
  defaultTex,
  describeTexParams,
  fromPreset,
  heightAt,
  normalizeRamp,
  normalizeTex,
  normalizeTexBank,
  randomTex,
  rampLut,
  texFields,
  texMap
} from '../src/shared/texture'
import { saveTexture } from '../src/main/texture'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-tex-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const all = () => [...TEX_PRESETS.map((p) => fromPreset(p, 11)), ...TEX_PATTERNS.map((pattern) => normalizeTex({ ...defaultTex(), pattern, seed: 5, warp: 1, noise: 0.5 }))]

describe('dikişsiz döşeme', () => {
  it('her desen ve hazır doku u ve v yönünde tam 1 periyotla tekrar eder', () => {
    for (const p of all()) {
      let worst = 0
      for (let i = 0; i < 60; i++) {
        const u = (i * 0.618) % 1
        const v = (i * 0.377) % 1
        const a = heightAt(p, u, v)
        worst = Math.max(worst, Math.abs(a - heightAt(p, u + 1, v)), Math.abs(a - heightAt(p, u, v + 1)), Math.abs(a - heightAt(p, u - 2, v + 3)))
      }
      // 8 bitlik bir renk adımı ~4e-3; mermer damarındaki üs kayan nokta hatasını ~1e-6'ya büyütebilir
      expect(worst, `${p.pattern}`).toBeLessThan(1e-4)
    }
  })

  it('tuğla satırları tek sayı verilse de çift sayıya yuvarlanır (kaydırılmış sıralar dikişte bozulmaz)', () => {
    const p = normalizeTex({ ...defaultTex(), pattern: 'bricks', rows: 7, warp: 0, noise: 0 })
    expect(Math.abs(heightAt(p, 0.3, 0.001) - heightAt(p, 0.3, 1.001))).toBeLessThan(1e-9)
  })
})

describe('alanlar ve haritalar', () => {
  it('yükseklik 0…1 aralığında, NaN yok, desen düz değil', () => {
    for (const p of all()) {
      const f = texFields(p, 48)
      let lo = 1
      let hi = 0
      for (const v of f.height) {
        expect(Number.isFinite(v)).toBe(true)
        lo = Math.min(lo, v)
        hi = Math.max(hi, v)
      }
      expect(lo).toBeGreaterThanOrEqual(0)
      expect(hi).toBeLessThanOrEqual(1)
      expect(hi - lo, p.pattern).toBeGreaterThan(0.1)
    }
  })

  it('renk rampası uçlarda durak renklerini verir; bozuk rampa varsayılana döner, duraklar sıralanır', () => {
    const lut = rampLut([
      { at: 0, color: '#ff0000' },
      { at: 1, color: '#0000ff' }
    ])
    expect(Array.from(lut.subarray(0, 3))).toEqual([255, 0, 0])
    expect(Array.from(lut.subarray(255 * 3, 256 * 3))).toEqual([0, 0, 255])
    expect(normalizeRamp([{ at: 0.2, color: 'kırmızı' }])).toHaveLength(3)
    expect(
      normalizeRamp([
        { at: 0.9, color: '#FFFFFF' },
        { at: 0.1, color: '#000000' }
      ]).map((s) => s.color)
    ).toEqual(['#000000', '#ffffff'])
  })

  it('düz yüzeyin normali yukarı bakar; DirectX ve OpenGL yalnız yeşil kanalda ayrılır', () => {
    const flat = normalizeTex({ ...defaultTex(), contrast: 0.3, bias: 0.5 })
    const f = texFields(flat, 16)
    const n = texMap(flat, f, 'Normal')
    expect([n[0], n[1], n[2]]).toEqual([128, 128, 255])
    const p = fromPreset(TEX_PRESETS[0], 3)
    const g = texFields(p, 64)
    const dx = texMap(p, g, 'Normal')
    const gl = texMap(p, g, 'Normal', true)
    let differs = 0
    for (let i = 0; i < dx.length; i += 4) {
      expect(dx[i]).toBe(gl[i])
      expect(dx[i + 2]).toBe(gl[i + 2])
      expect(Math.abs(dx[i + 1] + gl[i + 1] - 255)).toBeLessThanOrEqual(1)
      if (dx[i + 1] !== gl[i + 1]) differs++
    }
    expect(differs).toBeGreaterThan(100)
  })

  it('ORM: kırmızı ortam kapanması, yeşil pürüz (çukur ile tepe arası), mavi metal', () => {
    const p = normalizeTex({ ...fromPreset(TEX_PRESETS[9], 2), roughLo: 0.9, roughHi: 0.2, metal: 0.6, grime: 0 })
    const f = texFields(p, 32)
    const orm = texMap(p, f, 'ORM')
    for (let i = 0; i < 32 * 32; i++) {
      expect(orm[i * 4]).toBe(255)
      expect(orm[i * 4 + 1]).toBeGreaterThanOrEqual(Math.floor(0.2 * 255))
      expect(orm[i * 4 + 1]).toBeLessThanOrEqual(Math.ceil(0.9 * 255))
      expect(orm[i * 4 + 2]).toBe(153)
      expect(orm[i * 4 + 3]).toBe(255)
    }
    const h = texMap(p, f, 'Height')
    expect(h[0]).toBe(h[1])
    expect(h[0]).toBe(Math.round(f.height[0] * 255))
  })
})

describe('ayarlar', () => {
  it('bozuk değerler aralığa çekilir, tam sayılar yuvarlanır, bilinmeyen desen buluta döner', () => {
    const p = normalizeTex({ pattern: 'lego', scale: 99.6, octaves: 2.4, gap: -1, seed: -9.2 })
    expect(p.pattern).toBe('clouds')
    expect(p.scale).toBe(32)
    expect(p.octaves).toBe(2)
    expect(p.gap).toBe(0)
    expect(p.seed).toBe(9)
    for (const s of TEX_PARAMS) expect(normalizeTex({})[s.key]).toBe(s.def)
  })

  it('hazır dokular ve rastgele üretim: aynı tohum aynı doku, banka sınırı', () => {
    expect(new Set(TEX_PRESETS.map((p) => p.id)).size).toBe(TEX_PRESETS.length)
    expect(randomTex(42)).toEqual(randomTex(42))
    expect(randomTex(42)).not.toEqual(randomTex(43))
    expect(normalizeTexBank(Array.from({ length: 120 }, () => ({})))).toHaveLength(80)
    expect(normalizeTexBank('x')).toEqual([])
    const d = describeTexParams(fromPreset(TEX_PRESETS[1], 1))
    expect(d).toContain('pattern = bricks')
    expect(d).toContain('ramp = #3b3632@0')
  })
})

describe('diske yazma', () => {
  const png = (extra = 100) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: extra }, () => 0)])

  it('dört harita textures/<ad>/<ad>_<Harita>.png olarak yazılır; aynı ad yeniden yazılır', () => {
    const dir = path.join(tmp, 'proje')
    const r = saveTexture(dir, 'Taş duvar', [
      { map: 'BaseColor', png: png() },
      { map: 'Normal', png: png() },
      { map: 'ORM', png: png() },
      { map: 'Height', png: png() }
    ])
    expect(r.folder).toBe(path.join(dir, 'textures', 'Taş_duvar'))
    expect(r.files.map((f) => path.basename(f))).toEqual(['Taş_duvar_BaseColor.png', 'Taş_duvar_Normal.png', 'Taş_duvar_ORM.png', 'Taş_duvar_Height.png'])
    const again = saveTexture(dir, 'Taş duvar', [{ map: 'BaseColor', png: png(200) }])
    expect(fs.statSync(again.files[0]).size).toBe(208)
    expect(fs.readdirSync(r.folder).filter((f) => f.includes('forge-tmp'))).toEqual([])
  })

  it('PNG olmayan veri, bilinmeyen ya da yinelenen harita reddedilir; ad klasör dışına çıkamaz', () => {
    const dir = path.join(tmp, 'proje2')
    expect(() => saveTexture(dir, 'x', [{ map: 'BaseColor', png: new Uint8Array(100) }])).toThrow()
    expect(() => saveTexture(dir, 'x', [{ map: 'Diffuse' as 'BaseColor', png: png() }])).toThrow()
    expect(() =>
      saveTexture(dir, 'x', [
        { map: 'ORM', png: png() },
        { map: 'ORM', png: png() }
      ])
    ).toThrow()
    const r = saveTexture(dir, '../../dışarı', [{ map: 'Height', png: png() }])
    expect(path.dirname(r.folder)).toBe(path.join(dir, 'textures'))
  })
})
