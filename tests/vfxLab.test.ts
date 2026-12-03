// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı: her hazır efekt görünür kareler çizer; aynı tohum aynı atlası verir; döngü kipinde son kareden ilk
// kareye geçiş kesintisizdir; kare kenarları komşu kareye taşmaz; ayar düzeltme; atlasın vfx/ altına yazılması ve
// Unreal'a yalnız bu klasördeki atlasın gönderilebilmesi
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  MAX_ATLAS,
  VFX_CELLS,
  VFX_GRIDS,
  VFX_PARAMS,
  VFX_PRESETS,
  defaultVfx,
  describeVfxParams,
  fitCell,
  flipbookMeta,
  fromVfxPreset,
  normalizeVfx,
  normalizeVfxBank,
  normalizeVfxRamp,
  randomVfx,
  renderVfxAtlas,
  renderVfxFrame,
  simulateVfx,
  vfxFrames
} from '../src/shared/vfxLab'
import { checkMeta, saveVfx, sendVfxToUe, vfxBase } from '../src/main/vfxLab'
import type { Project, VfxParams } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-vfx-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const CELL = 64
const frame = (p: VfxParams, t: number, cell = CELL) => {
  const out = new Uint8ClampedArray(cell * cell * 4)
  renderVfxFrame(simulateVfx(p), t, cell, out)
  return out
}
const alphaSum = (px: Uint8ClampedArray) => {
  let s = 0
  for (let i = 3; i < px.length; i += 4) s += px[i]
  return s
}
const meanDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i])
  return s / a.length
}

describe('presets', () => {
  it('normalize to themselves and draw something in the middle of the clip', () => {
    for (const pr of VFX_PRESETS) {
      const p = fromVfxPreset(pr, 11)
      expect(normalizeVfx(p), pr.id).toEqual(p)
      const mid = frame(p, p.emit === 'burst' ? 0.2 : 0.5)
      expect(alphaSum(mid), pr.id).toBeGreaterThan(CELL * CELL)
    }
  })

  it('keep light inside each frame: border pixels are dark', () => {
    for (const pr of VFX_PRESETS) {
      const p = { ...fromVfxPreset(pr, 3), cols: 4, rows: 4 }
      const a = renderVfxAtlas(p, CELL)
      let worst = 0
      for (let y = 0; y < a.h; y++)
        for (let x = 0; x < a.w; x++) {
          const cx = x % a.cell
          const cy = y % a.cell
          if (cx !== 0 && cy !== 0 && cx !== a.cell - 1 && cy !== a.cell - 1) continue
          worst = Math.max(worst, a.data[(y * a.w + x) * 4 + 3])
        }
      expect(worst, pr.id).toBeLessThanOrEqual(16)
    }
  })

  it('bursts fade out by the last frame', () => {
    for (const pr of VFX_PRESETS.filter((x) => x.params.emit === 'burst')) {
      const p = fromVfxPreset(pr, 5)
      const n = vfxFrames(p)
      expect(alphaSum(frame(p, (n - 1) / n)), pr.id).toBeLessThan(alphaSum(frame(p, 2 / n)))
    }
  })

  it('loops run from the last frame into the first without a jump', () => {
    for (const pr of VFX_PRESETS.filter((x) => x.params.emit === 'stream')) {
      const p = fromVfxPreset(pr, 9)
      const n = vfxFrames(p)
      expect(frame(p, 1), pr.id).toEqual(frame(p, 0))
      const frames = Array.from({ length: n }, (_, k) => frame(p, k / n))
      const steps = frames.slice(1).map((f, k) => meanDiff(frames[k], f))
      const wrap = meanDiff(frames[n - 1], frames[0])
      expect(wrap, pr.id).toBeLessThan(Math.max(...steps) * 1.5 + 0.5)
    }
  })
})

describe('rendering', () => {
  it('is deterministic for a seed and changes with the seed', () => {
    const p = fromVfxPreset(VFX_PRESETS[0], 42)
    expect(renderVfxAtlas(p, CELL).data).toEqual(renderVfxAtlas(p, CELL).data)
    expect(renderVfxAtlas({ ...p, seed: 43 }, CELL).data).not.toEqual(renderVfxAtlas(p, CELL).data)
  })

  it('lays frames out row by row from the top left', () => {
    const p = {
      ...fromVfxPreset(
        VFX_PRESETS.find((x) => x.id === 'explosion')!,
        2
      ),
      cols: 4,
      rows: 4
    }
    const a = renderVfxAtlas(p, CELL)
    expect([a.w, a.h, a.frames]).toEqual([4 * CELL, 4 * CELL, 16])
    const f5 = frame(p, 5 / 16)
    const ox = (5 % 4) * CELL
    const oy = Math.floor(5 / 4) * CELL
    for (const [x, y] of [
      [10, 10],
      [32, 32],
      [50, 20]
    ]) {
      const i = ((oy + y) * a.w + ox + x) * 4
      const j = (y * CELL + x) * 4
      expect(Array.from(a.data.slice(i, i + 4))).toEqual(Array.from(f5.slice(j, j + 4)))
    }
  })

  it('additive frames carry the brightest channel in alpha, translucent frames real coverage', () => {
    const add = frame(
      fromVfxPreset(
        VFX_PRESETS.find((x) => x.id === 'sparks')!,
        1
      ),
      0.2
    )
    for (let i = 0; i < add.length; i += 4) expect(add[i + 3]).toBe(Math.max(add[i], add[i + 1], add[i + 2]))
    const smoke = frame(
      fromVfxPreset(
        VFX_PRESETS.find((x) => x.id === 'smoke')!,
        1
      ),
      0.3
    )
    expect(alphaSum(smoke)).toBeGreaterThan(0)
    let gray = 0
    for (let i = 0; i < smoke.length; i += 4) if (smoke[i + 3] > 40) gray = Math.max(gray, Math.abs(smoke[i] - smoke[i + 2]))
    expect(gray).toBeLessThan(12)
  })

  it('keeps the atlas within the size limit', () => {
    for (const [cols, rows] of VFX_GRIDS)
      for (const c of VFX_CELLS) {
        const p = { ...defaultVfx(), cols, rows }
        const cell = fitCell(p, c)
        expect(cell).toBeLessThanOrEqual(c)
        expect(cell * Math.max(cols, rows)).toBeLessThanOrEqual(MAX_ATLAS)
      }
  })
})

