// SPDX-License-Identifier: AGPL-3.0-only
// Oyun verisi: eşyalar, düşmanlar, görevler, diyalog. Asset listesinden ve Evren'den deterministik bir başlangıç,
// tutarlılık denetimi, CSV / JSON dışa aktarımı ve Unreal kurulum manifesti (Data Asset + StringTable).
import { assetBaseName } from './templates'
import type { AssetSpec, EnemyBehavior, GameData, GameDataTable, GameItem, GameQuest, ItemType, Project } from './types'
import { L } from './i18n'

export const emptyGameData = (): GameData => ({ items: [], enemies: [], quests: [], dialogue: [] })

export function normalizeGameData(d?: Partial<GameData>): GameData {
  return { items: d?.items ?? [], enemies: d?.enemies ?? [], quests: d?.quests ?? [], dialogue: d?.dialogue ?? [], updatedAt: d?.updatedAt }
}

export const TABLE_LABEL: Record<GameDataTable, string> = {
  items: L('Eşyalar', 'Items', '物品'),
  enemies: L('Düşmanlar', 'Enemies', '敌人'),
  quests: L('Görevler', 'Quests', '任务'),
  dialogue: L('Diyalog', 'Dialogue', '对话')
}
export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  weapon: L('Silah', 'Weapon', '武器'),
  armor: L('Zırh', 'Armor', '护甲'),
  consumable: L('Tüketilebilir', 'Consumable', '消耗品'),
  material: L('Malzeme', 'Material', '材质'),
  key: L('Anahtar', 'Key', '钥匙'),
  quest: L('Görev eşyası', 'Quest item', '任务物品'),
  misc: L('Diğer', 'Other', '其他')
}
export const BEHAVIOR_LABEL: Record<EnemyBehavior, string> = {
  melee: L('Yakın dövüş', 'Melee', '近战'),
  ranged: L('Menzilli', 'Ranged', '远程'),
  caster: L('Büyücü', 'Caster', '施法者'),
  swarm: L('Sürü', 'Swarm', '群体'),
  boss: 'Boss',
  passive: L('Pasif', 'Passive', '被动')
}

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }

/** Unreal satır adına uygun kimlik: küçük harf ASCII, alt çizgi */
export function slugId(text: string): string {
  const s = text
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, (c) => TR[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
  return s || 'row'
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}_${n}`
  used.add(id)
  return id
}

const ITEM_RULES: [RegExp, ItemType][] = [
  [/iksir|potion|şişe|sise|elixir|şifa|sifa|ilaç|ilac|yemek|food|ekmek|bread/iu, 'consumable'],
  [/anahtar|key/iu, 'key'],
  [/zırh|zirh|armor|armour|kalkan|shield|miğfer|migfer|helmet|eldiven|gauntlet/iu, 'armor'],
  [/cevher|ore|kristal|crystal|mücevher|mucevher|gem|kereste|lumber|deri|leather|külçe|kulce|ingot/iu, 'material'],
  [/altın|altin|gold|para|coin|sikke/iu, 'misc']
]

function enemyBehavior(text: string): EnemyBehavior {
  if (/boss|lord|kral|king|kraliçe|queen|dev\b|giant|ejderha|dragon|titan/iu.test(text)) return 'boss'
  if (/büyücü|buyucu|mage|wizard|şaman|saman|shaman|cadı|cadi|witch|elemental/iu.test(text)) return 'caster'
  if (/okçu|okcu|archer|tüfek|tufek|gunner|nişancı|nisanci|sniper|dron|drone|taret|turret/iu.test(text)) return 'ranged'
  // Türkçe ünsüz yumuşaması: akrep → akrebi, böcek → böceği, kurt → kurdu
  if (/örümce[kğ]|orumce[kg]|spider|fare|\brat|böce[kğ]|boce[kg]|insect|sürü|suru|swarm|yarasa|\bbat\b|kur[td]|wolf|akre[pb]|scorpion/iu.test(text)) return 'swarm'
  if (/geyik|deer|tavşan|tavsan|rabbit|keçi|keci|goat|kuş|kus\b|bird/iu.test(text)) return 'passive'
  return 'melee'
}

const ENEMY_WORDS = /haydut|bandit|düşman|dusman|enemy|tarikat|cultist|zombi|zombie|iskelet|skeleton|ork|orc|goblin|asker|soldier|paralı|mercenary|korsan|pirate|canavar|monster/iu

/** Bölge sırası (1'den) → seviye; Evren'den gelen asset'lerde bölge extra.Evren'in başıdır */
function regionOf(a: AssetSpec, p: Project): { id: string; level: number } {
  const regions = p.world?.regions ?? []
  const key = a.extra?.Evren?.split(':')[0]
  const i = regions.findIndex((r) => r.id === key || (a.extra?.Bölge && r.name === a.extra.Bölge))
  return i >= 0 ? { id: regions[i].id, level: i + 1 } : { id: '', level: 1 }
}

/**
 * Asset listesinden ve Evren'den başlangıç verisi: silahlar ve eşya modelleri → eşyalar, yaratıklar → düşmanlar,
 * her bölgeye bir avlanma görevi ve görev konuşması. Var olan kimlikler korunur, yalnızca eksikler eklenir.
 */
export function seedGameData(p: Project): GameData {
  const cur = normalizeGameData(p.gameData)
  const used = new Set([...cur.items, ...cur.enemies, ...cur.quests, ...cur.dialogue].map((x) => x.id))
  const linked = new Set([...cur.items.flatMap((i) => [i.asset, i.icon]), ...cur.enemies.map((e) => e.asset)].filter(Boolean))
  const out = emptyGameData()
  const top = p.assets.filter((a) => !a.parentId)

  for (const a of top) {
    if (linked.has(a.id)) continue
    const text = `${a.name} ${a.category} ${a.subcategory}`
    let type: ItemType | null = null
    if (a.kind === 'weapon') type = 'weapon'
    else if (a.kind === 'model' || a.kind === 'icon')
      type = ITEM_RULES.find(([re]) => re.test(text))?.[1] ?? (a.kind === 'icon' && a.category !== 'Fraksiyon' && a.category !== 'Faction' ? 'misc' : null)
    if (!type) continue
    const it: GameItem = {
      id: uniqueId(slugId(a.name), used),
      name: a.name,
      type,
      rarity: 'common',
      description: a.description.split('\n')[0].slice(0, 160),
      value: type === 'weapon' ? 30 : type === 'armor' ? 40 : type === 'consumable' ? 10 : 5,
      weight: type === 'weapon' ? 3 : type === 'armor' ? 6 : 0.5,
      maxStack: type === 'consumable' || type === 'material' || type === 'misc' ? 20 : 1,
      damage: type === 'weapon' ? 12 : 0,
      armor: type === 'armor' ? 8 : 0,
      heal: type === 'consumable' ? 25 : 0
    }
    if (a.kind === 'icon') it.icon = a.id
    else it.asset = a.id
    out.items.push(it)
  }
  if (![...cur.items, ...out.items].some((i) => i.type === 'consumable')) {
    out.items.push({
      id: uniqueId('heal_potion', used),
      name: L('Şifa iksiri', 'Healing potion', '治疗药水'),
      type: 'consumable',
      rarity: 'common',
      description: L('Canın bir kısmını geri verir.', 'Restores some of your health.', '恢复少量生命值'),
      value: 10,
      weight: 0.3,
      maxStack: 10,
      damage: 0,
      armor: 0,
      heal: 25
    })
  }
  const potion = [...cur.items, ...out.items].find((i) => i.type === 'consumable')

  for (const a of top) {
    if (linked.has(a.id)) continue
    const text = `${a.name} ${a.description}`
    if (!(a.kind === 'creature' || (a.kind === 'character' && a.category !== 'Fraksiyon' && a.category !== 'Faction' && ENEMY_WORDS.test(text)))) continue
    const r = regionOf(a, p)
    const behavior = enemyBehavior(text)
    const mul = behavior === 'boss' ? 6 : behavior === 'swarm' ? 0.5 : behavior === 'passive' ? 0.4 : 1
    out.enemies.push({
      id: uniqueId(slugId(a.name), used),
      name: a.name,
      description: a.description.split('\n')[0].slice(0, 160),
      region: r.id,
      level: r.level,
      health: Math.round(50 * r.level * mul),
      damage: behavior === 'passive' ? 0 : Math.round(8 * r.level * (behavior === 'boss' ? 2.5 : behavior === 'swarm' ? 0.6 : 1)),
      speed: behavior === 'swarm' ? 450 : behavior === 'boss' ? 250 : 350,
      xp: Math.round(20 * r.level * Math.max(mul, 0.5)),
      behavior,
      drops: potion && behavior !== 'passive' ? [potion.id] : [],
      asset: a.id
    })
  }

  // Görevler: bölge başına bir avlanma görevi (o bölgenin düşmanları) ve konuşması
  const enemies = [...cur.enemies, ...out.enemies].filter((e) => e.behavior !== 'passive')
  const regions = p.world?.regions?.length ? p.world.regions : [{ id: '', name: L('Başlangıç bölgesi', 'Starting area', '起始区域'), faction: undefined as string | undefined }]
  const questRegions = new Set(cur.quests.map((q) => q.region))
  const weapons = [...cur.items, ...out.items].filter((i) => i.type === 'weapon')
  let prev = ''
  regions.forEach((rg, i) => {
    const targets = enemies.filter((e) => e.region === rg.id || (!rg.id && !e.region))
    if (!targets.length || questRegions.has(rg.id)) return
    const faction = p.world?.factions.find((f) => f.id === rg.faction)
    const giver = faction ? `${faction.name} muhafızı` : L('Köy muhtarı', 'Village elder', '村长')
    const qid = uniqueId(slugId(`${rg.name}_tehdidi`), used)
    const lvl = i + 1
    const objectives = targets.slice(0, 2).map((e) => {
      const count = e.behavior === 'boss' ? 1 : e.behavior === 'swarm' ? 8 : 4
      return { type: 'kill' as const, target: e.id, count, text: L(`${count} ${e.name} yen`, `Defeat ${count} ${e.name}`, `击败 ${count} 个 ${e.name}`) }
    })
    const reward = weapons[i]?.id
    const ids = { offer: uniqueId(`${qid}_offer`, used), accept: uniqueId(`${qid}_accept`, used), decline: uniqueId(`${qid}_decline`, used), done: uniqueId(`${qid}_done`, used) }
    const q: GameQuest = {
      id: qid,
      title: L(`${rg.name} tehdidi`, `The ${rg.name} threat`, `${rg.name}的威胁`),
      summary: `${rg.name} çevresinde ${targets
        .slice(0, 2)
        .map((t) => t.name.toLocaleLowerCase('tr'))
        .join(' ve ')} yolları kesiyor. Bölgeyi temizle.`,
      region: rg.id,
      giver,
      objectives,
      rewardXp: objectives.reduce((s, o) => s + o.count * (targets.find((t) => t.id === o.target)?.xp ?? 10), 0),
      rewardGold: 50 * lvl,
      rewardItems: reward ? [reward] : [],
      requires: prev,
      dialogue: ids.offer
    }
    prev = qid
    out.quests.push(q)
    out.dialogue.push(
      {
        id: ids.offer,
        speaker: giver,
        text: L(`${q.summary} Bize yardım eder misin?`, `${q.summary} Will you help us?`, `${q.summary} 你会帮助我们吗？`),
        next: '',
        choices: [
          { text: L('Kabul ediyorum.', 'I accept.', '我接受。'), next: ids.accept },
          { text: L('Şimdi olmaz.', 'Not now.', '现在不行。'), next: ids.decline }
        ],
        quest: qid,
        event: ''
      },
      {
        id: ids.accept,
        speaker: giver,
        text: L(
          `Sağ ol. ${objectives.map((o) => o.text).join(', ')}; sonra yanıma dön.`,
          `Thank you. ${objectives.map((o) => o.text).join(', ')}; then come back to me.`,
          `谢谢。${objectives.map((o) => o.text).join(', ')}；然后回来找我。`
        ),
        next: '',
        choices: [],
        quest: qid,
        event: 'quest_accept'
      },
      {
        id: ids.decline,
        speaker: giver,
        text: L('Fikrini değiştirirsen buradayım.', 'I will be here if you change your mind.', '如果你改变主意，我就在这里。'),
        next: '',
        choices: [],
        quest: qid,
        event: ''
      },
      {
        id: ids.done,
        speaker: giver,
        text: L('Başardın! Bu ödülü hak ettin.', 'You did it! You have earned this reward.', '你做到了！这是你应得的奖励。'),
        next: '',
        choices: [],
        quest: qid,
        event: 'quest_complete'
      }
    )
  })
  return out
}

/** Satırları kimliğe göre birleştirir: aynı kimlik güncellenir, yeniler eklenir */
export function mergeGameData(cur: GameData, add: Partial<GameData>): GameData {
  const merge = <T extends { id: string }>(a: T[], b: T[] | undefined): T[] => {
    if (!b?.length) return a
    const by = new Map(b.map((x) => [x.id, x]))
    const out = a.map((x) => by.get(x.id) ?? x)
    const have = new Set(a.map((x) => x.id))
    return [...out, ...b.filter((x) => !have.has(x.id))]
  }
  // Güncellenen diyalog satırı haritadaki yerinde kalır
  const placed = new Map(cur.dialogue.filter((l) => l.x !== undefined && l.y !== undefined).map((l) => [l.id, { x: l.x, y: l.y }]))
  const dialogue = merge(cur.dialogue, add.dialogue).map((l) => (l.x === undefined && placed.has(l.id) ? { ...l, ...placed.get(l.id) } : l))
  return { items: merge(cur.items, add.items), enemies: merge(cur.enemies, add.enemies), quests: merge(cur.quests, add.quests), dialogue, updatedAt: Date.now() }
}

export interface GameDataIssue {
  table: GameDataTable
  id: string
  message: string
}

/** Kırık bağlantılar ve tekrar eden kimlikler */
export function validateGameData(d: GameData, assets: AssetSpec[]): GameDataIssue[] {
  const out: GameDataIssue[] = []
  const items = new Set(d.items.map((x) => x.id))
  const enemies = new Set(d.enemies.map((x) => x.id))
  const quests = new Set(d.quests.map((x) => x.id))
  const lines = new Set(d.dialogue.map((x) => x.id))
  const assetIds = new Set(assets.map((a) => a.id))
  const dup = (table: GameDataTable, rows: { id: string }[]) => {
    const seen = new Set<string>()
    for (const r of rows) {
      if (!/^[a-z0-9_]+$/.test(r.id))
        out.push({
          table,
          id: r.id,
          message: L('kimlik yalnızca küçük harf, rakam ve alt çizgi içermeli', 'the id may only contain lowercase letters, digits and underscores', 'id 只能包含小写字母、数字和下划线')
        })
      if (seen.has(r.id)) out.push({ table, id: r.id, message: L('kimlik tekrar ediyor', 'duplicate id', 'id 重复') })
      seen.add(r.id)
    }
  }
  dup('items', d.items)
  dup('enemies', d.enemies)
  dup('quests', d.quests)
  dup('dialogue', d.dialogue)
  const asset = (table: GameDataTable, id: string, ref: string | undefined, what: string) => {
    if (ref && !assetIds.has(ref)) out.push({ table, id, message: L(`${what} asset'i listede yok: ${ref}`, `${what} asset is not in the list: ${ref}`, `${what} 资产不在列表中：${ref}`) })
  }
  for (const i of d.items) {
    asset('items', i.id, i.asset, 'mesh')
    asset('items', i.id, i.icon, 'ikon')
  }
  for (const e of d.enemies) {
    asset('enemies', e.id, e.asset, 'model')
    for (const x of e.drops) if (!items.has(x)) out.push({ table: 'enemies', id: e.id, message: L(`düşürdüğü eşya yok: ${x}`, `dropped item does not exist: ${x}`, `掉落物品不存在：${x}`) })
  }
  for (const q of d.quests) {
    for (const o of q.objectives) {
      if (o.type === 'kill' && !enemies.has(o.target))
        out.push({ table: 'quests', id: q.id, message: L(`hedef düşman yok: ${o.target}`, `target enemy does not exist: ${o.target}`, `目标敌人不存在：${o.target}`) })
      if ((o.type === 'collect' || o.type === 'use') && !items.has(o.target))
        out.push({ table: 'quests', id: q.id, message: L(`hedef eşya yok: ${o.target}`, `target item does not exist: ${o.target}`, `目标物品不存在：${o.target}`) })
    }
    for (const x of q.rewardItems) if (!items.has(x)) out.push({ table: 'quests', id: q.id, message: L(`ödül eşyası yok: ${x}`, `reward item does not exist: ${x}`, `奖励物品不存在：${x}`) })
    if (q.requires && !quests.has(q.requires))
      out.push({ table: 'quests', id: q.id, message: L(`ön koşul görevi yok: ${q.requires}`, `prerequisite quest does not exist: ${q.requires}`, `前置任务不存在：${q.requires}`) })
    if (q.dialogue && !lines.has(q.dialogue))
      out.push({ table: 'quests', id: q.id, message: L(`konuşma satırı yok: ${q.dialogue}`, `dialogue line does not exist: ${q.dialogue}`, `对话行不存在：${q.dialogue}`) })
  }
  for (const l of d.dialogue) {
    for (const n of [l.next, ...l.choices.map((c) => c.next)])
      if (n && !lines.has(n)) out.push({ table: 'dialogue', id: l.id, message: L(`sonraki satır yok: ${n}`, `next line does not exist: ${n}`, `下一行不存在：${n}`) })
    if (l.quest && !quests.has(l.quest)) out.push({ table: 'dialogue', id: l.id, message: L(`görev yok: ${l.quest}`, `quest does not exist: ${l.quest}`, `任务不存在：${l.quest}`) })
    asset('dialogue', l.id, l.voice, 'ses')
  }
  return out
}

