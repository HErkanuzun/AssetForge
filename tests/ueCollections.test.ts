// SPDX-License-Identifier: AGPL-3.0-only
// Unreal koleksiyonları: AssetForge → proje → tür zinciri, kapatma ayarı, Unreal Export manifesti ve "Koleksiyonları
// güncelle" betiği (Unreal'ın kendisi canlı testte: tests/ueLayout.live.test.ts).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { COLLECTION_ROOT, groupCollection, projectCollection, ueCollectionPlan } from '../src/shared/ueCollections'
import { defaultBible, defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job } from '../src/shared/types'

const ue = vi.hoisted(() => ({ scripts: [] as string[] }))
vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ue.scripts.push(code)
    return { success: true, result: '', output: code.includes('OUT ') ? 'OUT {"added": 3, "matched": 2, "collections": {"KumYolu_Props": 3}}' : 'FORGE_RESULT []', via: 'remote' }
  },
  ueFindToolset: async () => null,
  ueTool: async () => ({})
}))
const { getExecutor } = await import('../src/main/engine/executors')
const { collectionEntries, syncUeCollections } = await import('../src/main/integrations/ueCollections')

const bible = () => {
  const b = defaultBible()
  b.projectName = 'Kum Yolu'
  return b
}

describe('koleksiyon zinciri', () => {
  it('AssetForge → proje → tür; adlar Unreal’da geçerli ve proje başına benzersiz', () => {
    const plan = ueCollectionPlan(bible(), { kind: 'sfx' })!
    expect(plan.share).toBe('local')
    expect(plan.chain.map((c) => c.name)).toEqual([COLLECTION_ROOT, 'KumYolu', 'KumYolu_Audio_SFX'])
    expect(plan.chain[0].color).toBeDefined()
    expect(plan.chain[2].color).toBeDefined()
    expect(groupCollection(bible(), 'model')).toBe('KumYolu_Props')
    expect(groupCollection(bible(), 'tileset')).toBe('KumYolu_Sprites_Tilesets')
    for (const c of plan.chain) expect(c.name).not.toMatch(/[ /\\.,&!]/)
  })
  it('adsız proje "Project"; ayar kapalıysa koleksiyon yok', () => {
    const b = defaultBible()
    b.projectName = ''
    expect(projectCollection(b)).toBe('Project')
    b.technical.ueCollections = false
    expect(ueCollectionPlan(b, { kind: 'model' })).toBeNull()
    // eski projelerde ayar yok: açık
    const old = defaultBible()
    delete old.technical.ueCollections
    expect(ueCollectionPlan(old, { kind: 'model' })).not.toBeNull()
  })
})

describe('Unreal Export: koleksiyon manifesti', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-coll-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))
  const run = async (b: ReturnType<typeof defaultBible>) => {
    ue.scripts.length = 0
    const file = path.join(dir, 'box.fbx')
    fs.writeFileSync(file, 'x')
    const asset = { id: 'P01', name: 'Kutu', kind: 'model', category: 'Sandik', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
    const ctx = {
      job: { id: 'j' } as Job,
      nodeId: 'export',
      asset,
      bible: b,
      projectDir: dir,
      dir,
      feedback: [],
      signal: new AbortController().signal,
      log: () => undefined,
      warn: () => undefined,
      progress: () => undefined,
      cost: () => undefined
    }
    await getExecutor('export.ue')(ctx as never, {}, { subject: { kind: 'model', file } })
    const script = ue.scripts[0]
    const manifest = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(script)![1], 'base64').toString('utf8')) as { collections: { chain: { name: string }[] } | null }
    return { script, manifest }
  }
  it('açıkken manifestte zincir, betikte forge_collect', async () => {
    const { script, manifest } = await run(bible())
    expect(manifest.collections!.chain.map((c) => c.name)).toEqual(['AssetForge', 'KumYolu', 'KumYolu_Props'])
    expect(script).toContain('def forge_collect(')
    // yardımcı, içe aktarma betiğinden önce tanımlanır
    expect(script.indexOf('def forge_collect(')).toBeLessThan(script.indexOf('COLL = MANIFEST.get("collections")'))
  })
  it('kapalıyken koleksiyon yok', async () => {
    const b = bible()
    b.technical.ueCollections = false
    const { script, manifest } = await run(b)
    expect(manifest.collections).toBeNull()
    expect(script).not.toContain('def forge_collect(')
  })
})

describe('Koleksiyonları güncelle', () => {
  it('her asset adıyla ve (düzenli düzende) kendi klasörüyle aranır; kit üyesi kendi türünün koleksiyonunda', () => {
    const p = defaultProject('k')
    p.bible.projectName = 'Kum Yolu'
    p.bible.technical.ueContentRoot = '/Game/AF'
    p.assets = [
      { id: 'P01', name: 'Kutu', kind: 'model', category: 'Sandik' },
      { id: 'S01', name: 'Kırılma', kind: 'sfx', category: 'Ses', parentId: 'P01' }
    ] as never
    const e = collectionEntries(p)
    expect(e.map((x) => x.plan.chain[2].name)).toEqual(['KumYolu_Props', 'KumYolu_Audio_SFX'])
    expect(e[0].own).toBe('/Game/AF/Props/Sandik/P01_Kutu')
    expect(e[1].own!.startsWith('/Game/AF/Props/Sandik/P01_Kutu/Audio')).toBe(true)
    p.bible.technical.ueLayout = 'classic'
    expect(collectionEntries(p)[0].own).toBeNull()
    p.bible.technical.ueCollections = false
    expect(collectionEntries(p)).toEqual([])
  })
  it('betik Unreal’da çalışır, sonuç okunur', async () => {
    const p = defaultProject('k')
    p.bible.projectName = 'Kum Yolu'
    p.assets = [{ id: 'P01', name: 'Kutu', kind: 'model', category: 'Sandik' }] as never
    ue.scripts.length = 0
    const r = await syncUeCollections(p)
    expect(r).toEqual({ added: 3, matched: 2, collections: { KumYolu_Props: 3 } })
    expect(ue.scripts[0]).toContain('def forge_collect(')
    expect(ue.scripts[0]).toContain('ObjectRedirector')
  })
})
