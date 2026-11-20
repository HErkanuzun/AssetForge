// SPDX-License-Identifier: AGPL-3.0-only
// Fragman: TR girdisi, kurulum, render akışı (durum sorgusu, MP4 bekleme, iptal), editör ayarının her durumda geri konması.
// AF_UE_LIVE=1: açık editörde /Game/__AFTest altında gerçek sekans kurulur, kısa bir MP4 render edilir, sonra silinir.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const live = process.env.AF_UE_LIVE === '1'
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'af-trailer-'))
afterAll(() => fs.rmSync(proj, { recursive: true, force: true }))

const calls: { mode: string; tr: Record<string, unknown> }[] = []
let rendering: boolean[] = []
let writeAfter = 0
/** Unreal render'ı bitirir ama MP4 yazmaz */
let noFile = false
let throttle: boolean | null = true

function trOf(code: string): Record<string, unknown> {
  const b64 = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(code)![1]
  return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))
}

vi.mock('../src/main/integrations/ue', async (orig) => {
  const m = await orig<typeof import('../src/main/integrations/ue')>()
  if (process.env.AF_UE_LIVE === '1') return m
  return {
    ...m,
    runInUe: vi.fn(async (code: string) => {
      const tr = trOf(code)
      const mode = String(tr.mode)
      calls.push({ mode, tr })
      const out = (o: unknown) => ({ success: true, result: '', via: 'mcp', output: `FORGE_RESULT ${JSON.stringify({ errors: [], warnings: [], ...(o as object) })}\n` })
      if (mode === 'build')
        return out({ sequence: `${tr.root}/${tr.name}`, shots: [{ label: 'A', start: 0, seconds: 2 }], duration: 2, fps: 30, music: null, auto: true, cameras: 0, warnings: ['kamera yok'] })
      if (mode === 'render') {
        writeAfter = calls.filter((c) => c.mode === 'status').length + 2
        return out({ started: true, throttle })
      }
      if (mode === 'status') {
        const n = calls.filter((c) => c.mode === 'status').length
        if (n === writeAfter && !noFile) fs.writeFileSync(path.join(String(calls.find((c) => c.mode === 'render')!.tr.out_dir), 'LS_AF_Trailer.mp4'), 'mp4data')
        return out({ rendering: rendering.length ? rendering.shift() : false })
      }
      if (mode === 'sounds') return out({ sounds: [{ path: '/Game/X/S_Tema.S_Tema', name: 'S_Tema', duration: 95, music: true }] })
      return out({})
    })
  }
})

import { TRAILER_TIMING, buildTrailer, cancelTrailer, trailerRunning, trailerSounds } from '../src/main/release/trailer'
import { trailerManifest } from '../src/shared/trailer'
import { defaultProject } from '../src/shared/templates'

describe('fragman girdisi', () => {
  it('kök, sınırlar ve varsayılanlar', () => {
    const p = defaultProject('Kule')
    p.bible.technical.ueContentRoot = '/Game/Kule/'
    const tr = trailerManifest(p, { shot: 99, fps: 60, width: 10 }, 'build')
    expect(tr).toMatchObject({ mode: 'build', root: '/Game/Kule/Trailer', name: 'LS_AF_Trailer', content_root: '/Game/Kule', shot: 15, fps: 60, max: 8, music: '', width: 320, height: 1080 })
    expect(trailerManifest(p, {}, 'sounds')).toMatchObject({ shot: 4, fps: 30 })
  })
})

describe.skipIf(live)('fragman akışı (taklit Unreal)', () => {
  beforeEach(() => {
    calls.length = 0
    rendering = []
    throttle = true
    noFile = false
    TRAILER_TIMING.poll = 5
    TRAILER_TIMING.grace = 200
  })
  it('yalnız kurulum: render çağrılmaz', async () => {
    const r = await buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30 })
    expect(calls.map((c) => c.mode)).toEqual(['build'])
    expect(r).toMatchObject({ duration: 2, auto: true, warnings: ['kamera yok'] })
    expect(r.video).toBeUndefined()
  })
  it('render: durum sorulur, MP4 sabitlenince biter, ayar geri konur', async () => {
    rendering = [true, true]
    const msgs: string[] = []
    const r = await buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30, render: true, width: 640, height: 360 }, (m) => msgs.push(m))
    const modes = calls.map((c) => c.mode)
    expect(modes[0]).toBe('build')
    expect(modes[1]).toBe('render')
    expect(modes.at(-1)).toBe('finish')
    expect(calls.at(-1)!.tr.throttle).toBe(true)
    expect(calls[1].tr).toMatchObject({ width: 640, height: 360 })
    expect(r.video).toBe(path.join(proj, 'release', 'store', 'trailer', 'LS_AF_Trailer.mp4'))
    expect(fs.existsSync(r.video!)).toBe(true)
    expect(msgs.some((m) => /Render sürüyor/.test(m))).toBe(true)
    expect(trailerRunning()).toBe(false)
  })
  it('MP4 oluşmazsa hata; ayar yine geri konur', async () => {
    noFile = true
    await expect(buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30, render: true })).rejects.toThrow(/MP4 oluşmadı/)
    expect(calls.at(-1)!.mode).toBe('finish')
  })
  it('iptal: Unreal render iptal edilir, ayar okunamadıysa geri yazılmaz', async () => {
    rendering = Array(1000).fill(true)
    throttle = null
    const p = buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30, render: true })
    await new Promise((r) => setTimeout(r, 30))
    expect(cancelTrailer()).toBe(true)
    await expect(p).rejects.toThrow(/iptal/)
    const modes = calls.map((c) => c.mode)
    expect(modes).toContain('cancel')
    expect(modes).not.toContain('finish')
    expect(cancelTrailer()).toBe(false)
  })
  it('aynı anda ikinci iş reddedilir; ses listesi', async () => {
    rendering = Array(1000).fill(true)
    const p = buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30, render: true })
    await expect(buildTrailer(defaultProject('K'), proj, { shot: 2, fps: 30 })).rejects.toThrow(/zaten sürüyor/)
    cancelTrailer()
    await expect(p).rejects.toThrow(/iptal/)
    expect((await trailerSounds(defaultProject('K')))[0]).toMatchObject({ name: 'S_Tema', music: true })
  })
})

describe.skipIf(!live)('fragman (canlı Unreal)', () => {
  afterAll(async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    await runInUe(
      `import unreal
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [o for o in (unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("/Game/__AFTest", recursive=True, include_folder=False)) if o]
    if objs:
        eal.delete_loaded_assets(objs)
    objs = None
    eal.delete_directory("/Game/__AFTest")
`,
      120_000
    )
  }, 180_000)
  it(
    'otomatik çekimli sekans ve kısa MP4',
    async () => {
      const p = defaultProject('Live')
      p.bible.technical.ueContentRoot = '/Game/__AFTest'
      const msgs: string[] = []
      const r = await buildTrailer(p, proj, { shot: 1.5, fps: 30, music: 'none', render: true, width: 640, height: 360, max: 2 }, (m) => msgs.push(m))
      console.log(JSON.stringify(r), msgs.slice(-3))
      expect(r.sequence).toBe('/Game/__AFTest/Trailer/LS_AF_Trailer')
      expect(r.shots.length).toBeGreaterThan(0)
      expect(fs.statSync(r.video!).size).toBeGreaterThan(10_000)
      // MP4: ftyp kutusu
      expect(fs.readFileSync(r.video!).subarray(4, 8).toString('latin1')).toBe('ftyp')
    },
    15 * 60_000
  )
})
