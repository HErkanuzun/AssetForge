// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza görselleri: ölçü tablosu, anahtar görsel prompt'u / asset'i, README; üretilmiş görsel listesi;
// FORGE_BLENDER=<blender.exe> ile canlı: tüm kapsüllerin ölçüsü, saydam logo, odak (sol üçte birdeki kule)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/settings', async (orig) => {
  const m = await orig<typeof import('../src/main/settings')>()
  return { ...m, getSettings: () => ({ ...m.getSettings(), blenderPath: process.env.FORGE_BLENDER || m.getSettings().blenderPath }) }
})

import { keyArtAsset, keyArtPrompt, nextPromoId, promoReadme, STORE_ASSETS } from '../src/shared/promo'
import { PIPELINE_TEMPLATES, defaultProject } from '../src/shared/templates'
import { producedImages, runPromo } from '../src/main/release/promo'
import { readPng } from '../src/main/world/png'
import type { Job } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-promo-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

function writeRgbPng(file: string, w: number, h: number, px: (x: number, y: number) => [number, number, number]) {
  const rows = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = px(x, y)
      const o = y * (w * 3 + 1) + 1 + x * 3
      rows[o] = r
      rows[o + 1] = g
      rows[o + 2] = b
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
  ihdr[8] = 8
  ihdr[9] = 2
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
}

describe('mağaza ölçüleri', () => {
  it('Steam ve itch tablosu tutarlı', () => {
    const ids = STORE_ASSETS.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(STORE_ASSETS.map((a) => a.file)).size).toBe(ids.length)
    const steam = Object.fromEntries(STORE_ASSETS.filter((a) => a.store === 'steam').map((a) => [a.label, `${a.w}x${a.h}`]))
    expect(steam).toMatchObject({
      'Header Capsule': '920x430',
      'Small Capsule': '462x174',
      'Main Capsule': '1232x706',
      'Vertical Capsule': '748x896',
      'Library Capsule': '600x900',
      'Library Hero': '3840x1240'
    })
    // Kahraman görselde metin yasak, logo saydam ayrı
    expect(STORE_ASSETS.find((a) => a.id === 'steam_lib_hero')!.logo).toBe('no')
    expect(STORE_ASSETS.find((a) => a.id === 'steam_lib_logo')!.logo).toBe('only')
  })
  it('anahtar görsel prompt’u, asset’i ve hattı', () => {
    const p = defaultProject('Kule')
    p.bible.projectName = 'Kırılma'
    p.bible.genre = 'aksiyon macera'
    p.bible.moodKeywords = ['melankolik', 'gün batımı']
    const pr = keyArtPrompt(p)
    expect(pr).toContain('"Kırılma"')
    expect(pr).toContain('melankolik')
    expect(pr).toMatch(/No text, no letters, no logo/)
    expect(nextPromoId([])).toBe('TAN001')
    const a = keyArtAsset(p, nextPromoId([{ id: 'TAN001' } as never]))
    expect(a).toMatchObject({ id: 'TAN002', kind: 'image', category: 'Tanıtım', role: 'key_art', pipelineId: 'tpl_key_art' })
    const tpl = PIPELINE_TEMPLATES.find((t) => t.id === 'tpl_key_art')!
    expect(tpl.nodes.map((n) => n.type)).toEqual(['asset.input', 'prompt.generate', 'image.openai', 'qa.review'])
    expect(tpl.nodes.find((n) => n.type === 'image.openai')!.params.size).toBe('1536x1024')
  })
  it('README mağaza bölümleri ve uyarılar', () => {
    const p = defaultProject('Kule')
    const md = promoReadme(p, {
      dir: 'd',
      files: [{ id: 'steam_header', label: 'Header Capsule', store: 'steam', file: 'x', w: 920, h: 430 }],
      focus: [0.3, 0.4],
      keyArt: [1920, 1080],
      warnings: ['büyütüldü']
    })
    expect(md).toContain('## Steam')
    expect(md).not.toContain('## itch.io')
    expect(md).toContain('`steam/header_capsule.png` — Header Capsule 920×430')
    expect(md).toContain('- büyütüldü')
  })
  it('üretilmiş görseller: son iş, Tanıtım önce, kayıp dosya atlanır', () => {
    const p = defaultProject('Kule')
    const f1 = path.join(tmp, 'a.png')
    const f2 = path.join(tmp, 'b.png')
    fs.writeFileSync(f1, 'x')
    fs.writeFileSync(f2, 'x')
    p.assets = [
      { id: 'A', name: 'Doku', category: 'Zemin' },
      { id: 'K', name: 'Anahtar', category: 'Tanıtım' },
      { id: 'M', name: 'Kayıp', category: 'Zemin' }
    ] as never
    const job = (assetId: string, file: string, at: number): Job =>
      ({ id: `j${assetId}${at}`, assetId, status: 'done', finishedAt: at, nodes: { n: { status: 'done', outputs: { image: { kind: 'image', files: [file] } } } } }) as never
    const r = producedImages(p, [job('A', f1, 5), job('K', f2, 1), job('A', path.join(tmp, 'eski.png'), 2), job('M', path.join(tmp, 'yok.png'), 9)])
    expect(r.map((x) => [x.assetId, path.basename(x.file)])).toEqual([
      ['K', 'b.png'],
      ['A', 'a.png']
    ])
  })
  it('girdi denetimi', async () => {
    const p = defaultProject('Kule')
    await expect(runPromo(p, tmp, { keyArt: path.join(tmp, 'yok.png'), title: 'X', stores: ['steam'] })).rejects.toThrow(/Anahtar görsel/)
    const k = path.join(tmp, 'k.png')
    writeRgbPng(k, 4, 4, () => [0, 0, 0])
    await expect(runPromo(p, tmp, { keyArt: k, title: ' ', stores: ['steam'] })).rejects.toThrow(/Oyun adı ya da logo/)
  })
})

