// SPDX-License-Identifier: AGPL-3.0-only
// Evren Kitabı: bölgeden asset listesi, ortam ön ayarı; modüler kitin Unreal export manifesti
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { BIOMES, envFor, planRegionAssets } from '../src/shared/world'
import { assetBaseName, defaultBible, PIPELINE_TEMPLATES, suggestPipeline } from '../src/shared/templates'
import type { AssetSpec, Job, Region, World } from '../src/shared/types'

const ue = vi.hoisted(() => ({ scripts: [] as string[] }))
vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ue.scripts.push(code)
    return { success: true, result: '', output: 'FORGE_RESULT []', via: 'remote' }
  },
  ueFindToolset: async () => null,
  ueTool: async () => ({})
}))
const { getExecutor } = await import('../src/main/engine/executors')

const region = (patch: Partial<Region> = {}): Region => ({ id: 'r1', name: 'Çöl kasabası', biome: 'desert', description: 'Kervan yolu üstünde', time: 'sunset', density: 'normal', ...patch })
const world = (r: Region, factions: World['factions'] = []): World => ({ regions: [r], factions })

describe('planRegionAssets', () => {
  it('biyoma göre zemin, kaya, bitki, dekor, kit, ses, müzik, VFX ve yaratık önerir; her biri kendi hattına gider', () => {
    const r = region()
    const plan = planRegionAssets(world(r), r, [], suggestPipeline)
    const by = (k: string) => plan.find((x) => x.key === `r1:${k}`)!.spec
    expect(plan.filter((x) => x.spec.kind === 'texture')).toHaveLength(3)
    expect(plan.filter((x) => x.spec.category === 'Kaya')).toHaveLength(3)
    expect(by('kit').pipelineId).toBe('tpl_modular_kit')
    expect(by('kit').name).toMatch(/kerpiç/)
    expect(by('music').pipelineId).toBe('tpl_music')
    expect(by('vfx').pipelineId).toBe('tpl_vfx_flipbook')
    expect(by('ambience').role).toBe('ambience_loop')
    expect(by('creature').kind).toBe('creature')
    expect(by('rock0').description).toMatch(/Çöl kasabası — Çöl, gün batımı\. .*Kervan yolu üstünde/)
    expect(by('rock0').extra).toMatchObject({ Evren: 'r1:rock0', Bölge: 'Çöl kasabası', Biyom: 'Çöl' })
    const ids = plan.map((x) => x.spec.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((id) => /^W[A-Z]{3}\d{3}$/.test(id))).toBe(true)
    for (const x of plan) expect(PIPELINE_TEMPLATES.some((t) => t.id === x.spec.pipelineId)).toBe(true)
  })
  it('seyrek bölge daha az, fraksiyonlu bölge sancak ve muhafız önerir; mimari elle verilebilir', () => {
    const sparse = region({ density: 'sparse' })
    const normal = planRegionAssets(world(region()), region(), [], suggestPipeline).length
    expect(planRegionAssets(world(sparse), sparse, [], suggestPipeline).length).toBeLessThan(normal)
    const f = { id: 'f1', name: 'Kum Lejyonu', description: 'Çöl muhafızları', colors: 'kum sarısı ve bordo', style: 'peçeli, hafif zırh' }
    const fr = region({ faction: 'f1', architecture: 'taş kervansaray' })
    const plan = planRegionAssets(world(fr, [f]), fr, [], suggestPipeline)
    const banner = plan.find((x) => x.key === 'r1:banner')!.spec
    expect(banner.kind).toBe('icon')
    expect(banner.pipelineId).toBe('tpl_icon_2d')
    expect(plan.find((x) => x.key === 'r1:guard')!.spec.description).toMatch(/kum sarısı ve bordo/)
    expect(plan.find((x) => x.key === 'r1:kit')!.spec.name).toMatch(/taş kervansaray/)
  })
  it('listeye eklenmiş olanları ve kullanılan kimlikleri atlar', () => {
    const r = region()
    const first = planRegionAssets(world(r), r, [], suggestPipeline)
    const existing = first.slice(0, 5).map((x) => x.spec)
    const again = planRegionAssets(world(r), r, existing, suggestPipeline)
    expect(again).toHaveLength(first.length - 5)
    expect(again.some((x) => existing.some((e) => e.id === x.spec.id))).toBe(false)
  })
  it('her biyomun içeriği ve ortamı tam', () => {
    for (const [k, b] of Object.entries(BIOMES)) {
      expect(b.ground.length, k).toBeGreaterThan(1)
      expect(b.plants.length, k).toBeGreaterThan(0)
      expect(b.props.length, k).toBeGreaterThan(1)
      expect(b.env.fog, k).toBeGreaterThan(0)
    }
    expect(envFor(region({ biome: 'swamp', time: 'night' }))).toMatchObject({ time: 'night', fog: BIOMES.swamp.env.fog, name: 'Çöl kasabası' })
  })
})

describe('modüler kit export', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-kit-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))
  const f = (n: string) => {
    const p = path.join(dir, n)
    fs.writeFileSync(p, 'x')
    return p
  }
  it('her parça ayrı statik mesh; dokular ilk parçada, diğerleri aynı materyali paylaşır', async () => {
    const asset = { id: 'K', name: 'Kerpiç', kind: 'model', category: 'Yapı', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
    const logs: string[] = []
    const ctx = {
      job: { id: 'j' } as Job,
      nodeId: 'export',
      asset,
      bible: defaultBible(),
      projectDir: dir,
      dir,
      feedback: [],
      signal: new AbortController().signal,
      log: (m: string) => logs.push(m),
      warn: () => undefined,
      progress: () => undefined,
      cost: () => undefined
    }
    const base = assetBaseName(asset)
    const parts = ['Wall', 'WallDoor', 'Stairs'].map((k, i) => ({ key: k, name: `SM_${base}_${k}`, file: f(`${k}.fbx`), tris: 44, collision: i + 1 }))
    await getExecutor('export.ue')(ctx, {}, { subject: { kind: 'model', file: parts[0].file, parts, grid: { module: 4, height: 3 }, textures: { BaseColor: f('bc.png'), Normal: f('n.png') } } })
    const manifest = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(ue.scripts[0])![1], 'base64').toString('utf8')) as { items: Record<string, unknown>[] }
    expect(manifest.items).toHaveLength(3)
    expect(manifest.items[0]).toMatchObject({ type: 'static_mesh', dest: `/Game/AssetForge/Props/Yapi/${base}`, mi_name: `MI_${base}`, reuse_mi: '', collision: 'auto', hulls: 1, lods: [] })
    expect(Object.keys(manifest.items[0].textures as object)).toEqual(['BaseColor', 'Normal'])
    expect(manifest.items[2]).toMatchObject({ reuse_mi: `MI_${base}`, textures: {}, hulls: 3 })
    expect(logs.some((l) => /Grid Snap 400/.test(l))).toBe(true)
  })
})
