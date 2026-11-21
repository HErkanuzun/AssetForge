// SPDX-License-Identifier: AGPL-3.0-only
// Oyun verisi yazarı: tasarım, hikâye, Evren ve asset listesine bakarak eşya, düşman, görev ve diyalog tabloları
// üretir / dengeler. API (Ayarlar'daki LLM) ya da aboneliğinle Claude Code / Codex CLI ile çalışır.
import { z } from 'zod'
import { designContext, normalizeDesign } from '../../shared/design'
import { mergeGameData, normalizeGameData, slugId, validateGameData } from '../../shared/gamedata'
import type { GameData, GameDataTable, Project } from '../../shared/types'
import { BIOMES } from '../../shared/world'
import { bibleContext } from './claude'
import { generateJson, type JsonGenOpts } from './design'
import { aiLang } from '../../shared/i18n'

const Id = z.string().describe('snake_case ASCII row id, unique within its table, e.g. iron_sword')
const Ref = z.string().describe("AssetSpec id from the ASSET LIBRARY list, or '' when no asset fits")

const ItemSchema = z.object({
  id: Id,
  name: z.string().describe(`${aiLang()} display name`),
  type: z.enum(['weapon', 'armor', 'consumable', 'material', 'key', 'quest', 'misc']),
  rarity: z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']),
  description: z.string().describe(`${aiLang()}, one or two sentences of flavour + what it does`),
  value: z.number().describe('gold value'),
  weight: z.number().describe('kg'),
  maxStack: z.number().describe('1 for weapons/armor'),
  damage: z.number(),
  armor: z.number(),
  heal: z.number(),
  asset: Ref.describe('AssetSpec id of the 3D model (weapon/model kind), or empty'),
  icon: Ref.describe('AssetSpec id of an icon asset, or empty')
})

const EnemySchema = z.object({
  id: Id,
  name: z.string().describe(`${aiLang()} display name`),
  description: z.string().describe(`${aiLang()}: look and how it fights`),
  region: z.string().describe("Region id from WORLD, or '' when it appears everywhere"),
  level: z.number(),
  health: z.number(),
  damage: z.number(),
  speed: z.number().describe('movement speed in cm/s, 150-600'),
  xp: z.number(),
  behavior: z.enum(['melee', 'ranged', 'caster', 'swarm', 'boss', 'passive']),
  drops: z.array(z.string()).describe('item ids'),
  asset: Ref.describe('AssetSpec id of the creature/character model, or empty')
})

const QuestSchema = z.object({
  id: Id,
  title: z.string().describe(`${aiLang()}`),
  summary: z.string().describe(`${aiLang()}, what the player is asked to do and why`),
  region: z.string().describe("Region id from WORLD, or ''"),
  giver: z.string().describe('NPC name who gives the quest'),
  objectives: z.array(
    z.object({
      type: z.enum(['kill', 'collect', 'talk', 'reach', 'use']),
      target: z.string().describe('kill → enemy id, collect/use → item id, talk → NPC name, reach → place name'),
      count: z.number(),
      text: z.string().describe(`${aiLang()} objective text shown in the quest log`)
    })
  ),
  rewardXp: z.number(),
  rewardGold: z.number(),
  rewardItems: z.array(z.string()).describe('item ids'),
  requires: z.string().describe("quest id that must be completed first, or ''"),
  dialogue: z.string().describe('id of the first dialogue line that offers this quest')
})

const LineSchema = z.object({
  id: Id,
  speaker: z.string(),
  text: z.string().describe(`${aiLang()} spoken line, natural and in character, max ~2 sentences`),
  next: z.string().describe("next line id when there are no choices, '' ends the conversation"),
  choices: z.array(z.object({ text: z.string().describe(`${aiLang()} player reply`), next: z.string().describe('line id') })),
  quest: z.string().describe("related quest id or ''"),
  event: z.string().describe("game event fired when the line is shown: quest_accept, quest_complete, quest_fail, open_shop, give_item, start_combat, end, or ''")
})

const SCHEMA = z.object({
  items: z.array(ItemSchema),
  enemies: z.array(EnemySchema),
  quests: z.array(QuestSchema),
  dialogue: z.array(LineSchema)
})

