// SPDX-License-Identifier: AGPL-3.0-only
// Arazi: biyom çözümü, kararlı seed, Blender argümanları, Evren bölgesinde arazi asset'i ve hattı,
// Unreal export'unda Nanite + karmaşık çarpışma; FORGE_BLENDER ile canlı üretim (16 bit PNG, mesh, ölçekler)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { biomeOf, planRegionAssets } from '../src/shared/world'
import { defaultBible, PIPELINE_TEMPLATES, suggestPipeline } from '../src/shared/templates'
import type { AssetSpec, Region } from '../src/shared/types'
import { terrainArgs, terrainSeed } from '../src/main/engine/terrainExec'

const blender = process.env.FORGE_BLENDER ?? ''
vi.mock('../src/main/settings', async (orig) => {
  const m = await orig<typeof import('../src/main/settings')>()
  return { ...m, getSettings: () => ({ ...m.getSettings(), blenderPath: process.env.FORGE_BLENDER || m.getSettings().blenderPath }) }
})

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-terrain-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const asset = (extra: Record<string, string> = {}): AssetSpec =>
  ({ id: 'WPRP001', name: 'Çöl arazisi', kind: 'model', category: 'Arazi', subcategory: '', description: '', extra }) as unknown as AssetSpec

describe('arazi', () => {
  it('biyom asset’in Evren etiketinden', () => {
    expect(biomeOf(asset({ Biyom: 'Çöl' }))).toBe('desert')
    expect(biomeOf(asset({ Biyom: 'volcanic' }))).toBe('volcanic')
    expect(biomeOf(asset())).toBe('grassland')
  })
  it('seed kararlı, adayda kayar', () => {
    expect(terrainSeed('WPRP001')).toBe(terrainSeed('WPRP001'))
    expect(terrainSeed('WPRP001')).not.toBe(terrainSeed('WPRP002'))
    expect(terrainSeed('WPRP001', 1)).toBe(terrainSeed('WPRP001') + 7919)
  })
  it('Blender argümanları', () => {
    const ctx = { asset: asset({ Biyom: 'Çöl' }), dir: '/d', candidate: 0, bible: defaultBible() }
    const a = terrainArgs(ctx, { biome: 'auto', size: 3000, res: '2017', mesh_res: 5000, height: 0, erosion: 'auto', seed: 0 })
    expect(a.biome).toBe('desert')
    expect(a.name).toBe('WPRP001_ColArazisi')
    expect(a.args).toEqual(['--out-dir', '/d', '--name', 'WPRP001_ColArazisi', '--biome', 'desert', '--size', '3000', '--res', '2017', '--mesh-res', '1024', '--seed', String(terrainSeed('WPRP001'))])
    const b = terrainArgs(ctx, { biome: 'mountain', res: 777, height: 900, erosion: '0', seed: 5 })
    expect(b.args).toEqual(expect.arrayContaining(['--biome', 'mountain', '--res', '1009', '--height', '900', '--erosion', '0', '--seed', '5']))
  })
  it('Evren bölgesi arazi asset’i önerir (P0, arazi hattı)', () => {
    const r: Region = { id: 'r1', name: 'Kum vadisi', biome: 'desert', description: '', time: 'sunset', density: 'sparse' }
    const plan = planRegionAssets({ regions: [r], factions: [] }, r, [], suggestPipeline)
    const t = plan.find((x) => x.key === 'r1:terrain')!
    expect(t.spec).toMatchObject({ name: 'Kum vadisi arazisi', category: 'Arazi', priority: 'P0', pipelineId: 'tpl_terrain', role: 'terrain' })
    expect(biomeOf(t.spec)).toBe('desert')
    const tpl = PIPELINE_TEMPLATES.find((p) => p.id === 'tpl_terrain')!
    expect(tpl.nodes.map((n) => n.type)).toEqual(['asset.input', 'world.terrain', 'export.ue'])
  })
})

