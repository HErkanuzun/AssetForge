// SPDX-License-Identifier: AGPL-3.0-only
// Hikâyeyi yapay zekâyla haritaya yerleştirme: perdeler → aşamalar, bölümler → hikâye noktaları, perde sonları → kırılma
// noktaları, karakterler → NPC'ler, görevler → görev noktaları. Harita özeti (kaba ızgara, bölgeler, alanlar) arayüzden
// gelir; konumlar uygulanmadan önce arayüzde yürünebilir kuru zemine çekilir. Hiçbir şeyi kaydetmez.
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import type { Project } from '../../shared/types'
import { POI_KIND_ORDER } from '../../shared/worldMap'
import { storyDigest, storySource, type StoryPlacement } from '../../shared/mapStory'
import { aiLang, L } from '../../shared/i18n'
import { structured } from '../providers/claude'
import { projectContext, providerOf } from '../ai/formFill'

const Poi = z.object({
  kind: z.enum(POI_KIND_ORDER as [string, ...string[]]).describe('Point kind'),
  name: z.string().describe(`Short in-world place name in ${aiLang()}`),
  x: z.number().describe('0..1, west → east'),
  y: z.number().describe('0..1, north → south'),
  stage: z.number().describe('Stage index (0 = first) the point belongs to'),
  unlocks: z.number().describe('Only for kind "breaking": index of the stage it opens. Otherwise -1'),
  chapter: z.string().describe('Chapter id from the list this point is the scene of, or ""'),
  npc: z.string().describe('Only for kind "npc": the character key from the list, else ""'),
  quest: z.string().describe('Quest id from the list given or played here, or ""'),
  order: z.number().describe('Order within the stage (1, 2, 3…), 0 if not part of the story order'),
  note: z.string().describe(`One sentence in ${aiLang()}: what happens here`)
})

const Placement = z.object({
  stages: z.array(z.object({ name: z.string(), actId: z.string().describe('Act id this stage follows, or ""') })).describe('The story stages in order'),
  pois: z.array(Poi),
  note: z.string().describe(`2-3 sentences in ${aiLang()} for the developer: the layout idea and how the story moves across the map`)
})

const SYSTEM = () => `You are a senior open-world level designer working inside AssetForge, a tool that builds Unreal Engine 5 games.
You lay a game's story out on its map: where each chapter happens, where the breaking points that move the story to the next stage are, where the characters (NPCs) stand and where quests are given.
Rules:
- Positions must be on walkable land: never on '~' (deep water) or '^' (cliff) cells of the grid. Prefer cells of the region that fits the scene.
- Exactly one "spawn" unless one already exists. The story moves outward from the spawn: later chapters and stages are farther away, ideally behind areas that open at those stages.
- One "story" point per chapter (use "boss" or "dungeon" instead when the chapter is a fight or a descent), linked by chapter id, in chapter order.
- Every stage after the first is opened by exactly one "breaking" point placed in the previous stage at its climax; set "unlocks" to the stage it opens.
- One "npc" point per character where they are first met (key from the list); quest givers stand where their quest starts; add a "quest" point per quest at its location.
- You may add a few "settlement", "camp", "landmark" or "vista" points that the story implies. Keep names evocative and specific to this story.
- Points must not stack: keep at least 0.03 apart unless an NPC stands at their scene.
Write names and notes in ${aiLang()}. JSON keys and enum values stay exactly as given.`

export async function aiPlaceStory(o: { project: Project; digest: string; engine: AiEngine; prompt: string }): Promise<StoryPlacement & { usd: number }> {
  const src = storySource(o.project)
  if (!src.acts.length && !src.chapters.length && !src.npcs.length && !src.quests.length)
    throw new Error(
      L(
        'Yerleştirilecek hikâye yok: Oyun Tasarımı’nda perde, Hikâye Odası’nda bölüm ya da Oyun Verisi’nde görev ekleyin.',
        'No story to place: add acts in Game Design, chapters in the Story Room or quests in Game Data.',
        '没有可放置的故事：请在游戏设计中添加幕，在故事中添加章节，或在游戏数据中添加任务。'
      )
    )
  const prompt = [
    projectContext(o.project),
    `STORY\n${storyDigest(src)}`,
    `MAP\n${o.digest}`,
    o.prompt.trim() ? `DEVELOPER'S REQUEST\n${o.prompt.trim()}` : '',
    'TASK: Return the stages (one per act, in order; keep the current stage names when there are no acts) and the points to add. Do not repeat points that already exist on the map.'
  ]
    .filter(Boolean)
    .join('\n\n')
  const r = await structured(Placement, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: prompt }], 'medium', 16000, 'prompts', providerOf(o.engine))
  const d = r.data
  const chapterIds = new Set(src.chapters.map((c) => c.id))
  const npcKeys = new Set(src.npcs.map((n) => n.key))
  const questIds = new Set(src.quests.map((q) => q.id))
  const actIds = new Set(src.acts.map((a) => a.id))
  return {
    // perdeye bağlı aşama perdenin adını taşır (Oyun Tasarımı ile aynı kalsın)
    stages: d.stages.map((s) => (actIds.has(s.actId) ? { name: src.acts.find((a) => a.id === s.actId)!.title, actId: s.actId } : { name: s.name })),
    pois: d.pois.map((p) => ({
      kind: p.kind as StoryPlacement['pois'][number]['kind'],
      name: p.name,
      x: p.x,
      y: p.y,
      stage: Math.max(0, Math.round(p.stage)),
      unlocks: p.kind === 'breaking' && p.unlocks >= 0 ? Math.round(p.unlocks) : undefined,
      chapter: chapterIds.has(p.chapter) ? p.chapter : undefined,
      npc: p.kind === 'npc' ? (npcKeys.has(p.npc) ? p.npc : p.npc || undefined) : undefined,
      quest: questIds.has(p.quest) ? p.quest : undefined,
      order: p.order > 0 ? Math.round(p.order) : undefined,
      note: p.note
    })),
    note: d.note,
    usd: r.usd
  }
}
