// SPDX-License-Identifier: AGPL-3.0-only
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { changedFields, coerceRow, coerceValue, dropDuplicates, maxItemsOf, showValue, type AiField, type AiFormSpec } from '../src/shared/aiFill'
import {
  applyAsset,
  applyBibleIdentity,
  applyBibleTech,
  assetSpec,
  assetsAddSpec,
  bibleIdentitySpec,
  bibleTechSpec,
  categoriesSpec,
  factionsSpec,
  materialsSpec,
  nextAssetIds,
  paletteSpec,
  regionSpec,
  regionsSpec,
  toAssets,
  toCategory,
  toRegion
} from '../src/shared/aiForms'
import { defaultProject } from '../src/shared/templates'
import type { Project } from '../src/shared/types'

const structured = vi.fn()
vi.mock('../src/main/providers/claude', () => ({
  structured: (...a: unknown[]) => structured(...a),
  bibleContext: () => 'BIBLE'
}))
vi.mock('../src/main/settings', () => ({
  providerFor: () => ({ id: 'claude', name: 'Claude', kind: 'anthropic', baseUrl: '', model: 'm', vision: true, builtin: true }),
  cliProvider: (e: string) => ({ id: `cli_${e}`, name: e, kind: 'cli', cli: e, baseUrl: '', model: '', vision: true })
}))

const { aiAsk, aiFill, fieldSchema, fillSchema, projectContext } = await import('../src/main/ai/formFill')

const project = (): Project => {
  const p = defaultProject('/tmp/x')
  p.bible.projectName = 'Kum Yolu'
  p.bible.genre = 'hayatta kalma'
  return p
}

describe('yapay zekâ ile doldur: değer düzeltme', () => {
  const sel: AiField = {
    key: 'k',
    label: 'K',
    type: 'select',
    options: [
      { value: 'a', label: 'Elma' },
      { value: 'b', label: 'Armut' }
    ]
  }

  it('sayıyı sınırlar, metinden sayı okur', () => {
    const f: AiField = { key: 'n', label: 'N', type: 'number', min: 0, max: 100 }
    expect(coerceValue(f, 250)).toBe(100)
    expect(coerceValue(f, -3)).toBe(0)
    expect(coerceValue(f, '12,5 m')).toBe(12.5)
    expect(coerceValue(f, 'yok')).toBe(0)
  })

  it('seçenek dışını ilk seçeneğe, etiketi değere çevirir', () => {
    expect(coerceValue(sel, 'b')).toBe('b')
    expect(coerceValue(sel, 'armut')).toBe('b')
    expect(coerceValue(sel, 'kiraz')).toBe('a')
  })

  it('listeyi ayırır, tekrarı ve boşu atar; rengi biçimler; mantıksalı okur', () => {
    expect(coerceValue({ key: 'l', label: 'L', type: 'list' }, 'a, b, ,a')).toEqual(['a', 'b'])
    expect(coerceValue({ key: 'l', label: 'L', type: 'list' }, [' x ', 'x', ''])).toEqual(['x'])
    expect(coerceValue({ key: 'c', label: 'C', type: 'color' }, 'a83')).toBe('#AA8833')
    expect(coerceValue({ key: 'c', label: 'C', type: 'color' }, '#a83f2b')).toBe('#A83F2B')
    expect(coerceValue({ key: 'b', label: 'B', type: 'bool' }, 'evet')).toBe(true)
    expect(coerceValue({ key: 'b', label: 'B', type: 'bool' }, 'no')).toBe(false)
  })

  it('satırdaki eksik alanları doldurur, fazlasını atar', () => {
    const row = coerceRow([{ key: 'a', label: 'A', type: 'text' }, sel], { a: ' x ', z: 1 })
    expect(row).toEqual({ a: 'x', k: 'a' })
  })

  it('önizlemede yalnızca değişen ve boş olmayan alanlar', () => {
    const spec: AiFormSpec = {
      id: 't',
      title: 'T',
      goal: '',
      mode: 'single',
      fields: [
        { key: 'a', label: 'A', type: 'text' },
        { key: 'b', label: 'B', type: 'text' },
        { key: 'c', label: 'C', type: 'list' }
      ],
      current: { a: 'aynı', b: 'eski', c: ['x'] }
    }
    expect(changedFields(spec, { a: 'aynı ', b: 'yeni', c: ['x'] }).map((f) => f.key)).toEqual(['b'])
    expect(changedFields(spec, { a: '', b: 'eski', c: [] })).toEqual([])
  })

  it('listede olanları ve kendi içindeki tekrarları ayıklar', () => {
    const spec: AiFormSpec = { id: 't', title: 'T', goal: '', mode: 'list', fields: [{ key: 'name', label: 'Ad', type: 'text' }], existing: [{ name: 'Kaya' }] }
    expect(dropDuplicates(spec, [{ name: 'kaya ' }, { name: 'Ağaç' }, { name: 'ağaç' }, { name: 'Çalı' }])).toEqual([{ name: 'Ağaç' }, { name: 'Çalı' }])
  })

  it('satır sınırı 1..40', () => {
    const base: AiFormSpec = { id: 't', title: 'T', goal: '', mode: 'list', fields: [] }
    expect(maxItemsOf(base)).toBe(12)
    expect(maxItemsOf({ ...base, maxItems: 500 })).toBe(40)
    expect(maxItemsOf({ ...base, maxItems: 0 })).toBe(1)
  })

  it('değeri kısa metne çevirir', () => {
    expect(showValue(sel, 'b')).toBe('Armut')
    expect(showValue({ key: 'l', label: 'L', type: 'list' }, ['a', 'b'])).toBe('a, b')
  })
})

