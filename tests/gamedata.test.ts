// SPDX-License-Identifier: AGPL-3.0-only
// Oyun verisi: asset listesinden başlangıç, tutarlılık denetimi, birleştirme, CSV ve Unreal manifesti; yapay zekâ çıktısının temizlenmesi
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { GAMEPLAY_BLUEPRINTS, gameDataCsv, mergeGameData, normalizeGameData, seedGameData, slugId, ueGameDataManifest, ueGameplayManifest, UE_TABLES, validateGameData } from '../src/shared/gamedata'
import { applyGenerated, gameDataContext } from '../src/main/providers/gamedata'
import { assetBaseName, defaultProject } from '../src/shared/templates'
import type { AssetSpec, Project } from '../src/shared/types'

const spec = (id: string, name: string, kind: string, extra: Record<string, string> = {}, category = ''): AssetSpec =>
  ({
    id,
    name,
    kind,
    category,
    subcategory: '',
    description: `${name} açıklaması`,
    size: '',
    materials: '',
    variants: '',
    triBudget: 0,
    budgetNote: '',
    priority: '',
    status: '',
    source: '',
    extra
  }) as AssetSpec

function project(): Project {
  const p = defaultProject('Test')
  p.world = {
    factions: [{ id: 'f1', name: 'Kum Lejyonu', description: '', colors: '', style: '' }],
    regions: [
      { id: 'r1', name: 'Çöl kasabası', biome: 'desert', description: '', time: 'day', density: 'normal', faction: 'f1' },
      { id: 'r2', name: 'Lanetli bataklık', biome: 'swamp', description: '', time: 'night', density: 'normal' }
    ]
  }
  p.assets = [
    spec('W1', 'Demir Kılıç', 'weapon'),
    spec('M1', 'Küçük Şifa İksiri', 'model'),
    spec('M2', 'Devrilmiş kütük', 'model'),
    spec('C1', 'Çöl Akrebi', 'creature', { Evren: 'r1:creature', Bölge: 'Çöl kasabası' }),
    spec('C2', 'Bataklık Kralı', 'creature', { Evren: 'r2:boss' }),
    spec('H1', 'Haydut', 'character'),
    spec('G1', 'Kum Lejyonu muhafızı', 'character', {}, 'Fraksiyon'),
    spec('I1', 'Kum Lejyonu sancağı', 'icon', {}, 'Fraksiyon')
  ]
  return p
}

describe('slugId', () => {
  it('Türkçe harfleri ASCII satır adına çevirir', () => {
    expect(slugId('Çöl Akrebi (Büyük)')).toBe('col_akrebi_buyuk')
    expect(slugId('İğne Şişesi')).toBe('igne_sisesi')
    expect(slugId('***')).toBe('row')
  })
})

