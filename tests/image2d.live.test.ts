// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: Blender 2D betikleri (flipbook, UI / 9-slice, tileset) ve modelden ikon render.
// Çalıştırmak için: FORGE_BLENDER="C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" npx vitest run tests/image2d.live.test.ts
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runBlenderScript } from '../src/main/integrations/blender'

const blender = process.env.FORGE_BLENDER ?? ''
const live = !!blender && fs.existsSync(blender)
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-2d-'))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

/** Test görselleri ve modeli Blender'la üretilir (ayrı görsel kitaplığı gerekmez) */
const MAKE = `
import bpy, numpy as np, sys
d = sys.argv[-1]
def save(a, p):
    h, w = a.shape[:2]
    im = bpy.data.images.new("x", w, h, alpha=True); im.pixels.foreach_set(a[::-1].astype(np.float32).ravel())
    im.filepath_raw = p; im.file_format = "PNG"; im.save()
y, x = np.mgrid[0:300, 0:300] / 300.0
v = np.clip(1 - np.sqrt((x - .5) ** 2 + (y - .55) ** 2) * 3, 0, 1)
save(np.stack([v, v * .6, v * .15, np.ones_like(v)], 2), d + "/flame.png")
b = np.ones((200, 400, 4)) * [.5, .5, .5, 1]
b[30:170, 40:360] = [.9, .8, .2, 1]; b[42:158, 52:348] = [.1, .2, .6, 1]
save(b, d + "/button.png")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_cube_add(size=1); bpy.context.object.scale = (.2, .05, 1)
bpy.ops.export_scene.gltf(filepath=d + "/box.glb")
`

const common = { blenderPath: blender, log: () => undefined, what: 'test' }

describe.skipIf(!live)('Blender 2D (canlı)', () => {
  beforeAll(() => {
    const f = path.join(dir, 'make.py')
    fs.writeFileSync(f, MAKE)
    spawnSync(blender, ['-b', '--factory-startup', '-P', f, '--', dir], { stdio: 'ignore' })
  }, 120_000)

  it('tek görselden 16 karelik 4×4 atlas', async () => {
    const r = await runBlenderScript<{ file: string; rows: number; cols: number; frames: number }>({
      ...common,
      script: 'blender_image2d.py',
      args: ['flipbook', '--in', path.join(dir, 'flame.png'), '--out-dir', dir, '--name', 'T_Fire', '--motion', 'flicker', '--frames', '16', '--size', '64'],
      stats: path.join(dir, 'fb.json')
    })
    expect(r).toMatchObject({ rows: 4, cols: 4, frames: 16 })
    expect(fs.statSync(r.file).size).toBeGreaterThan(1000)
  }, 120_000)

  it('butonun arka planını ayıklar ve 9-slice kenarlarını bulur', async () => {
    const r = await runBlenderScript<{ keyed: boolean; nine: number[]; width: number }>({
      ...common,
      script: 'blender_image2d.py',
      args: ['ui', '--in', path.join(dir, 'button.png'), '--out-dir', dir, '--name', 'T_Button', '--use', 'ui'],
      stats: path.join(dir, 'ui.json')
    })
    expect(r.keyed).toBe(true)
    expect(r.width).toBe(320)
    for (const m of r.nine) expect(Math.abs(m - 12)).toBeLessThanOrEqual(2)
  }, 120_000)

  it('tileset’i tam karo ızgarasına oturtur', async () => {
    const r = await runBlenderScript<{ cols: number; rows: number; width: number; height: number }>({
      ...common,
      script: 'blender_image2d.py',
      args: ['tiles', '--in', path.join(dir, 'button.png'), '--out-dir', dir, '--name', 'T_Tiles', '--size', '32', '--grid', '8x4', '--pixel', '1'],
      stats: path.join(dir, 'ti.json')
    })
    expect(r).toMatchObject({ cols: 8, rows: 4, width: 256, height: 128 })
  }, 120_000)

  it('modüler kit: 7 parça, UCX çarpışmalı', async () => {
    const r = await runBlenderScript<{ parts: { key: string; file: string; collision: number }[]; module: number }>({
      ...common,
      script: 'blender_kit.py',
      args: ['--out-dir', path.join(dir, 'kit'), '--name', 'SM_Kit', '--module', '4', '--height', '3'],
      stats: path.join(dir, 'kit.json')
    })
    expect(r.parts.map((x) => x.key)).toEqual(['wall', 'wall_half', 'wall_door', 'wall_window', 'floor', 'pillar', 'stairs'])
    expect(r.parts.find((x) => x.key === 'wall_door')!.collision).toBe(3)
    expect(r.parts.find((x) => x.key === 'stairs')!.collision).toBe(1)
    for (const x of r.parts) expect(fs.existsSync(x.file)).toBe(true)
  }, 120_000)

  it('modelden saydam arka planlı ikon render eder', async () => {
    const out = path.join(dir, 'icon.png')
    await runBlenderScript({ ...common, script: 'blender_icon.py', args: ['--in', path.join(dir, 'box.glb'), '--out', out, '--size', '256'], stats: path.join(dir, 'icon.json') })
    expect(fs.statSync(out).size).toBeGreaterThan(1000)
  }, 240_000)
})
