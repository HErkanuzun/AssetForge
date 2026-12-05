// SPDX-License-Identifier: AGPL-3.0-only
// Unreal'da arama: Unreal Export'un yazdığı metaveri anahtarları ile aranabilir yapılan etiketler aynı; betik ve sonucu;
// Kütüphane'nin kopyaladığı arama satırı. Unreal'ın kendisi canlı testte: tests/ueLayout.live.test.ts.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { searchOn, UE_META_KEYS, UE_SEARCH_TAGS, ueSearchQuery } from '../src/shared/ueSearch'
import { defaultBible } from '../src/shared/templates'
import type { AssetSpec, Job } from '../src/shared/types'

const ue = vi.hoisted(() => ({ scripts: [] as string[] }))
vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ue.scripts.push(code)
    return {
      success: true,
      result: '',
      output: code.includes('forge_search_live(') ? 'OUT {"written": ["AssetForge.Id"], "config": "C:/P/Config/DefaultGame.ini", "resaved": 2, "tagged": 1}' : 'FORGE_RESULT []',
      via: 'remote'
    }
  },
  ueFindToolset: async () => null,
  ueTool: async () => ({})
}))
const { getExecutor } = await import('../src/main/engine/executors')
const { makeUeSearchable, searchScript } = await import('../src/main/integrations/ueSearch')

describe('Unreal’da arama', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-search-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('aranabilir yapılan etiketler Unreal Export’un yazdığı metaverinin tamamı', async () => {
    ue.scripts.length = 0
    const file = path.join(dir, 'box.fbx')
    fs.writeFileSync(file, 'x')
    const asset = { id: 'P01', name: 'Kutu', kind: 'model', category: 'Sandik', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
    const ctx = {
      job: { id: 'j' } as Job,
      nodeId: 'export',
      asset,
      bible: defaultBible(),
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
    const manifest = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(ue.scripts[0])![1], 'base64').toString('utf8')) as { meta: Record<string, string> }
    expect(Object.keys(manifest.meta).sort()).toEqual([...UE_META_KEYS].sort())
    expect(UE_SEARCH_TAGS).toEqual(UE_META_KEYS.map((k) => `AssetForge.${k}`))
  })

  it('betik: yardımcı önce, etiketler ve kök klasör; sonuç okunur', async () => {
    const s = searchScript('/Game/AF', 'def forge_search_live(t):\n    pass\n')
    expect(s.indexOf('def forge_search_live(')).toBeLessThan(s.indexOf('forge_search_live()'))
    // önce dosya (projede olan etiketler okunur), sonra açık editör, en son yeniden kayıt
    expect(s.indexOf('forge_search_ini(')).toBeLessThan(s.indexOf('forge_search_live()'))
    expect(s.indexOf('forge_search_live()')).toBeLessThan(s.indexOf('forge_search_resave('))
    const cfg = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(s)![1], 'base64').toString('utf8')) as { root: string; tags: string[] }
    expect(cfg).toEqual({ root: '/Game/AF', tags: UE_SEARCH_TAGS })
    const b = defaultBible()
    b.technical.ueContentRoot = '/Game/AF/'
    ue.scripts.length = 0
    const r = await makeUeSearchable({ bible: b })
    expect(r).toEqual({ written: ['AssetForge.Id'], config: 'C:/P/Config/DefaultGame.ini', resaved: 2, tagged: 1 })
    // gerçek yardımcı dosya betiğe girer; kök klasörün sonundaki "/" atılır
    expect(ue.scripts[0]).toContain('def forge_search_ini(')
    expect(ue.scripts[0]).toContain('MetaDataTagsForAssetRegistry')
    expect(ue.scripts[0]).toContain(Buffer.from(JSON.stringify({ root: '/Game/AF', tags: UE_SEARCH_TAGS }), 'utf8').toString('base64'))
  })

  it('arama satırı asset’i ve kit üyelerini bulur; ayar yoksa kapalı', () => {
    expect(ueSearchQuery({ id: 'P01' })).toBe('AssetForge.Id=P01 OR AssetForge.Parent=P01')
    const b = defaultBible()
    expect(searchOn(b)).toBe(false)
    b.technical.ueSearchTags = true
    expect(searchOn(b)).toBe(true)
  })
})
