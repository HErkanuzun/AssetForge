// SPDX-License-Identifier: AGPL-3.0-only
// Gerçek Blender ile v0.7 adımları: UCX çarpışma + mesh kalite ölçümü ve albedo → PBR seti. Normalde atlanır:
//   AF_BLENDER="C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" npx vitest run tests/blender.live.test.ts
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { getExecutor, type ExecCtx } from '../src/main/engine/executors'
import { setSettings } from '../src/main/settings'
import { defaultBible } from '../src/shared/templates'
import type { AssetSpec, Job } from '../src/shared/types'

const blender = process.env.AF_BLENDER
const live = describe.skipIf(!blender)

const asset: AssetSpec = {
  id: 'MOB900',
  name: 'Test Sandalye',
  kind: 'model',
  category: 'MOB',
  subcategory: '',
  description: 'Dört ayaklı ahşap sandalye',
  size: '0,5x0,5x1,25',
  materials: '',
  variants: '',
  triBudget: 2000,
  budgetNote: '',
  priority: 'P0',
  status: '',
  source: 'test',
  extra: {}
}

function ctxFor(dir: string): ExecCtx {
  return {
    job: { id: 'job_test' } as Job,
    nodeId: 'n',
    asset,
    bible: defaultBible(),
    projectDir: dir,
    dir,
    feedback: [],
    signal: new AbortController().signal,
    log: (m) => console.log(`  ${m}`),
    progress: () => undefined,
    cost: () => undefined,
    warn: (m) => console.log(`  ⚠ ${m}`)
  }
}

/** Gürültülü, döşenemeyen (soldan sağa kararan) RGB PNG */
function writePng(file: string, size = 256): void {
  const rows: Buffer[] = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3)
    for (let x = 0; x < size; x++) {
      const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1
      const v = Math.round((0.4 + 0.5 * (x / size) + 0.1 * Math.abs(n)) * 200)
      row[1 + x * 3] = v
      row[2 + x * 3] = Math.round(v * 0.7)
      row[3 + x * 3] = Math.round(v * 0.5)
    }
    rows.push(row)
  }
  const chunk = (tag: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(tag), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(zlib.crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  fs.writeFileSync(
    file,
    Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))])
  )
}

const CHAIR = `
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
def box(loc, scale):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    o = bpy.context.active_object; o.scale = scale
    return o
parts = [box((0,0,0.45),(0.25,0.25,0.03)), box((0,0.23,0.85),(0.25,0.02,0.4))]
for x in (-0.22,0.22):
    for y in (-0.22,0.22):
        parts.append(box((x,y,0.21),(0.025,0.025,0.21)))
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB')
`

live('canlı Blender (v0.7)', () => {
  it(
    'sandalyeye parça başına UCX çarpışma ve UV ölçümü ekler',
    async () => {
      setSettings({ blenderPath: blender! })
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-ucx-'))
      const script = path.join(dir, 'chair.py')
      const glb = path.join(dir, 'chair.glb')
      fs.writeFileSync(script, CHAIR)
      spawnSync(blender!, ['-b', '--factory-startup', '-P', script, '--', glb], { stdio: 'ignore' })
      expect(fs.existsSync(glb)).toBe(true)
      const r = await getExecutor('blender.process')(
        ctxFor(dir),
        { collision: 'ucx', max_hulls: 8, preview: false, fit_size: true, decimate: true, origin: 'bottom' },
        { model: { kind: 'model', file: glb, glb } }
      )
      const m = r.outputs.model
      if (m?.kind !== 'model') throw new Error('model çıkmadı')
      expect(m.stats?.collisionHulls).toBe(6) // oturak + sırt + 4 ayak
      expect(m.stats?.uvOverlap).toBeLessThan(0.05)
      expect(m.stats?.uvCoverage).toBeGreaterThan(0.1)
      expect(m.stats?.boundaryEdges).toBe(0)
      expect(m.file.endsWith('.fbx')).toBe(true)
    },
    5 * 60 * 1000
  )

  it(
    'albedodan döşenebilir PBR seti üretir',
    async () => {
      setSettings({ blenderPath: blender! })
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-pbr-'))
      const png = path.join(dir, 'albedo.png')
      writePng(png)
      const r = await getExecutor('texture.pbr')(ctxFor(dir), { seamless: 'auto', normal_strength: 4, roughness: 0.7, metallic: 0, size: 0 }, { image: { kind: 'image', files: [png] } })
      const img = r.outputs.image
      if (img?.kind !== 'image') throw new Error('görsel çıkmadı')
      for (const role of ['BaseColor', 'Normal', 'Roughness', 'AO', 'Height', 'ORM']) expect(fs.existsSync(img.maps![role]), role).toBe(true)
      const stats = JSON.parse(fs.readFileSync(path.join(dir, 'pbr', 'T_MOB900_TestSandalye_pbr.json'), 'utf8')) as { seamBefore: number; seamAfter: number; seamless: boolean }
      expect(stats.seamless).toBe(true)
      expect(stats.seamAfter).toBeLessThan(stats.seamBefore)
    },
    5 * 60 * 1000
  )
})
