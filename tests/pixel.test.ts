// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi: kare kodlama, belge düzeltme, çizim işlemleri (çizgi, dikdörtgen, doldurma, ayna, kaydırma),
// renk azaltma ve palet değişimi, sprite sheet ve Aseprite JSON, GIF kodlayıcı (çözücüyle gidiş-dönüş), dosyalar
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  PALETTES,
  decodeFrame,
  encodeFrame,
  encodeGif,
  fill,
  flipX,
  frameRgba,
  line,
  newPixelDoc,
  normalizePixelDoc,
  paletteFrom,
  quantize,
  rect,
  remap,
  removeColor,
  setPx,
  sheetJson,
  sheetLayout,
  sheetRgba,
  shift
} from '../src/shared/pixel'
import { exportPixel, listPixel, readImage, removePixel, savePixel } from '../src/main/pixel'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-px-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const rnd = (n: number, k: number, seed: number) => {
  let a = seed
  return Uint8Array.from({ length: n }, () => {
    a = (a * 1103515245 + 12345) >>> 0
    return (a >>> 16) % (k + 1)
  })
}
const grid = (w: number, h: number) => ({ w, h, data: new Uint8Array(w * h) })
const rows = (c: { w: number; h: number; data: Uint8Array }) => Array.from({ length: c.h }, (_, y) => Array.from(c.data.subarray(y * c.w, (y + 1) * c.w)).join(''))

/** Test için en küçük GIF çözücü: boyut ve karelerin indeks verisi */
function decodeGif(b: Uint8Array) {
  let p = 6
  const W = b[p] | (b[p + 1] << 8)
  const H = b[p + 2] | (b[p + 3] << 8)
  const packed = b[p + 4]
  p += 7
  if (packed & 0x80) p += 3 * (1 << ((packed & 7) + 1))
  const frames: Uint8Array[] = []
  let loop = false
  while (p < b.length) {
    const t = b[p++]
    if (t === 0x3b) break
    if (t === 0x21) {
      if (b[p] === 0xff) loop = true
      p++
      while (b[p]) p += b[p] + 1
      p++
      continue
    }
    p += 9
    const minCode = b[p++]
    const data: number[] = []
    while (b[p]) {
      data.push(...b.subarray(p + 1, p + 1 + b[p]))
      p += b[p] + 1
    }
    p++
    const clear = 1 << minCode
    const eoi = clear + 1
    let size = minCode + 1
    let next = eoi + 1
    let dict: number[][] = []
    const reset = () => {
      dict = Array.from({ length: clear }, (_, i) => [i])
      size = minCode + 1
      next = eoi + 1
    }
    reset()
    const out: number[] = []
    let pos = 0
    let prev: number[] | null = null
    for (;;) {
      let c = 0
      for (let i = 0; i < size; i++) c |= ((data[(pos + i) >> 3] >> ((pos + i) & 7)) & 1) << i
      pos += size
      if (c === clear) {
        reset()
        prev = null
        continue
      }
      if (c === eoi) break
      const entry = c < next && dict[c] ? dict[c] : [...prev!, prev![0]]
      out.push(...entry)
      if (prev) {
        if (next < 4096) dict[next++] = [...prev, entry[0]]
        if (next === 1 << size && size < 12) size++
      }
      prev = entry
    }
    frames.push(Uint8Array.from(out))
  }
  return { W, H, frames, loop }
}

describe('kareler ve belgeler', () => {
  it('kare kodlaması kayıpsız; bozuk veri boş kareye, palet dışı renk saydama döner', () => {
    const f = rnd(48 * 48, 20, 3)
    expect(decodeFrame(encodeFrame(f), f.length, 20)).toEqual(f)
    expect(decodeFrame('%%%', 16, 4)).toEqual(new Uint8Array(16))
    expect(decodeFrame(encodeFrame(Uint8Array.from([9, 9, 1])), 5, 4)).toEqual(Uint8Array.from([0, 0, 1, 0, 0]))
  })

  it('belge düzeltilir: boyut sınırları, geçersiz kimlik ve renkler, kare ve fps sınırları', () => {
    const d = normalizePixelDoc({ id: '../x', w: 1000, h: 1, palette: ['#ABCDEF', 'kırmızı'], frames: Array.from({ length: 80 }, () => ''), fps: 99 })
    expect(d.id).toMatch(/^px/)
    expect([d.w, d.h]).toEqual([256, 4])
    expect(d.palette).toEqual(['#abcdef'])
    expect(d.frames).toHaveLength(64)
    expect(d.fps).toBe(30)
    const n = newPixelDoc('Kahraman', 32, 32, PALETTES[0].colors)
    expect(n.frames).toHaveLength(1)
    expect(decodeFrame(n.frames[0], 1024, 16).every((v) => v === 0)).toBe(true)
  })
})

