// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi üretim teknikleri: pikselleştirme (baskın renk, zemin silme, dithering), kontur, kırıntı temizliği,
// pixel-perfect, dama ve gölge fırçaları, ton rampası, tuval boyutu ve yoğunluk, animasyon üreticileri, kare süreleri
// ve etiketler (zaman çizelgesi, Aseprite JSON, GIF gecikmeleri), yapay zekâ ızgarası ve istemleri
import { describe, expect, it } from 'vitest'
import { encodeFrame, encodeGif, frameMs, hexRgb, normalizePixelDoc, playOrder, sheetJson, sheetLayout, spliceTimeline } from '../src/shared/pixel'
import {
  bounds,
  breathe,
  cleanOrphans,
  darkest,
  ditherPx,
  downsample,
  fitBox,
  flash,
  flipY,
  hueRamp,
  isLCorner,
  jump,
  knockoutBackground,
  linePoints,
  offset,
  outline,
  paletteCycle,
  pixelizeImage,
  quantizeDither,
  resizeCanvas,
  scaleIndexed,
  shadePx,
  squash
} from '../src/shared/pixelFx'
import { GRID_ALPHABET, frameToGrid, gridToFrame, paletteLegend, spriteImagePrompt, spriteTask } from '../src/shared/pixelAi'
import { spriteAi } from '../src/main/ai/pixel'
import { defaultProject } from '../src/shared/templates'

/** w×h RGBA, her piksel için renk veren işlevle */
function img(w: number, h: number, f: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = f(x, y)
      data.set(c, (y * w + x) * 4)
    }
  return { w, h, data }
}
const px = (rgba: Uint8ClampedArray, w: number, x: number, y: number) => Array.from(rgba.subarray((y * w + x) * 4, (y * w + x) * 4 + 4))
const grid = (rows: string[]) => {
  const w = rows[0].length
  return {
    w,
    h: rows.length,
    data: Uint8Array.from(
      rows
        .join('')
        .split('')
        .map((c) => (c === '.' ? 0 : Number(c)))
    )
  }
}
const show = (d: Uint8Array, w: number) => Array.from({ length: d.length / w }, (_, y) => Array.from(d.subarray(y * w, (y + 1) * w), (v) => (v ? String(v) : '.')).join(''))

describe('görselden piksel ızgarasına', () => {
  it('fitBox oranı koruyup ortalar', () => {
    expect(fitBox(200, 100, 32, 32)).toEqual({ x: 0, y: 8, w: 32, h: 16 })
    expect(fitBox(100, 100, 16, 16, 1)).toEqual({ x: 1, y: 1, w: 14, h: 14 })
  })

  it('baskın renk kenar yumuşatma ara renklerini atar, ortalama karıştırır', () => {
    // Her 4×4 hücrenin dörtte biri mavi: mode kırmızı, average kırmızıya yakın mor
    const src = img(8, 8, (x, y) => (x % 2 === 1 && y % 2 === 1 ? [0, 0, 255, 255] : [255, 0, 0, 255]))
    expect(px(downsample(src, 2, 2, 'mode'), 2, 0, 0)).toEqual([255, 0, 0, 255])
    const avg = px(downsample(src, 2, 2, 'average'), 2, 0, 0)
    expect(avg[0]).toBeGreaterThan(180)
    expect(avg[2]).toBeGreaterThan(40)
  })

  it('yarısından azı dolu hücre saydam kalır', () => {
    const src = img(4, 4, (x) => (x === 0 ? [10, 10, 10, 255] : [0, 0, 0, 0]))
    expect(px(downsample(src, 1, 1, 'mode'), 1, 0, 0)[3]).toBe(0)
  })

  it('zemin silme kenara bağlı zemini siler, içerideki aynı rengi bırakır', () => {
    // Magenta zemin, ortada koyu halka, halkanın içi yine magenta
    const src = img(12, 12, (x, y) => {
      const ring = x >= 3 && x <= 8 && y >= 3 && y <= 8
      const inner = x >= 5 && x <= 6 && y >= 5 && y <= 6
      return ring && !inner ? [20, 20, 30, 255] : [255, 0, 255, 255]
    })
    const out = knockoutBackground(src)
    expect(px(out, 12, 0, 0)[3]).toBe(0)
    expect(px(out, 12, 4, 4)[3]).toBe(255)
    expect(px(out, 12, 5, 5)).toEqual([255, 0, 255, 255])
  })

  it('kenarı karışık görselde zemin silmez', () => {
    const src = img(8, 8, (x, y) => [(x * 37) % 256, (y * 53) % 256, ((x + y) * 29) % 256, 255])
    expect(knockoutBackground(src)).toEqual(src.data)
  })
})