// ---------------------------------------------------------------------------
// Unreal: tablo başına veri sınıfı (PrimaryDataAsset) ve sütunları

type ColType = 'bool' | 'int' | 'float' | 'string' | 'name' | 'text' | 'string[]' | 'int[]' | 'static_mesh' | 'skeletal_mesh' | 'icon' | 'sound'
interface UeColumn {
  name: string
  type: ColType
}
interface UeTableDef {
  class: string
  folder: string
  prefix: string
  columns: UeColumn[]
}

const c = (name: string, type: ColType): UeColumn => ({ name, type })

export const UE_TABLES: Record<GameDataTable, UeTableDef> = {
  items: {
    class: 'BP_AF_ItemData',
    folder: 'Items',
    prefix: 'DA_Item_',
    columns: [
      c('DisplayName', 'text'),
      c('Description', 'text'),
      c('ItemType', 'name'),
      c('Rarity', 'name'),
      c('Value', 'int'),
      c('Weight', 'float'),
      c('MaxStack', 'int'),
      c('Damage', 'float'),
      c('Armor', 'float'),
      c('Heal', 'float'),
      c('Mesh', 'static_mesh'),
      c('Icon', 'icon')
    ]
  },
  enemies: {
    class: 'BP_AF_EnemyData',
    folder: 'Enemies',
    prefix: 'DA_Enemy_',
    columns: [
      c('DisplayName', 'text'),
      c('Description', 'text'),
      c('Region', 'string'),
      c('Level', 'int'),
      c('Health', 'float'),
      c('Damage', 'float'),
      c('Speed', 'float'),
      c('XP', 'int'),
      c('Behavior', 'name'),
      c('Drops', 'string[]'),
      c('SkeletalMesh', 'skeletal_mesh'),
      c('StaticMesh', 'static_mesh')
    ]
  },
  quests: {
    class: 'BP_AF_QuestData',
    folder: 'Quests',
    prefix: 'DA_Quest_',
    columns: [
      c('Title', 'text'),
      c('Summary', 'text'),
      c('Region', 'string'),
      c('Giver', 'string'),
      c('ObjectiveTypes', 'string[]'),
      c('ObjectiveTargets', 'string[]'),
      c('ObjectiveCounts', 'int[]'),
      c('ObjectiveTexts', 'string[]'),
      c('RewardXP', 'int'),
      c('RewardGold', 'int'),
      c('RewardItems', 'string[]'),
      c('Requires', 'name'),
      c('FirstLine', 'name')
    ]
  },
  dialogue: {
    class: 'BP_AF_DialogueLine',
    folder: 'Dialogue',
    prefix: 'DA_Line_',
    columns: [c('Speaker', 'string'), c('Text', 'text'), c('Next', 'name'), c('ChoiceTexts', 'string[]'), c('ChoiceNext', 'string[]'), c('Quest', 'name'), c('Event', 'name'), c('Voice', 'sound')]
  }
}