describe('çizim', () => {
  it('çizgi uçları birleştirir, dikdörtgen içi boş ya da dolu, ayna karşı tarafı da boyar', () => {
    const c = grid(8, 8)
    line(c, 0, 0, 7, 3, 1)
    expect(c.data[0]).toBe(1)
    expect(c.data[3 * 8 + 7]).toBe(1)
    expect(c.data.filter((v) => v === 1).length).toBe(8)
    const r = grid(5, 4)
    rect(r, 0, 0, 4, 3, 2, false)
    expect(rows(r)).toEqual(['22222', '20002', '20002', '22222'])
    rect(r, 1, 1, 3, 2, 3, true)
    expect(rows(r)[1]).toBe('23332')
    const m = grid(6, 1)
    setPx(m, 1, 0, 4, true)
    expect(rows(m)).toEqual(['040040'])
  })

  it('doldurma yalnız bitişik aynı renkli alanı doldurur', () => {
    const c = grid(6, 6)
    rect(c, 1, 1, 4, 4, 1, false)
    fill(c, 2, 2, 5)
    expect(rows(c)).toEqual(['000000', '011110', '015510', '015510', '011110', '000000'])
    fill(c, 0, 0, 7)
    expect(c.data.filter((v) => v === 7).length).toBe(20)
  })

  it('kaydırma kenardan sarar, yatay çevirme iki kez uygulanınca aynısı', () => {
    const f = Uint8Array.from([1, 2, 3, 4, 5, 6])
    expect(Array.from(shift(f, 3, 2, 1, 0))).toEqual([3, 1, 2, 6, 4, 5])
    expect(Array.from(shift(f, 3, 2, 0, 1))).toEqual([4, 5, 6, 1, 2, 3])
    expect(Array.from(flipX(f, 3, 2))).toEqual([3, 2, 1, 6, 5, 4])
    expect(flipX(flipX(f, 3, 2), 3, 2)).toEqual(f)
  })
})

describe('renk', () => {
  it('paletteki renkler aynen geri bulunur, yarı saydam altı saydam olur', () => {
    const f = rnd(16 * 16, 16, 5)
    const rgba = frameRgba(f, 16, 16, PALETTES[0].colors)
    expect(quantize(rgba, PALETTES[0].colors)).toEqual(f)
    expect(Array.from(quantize(Uint8ClampedArray.from([255, 0, 0, 100, 255, 0, 0, 200]), ['#000000', '#ff0000']))).toEqual([0, 2])
  })

  it('görselden palet: gerçek renkleri bulur, yakın tonları ayrı saymaz', () => {
    const f = Uint8Array.from({ length: 64 * 64 }, (_, i) => (i % 64 < 32 ? 3 : 9) + (i % 7 === 0 ? 1 : 0))
    const pal = paletteFrom(frameRgba(f, 64, 64, PALETTES[0].colors), 16)
    expect(pal).toHaveLength(4)
    expect(quantize(frameRgba(f, 64, 64, PALETTES[0].colors), pal).every((v) => v > 0)).toBe(true)
  })

  it('palet değişince pikseller en yakın renge geçer; renk silinince sonraki indeksler kayar', () => {
    const data = Uint8Array.from([0, 1, 2, 3])
    expect(Array.from(remap(data, ['#000000', '#ff0000', '#ffffff'], ['#fefefe', '#010101']))).toEqual([0, 2, 2, 1])
    const r = removeColor(data, ['#000000', '#ff0000', '#fe0000'], 1)
    expect(r.palette).toEqual(['#000000', '#fe0000'])
    expect(Array.from(r.data)).toEqual([0, 1, 2, 2])
  })
})