describe('yapay zekâ ile doldur: form tarifleri', () => {
  it('her tarifin alan anahtarları tekil, seçenekleri dolu', () => {
    const p = project()
    p.world = {
      factions: [{ id: 'f1', name: 'Kuzey', description: '', colors: '', style: '' }],
      regions: [{ id: 'r1', name: 'Çöl', biome: 'desert', description: '', time: 'day', density: 'normal' }]
    }
    p.assets = [{ ...toAssets([{ name: 'Sandık', kind: 'model' }], [])[0] }]
    const specs = [
      bibleIdentitySpec(p.bible),
      bibleTechSpec(p.bible),
      categoriesSpec(p.bible, ['PRP']),
      paletteSpec(p.bible),
      materialsSpec(p.bible),
      assetsAddSpec(p),
      assetSpec(p.assets[0]),
      factionsSpec(p.world),
      regionsSpec(p.world),
      regionSpec(p.world.regions[0], p.world)
    ]
    for (const s of specs) {
      const keys = s.fields.map((f) => f.key)
      expect(new Set(keys).size, s.id).toBe(keys.length)
      for (const f of s.fields) if (f.type === 'select') expect(f.options?.length, `${s.id}.${f.key}`).toBeGreaterThan(0)
      if (s.mode === 'single') for (const k of Object.keys(s.current ?? {})) expect(keys, s.id).toContain(k)
      // Her tarif yapılandırılmış çıktı şemasına dönüşebilmeli
      expect(() => z.toJSONSchema(fillSchema(s))).not.toThrow()
    }
  })

  it('Proje Kitabı değerlerini uygular', () => {
    const b = project().bible
    expect(applyBibleIdentity({ genre: 'yarış', moodKeywords: ['toz', 'hız'], forbidden: 'neon, uzay' })).toEqual({ genre: 'yarış', moodKeywords: ['toz', 'hız'], forbidden: ['neon', 'uzay'] })
    const t = applyBibleTech({ defaultTriBudget: 12000.6, textureRes: '4k', pbr: false }, b.technical)
    expect(t.defaultTriBudget).toBe(12001)
    expect(t.textureRes).toBe('4k')
    expect(t.pbr).toBe(false)
    expect(t.naming).toEqual(b.technical.naming)
  })

  it('kategori satırını kurala çevirir; otomatik materyal alanı boş kalır', () => {
    const c = toCategory({ code: 'ROCK', name: '', styleNotes: 'mossy', triBudget: 8000, textureRes: '', collision: 'convex', nanite: true, material: '' }, '2k')
    expect(c).toEqual({ code: 'ROCK', name: 'ROCK', styleNotes: 'mossy', triBudget: 8000, textureRes: '2k', collision: 'convex', nanite: true })
  })

  it('yeni asset’lere boş kimlik ve önerilen hat verir', () => {
    expect(nextAssetIds([{ id: 'AF001' }, { id: 'AF003' }], 3)).toEqual(['AF002', 'AF004', 'AF005'])
    const [a, b] = toAssets(
      [
        { name: 'Paslı varil', kind: 'model', category: 'PRP', triBudget: 1500, priority: 'P0' },
        { name: 'Rüzgâr', kind: 'sfx' }
      ],
      [{ id: 'AF001' }]
    )
    expect(a.id).toBe('AF002')
    expect(a.priority).toBe('P0')
    expect(a.pipelineId).toBeTruthy()
    expect(b.id).toBe('AF003')
    expect(b.priority).toBe('P1')
    expect(b.pipelineId).not.toBe(a.pipelineId)
    expect(applyAsset({ description: 'yeni', triBudget: 900.2 })).toEqual({ description: 'yeni', triBudget: 900 })
  })

  it('bölgeye yalnızca gelen alanları yazar; boş fraksiyon kaldırılır', () => {
    const base = { id: 'r1', name: 'Eski', biome: 'forest' as const, description: 'd', time: 'day' as const, density: 'normal' as const, faction: 'f1' }
    const r = toRegion({ name: 'Yeni', faction: '' }, base)
    expect(r).toMatchObject({ id: 'r1', name: 'Yeni', biome: 'forest', description: 'd' })
    expect(r.faction).toBeUndefined()
  })
})