describe('settings', () => {
  it('clamps numbers, falls back on unknown values and keeps two to eight stops', () => {
    const wild: Record<string, unknown> = { emit: 'fountain', blend: 'screen', behavior: 'tornado', cols: 7, rows: 3, seed: -12.6, ramp: [{ at: 0, color: '#FF0000', alpha: 3 }] }
    for (const s of VFX_PARAMS) wild[s.key] = s.max * 10 + 5
    const p = normalizeVfx(wild)
    expect([p.emit, p.blend, p.behavior, p.cols, p.rows, p.seed]).toEqual(['burst', 'additive', 'burst', 4, 4, 13])
    for (const s of VFX_PARAMS) expect(p[s.key]).toBe(s.max)
    expect(p.ramp.length).toBeGreaterThanOrEqual(2)
    expect(normalizeVfx({ emit: 'stream' }).behavior).toBe('loop')
    const r = normalizeVfxRamp([
      { at: 0.8, color: '#ABCDEF', alpha: 2 },
      { at: -1, color: '#000000', alpha: -1 },
      { at: 0.5, color: 'red' }
    ])
    expect(r).toEqual([
      { at: 0, color: '#000000', alpha: 0 },
      { at: 0.8, color: '#abcdef', alpha: 1 }
    ])
    expect(normalizeVfxBank([{ name: 'x' }, null]).length).toBe(2)
  })

  it('describes every setting for the AI and gives the Unreal flipbook layout', () => {
    const p = fromVfxPreset(
      VFX_PRESETS.find((x) => x.id === 'fire')!,
      1
    )
    const text = describeVfxParams(p)
    for (const s of VFX_PARAMS) expect(text).toContain(`${s.key} (`)
    expect(text).toContain('emit = stream')
    expect(flipbookMeta(p)).toEqual({ rows: 4, cols: 4, frames: 16, blend: 'additive', behavior: 'loop', loop: true, loops: 1 })
  })

  it('makes random effects that are valid and repeatable', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const p = randomVfx(seed)
      expect(normalizeVfx(p)).toEqual(p)
      expect(randomVfx(seed)).toEqual(p)
    }
  })
})

describe('writing and sending', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 120 }, () => 7)])
  const meta = flipbookMeta(fromVfxPreset(VFX_PRESETS[0], 1))

  it('writes the atlas and its grid file under vfx/<name>/ with an Unreal-safe name', () => {
    expect(vfxBase('Büyü pırıltısı')).toBe('BuyuPiriltisi')
    const r = saveVfx(tmp, 'Büyü pırıltısı', png, meta)
    expect(r.file).toBe(path.join(tmp, 'vfx', 'BuyuPiriltisi', 'T_BuyuPiriltisi_Flipbook.png'))
    expect(fs.readFileSync(r.file)).toEqual(Buffer.from(png))
    const info = JSON.parse(fs.readFileSync(path.join(r.folder, 'BuyuPiriltisi_flipbook.json'), 'utf8'))
    expect(info).toMatchObject({ texture: 'T_BuyuPiriltisi_Flipbook.png', cols: 4, rows: 4, frames: 16, blend: 'additive', behavior: 'sparks' })
  })

  it('refuses files that are not PNGs and grids it does not know', () => {
    expect(() => saveVfx(tmp, 'x', new Uint8Array(200), meta)).toThrow()
    expect(() => saveVfx(tmp, 'x', png, { ...meta, cols: 3 })).toThrow()
    expect(checkMeta({ ...meta, blend: 'weird', behavior: 'nope', loop: 'yes' })).toMatchObject({ blend: 'additive', behavior: 'burst', loop: false, frames: 16 })
  })

  it('sends only atlases written under vfx/ to Unreal', async () => {
    const project = { bible: { technical: { ueContentRoot: '/Game/X', naming: { texture: 'T_', materialInstance: 'MI_' }, masterMaterial: '' } } } as unknown as Project
    const outside = path.join(tmp, 'T_Evil_Flipbook.png')
    fs.writeFileSync(outside, png)
    await expect(sendVfxToUe(tmp, project, outside, meta)).rejects.toThrow()
    await expect(sendVfxToUe(tmp, project, path.join(tmp, 'vfx', '..', '..', 'T_A_Flipbook.png'), meta)).rejects.toThrow()
    await expect(sendVfxToUe(tmp, project, path.join(tmp, 'vfx', 'Missing', 'T_Missing_Flipbook.png'), meta)).rejects.toThrow()
  })
})