describe('dışa aktarma biçimleri', () => {
  it('sprite sheet düzeni ve kare yerleşimi; Aseprite JSON', () => {
    expect(sheetLayout(5, 16, 16, 2, false)).toMatchObject({ cols: 5, rows: 1, width: 160, height: 32 })
    const g = sheetLayout(5, 16, 16, 1, true)
    expect([g.cols, g.rows, g.width, g.height]).toEqual([3, 2, 48, 32])
    expect(g.rects[4]).toEqual({ x: 16, y: 16, w: 16, h: 16 })
    const doc = { w: 2, h: 1, palette: ['#ff0000', '#00ff00'] }
    const { rgba, layout } = sheetRgba([Uint8Array.from([1, 0]), Uint8Array.from([0, 2])], doc, 1, false)
    expect(layout.width).toBe(4)
    expect(Array.from(rgba)).toEqual([255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 255])
    const j = sheetJson('Koşu', 'Koşu_sheet.png', g, 10, 1)
    expect(j.frames).toHaveLength(5)
    expect(j.frames[0].duration).toBe(100)
    expect(j.meta.frameTags[0]).toEqual({ name: 'Koşu', from: 0, to: 4, direction: 'forward' })
  })

  it('GIF kayıpsız çözülür: küçük ve büyük paletler, sözlüğün dolup sıfırlandığı büyük kareler, ölçek, döngü', () => {
    for (const [w, h, k, sc] of [
      [16, 16, 2, 1],
      [64, 64, 32, 1],
      [128, 128, 64, 1],
      [20, 12, 7, 3]
    ]) {
      const pal = Array.from({ length: k }, (_, i) => '#' + ((i * 1234567) % 0xffffff).toString(16).padStart(6, '0'))
      const frames = [rnd(w * h, k, 7), rnd(w * h, k, 9), new Uint8Array(w * h)]
      const g = encodeGif(frames, w, h, pal, 8, sc)
      expect(Buffer.from(g.subarray(0, 6)).toString('latin1')).toBe('GIF89a')
      const d = decodeGif(g)
      expect([d.W, d.H, d.frames.length, d.loop]).toEqual([w * sc, h * sc, 3, true])
      for (let f = 0; f < 3; f++) for (let y = 0; y < h * sc; y++) for (let x = 0; x < w * sc; x++) expect(d.frames[f][y * w * sc + x]).toBe(frames[f][Math.floor(y / sc) * w + Math.floor(x / sc)])
    }
  })
})

describe('dosyalar', () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
  it('belgeler pixel/ altında saklanır, listelenir, silinince .trash klasörüne taşınır', () => {
    const dir = path.join(tmp, 'p1')
    const a = savePixel(dir, newPixelDoc('A', 16, 16, PALETTES[3].colors))
    const b = savePixel(dir, { ...newPixelDoc('B', 8, 8, PALETTES[3].colors), at: 1 })
    fs.writeFileSync(path.join(dir, 'pixel', 'bozuk.json'), '{')
    expect(
      listPixel(dir)
        .map((d) => d.name)
        .sort()
    ).toEqual(['A', 'B'])
    removePixel(dir, a.id)
    expect(listPixel(dir).map((d) => d.id)).toEqual([b.id])
    expect(fs.readdirSync(path.join(dir, 'pixel', '.trash'))).toHaveLength(1)
    expect(() => removePixel(dir, '../../x')).toThrow()
  })

  it('dışa aktarma sprites/<ad>/ altına yazar; bilinmeyen parça, biçimi tutmayan dosya reddedilir', () => {
    const dir = path.join(tmp, 'p2')
    const gif = encodeGif([new Uint8Array(4)], 2, 2, ['#000000'], 8)
    const r = exportPixel(dir, 'Koşan kedi', [
      { part: 'sheet.png', bytes: png },
      { part: 'sheet.json', bytes: new TextEncoder().encode('{"frames":[]}') },
      { part: 'anim.gif', bytes: gif },
      { part: 'f00.png', bytes: png }
    ])
    expect(r.folder).toBe(path.join(dir, 'sprites', 'Koşan_kedi'))
    expect(r.files.map((f) => path.basename(f))).toEqual(['Koşan_kedi_sheet.png', 'Koşan_kedi_sheet.json', 'Koşan_kedi_anim.gif', 'Koşan_kedi_f00.png'])
    expect(() => exportPixel(dir, 'x', [{ part: '../evil.png', bytes: png }])).toThrow()
    expect(() => exportPixel(dir, 'x', [{ part: 'anim.gif', bytes: png }])).toThrow()
    expect(() => exportPixel(dir, 'x', [{ part: 'sheet.json', bytes: new TextEncoder().encode('{') }])).toThrow()
    expect(path.dirname(exportPixel(dir, '../../dışarı', [{ part: 'sheet.png', bytes: png }]).folder)).toBe(path.join(dir, 'sprites'))
  })

  it('içe aktarma yalnız mutlak yoldaki görsel dosyalarını okur', () => {
    const f = path.join(tmp, 'a.png')
    fs.writeFileSync(f, png)
    expect(readImage(f)).toEqual(png)
    expect(() => readImage('a.png')).toThrow()
    const t = path.join(tmp, 'a.txt')
    fs.writeFileSync(t, 'x')
    expect(() => readImage(t)).toThrow()
  })
})