describe('dithering', () => {
  const pal = ['#000000', '#ffffff']
  const gray = img(8, 8, () => [128, 128, 128, 255])

  it('yokken her piksel en yakın renk', () => {
    const d = quantizeDither(gray.data, 8, 8, pal, 'none')
    expect(new Set(d).size).toBe(1)
  })

  it('düzenli (Bayer) orta griyi iki renge dengeli böler', () => {
    const d = quantizeDither(gray.data, 8, 8, pal, 'ordered', 1)
    const white = d.filter((v) => v === 2).length
    expect(white).toBeGreaterThan(16)
    expect(white).toBeLessThan(48)
    // Desen 4×4 tekrar eder
    expect(Array.from(d.subarray(0, 4))).toEqual(Array.from(d.subarray(4, 8)))
  })

  it('Floyd–Steinberg ortalama parlaklığı korur', () => {
    const d = quantizeDither(gray.data, 8, 8, pal, 'floyd', 1)
    const white = d.filter((v) => v === 2).length
    expect(Math.abs(white - 32)).toBeLessThanOrEqual(4)
  })

  it('saydam pikseller saydam kalır', () => {
    const src = img(4, 1, (x) => (x < 2 ? [0, 0, 0, 0] : [250, 250, 250, 255]))
    expect(Array.from(quantizeDither(src.data, 4, 1, pal, 'floyd', 1))).toEqual([0, 0, 2, 2])
  })
})

describe('kontur ve temizlik', () => {
  const g = grid(['.....', '.....', '..1..', '.....', '.....'])

  it('dış kontur 4 yön artı, 8 yön kare çizer; iç kontur kenarı boyar', () => {
    expect(show(outline(g.data, 5, 5, 2, 'outer4'), 5)).toEqual(['.....', '..2..', '.212.', '..2..', '.....'])
    expect(show(outline(g.data, 5, 5, 2, 'outer8'), 5)).toEqual(['.....', '.222.', '.212.', '.222.', '.....'])
    const block = grid(['111', '111', '111'])
    expect(show(outline(block.data, 3, 3, 2, 'inner'), 3)).toEqual(['222', '212', '222'])
  })

  it('kırıntı temizliği tek pikseli siler, çizgiye dokunmaz', () => {
    const noisy = grid(['3333', '3313', '3333', '3333'])
    expect(show(cleanOrphans(noisy.data, 4, 4), 4)).toEqual(['3333', '3333', '3333', '3333'])
    const lineG = grid(['....', '1111', '....', '....'])
    expect(show(cleanOrphans(lineG.data, 4, 4), 4)).toEqual(show(lineG.data, 4))
    // Çapraz komşusu aynı renkte olan piksel kalır
    const diag = grid(['2...', '.2..', '....', '....'])
    expect(show(cleanOrphans(diag.data, 4, 4), 4)).toEqual(show(diag.data, 4))
  })

  it('en koyu renk konturda kullanılır', () => {
    expect(darkest(['#ffffff', '#202020', '#808080'])).toBe(2)
  })
})

describe('fırçalar', () => {
  it('çizgi noktaları sırayla ve uçlar dahil', () => {
    const pts = linePoints(0, 0, 3, 1)
    expect(pts[0]).toEqual({ x: 0, y: 0 })
    expect(pts.at(-1)).toEqual({ x: 3, y: 1 })
    expect(pts).toHaveLength(4)
  })

  it('L köşesi tanınır, düz ve çapraz çizgiler değil', () => {
    expect(isLCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 })).toBe(true)
    expect(isLCorner({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 })).toBe(false)
    expect(isLCorner({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 })).toBe(false)
  })

  it('dama fırçası tek bir dama deseni verir, aynadaki yarı da aynı desene oturur', () => {
    const c = { w: 4, h: 2, data: new Uint8Array(8) }
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) ditherPx(c, x, y, 1, true)
    expect(show(c.data, 4)).toEqual(['1.1.', '.1.1'])
  })

  it('gölge fırçası darbe başındaki değerden bir adım kayar, saydama dokunmaz', () => {
    const base = Uint8Array.from([0, 1, 3, 4])
    const c = { w: 4, h: 1, data: base.slice() }
    for (let x = 0; x < 4; x++) {
      shadePx(c, base, x, 0, 1, 4)
      shadePx(c, base, x, 0, 1, 4)
    }
    expect(Array.from(c.data)).toEqual([0, 2, 4, 4])
    shadePx(c, base, 1, 0, -1, 4)
    expect(c.data[1]).toBe(1)
  })
})