type Row = Record<string, string | number | boolean | string[] | number[]>

/** Tablo satırlarını Unreal sütunlarına çevirir; asset bağlantıları asset taban adıyla (Python adla bulur) */
export function tableRows(d: GameData, table: GameDataTable, base: (assetId?: string) => string, regionName: (id: string) => string): { id: string; values: Row }[] {
  switch (table) {
    case 'items':
      return d.items.map((i) => ({
        id: i.id,
        values: {
          DisplayName: i.name,
          Description: i.description,
          ItemType: i.type,
          Rarity: i.rarity,
          Value: i.value,
          Weight: i.weight,
          MaxStack: i.maxStack,
          Damage: i.damage,
          Armor: i.armor,
          Heal: i.heal,
          Mesh: base(i.asset),
          Icon: base(i.icon ?? i.asset)
        }
      }))
    case 'enemies':
      return d.enemies.map((e) => ({
        id: e.id,
        values: {
          DisplayName: e.name,
          Description: e.description,
          Region: regionName(e.region),
          Level: e.level,
          Health: e.health,
          Damage: e.damage,
          Speed: e.speed,
          XP: e.xp,
          Behavior: e.behavior,
          Drops: e.drops,
          SkeletalMesh: base(e.asset),
          StaticMesh: base(e.asset)
        }
      }))
    case 'quests':
      return d.quests.map((q) => ({
        id: q.id,
        values: {
          Title: q.title,
          Summary: q.summary,
          Region: regionName(q.region),
          Giver: q.giver,
          ObjectiveTypes: q.objectives.map((o) => o.type),
          ObjectiveTargets: q.objectives.map((o) => o.target),
          ObjectiveCounts: q.objectives.map((o) => o.count),
          ObjectiveTexts: q.objectives.map((o) => o.text),
          RewardXP: q.rewardXp,
          RewardGold: q.rewardGold,
          RewardItems: q.rewardItems,
          Requires: q.requires,
          FirstLine: q.dialogue
        }
      }))
    case 'dialogue':
      return d.dialogue.map((l) => ({
        id: l.id,
        values: {
          Speaker: l.speaker,
          Text: l.text,
          Next: l.next,
          ChoiceTexts: l.choices.map((x) => x.text),
          ChoiceNext: l.choices.map((x) => x.next),
          Quest: l.quest,
          Event: l.event,
          Voice: base(l.voice)
        }
      }))
  }
}