const SYSTEM = `You are a senior game designer, systems designer and narrative writer for an indie Unreal Engine 5 game.
You write game data tables. All player-facing text is ${aiLang()}; ids, JSON keys and enum values are English/ASCII.
Every cross-reference must resolve: drops, rewards and objective targets use ids that exist in the tables (existing rows or rows you add); quest.dialogue and every next/choice id must exist.
Balance with simple curves: level N enemies have roughly 50*N health and 8*N damage (bosses x5 health, swarms x0.5); quest XP ≈ sum of kill XP; item value grows with rarity.
Use the ASSET LIBRARY ids for asset/icon fields when an asset clearly matches; never invent asset ids.`

const GUIDE: Record<GameDataTable, string> = {
  items: 'weapons, armor, consumables, crafting materials and quest/key items the loops and story need',
  enemies: 'enemy types per region with stats, behavior and drops; one boss for the final region',
  quests: 'a main quest chain following the story acts plus 1-2 side quests per region, with concrete objectives',
  dialogue: 'branching quest-giver conversations (offer with accept/decline choices, accept, decline, completion) and a few ambient lines'
}

export function gameDataContext(p: Project, tables: GameDataTable[], instruction: string): string {
  const d = normalizeGameData(p.gameData)
  const design = designContext(normalizeDesign(p.design))
  const w = p.world
  const world = w?.regions.length
    ? [
        'WORLD',
        ...w.regions.map(
          (r) =>
            `- region ${r.id}: ${r.name} (${BIOMES[r.biome]?.label ?? r.biome}, ${r.time}${r.faction ? `, faction ${w.factions.find((f) => f.id === r.faction)?.name ?? ''}` : ''}) ${r.description}`
        ),
        ...w.factions.map((f) => `- faction ${f.name}: ${f.description} (${f.colors}; ${f.style})`)
      ].join('\n')
    : ''
  const assets = p.assets
    .filter((a) => !a.parentId && ['weapon', 'model', 'icon', 'creature', 'character', 'sfx'].includes(a.kind))
    .slice(0, 120)
    .map((a) => `${a.id}: ${a.name} [${a.kind}${a.category ? `, ${a.category}` : ''}]`)
    .join('\n')
  const issues = validateGameData(d, p.assets)
  return [
    `PROJECT BIBLE\n${bibleContext(p.bible)}`,
    design,
    world,
    assets ? `ASSET LIBRARY (id: name [kind])\n${assets}` : '',
    `CURRENT GAME DATA (keep good rows and their ids; change or extend as needed):\n${JSON.stringify(d)}`,
    issues.length ? `KNOWN PROBLEMS TO FIX:\n${issues.map((x) => `- ${x.table}/${x.id}: ${x.message}`).join('\n')}` : '',
    `TASK: Write or improve these tables: ${tables.map((t) => `${t} (${GUIDE[t]})`).join('; ')}. Return ONLY rows that are new or changed; leave the other arrays empty. A row with an existing id replaces that row.`,
    instruction ? `DEVELOPER'S INSTRUCTION: ${instruction}` : ''
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Yapay zekâ çıktısını temizleyip mevcut veriyle birleştirir */
export function applyGenerated(p: Project, raw: z.infer<typeof SCHEMA>, tables: GameDataTable[]): GameData {
  const cur = normalizeGameData(p.gameData)
  const assetIds = new Set(p.assets.map((a) => a.id))
  const ref = (x?: string) => (x && assetIds.has(x) ? x : undefined)
  const fix = (id: string) => slugId(id)
  const pick = <K extends GameDataTable>(k: K) => (tables.includes(k) ? raw[k] : [])
  return mergeGameData(cur, {
    items: pick('items').map((i) => ({ ...i, id: fix(i.id), asset: ref(i.asset), icon: ref(i.icon) })),
    enemies: pick('enemies').map((e) => ({ ...e, id: fix(e.id), asset: ref(e.asset) })),
    quests: pick('quests').map((q) => ({ ...q, id: fix(q.id) })),
    dialogue: pick('dialogue').map((l) => ({ ...l, id: fix(l.id) }))
  })
}

export async function generateGameData(o: JsonGenOpts & { project: Project; tables: GameDataTable[]; instruction: string }): Promise<{ data: GameData; usd: number }> {
  const tables = o.tables.length ? o.tables : (['items', 'enemies', 'quests', 'dialogue'] as GameDataTable[])
  const { data, usd } = await generateJson(SCHEMA, gameDataContext(o.project, tables, o.instruction), o, 'gamedata', SYSTEM)
  return { data: applyGenerated(o.project, data, tables), usd }
}
