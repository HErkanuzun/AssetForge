// SPDX-License-Identifier: AGPL-3.0-only
// Dış araçlar ve Blender köprüsü: uygulama bulma, çalışma klasörü, düzenlenmiş modelin iş kaydına işlenmesi ve geri
// alınması, güvenlik denetimleri. Gerçek Blender ile köprü betiği (AF_BLENDER verilirse):
//   AF_BLENDER="C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" npx vitest run tests/external.test.ts
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-ext-'))
vi.mock('electron', () => ({
  app: { getPath: () => tmp, isPackaged: false, getAppPath: () => process.cwd() },
  shell: {},
  session: {}
}))

import { applyModelEdit, bridgeArgs, bridgePaths, detectTools, findModel, openWith, publicTools, readJob, revertModelEdit, stopWatching } from '../src/main/external'
import { fileKind, toolsFor } from '../src/shared/external'
import type { Job, ModelStats } from '../src/shared/types'

afterAll(() => {
  stopWatching()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const touch = (f: string, body = 'x') => {
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f, body)
  return f
}

describe('araçlar', () => {
  it('dosya türü ve uygun araçlar', () => {
    expect(fileKind('a/b/SM_Kapı.FBX')).toBe('model')
    expect(fileKind('T_Taş.png')).toBe('image')
    expect(fileKind('müzik.ogg')).toBe('audio')
    expect(fileKind('ikon.svg')).toBe('vector')
    expect(fileKind('not.txt')).toBeNull()
    const tools = [
      { id: 'blender', name: 'Blender', kinds: ['model' as const] },
      { id: 'krita', name: 'Krita', kinds: ['image' as const] }
    ]
    expect(toolsFor(tools, 'x.glb').map((t) => t.id)).toEqual(['blender'])
    expect(toolsFor(tools, 'x.wav')).toEqual([])
  })

  it('kurulu uygulamaları bulur: en yeni GIMP, Steam’deki Aseprite; arayüze yol gitmez', () => {
    const pf = path.join(tmp, 'pf')
    const pf86 = path.join(tmp, 'pf86')
    const old = { a: process.env.ProgramFiles, b: process.env['ProgramFiles(x86)'], c: process.env.LOCALAPPDATA }
    process.env.ProgramFiles = pf
    process.env['ProgramFiles(x86)'] = pf86
    process.env.LOCALAPPDATA = path.join(tmp, 'local')
    try {
      touch(path.join(pf, 'Krita (x64)', 'bin', 'krita.exe'))
      touch(path.join(pf, 'GIMP 2', 'bin', 'gimp-2.10.exe'))
      touch(path.join(pf, 'GIMP 3', 'bin', 'gimp-3.0.exe'))
      touch(path.join(pf86, 'Steam', 'steamapps', 'common', 'Aseprite', 'Aseprite.exe'))
      const blender = touch(path.join(pf, 'Blender Foundation', 'Blender 5.2', 'blender.exe'))
      const list = detectTools(blender, true)
      expect(list.map((t) => t.id)).toEqual(['blender', 'krita', 'gimp', 'aseprite'])
      expect(list.find((t) => t.id === 'gimp')?.path).toBe(path.join(pf, 'GIMP 3', 'bin', 'gimp-3.0.exe'))
      expect(JSON.stringify(publicTools(list))).not.toContain(pf)
      expect(detectTools('', true).some((t) => t.id === 'blender')).toBe(false)
    } finally {
      process.env.ProgramFiles = old.a
      process.env['ProgramFiles(x86)'] = old.b
      process.env.LOCALAPPDATA = old.c
    }
  })
})

describe('Blender köprüsü', () => {
  const dir = path.join(tmp, 'proje')
  const fbx = touch(path.join(dir, 'output', 'kapi', 'job_abc123', 'SM_Kapı.fbx'))
  const glb = touch(path.join(dir, 'output', 'kapi', 'job_abc123', 'SM_Kapı.glb'))
  const stats = { tris: 1200, originalTris: 1200, verts: 700, objects: 1, materials: 1, hasUV: true, dims: [1, 0.1, 2], rigged: false, decimated: false, scaled: 1 } as ModelStats
  const job = {
    id: 'job_abc123',
    assetName: 'Kapı',
    status: 'done',
    createdAt: 1,
    nodes: {
      blender: { outputs: { model: { kind: 'model', file: fbx, glb, stats, previews: ['p1.png'], thumbnail: 't.png' } } },
      ue: { outputs: { model: { kind: 'model', file: fbx, glb } } }
    }
  } as unknown as Job
  touch(path.join(dir, 'jobs', 'job_abc123.json'), JSON.stringify(job))

  it('çalışma klasörü: işe özgü; düzenlenmiş model zaten oradaysa aynı klasör', () => {
    const p = bridgePaths(dir, fbx, 'job_abc123')
    expect(path.relative(dir, p.folder)).toBe(path.join('blender', 'SM_Kapı-abc123'))
    expect(p.blend).toBe(path.join(p.folder, 'SM_Kapı.blend'))
    expect(bridgePaths(dir, p.fbx, 'job_abc123').folder).toBe(p.folder)
    expect(path.basename(bridgePaths(dir, path.join(dir, 'x', 'a:b?.glb')).folder)).toBe('ab')
    // İlk açılışta model içe aktarılır, sonra .blend açılır
    const first = bridgeArgs(p, fbx, true, 'tr')
    expect(first.slice(0, 1)).toEqual(['-P'])
    expect(first).toContain('--in')
    expect(first).toContain('--fbx')
    touch(p.blend)
    const again = bridgeArgs(p, fbx, false, 'en')
    expect(again[0]).toBe(p.blend)
    expect(again).not.toContain('--in')
    expect(again).not.toContain('--fbx')
  })

  it('kaydedilen model işe işlenir, orijinal bir kez saklanır, geri alınır', () => {
    const p = bridgePaths(dir, fbx, 'job_abc123')
    touch(p.fbx)
    touch(p.glb)
    const newStats = { ...stats, tris: 900 }
    const j1 = applyModelEdit(dir, 'job_abc123', fbx, { file: p.fbx, glb: p.glb, blend: p.blend, stats: newStats, previews: ['q1.png'], at: 5 })!
    const a = findModel(j1, fbx)!
    expect(a).toMatchObject({ file: p.fbx, glb: p.glb, previews: ['q1.png'], edited: { tool: 'blender', blend: p.blend, at: 5 } })
    expect(a.stats?.tris).toBe(900)
    expect(a.original).toMatchObject({ file: fbx, glb, previews: ['p1.png'], thumbnail: 't.png' })
    // Aynı dosyayı gösteren ikinci düğüm de güncellenir
    expect((readJob(dir, 'job_abc123').nodes.ue.outputs!.model as { file: string }).file).toBe(p.fbx)
    // İkinci kayıt: orijinal değişmez; render çıkmadıysa eski küçük resim de gider
    const j2 = applyModelEdit(dir, 'job_abc123', p.fbx, { file: p.fbx, glb: p.glb, blend: p.blend, at: 9 })!
    const b = findModel(j2, p.fbx)!
    expect(b.original?.file).toBe(fbx)
    expect(b.previews).toEqual([])
    expect(b.thumbnail).toBeUndefined()
    expect(b.stats?.tris).toBe(900)
    expect(applyModelEdit(dir, 'job_abc123', path.join(dir, 'başka.fbx'), { file: 'x', glb: 'y', blend: 'z' })).toBeNull()
    // Geri al
    const j3 = revertModelEdit(dir, 'job_abc123', p.fbx)
    const c = findModel(j3, fbx)!
    expect(c).toMatchObject({ file: fbx, glb, previews: ['p1.png'], thumbnail: 't.png' })
    expect(c.edited).toBeUndefined()
    expect(c.original).toBeUndefined()
    expect(() => revertModelEdit(dir, 'job_abc123', fbx)).toThrow()
    expect(() => readJob(dir, '../dışarı')).toThrow()
  })

  it('açma isteği: proje dışı, olmayan dosya, bilinmeyen araç ve uymayan tür reddedilir', async () => {
    const deps = { dir, blenderPath: '', lang: 'tr', emit: () => undefined }
    const opened: string[] = []
    const sys = async (f: string) => void opened.push(f)
    const outside = touch(path.join(tmp, 'dışarı', 'a.png'))
    await expect(openWith('system', outside, undefined, deps, sys)).rejects.toThrow()
    await expect(openWith('system', path.join(dir, 'yok.png'), undefined, deps, sys)).rejects.toThrow()
    await expect(openWith('notepad', glb, undefined, deps, sys)).rejects.toThrow()
    const exe = touch(path.join(tmp, 'b', 'blender.exe'))
    await expect(openWith('blender', touch(path.join(dir, 'a.png')), undefined, { ...deps, blenderPath: exe }, sys)).rejects.toThrow()
    expect(await openWith('system', glb, undefined, deps, sys)).toEqual({ tool: 'system' })
    expect(opened).toEqual([glb])
  })
})

const blender = process.env.AF_BLENDER
describe.skipIf(!blender)('Blender köprüsü (canlı)', () => {
  it('modeli içe aktarır, .blend kaydeder, kaydedince GLB + FBX ve işaret dosyası yazar; ikinci açılışta .blend’den sürer', () => {
    const work = path.join(tmp, 'canli')
    const src = path.join(work, 'src', 'SM_Maymun.fbx')
    fs.mkdirSync(path.dirname(src), { recursive: true })
    const mk = spawnSync(blender!, ['-b', '--factory-startup', '--python-expr', `import bpy; bpy.ops.mesh.primitive_monkey_add(); bpy.ops.export_scene.fbx(filepath=r'${src}')`], { encoding: 'utf8' })
    expect(mk.status).toBe(0)
    const p = bridgePaths(work, src, 'job_live01')
    const args = bridgeArgs(p, src, true, 'tr')
    const r1 = spawnSync(blender!, ['-b', '--factory-startup', ...args, '--save-and-quit'], { encoding: 'utf8' })
    expect(r1.stdout).toContain('[FORGE] exported')
    for (const f of [p.blend, p.glb, p.fbx, p.marker]) expect(fs.existsSync(f)).toBe(true)
    const m1 = JSON.parse(fs.readFileSync(p.marker, 'utf8'))
    expect(m1.objects).toBeGreaterThan(0)
    expect(fs.readFileSync(p.glb).subarray(0, 4).toString()).toBe('glTF')
    // İkinci açılış: .blend açılır (içe aktarma yok), kaydetme yine dışa aktarır
    const r2 = spawnSync(blender!, ['-b', '--factory-startup', ...bridgeArgs(p, src, true, 'en'), '--save-and-quit'], { encoding: 'utf8' })
    expect(r2.stdout).not.toContain('[FORGE] imported')
    expect(r2.stdout).toContain('[FORGE] exported')
    expect(JSON.parse(fs.readFileSync(p.marker, 'utf8')).at).toBeGreaterThanOrEqual(m1.at)
  }, 120_000)
})
