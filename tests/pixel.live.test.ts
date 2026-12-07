// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi palet yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_PIXEL_ENGINE=claude-code npx vitest run tests/pixel.live.test.ts
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { paletteAi, spriteAi } from '../src/main/ai/pixel'
import { PALETTES, decodeFrame } from '../src/shared/pixel'
import { frameToGrid } from '../src/shared/pixelAi'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_PIXEL_ENGINE as 'api' | 'claude-code' | 'codex' | undefined
/** AF_PIXEL_DUMP=<dosya>: çizilen ızgaralar incelemek için bu dosyaya eklenir */
const dump = (text: string) => process.env.AF_PIXEL_DUMP && fs.appendFileSync(process.env.AF_PIXEL_DUMP, `${text}\n\n`)

describe.skipIf(!engine)('canlı palet', () => {
  it('tarif edilen havada istenen sayıda geçerli renk verir', async () => {
    const p = defaultProject('Kum')
    const r = await paletteAi({ project: p, engine: engine!, prompt: 'Karanlık zindan, meşale ışığı', count: 12 })
    console.log('[palet]', r.name, r.colors.join(' '), '|', r.note)
    expect(r.colors.length).toBeGreaterThanOrEqual(8)
    expect(r.colors.length).toBeLessThanOrEqual(12)
    expect(r.colors.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
    expect(new Set(r.colors).size).toBe(r.colors.length)
  }, 600_000)
})

describe.skipIf(!engine)('canlı sprite', () => {
  const pal = PALETTES.find((p) => p.id === 'sweetie16')!.colors
  it('tariften dolu, siluetli bir 16×16 sprite çizer', async () => {
    const r = await spriteAi({
      project: defaultProject('Kum'),
      engine: engine!,
      prompt: 'Kırmızı iksir şişesi',
      w: 16,
      h: 16,
      palette: pal,
      kind: 'item',
      view: 'front',
      density: 'tiny',
      anim: 'none',
      frames: 1,
      outline: true
    })
    const f = decodeFrame(r.frames[0], 256, pal.length)
    dump(`[sprite] ${r.name} | ${r.note}\n${frameToGrid(f, 16, 16).join('\n')}`)
    const filled = f.filter((v) => v).length
    expect(filled).toBeGreaterThan(25)
    expect(filled).toBeLessThan(250)
    expect(new Set(f).size).toBeGreaterThan(3)
  }, 900_000)

  it('mevcut kareden tutarlı bir bekleme animasyonu çizer', async () => {
    const base = await spriteAi({
      project: defaultProject('Kum'),
      engine: engine!,
      prompt: 'Yeşil slime',
      w: 16,
      h: 16,
      palette: pal,
      kind: 'creature',
      view: 'side',
      density: 'tiny',
      anim: 'none',
      frames: 1,
      outline: true
    })
    const r = await spriteAi({
      project: defaultProject('Kum'),
      engine: engine!,
      prompt: '',
      w: 16,
      h: 16,
      palette: pal,
      kind: 'creature',
      view: 'side',
      density: 'tiny',
      anim: 'idle',
      frames: 4,
      base: base.frames[0],
      outline: true
    })
    const frames = r.frames.map((x) => decodeFrame(x, 256, pal.length))
    for (const [i, f] of frames.entries()) dump(`[idle ${i + 1}]\n${frameToGrid(f, 16, 16).join('\n')}`)
    expect(frames).toHaveLength(4)
    const counts = frames.map((f) => f.filter((v) => v).length)
    // Kareler aynı boyda bir gövde: dolu piksel sayıları birbirine yakın
    expect(Math.max(...counts) / Math.max(1, Math.min(...counts))).toBeLessThan(1.6)
  }, 900_000)
})