describe.skipIf(!process.env.FORGE_BLENDER)('Blender canlı', () => {
  it('kule sol üçte birde: tüm kapsüller doğru ölçüde, logo saydam, odak bulunur', async () => {
    // 1920×1080 gün batımı + kule (x ≈ 0.3), dağ sırtları
    const key = path.join(tmp, 'keyart.png')
    const W = 1920
    const H = 1080
    writeRgbPng(key, W, H, (x, y) => {
      const u = x / W
      const v = y / H
      const ridge = 0.6 - 0.08 * Math.abs(Math.sin(u * 7.3)) - 0.04 * Math.abs(Math.sin(u * 19.1))
      if (Math.abs(u - 0.3) < 0.018 + Math.max(0, v - 0.25) * 0.03 && v > 0.22) return [12, 8, 16]
      if (v > ridge) return [70, 38, 70]
      return [Math.round(90 + 150 * v), Math.round(60 + 120 * v), Math.round(170 - 60 * v)]
    })
    const p = defaultProject('Kule')
    p.bible.projectName = 'Kırılma'
    const r = await runPromo(p, tmp, { keyArt: key, title: 'Kırılma: Son Işık', subtitle: 'Bir kule', stores: ['steam', 'itch'] })
    expect(r.files).toHaveLength(STORE_ASSETS.filter((a) => a.store === 'steam' || a.store === 'itch').length)
    for (const f of r.files) {
      const a = STORE_ASSETS.find((x) => x.id === f.id)!
      const png = readPng(f.file)
      if (a.logo === 'only') {
        expect(png.channels).toBe(4)
        expect(png.width <= a.w && png.height <= a.h).toBe(true)
        // köşe saydam, orta opak
        expect(png.data[3]).toBe(0)
      } else expect([png.width, png.height]).toEqual([a.w, a.h])
    }
    expect(r.focus[0]).toBeGreaterThan(0.22)
    expect(r.focus[0]).toBeLessThan(0.38)
    expect(fs.readFileSync(path.join(r.dir, 'STORE_ASSETS.md'), 'utf8')).toContain('Library Hero')
    expect(fs.existsSync(path.join(r.dir, '_spec.json'))).toBe(false)
    // Kapsülde logo konunun karşı tarafında: açık renkli yazı pikselleri sağda (sentetik gökyüzünde beyaz yok)
    const hdr = readPng(r.files.find((f) => f.id === 'steam_header')!.file)
    const white = (x0: number, x1: number) => {
      let n = 0
      for (let y = 0; y < hdr.height; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * hdr.width + x) * hdr.channels
          if (hdr.data[i] > 235 && hdr.data[i + 1] > 225 && hdr.data[i + 2] > 200) n++
        }
      return n
    }
    const half = Math.round(hdr.width / 2)
    expect(white(half, hdr.width)).toBeGreaterThan(500)
    expect(white(half, hdr.width)).toBeGreaterThan(white(0, half) * 4)

    // Mobil mağazalar: Google Play (simge, tanıtım görseli, Android simgeleri) ve App Store (saydamlıksız 1024 + Contents.json)
    const m = await runPromo(p, tmp, { keyArt: key, title: 'Kırılma: Son Işık', stores: ['gplay', 'appstore'] })
    const mobile = STORE_ASSETS.filter((a) => a.store === 'gplay' || a.store === 'appstore')
    expect(m.files.map((f) => f.id).sort()).toEqual(mobile.map((a) => a.id).sort())
    for (const f of m.files) {
      const a = STORE_ASSETS.find((x) => x.id === f.id)!
      const png = readPng(f.file)
      expect([png.width, png.height]).toEqual([a.w, a.h])
      expect(f.file.replace(/\\/g, '/').endsWith(a.file)).toBe(true)
    }
    expect(readPng(m.files.find((f) => f.id === 'appstore_icon')!.file).channels).toBe(3)
    const contents = JSON.parse(fs.readFileSync(path.join(m.dir, 'app-store/AppIcon.appiconset/Contents.json'), 'utf8'))
    expect(contents.images[0].filename).toBe('icon_1024.png')
    expect(fs.readFileSync(path.join(m.dir, 'STORE_ASSETS.md'), 'utf8')).toContain('Google Play')
    // önceki Steam görselleri yerinde (yalnızca seçilen mağazaların klasörleri yenilenir)
    expect(fs.existsSync(r.files.find((f) => f.id === 'steam_header')!.file)).toBe(true)
  }, 300000)
})