const TABLES: GameDataTable[] = ['items', 'enemies', 'quests', 'dialogue']

function resolvers(p: Project): { base: (id?: string) => string; regionName: (id: string) => string } {
  const assets = new Map(p.assets.map((a) => [a.id, a]))
  const regions = new Map((p.world?.regions ?? []).map((r) => [r.id, r.name]))
  return {
    base: (id) => {
      const a = id ? assets.get(id) : undefined
      return a ? assetBaseName(a) : ''
    },
    regionName: (id) => regions.get(id) ?? id
  }
}

/** ue_gamedata.py girdisi */
export function ueGameDataManifest(p: Project, d: GameData, tables: GameDataTable[] = TABLES) {
  const root = p.bible.technical.ueContentRoot.replace(/\/$/, '')
  const { base, regionName } = resolvers(p)
  const strings: Record<string, string> = {}
  if (tables.includes('dialogue'))
    for (const l of d.dialogue) {
      strings[l.id] = l.text
      l.choices.forEach((ch, i) => (strings[`${l.id}_c${i + 1}`] = ch.text))
    }
  return {
    root: `${root}/Data`,
    forge_root: root,
    tables: tables.filter((t) => d[t].length).map((t) => ({ key: t, ...UE_TABLES[t], rows: tableRows(d, t, base, regionName) })),
    strings: { name: 'ST_AF_Dialogue', entries: strings }
  }
}