describe('yapay zekâ ile doldur: model çağrısı', () => {
  beforeEach(() => structured.mockReset())

  const spec: AiFormSpec = {
    id: 'x',
    title: 'Test formu',
    goal: 'test',
    mode: 'single',
    fields: [
      { key: 'name', label: 'Ad', type: 'text' },
      {
        key: 'res',
        label: 'Doku',
        type: 'select',
        options: [
          { value: '1k', label: '1K' },
          { value: '2k', label: '2K' }
        ]
      },
      { key: 'tris', label: 'Üçgen', type: 'number', min: 0, max: 1000 }
    ],
    current: { name: 'eski', res: '1k', tris: 10 }
  }

  it('alan şeması seçenekleri enum yapar', () => {
    const js = z.toJSONSchema(fieldSchema(spec.fields[1])) as { enum?: string[] }
    expect(js.enum).toEqual(['1k', '2k'])
  })

  it('bağlamda Proje Kitabı ve asset adları var, boş projede yok', () => {
    const p = project()
    p.assets = toAssets([{ name: 'Varil', kind: 'model' }], [])
    const c = projectContext(p)
    expect(c).toContain('PROJECT BIBLE')
    expect(c).toContain('Varil')
    expect(projectContext(undefined)).toBe('')
  })

  it('doldururken değerleri düzeltir, isteği ve yanıtları modele verir, motoru seçer', async () => {
    structured.mockResolvedValue({ data: { values: { name: 'Yeni', res: 'kötü', tris: 5000 }, note: 'not' }, usd: 0.01 })
    const r = await aiFill({ spec, prompt: 'karanlık', answers: [{ question: 'Platform?', answer: 'PC' }], engine: 'codex', project: project() })
    expect(r).toEqual({ values: { name: 'Yeni', res: '1k', tris: 1000 }, note: 'not', usd: 0.01 })
    const [, , content, effort, , , provider] = structured.mock.calls[0]
    const text = (content as { text: string }[])[0].text
    expect(text).toContain("DEVELOPER'S REQUEST: karanlık")
    expect(text).toContain('Platform? → PC')
    expect(text).toContain('CURRENT VALUES')
    expect(effort).toBe('medium')
    expect((provider as { id: string }).id).toBe('cli_codex')
  })

  it('istek boşsa en iyisini kendisi seçmesini ister', async () => {
    structured.mockResolvedValue({ data: { values: { name: 'a', res: '2k', tris: 1 }, note: '' }, usd: 0 })
    await aiFill({ spec, prompt: '  ', engine: 'api' })
    const text = (structured.mock.calls[0][2] as { text: string }[])[0].text
    expect(text).toContain('Choose the best values for this project yourself')
    expect((structured.mock.calls[0][6] as { id: string }).id).toBe('claude')
  })

  it('listede tekrarları ve sınırı aşanları atar', async () => {
    const list: AiFormSpec = { id: 'l', title: 'L', goal: 'g', mode: 'list', maxItems: 2, fields: [{ key: 'name', label: 'Ad', type: 'text' }], existing: [{ name: 'Kaya' }] }
    structured.mockResolvedValue({ data: { items: [{ name: 'Kaya' }, { name: 'Ağaç' }, { name: 'Çalı' }], note: '' }, usd: 0 })
    const r = await aiFill({ spec: list, prompt: '', engine: 'api' })
    expect(r.items).toEqual([{ name: 'Ağaç' }])
  })

  it('soruları temizler: en çok 4, en az 2 seçenek, önerilen sınır içinde', async () => {
    structured.mockResolvedValue({
      data: {
        questions: [
          { question: 'Platform?', options: ['PC', 'Mobil', ' '], recommended: 9 },
          { question: 'Tek seçenek', options: ['x'], recommended: 0 },
          { question: 'Q3', options: ['a', 'b'], recommended: 0 },
          { question: 'Q4', options: ['a', 'b'], recommended: 0 },
          { question: 'Q5', options: ['a', 'b'], recommended: 0 },
          { question: 'Q6', options: ['a', 'b'], recommended: 0 }
        ]
      },
      usd: 0
    })
    const r = await aiAsk({ spec, prompt: 'x', engine: 'api' })
    expect(r.questions.map((q) => q.question)).toEqual(['Platform?', 'Q3', 'Q4'])
    expect(r.questions[0]).toEqual({ question: 'Platform?', options: ['PC', 'Mobil'], recommended: 1 })
    expect(structured.mock.calls[0][3]).toBe('low')
  })

  it('alanı olmayan form hata verir', async () => {
    await expect(aiFill({ spec: { ...spec, fields: [] }, prompt: '', engine: 'api' })).rejects.toThrow()
  })
})