describe('seedGameData', () => {
  it('silah ve iksir eşya, yaratıklar düşman olur; dekor ve fraksiyon asset’leri atlanır', () => {
    const d = seedGameData(project())
    expect(d.items.map((i) => [i.id, i.type, i.asset])).toEqual([
      ['demir_kilic', 'weapon', 'W1'],
      ['kucuk_sifa_iksiri', 'consumable', 'M1']
    ])
    const scorpion = d.enemies.find((e) => e.asset === 'C1')!
    expect(scorpion).toMatchObject({ id: 'col_akrebi', region: 'r1', level: 1, behavior: 'swarm', drops: ['kucuk_sifa_iksiri'] })
    const king = d.enemies.find((e) => e.asset === 'C2')!
    expect(king).toMatchObject({ region: 'r2', level: 2, behavior: 'boss' })
    expect(king.health).toBeGreaterThan(scorpion.health * 5)
    expect(d.enemies.some((e) => e.asset === 'H1')).toBe(true)
    expect(d.enemies.some((e) => e.asset === 'G1')).toBe(false)
  })
  it('bölge başına zincirlenmiş görev ve dallanan konuşma; tüm bağlantılar tutarlı', () => {
    const p = project()
    const d = seedGameData(p)
    expect(d.quests.map((q) => q.region)).toEqual(['r1', 'r2'])
    const [q1, q2] = d.quests
    expect(q1.giver).toBe('Kum Lejyonu muhafızı')
    expect(q2.requires).toBe(q1.id)
    expect(q1.rewardItems).toEqual(['demir_kilic'])
    expect(q2.objectives[0]).toMatchObject({ type: 'kill', count: 1 })
    const offer = d.dialogue.find((l) => l.id === q1.dialogue)!
    expect(offer.choices.map((c) => c.next)).toEqual([`${q1.id}_accept`, `${q1.id}_decline`])
    expect(d.dialogue.find((l) => l.id === `${q1.id}_accept`)!.event).toBe('quest_accept')
    expect(validateGameData(d, p.assets)).toEqual([])
  })
  it('ikinci çalıştırmada yalnızca eksikleri ekler', () => {
    const p = project()
    p.gameData = seedGameData(p)
    const again = seedGameData(p)
    expect(again.items.length + again.enemies.length + again.quests.length + again.dialogue.length).toBe(0)
    p.assets.push(spec('W2', 'Kemik Yay', 'weapon'))
    expect(seedGameData(p).items.map((i) => i.id)).toEqual(['kemik_yay'])
  })
})

describe('validateGameData', () => {
  it('kırık bağlantıları ve geçersiz kimlikleri bulur', () => {
    const p = project()
    const d = seedGameData(p)
    d.enemies[0].drops.push('yok_esya')
    d.quests[0].objectives.push({ type: 'collect', target: 'yok', count: 1, text: '' })
    d.dialogue[0].choices[0].next = 'kayip_satir'
    d.items.push({ ...d.items[0], id: 'Bad Id', asset: 'NOPE' })
    const msgs = validateGameData(d, p.assets).map((x) => `${x.table}:${x.message}`)
    expect(msgs).toEqual(
      expect.arrayContaining([
        'enemies:düşürdüğü eşya yok: yok_esya',
        'quests:hedef eşya yok: yok',
        'dialogue:sonraki satır yok: kayip_satir',
        'items:kimlik yalnızca küçük harf, rakam ve alt çizgi içermeli',
        "items:mesh asset'i listede yok: NOPE"
      ])
    )
  })
})

describe('mergeGameData', () => {
  it('aynı kimliği günceller, yenileri ekler, sırayı korur', () => {
    const d = seedGameData(project())
    const m = mergeGameData(d, {
      items: [
        { ...d.items[0], value: 99 },
        { ...d.items[0], id: 'yeni' }
      ]
    })
    expect(m.items.map((i) => [i.id, i.value])).toEqual([
      ['demir_kilic', 99],
      ['kucuk_sifa_iksiri', d.items[1].value],
      ['yeni', d.items[0].value]
    ])
    expect(m.enemies).toBe(d.enemies)
  })
})