describe('ton rampası', () => {
  const lum = (h: string) => {
    const [r, g, b] = hexRgb(h)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  it('koyudan açığa sıralı ve gölgesi maviye kayar', () => {
    const r = hueRamp('#c04020', 5, 25)
    expect(r).toHaveLength(5)
    for (let i = 1; i < r.length; i++) expect(lum(r[i])).toBeGreaterThan(lum(r[i - 1]))
    const [dr, , db] = hexRgb(r[0])
    const [br, , bb] = hexRgb('#c04020')
    expect(db / Math.max(1, dr)).toBeGreaterThan(bb / br)
  })
  it('gri renkte tonu değiştirmez', () => {
    for (const c of hueRamp('#808080', 4)) {
      const [r, g, b] = hexRgb(c)
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(2)
    }
  })
})

describe('tuval boyutu ve yoğunluk', () => {
  const g = grid(['12', '34'])
  it('tuval büyütme çizimi sabitlenen yere koyar, küçültme kırpar', () => {
    expect(show(resizeCanvas(g.data, 2, 2, 4, 4, 0, 0), 4)).toEqual(['12..', '34..', '....', '....'])
    expect(show(resizeCanvas(g.data, 2, 2, 4, 4, 1, 1), 4)).toEqual(['....', '....', '..12', '..34'])
    expect(show(resizeCanvas(g.data, 2, 2, 1, 1, 1, 1), 1)).toEqual(['4'])
  })
  it('büyütmede pikseller bloğa dönüşür, küçültmede ince çizgi kaybolmaz', () => {
    expect(show(scaleIndexed(g.data, 2, 2, 4, 4), 4)).toEqual(['1122', '1122', '3344', '3344'])
    const thin = grid(['....', '1111', '....', '....'])
    expect(show(scaleIndexed(thin.data, 4, 4, 2, 2), 2)).toEqual(['11', '..'])
  })
  it('dikey çevirme, kaydırma ve sınır kutusu', () => {
    expect(show(flipY(g.data, 2, 2), 2)).toEqual(['34', '12'])
    expect(show(offset(g.data, 2, 2, 1, 0), 2)).toEqual(['.1', '.3'])
    expect(bounds(grid(['....', '.11.', '.1..', '....']).data, 4, 4)).toEqual({ x: 1, y: 1, w: 2, h: 2 })
    expect(bounds(new Uint8Array(4), 2, 2)).toBeNull()
  })
})

describe('animasyon üreticileri', () => {
  // 6×8 tuvalde 2×4 gövde, altı tuvalin dibinde
  const body = grid(['......', '......', '......', '......', '..11..', '..11..', '..22..', '..22..'])

  it('ezme alçaltıp genişletir, alt kenarı sabit tutar', () => {
    const s = squash(body.data, 6, 8, 0.5)
    const b = bounds(s, 6, 8)!
    expect(b.h).toBe(2)
    expect(b.w).toBe(3)
    expect(b.y + b.h).toBe(8)
  })

  it('nefes: istenen kare sayısı, ilk kare aynı, üst gövde iner, ayaklar sabit', () => {
    const f = breathe(body.data, 6, 8, 4, 1)
    expect(f).toHaveLength(4)
    expect(Array.from(f[0])).toEqual(Array.from(body.data))
    expect(show(f[2], 6)[4]).toBe('......')
    expect(show(f[2], 6)[6]).toBe('..11..')
    expect(show(f[2], 6)[7]).toBe('..22..')
  })

  it('zıplama altı kare ve tepede yukarıda', () => {
    const f = jump(body.data, 6, 8, 0.25)
    expect(f).toHaveLength(6)
    expect(bounds(f[3], 6, 8)!.y).toBeLessThan(bounds(body.data, 6, 8)!.y)
    expect(bounds(f[5], 6, 8)!.y + bounds(f[5], 6, 8)!.h).toBe(8)
  })

  it('parlama dolu pikselleri tek renge çevirir, renk döngüsü başa döner', () => {
    expect(new Set(flash(body.data, 5))).toEqual(new Set([0, 5]))
    const c = paletteCycle(Uint8Array.from([1, 2, 3, 9]), 1, 3)
    expect(c.map((f) => Array.from(f))).toEqual([
      [1, 2, 3, 9],
      [2, 3, 1, 9],
      [3, 1, 2, 9]
    ])
    expect(paletteCycle(Uint8Array.from([1]), 2, 2)).toHaveLength(1)
  })
})

describe('kare süreleri ve etiketler', () => {
  it('süre yoksa FPS, varsa kendi süresi', () => {
    expect(frameMs(undefined, 0, 10)).toBe(100)
    expect(frameMs([0, 250], 1, 10)).toBe(250)
    expect(frameMs([0, 250], 0, 10)).toBe(100)
  })

  it('belge süreleri ve etiketleri düzeltir, hepsi boşsa yazmaz', () => {
    const f = encodeFrame(new Uint8Array(16))
    const d = normalizePixelDoc({
      w: 4,
      h: 4,
      frames: [f, f, f],
      durations: [5, 'x', 99999],
      tags: [
        { name: 'walk<script>', from: 0, to: 2, dir: 'pingpong' },
        { name: 'bad', from: 2, to: 9 },
        { name: '', from: 0, to: 0 }
      ]
    })
    expect(d.durations).toEqual([10, 0, 5000])
    expect(d.tags).toEqual([{ name: 'walkscript', from: 0, to: 2, dir: 'pingpong' }])
    const plain = normalizePixelDoc({ w: 4, h: 4, frames: [f], durations: [0] })
    expect('durations' in plain).toBe(false)
    expect('tags' in plain).toBe(false)
  })

  it('kare ekleme/silme süreleri ve etiketleri kaydırır', () => {
    const t = {
      n: 6,
      durations: [0, 0, 200, 0, 0, 0],
      tags: [
        { name: 'idle', from: 0, to: 1, dir: 'forward' as const },
        { name: 'walk', from: 2, to: 5, dir: 'forward' as const }
      ]
    }
    // walk içine kare: walk uzar, süre karesiyle kayar
    const a = spliceTimeline(t, 3, 0, 1)
    expect(a.tags).toEqual([t.tags[0], { ...t.tags[1], to: 6 }])
    expect(a.durations).toEqual([0, 0, 200, 0, 0, 0, 0])
    // walk'ın ilk karesini sil: walk 2–4, süre gider
    const b = spliceTimeline(t, 2, 1, 0)
    expect(b.tags).toEqual([t.tags[0], { ...t.tags[1], from: 2, to: 4 }])
    expect(b.durations).toBeUndefined()
    // idle'ın hemen sonuna ekle: idle uzar, walk kayar
    const c = spliceTimeline(t, 2, 0, 2, [80, 80])
    expect(c.tags).toEqual([
      { ...t.tags[0], to: 3 },
      { ...t.tags[1], from: 4, to: 7 }
    ])
    expect(c.durations).toEqual([0, 0, 80, 80, 200, 0, 0, 0])
    // tek karelik etiketin karesi silinince etiket düşer
    expect(spliceTimeline({ n: 3, tags: [{ name: 'x', from: 1, to: 1, dir: 'forward' }] }, 1, 1, 0).tags).toBeUndefined()
  })

  it('oynatma sırası etiket yönüne uyar', () => {
    expect(playOrder(5)).toEqual([0, 1, 2, 3, 4])
    expect(playOrder(5, { name: 'a', from: 1, to: 3, dir: 'reverse' })).toEqual([3, 2, 1])
    expect(playOrder(5, { name: 'a', from: 0, to: 3, dir: 'pingpong' })).toEqual([0, 1, 2, 3, 2, 1])
  })

  it('Aseprite JSON kare sürelerini ve etiketleri yazar', () => {
    const layout = sheetLayout(3, 8, 8, 1, false)
    const j = sheetJson('Hero', 'Hero_sheet.png', layout, 10, 1, [0, 300, 0], [{ name: 'walk', from: 1, to: 2, dir: 'pingpong' }])
    expect(j.frames.map((f) => f.duration)).toEqual([100, 300, 100])
    expect(j.meta.frameTags).toEqual([{ name: 'walk', from: 1, to: 2, direction: 'pingpong' }])
    expect(sheetJson('Hero', 'x.png', layout, 10, 1).meta.frameTags).toEqual([{ name: 'Hero', from: 0, to: 2, direction: 'forward' }])
  })

  it('GIF kare başına gecikme yazar', () => {
    const f = new Uint8Array(4).fill(1)
    const gif = encodeGif([f, f], 2, 2, ['#ff0000'], 10, 1, [0, 500])
    const delays: number[] = []
    for (let i = 0; i < gif.length - 5; i++) if (gif[i] === 0x21 && gif[i + 1] === 0xf9) delays.push(gif[i + 4] | (gif[i + 5] << 8))
    expect(delays).toEqual([10, 50])
  })
})

describe('görselden sprite: bütün adımlar', () => {
  it('magenta zeminli kırmızı kare: zemin saydam, gövde kırmızı, kontur en koyu renk', () => {
    const src = img(64, 64, (x, y) => (x >= 16 && x < 48 && y >= 16 && y < 48 ? [220, 30, 30, 255] : [255, 0, 255, 255]))
    const pal = ['#101010', '#dd2222', '#ffffff']
    const r = pixelizeImage(src, { w: 16, h: 16, method: 'mode', knockout: true, palette: pal, colors: 3, dither: 'none', ditherStrength: 0, outline: true, clean: true })
    expect(r.palette).toBe(pal)
    expect(r.data[0]).toBe(0)
    expect(r.data[8 * 16 + 8]).toBe(2)
    expect(new Set(r.data)).toEqual(new Set([0, 1, 2]))
  })

  it('palet verilmezse görselden çıkarır', () => {
    const src = img(32, 32, (x) => (x < 16 ? [200, 40, 40, 255] : [40, 40, 200, 255]))
    const r = pixelizeImage(src, { w: 8, h: 8, method: 'mode', knockout: false, colors: 4, dither: 'none', ditherStrength: 0, outline: false, clean: false })
    expect(r.palette.length).toBeGreaterThanOrEqual(2)
    expect(r.data[0]).not.toBe(r.data[7])
  })
})

describe('yapay zekâ ızgarası', () => {
  it('kare ↔ satırlar gidiş-dönüş', () => {
    const d = Uint8Array.from([0, 1, 2, 10, 0, 62, 3, 0, 0])
    const rows = frameToGrid(d, 3, 3)
    expect(rows).toEqual(['.01', '9.Z', '2..'])
    expect(Array.from(gridToFrame(rows, 3, 3, 62))).toEqual(Array.from(d))
  })

  it('bozuk yanıtı onarır: eksik satır, fazla sütun, ayraç, paletin dışı', () => {
    const f = gridToFrame(['0 1|2', '"5"9999', 7], 3, 3, 6)
    expect(show(f, 3)).toEqual(['123', '6..', '...'])
    expect(Array.from(gridToFrame('x', 2, 1, 4))).toEqual([0, 0])
  })

  it('istem tuval boyutunu, palet kodlarını, animasyonu ve temel kareyi verir', () => {
    const pal = ['#000000', '#ffffff']
    expect(paletteLegend(pal)).toBe('0 #000000 (lightness 0)\n1 #ffffff (lightness 100)')
    const t = spriteTask({ prompt: 'slime', w: 16, h: 12, palette: pal, kind: 'creature', view: 'side', density: '16bit', anim: 'walk', frames: 6, baseRows: ['..'] })
    expect(t).toContain('16 pixels wide, 12 pixels tall')
    expect(t).toContain('ANIMATION: 6 frames')
    expect(t).toContain('STARTING FRAME')
    expect(t).toContain('flow back into the first')
    expect(GRID_ALPHABET).toHaveLength(62)
    expect(spriteImagePrompt({ prompt: 'grass', kind: 'tile', view: 'side', density: 'tiny', colors: 8 })).toContain('tiles seamlessly')
    expect(spriteImagePrompt({ prompt: 'knight', kind: 'character', view: 'side', density: 'tiny', colors: 8 })).toContain('#ff00ff')
  })

  it('Claude yolunda büyük tuval ve çok kare ağ çağrısından önce reddedilir', async () => {
    const base = {
      project: defaultProject('T'),
      engine: 'api' as const,
      prompt: 'x',
      palette: ['#000000'],
      kind: 'item' as const,
      view: 'side' as const,
      density: '16bit',
      anim: 'none' as const,
      outline: true
    }
    await expect(spriteAi({ ...base, w: 128, h: 128, frames: 1 })).rejects.toThrow(/64/)
    await expect(spriteAi({ ...base, w: 64, h: 64, frames: 8 })).rejects.toThrow()
    await expect(spriteAi({ ...base, prompt: ' ', w: 16, h: 16, frames: 1 })).rejects.toThrow()
  })
})