function csvCell(v: Row[string]): string {
  // Unreal DataTable CSV dizisi: ("a","b")
  const s = Array.isArray(v) ? `(${v.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')})` : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Tablo başına CSV (ilk sütun satır adı; Unreal DataTable / elektronik tablo için) */
export function gameDataCsv(p: Project, d: GameData): Record<GameDataTable, string> {
  const { base, regionName } = resolvers(p)
  const out = {} as Record<GameDataTable, string>
  for (const t of TABLES) {
    const cols = UE_TABLES[t].columns.map((x) => x.name)
    const rows = tableRows(d, t, base, regionName)
    out[t] = [['Name', ...cols].join(','), ...rows.map((r) => [r.id, ...cols.map((k) => csvCell(r.values[k] ?? ''))].join(','))].join('\n') + '\n'
  }
  return out
}

/** Dışa aktarılan / yapay zekâya verilen kısa özet */
export function gameDataSummary(d: GameData): string {
  return TABLES.map((t) => `${TABLE_LABEL[t]}: ${d[t].length}`).join(' · ')
}

export const DIALOGUE_EVENTS = ['quest_accept', 'quest_complete', 'quest_fail', 'open_shop', 'give_item', 'start_combat', 'end']

// ---------------------------------------------------------------------------
// Oynanış Blueprint şablonları (ue_gameplay.py kurar)

export interface GameplayBlueprint {
  name: string
  label: string
  description: string
  /** Ayarlanabilir değişkenler */
  vars: string[]
}

export const GAMEPLAY_BLUEPRINTS: GameplayBlueprint[] = [
  {
    name: 'BP_AF_Pickup',
    label: L('Toplanabilir eşya', 'Pickup item', '可拾取物品'),
    description: L(
      'Döner; oyuncu değince ses çalar, mesaj gösterir ve kaybolur. ItemData alanı eşya Data Asset’ine bağlanır.',
      'Spins; when the player touches it, plays a sound, shows a message and disappears. The ItemData field is linked to the item Data Asset.',
      '旋转；玩家碰到时播放声音、显示消息并消失。ItemData 字段会关联到对应的物品 Data Asset。'
    ),
    vars: ['SpinSpeed', 'Amount', 'PickupMessage', 'PickupSound', 'ItemData']
  },
  {
    name: 'BP_AF_Door',
    label: L('Otomatik kapı', 'Automatic door', '自动门'),
    description: L(
      'Oyuncu yaklaşınca menteşe etrafında yumuşakça açılır, uzaklaşınca kapanır.',
      'Swings open smoothly on its hinge when the player approaches and closes when they leave.',
      '玩家靠近时，门会绕合页平稳打开；离开后关闭。'
    ),
    vars: ['OpenAngle', 'OpenSpeed']
  },
  {
    name: 'BP_AF_Breakable',
    label: L('Kırılabilir obje', 'Breakable object', '可破坏物体'),
    description: L(
      'Hasar alır; canı bitince ses çalar ve yok olur (sandık, fıçı, vazo).',
      'Takes damage; when its health runs out it plays a sound and disappears (crate, barrel, vase).',
      '可受到伤害；生命值耗尽时会播放声音并消失（木箱、木桶、花瓶）。'
    ),
    vars: ['MaxHealth', 'BreakSound']
  },
  {
    name: 'BP_AF_DamageZone',
    label: L('Hasar alanı', 'Damage zone', '伤害区域'),
    description: L('İçine giren aktöre hasar verir (tuzak, diken, lav).', 'Damages any actor that enters it (trap, spikes, lava).', '对进入其中的任何 Actor 造成伤害（陷阱、尖刺、熔岩）。'),
    vars: ['Damage']
  },
  {
    name: 'BP_AF_EnemyBase',
    label: L('Düşman (temel)', 'Enemy (base)', '敌人（基础）'),
    description: L(
      'Durum makinesi: evinin çevresinde devriye gezer; oyuncuyu görüş konisinde (ya da çok yakınında) ve görüş hattında görünce uyarı sesiyle kovalar, menzilde saldırır (animasyon, ses, hasar). Oyuncuyu kaybederse son görüldüğü yere gider, çevrede arar, sonra eve döner. Vurulunca saldırganın peşine düşer; ölünce ses ve ölüm animasyonuyla yok olur. Seviyede NavMesh gerekir. EnemyData alanı düşman Data Asset’ine bağlanır.',
      'State machine: patrols around its home; when it sees the player in its view cone (or very close) with line of sight, it gives chase with an alert sound and attacks in range (animation, sound, damage). If it loses the player, it goes to the last seen spot, searches around, then returns home. When hit, it goes after the attacker; on death it disappears with a sound and death animation. The level needs a NavMesh. The EnemyData field is linked to the enemy Data Asset.',
      '状态机：在住所周围巡逻；当玩家出现在视野锥内（或距离很近）且在视线范围内时，会发出警戒声追击，并在范围内攻击（动画、声音、伤害）。跟丢玩家后，会前往最后看到的位置，在周围搜索，然后返回住所。受到攻击后会追击攻击者；死亡时播放声音和死亡动画并消失。关卡需要 NavMesh。EnemyData 字段会关联到对应敌人的 Data Asset。'
    ),
    vars: [
      'MaxHealth',
      'AttackDamage',
      'AttackRange',
      'AttackCooldown',
      'AggroRange',
      'SightAngle',
      'HearingRange',
      'PatrolRadius',
      'PatrolSpeed',
      'ChaseSpeed',
      'LoseSightTime',
      'SearchTime',
      'AlertSound',
      'AttackSound',
      'DeathSound',
      'AttackMontage',
      'DeathMontage',
      'EnemyData'
    ]
  }
]

/** ue_gameplay.py girdisi */
export function ueGameplayManifest(p: Project, o: { only?: string[]; rebuild?: boolean } = {}) {
  const root = p.bible.technical.ueContentRoot.replace(/\/$/, '')
  return { root: `${root}/Gameplay`, data_root: `${root}/Data`, only: o.only ?? [], rebuild: !!o.rebuild }
}