describe('dışa aktarım', () => {
  it('CSV: satır adı + Unreal sütunları, diziler (..) biçiminde, virgüllü metin tırnaklı', () => {
    const p = project()
    p.gameData = seedGameData(p)
    p.gameData.items[0].description = 'Keskin, ağır'
    const csv = gameDataCsv(p, p.gameData)
    const [head, first] = csv.items.split('\n')
    expect(head).toBe(['Name', ...UE_TABLES.items.columns.map((c) => c.name)].join(','))
    expect(first.startsWith('demir_kilic,Demir Kılıç,"Keskin, ağır",weapon,common,')).toBe(true)
    expect(first.endsWith(`,${assetBaseName(p.assets[0])},${assetBaseName(p.assets[0])}`)).toBe(true)
    expect(csv.enemies).toContain('"(""kucuk_sifa_iksiri"")"')
  })
  it('Unreal manifesti: Data kökü, asset taban adları, bölge adları ve diyalog StringTable', () => {
    const p = project()
    p.gameData = seedGameData(p)
    const m = ueGameDataManifest(p, p.gameData)
    expect(m.root).toBe('/Game/AssetForge/Data')
    expect(m.tables.map((t) => t.class)).toEqual(['BP_AF_ItemData', 'BP_AF_EnemyData', 'BP_AF_QuestData', 'BP_AF_DialogueLine'])
    const sc = m.tables[1].rows.find((r) => r.id === 'col_akrebi')!
    expect(sc.values).toMatchObject({ Region: 'Çöl kasabası', SkeletalMesh: assetBaseName(p.assets[3]), Drops: ['kucuk_sifa_iksiri'] })
    const q = m.tables[2].rows[0].values
    expect(q.ObjectiveTypes).toEqual(['kill'])
    expect((q.ObjectiveCounts as number[])[0]).toBeGreaterThan(0)
    const offer = p.gameData.dialogue[0]
    expect(m.strings.entries[offer.id]).toBe(offer.text)
    expect(m.strings.entries[`${offer.id}_c1`]).toBe('Kabul ediyorum.')
    expect(ueGameDataManifest(p, p.gameData, ['items']).tables).toHaveLength(1)
    expect(ueGameDataManifest(p, normalizeGameData(), ['items']).tables).toHaveLength(0)
  })
})

describe('yapay zekâ çıktısı', () => {
  it('bağlamda Evren, asset kimlikleri ve bilinen sorunlar var', () => {
    const p = project()
    p.gameData = seedGameData(p)
    p.gameData.enemies[0].drops = ['kayip']
    const ctx = gameDataContext(p, ['items', 'quests'], 'boss ekle')
    expect(ctx).toContain('region r2: Lanetli bataklık (Bataklık, night)')
    expect(ctx).toContain('W1: Demir Kılıç [weapon]')
    expect(ctx).toContain('düşürdüğü eşya yok: kayip')
    expect(ctx).toContain("DEVELOPER'S INSTRUCTION: boss ekle")
  })
  it('kimlikleri düzeltir, olmayan asset bağlantılarını atar, seçilmeyen tabloları yok sayar', () => {
    const p = project()
    const item = {
      id: 'Altın Anahtar',
      name: 'Altın anahtar',
      type: 'key' as const,
      rarity: 'rare' as const,
      description: '',
      value: 5,
      weight: 0.1,
      maxStack: 1,
      damage: 0,
      armor: 0,
      heal: 0,
      asset: 'NOPE',
      icon: 'I1'
    }
    const line = { id: 'x', speaker: 'a', text: 'b', next: '', choices: [], quest: '', event: '' }
    const d = applyGenerated(p, { items: [item], enemies: [], quests: [], dialogue: [line] }, ['items'])
    expect(d.items).toHaveLength(1)
    expect(d.items[0]).toMatchObject({ id: 'altin_anahtar', asset: undefined, icon: 'I1' })
    expect(d.dialogue).toHaveLength(0)
  })
})

describe('oynanış şablonları', () => {
  it('manifest Gameplay ve Data köklerini proje köküne göre kurar', () => {
    const p = project()
    p.bible.technical.ueContentRoot = '/Game/MyGame/'
    expect(ueGameplayManifest(p)).toEqual({ root: '/Game/MyGame/Gameplay', data_root: '/Game/MyGame/Data', only: [], rebuild: false })
    expect(ueGameplayManifest(p, { only: ['BP_AF_Door'], rebuild: true })).toMatchObject({ only: ['BP_AF_Door'], rebuild: true })
  })
  it('arayüzdeki liste Unreal betiğindeki şablonlarla ve değişkenleriyle aynı', () => {
    const py = fs.readFileSync(path.join(__dirname, '../resources/python/ue_gameplay.py'), 'utf8')
    const names = [...py.matchAll(/^ {4}"(BP_AF_\w+)": \(/gm)].map((m) => m[1])
    expect(names).toEqual(GAMEPLAY_BLUEPRINTS.map((b) => b.name))
    for (const b of GAMEPLAY_BLUEPRINTS) for (const v of b.vars) expect(py, `${b.name}.${v}`).toContain(`("${v}", `)
  })
})