describe.runIf(!!blender)('arazi (Blender canlı)', () => {
  it('yükseklik haritası, mesh, dokular ve Landscape ölçekleri', async () => {
    const { runTerrain } = await import('../src/main/engine/terrainExec')
    const logs: string[] = []
    const ctx = {
      asset: asset({ Biyom: 'Kıyı' }),
      dir: tmp,
      candidate: 0,
      bible: defaultBible(),
      log: (m: string) => logs.push(m),
      progress: () => undefined,
      signal: new AbortController().signal
    } as never
    const m = await runTerrain(ctx, { biome: 'coast', size: 1000, res: '505', mesh_res: 128, seed: 3 })
    const t = m.terrain!
    expect(t).toMatchObject({ biome: 'coast', sizeM: 1000, heightM: 120, water: true })
    expect(t.landscape).toEqual({ resolution: 505, scaleXyCm: 198.413, scaleZ: 23.438, locationZCm: expect.any(Number) })
    const png = fs.readFileSync(t.heightmap)
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect(png.readUInt32BE(16)).toBe(505) // genişlik
    expect(png[24]).toBe(16) // bit derinliği
    expect(png[25]).toBe(0) // gri
    expect(fs.readFileSync(t.splat)[25]).toBe(6) // RGBA
    expect(fs.statSync(m.file).size).toBeGreaterThan(100000)
    expect(m.stats?.tris).toBe(128 * 128 * 2)
    expect(Object.keys(m.textures!)).toEqual(['BaseColor', 'Normal'])
    expect(Object.values(t.coverage).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1)
    expect(logs.some((l) => /Arazi: 1000 m × 1000 m, 120 m yükseklik .*deniz seviyesi z = 0/.test(l))).toBe(true)
  }, 300000)
})

describe.runIf(!!blender && process.env.AF_UE_LIVE === '1')('arazi → Unreal (canlı)', () => {
  it('Nanite statik mesh, karmaşık çarpışma, materyal; sonra temizlenir', async () => {
    const { runTerrain } = await import('../src/main/engine/terrainExec')
    const { getExecutor } = await import('../src/main/engine/executors')
    const { runInUe } = await import('../src/main/integrations/ue')
    const bible = defaultBible()
    bible.technical.ueContentRoot = '/Game/__AFTest'
    const logs: string[] = []
    const warns: string[] = []
    const dir = path.join(tmp, 'ue')
    fs.mkdirSync(dir, { recursive: true })
    const a = { ...asset({ Biyom: 'Dağ' }), id: 'WT1', name: 'Dag' } as AssetSpec
    const ctx = {
      job: { id: 'jt' },
      nodeId: 'export',
      asset: a,
      bible,
      projectDir: dir,
      dir,
      feedback: [],
      candidate: 0,
      log: (m: string) => logs.push(m),
      warn: (m: string) => warns.push(m),
      progress: () => undefined,
      cost: () => undefined,
      signal: new AbortController().signal
    } as never
    const m = await runTerrain(ctx, { biome: 'mountain', size: 500, res: '505', mesh_res: 64, seed: 2 })
    try {
      await getExecutor('export.ue')(ctx, { auto_import: true }, { subject: m })
      expect(warns).toEqual([])
      expect(logs.some((l) => /Landscape için: H_WT1_Dag\.png .*çözünürlük 505/.test(l))).toBe(true)
      const r = await runInUe(
        [
          'import unreal',
          'm = unreal.EditorAssetLibrary.load_asset("/Game/__AFTest/Arazi/SM_WT1_Dag")',
          'print("NANITE", m.get_editor_property("nanite_settings").enabled)',
          'print("TRACE", m.get_editor_property("body_setup").get_editor_property("collision_trace_flag"))',
          'print("MAT", m.get_material(0).get_name() if m.get_material(0) else None)'
        ].join('\n'),
        60000
      )
      expect(r.output).toContain('NANITE True')
      expect(r.output).toMatch(/TRACE .*USE_COMPLEX_AS_SIMPLE/)
      expect(r.output).toMatch(/MAT MI_WT1_Dag/)
    } finally {
      await runInUe(
        `import os, unreal
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("/Game/__AFTest", recursive=True, include_folder=False)]
    objs = [o for o in objs if o]
    if objs:
        eal.delete_loaded_assets(objs)
    eal.delete_directory("/Game/__AFTest")
d = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_content_dir()), "__AFTest")
for base, dirs, files in sorted(os.walk(d), key=lambda x: -len(x[0])):
    if not files and not os.listdir(base):
        os.rmdir(base)
`,
        120000
      )
    }
  }, 600000)
})
