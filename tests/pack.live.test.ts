// SPDX-License-Identifier: AGPL-3.0-only
// Satış paketi canlı testleri:
//  - AF_UE_LIVE=1: açık Unreal projesinde paket çözümleyici yalnızca okur (asset registry değişmez)
//  - FORGE_BLENDER=<blender.exe>: önizleme PNG + dönen tabla MP4 + ZIP uçtan uca
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job } from '../src/shared/types'

const blender = process.env.FORGE_BLENDER ?? ''
vi.mock('../src/main/settings', async (orig) => {
  const m = await orig<typeof import('../src/main/settings')>()
  return { ...m, getSettings: () => ({ ...m.getSettings(), blenderPath: process.env.FORGE_BLENDER || m.getSettings().blenderPath }) }
})

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-packlive-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe.runIf(process.env.AF_UE_LIVE === '1')('Unreal (canlı)', () => {
  it('çözümleyici paketleri ve dosyaları bulur, registry’yi değiştirmez', async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    const { resolveUe } = await import('../src/main/release/pack')
    const count = async () => {
      const r = await runInUe(
        'import unreal\nreg = unreal.AssetRegistryHelpers.get_asset_registry()\nprint("N", len(reg.get_assets(unreal.ARFilter(package_paths=["/Game/AssetForge"], recursive_paths=True, include_only_on_disk_assets=True))))',
        60000
      )
      return Number(/N (\d+)/.exec(r.output)?.[1] ?? -1)
    }
    const before = await count()
    const p = defaultProject('T')
    p.bible.technical.ueContentRoot = '/Game/AssetForge'
    const r = await resolveUe(p, ['ARA001', 'YOK999'], false)
    expect(r.errors).toEqual([])
    expect(r.missing).toEqual(['YOK999'])
    expect(r.engine).toMatch(/^5\.\d+/)
    expect(r.packages.length).toBeGreaterThan(0)
    expect(r.files.every((f) => fs.existsSync(f.file) && f.rel.startsWith('AssetForge/'))).toBe(true)
    expect(r.packages.every((x) => x.startsWith('/Game/AssetForge/'))).toBe(true)
    expect(await count()).toBe(before)
  }, 300000)
})

describe.runIf(!!blender)('Blender (canlı)', () => {
  it('önizleme PNG, dönen tabla MP4 ve ZIP', async () => {
    const glb = path.join(tmp, 'kup.glb')
    execFileSync(blender, ['-b', '--factory-startup', '--python-expr', `import bpy\nbpy.ops.export_scene.gltf(filepath=r"${glb}")`], { stdio: 'ignore' })
    expect(fs.existsSync(glb)).toBe(true)
    const { buildPack } = await import('../src/main/release/pack')
    const p = defaultProject('Canlı')
    p.assets = [{ id: 'W001', name: 'Küp', kind: 'model', category: 'Props', subcategory: '', description: '', extra: {} } as unknown as AssetSpec]
    const job: Job = {
      id: 'j',
      pipelineId: 'p',
      pipelineName: '',
      assetId: 'W001',
      assetName: 'Küp',
      status: 'done',
      createdAt: 0,
      finishedAt: 1,
      outDir: '',
      nodes: { m: { status: 'done', progress: 100, logs: [], attempts: 1, outputs: { model: { kind: 'model', file: glb } }, provenance: { service: 'user' } } },
      cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
      warnings: []
    }
    const r = await buildPack(p, tmp, [job], { paidPlans: [] }, { name: 'Live Pack', assetIds: ['W001'], unreal: false, includeData: false, previews: true, turntable: true, zip: true })
    expect(r.warnings).toEqual([])
    expect(r.previews).toBe(2)
    const png = path.join(r.dir, 'Previews', 'W001_Kup.png')
    const mp4 = path.join(r.dir, 'Previews', 'W001_Kup_turntable.mp4')
    expect(fs.readFileSync(png).subarray(1, 4).toString()).toBe('PNG')
    expect(fs.statSync(mp4).size).toBeGreaterThan(10000)
    expect(fs.readFileSync(mp4).subarray(4, 8).toString()).toBe('ftyp')
    expect(r.zips.map((z) => path.basename(z))).toEqual(['LivePack_Source.zip'])
    expect(fs.readFileSync(path.join(r.dir, 'README.md'), 'utf8')).toContain('No generative AI tools were used')
  }, 600000)
})
