// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası yapay zekâsı: bölüm taslağı, devam, genişletme, yeniden yazma, yeni bölüm, özet,
// mantar pano kartları, döngü adımları ve bölüm planı. Hiçbir şeyi kaydetmez: arayüz önizletip uygular.
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { designContext, normalizeDesign } from '../../shared/design'
import { CARD_COLORS, CIRCLES, clipText, normalizeStoryRoom, previousTail, storyContext, tailText, type StoryAiRequest, type StoryAiResponse } from '../../shared/story'
import type { CardColor, LlmProvider, Project } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'

export type StoryAiInput = StoryAiRequest
export type StoryAiResult = StoryAiResponse

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = () => `You are a skilled novelist and game narrative designer working with an indie developer on their game's story.
Write vivid, concrete prose with strong verbs, sensory detail, subtext and natural dialogue; no clichés, no filler, no summaries pretending to be scenes.
Respect the established facts, characters, tone and narrative voice. Never contradict earlier chapters.
Write in the language of the existing chapters; if there are none, write in ${aiLang()}. JSON keys stay English.
Paragraphs are separated by one blank line. Do not use Markdown headings inside chapter text.`

const note = () => z.string().describe(`1-2 ${aiLang()} sentences for the writer: what you did and one idea for next time`)

function projectBlock(p: Project, focusId?: string): string {
  const d = normalizeDesign(p.design)
  const st = d.story
  const story = [
    st.premise ? `PREMISE: ${st.premise}` : '',
    st.themes.length ? `THEMES: ${st.themes.join(', ')}` : '',
    st.characters.length ? `CHARACTERS:\n${st.characters.map((c) => `- ${c.name} (${c.role}): ${clipText(c.description, 240)}${c.arc ? ` · arc: ${c.arc}` : ''}`).join('\n')}` : '',
    st.acts.length ? `ACTS:\n${st.acts.map((a) => `- ${a.title}: ${clipText(a.summary, 240)}${a.beats.length ? ` [${a.beats.slice(0, 8).join('; ')}]` : ''}`).join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n')
  return [
    `PROJECT BIBLE\n${clipText(bibleContext(p.bible), 3000)}`,
    clipText(designContext(d), 2500),
    story ? `STORY BIBLE\n${clipText(story, 5000)}` : '',
    clipText(storyContext(normalizeStoryRoom(p.storyRoom), focusId), 9000)
  ]
    .filter(Boolean)
    .join('\n\n')
}

const ask = (instruction?: string) => (instruction?.trim() ? `WRITER'S REQUEST: ${instruction.trim()}` : '')

export async function storyAi(o: StoryAiInput): Promise<StoryAiResult> {
  const r = normalizeStoryRoom(o.project.storyRoom)
  const ch = o.chapterId ? r.chapters.find((c) => c.id === o.chapterId) : undefined
  const needChapter = ['draft', 'continue', 'expand', 'rewrite', 'summarize'].includes(o.action)
  if (needChapter && !ch) throw new Error(L('Önce bir bölüm seçin', 'Choose a chapter first', '请先选择章节'))
  const ctx = projectBlock(o.project, ch?.id)
  const prov = providerOf(o.engine)
  const run = async <S extends z.ZodType>(schema: S, task: string, effort: 'low' | 'medium' | 'high', maxTokens: number) => {
    const prompt = [ctx, task, ask(o.instruction)].filter(Boolean).join('\n\n')
    return structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: prompt }], effort, maxTokens, 'prompts', prov)
  }
  const chapterHead = ch ? `CHAPTER "${ch.title || 'untitled'}"${ch.pov ? ` (point of view: ${ch.pov})` : ''}\nPLAN: ${ch.summary || '(none yet)'}` : ''
  const prev = ch ? previousTail(r, ch.id) : ''
  const prevBlock = prev ? `END OF THE PREVIOUS CHAPTER (continue seamlessly from here):\n${prev}` : ''

  switch (o.action) {
    case 'draft': {
      const s = z.object({
        text: z.string().describe('The full chapter as prose, about 900-1500 words unless the request says otherwise'),
        summary: z.string().describe('2-3 sentence summary of what happens'),
        note: note()
      })
      const existing = ch!.text.trim() ? `CURRENT TEXT (rewrite it into a complete chapter, keep what works):\n${tailText(ch!.text, 8000)}` : ''
      const res = await run(s, [chapterHead, prevBlock, existing, 'TASK: Write this chapter as finished prose. Follow its plan and scene cards.'].filter(Boolean).join('\n\n'), 'medium', 16000)
      return { text: res.data.text.trim(), summary: res.data.summary.trim(), note: res.data.note, usd: res.usd }
    }
    case 'continue': {
      const s = z.object({ text: z.string().describe('Only the new paragraphs that continue the chapter, about 300-600 words'), note: note() })
      const res = await run(
        s,
        [chapterHead, `CHAPTER SO FAR (continue right after the last sentence; do not repeat it):\n${tailText(ch!.text, 9000) || '(empty — start the chapter)'}`, 'TASK: Continue the chapter.'].join(
          '\n\n'
        ),
        'medium',
        8000
      )
      return { text: res.data.text.trim(), note: res.data.note, usd: res.usd }
    }
    case 'expand':
    case 'rewrite': {
      const target = o.selection?.trim() || ch!.text.trim()
      if (!target) throw new Error(L('Bölümde henüz metin yok: önce "Taslak yaz" deneyin', 'The chapter has no text yet: try "Write draft" first', '该章还没有正文：请先试试“写稿”'))
      if (o.action === 'rewrite' && !o.instruction?.trim()) throw new Error(L('Nasıl yeniden yazılsın? İsteği yazın', 'How should it be rewritten? Type the request', '要如何重写？请输入要求'))
      const s = z.object({ text: z.string().describe(o.selection ? 'Replacement for the selected passage only' : 'The whole chapter, rewritten'), note: note() })
      const task =
        o.action === 'expand'
          ? 'TASK: Expand this passage into a richer scene: add sensory detail, inner thoughts, dialogue and beats between the existing ones. Keep every event and fact; roughly double the length.'
          : 'TASK: Rewrite this passage as the writer asks. Keep the events and facts unless the request changes them.'
      const res = await run(s, [chapterHead, `${o.selection ? 'SELECTED PASSAGE' : 'CHAPTER TEXT'}:\n${clipText(target, 12000)}`, task].join('\n\n'), 'medium', 16000)
      return { text: res.data.text.trim(), note: res.data.note, usd: res.usd }
    }
    case 'next': {
      const last = r.chapters[r.chapters.length - 1]
      const s = z.object({
        title: z.string().describe('Chapter title, short and evocative'),
        summary: z.string().describe('2-3 sentence summary'),
        text: z.string().describe('The full chapter as prose, about 900-1500 words'),
        note: note()
      })
      const lastBlock = last ? `END OF THE LAST CHAPTER "${last.title}":\n${tailText(last.text, 3000) || last.summary}` : ''
      const res = await run(
        s,
        [lastBlock, `TASK: Write the next chapter (chapter ${r.chapters.length + 1}). Move the story forward: raise the stakes or pay off a setup; follow the story loop if one is filled in.`]
          .filter(Boolean)
          .join('\n\n'),
        'medium',
        16000
      )
      return { title: res.data.title.trim(), summary: res.data.summary.trim(), text: res.data.text.trim(), note: res.data.note, usd: res.usd }
    }
    case 'summarize': {
      const s = z.object({ summary: z.string().describe('2-3 sentence summary of what happens in the chapter'), note: note() })
      const res = await run(s, [chapterHead, `CHAPTER TEXT:\n${clipText(ch!.text, 14000) || '(empty)'}`, 'TASK: Summarize the chapter for the writer’s outline.'].join('\n\n'), 'low', 2000)
      return { summary: res.data.summary.trim(), note: res.data.note, usd: res.usd }
    }
    case 'cards': {
      const n = Math.min(Math.max(o.count ?? 8, 1), 20)
      const chapterNames = r.chapters.map((c, i) => `${i + 1}. ${c.title || '(untitled)'}`)
      const s = z.object({
        cards: z
          .array(
            z.object({
              title: z.string().describe('Short scene or idea title (max 6 words)'),
              text: z.string().describe('1-3 sentences: what happens, why it matters'),
              color: z
                .enum(CARD_COLORS as [CardColor, ...CardColor[]])
                .describe('yellow = scene, pink = character moment, blue = setting / lore, green = twist / reveal, orange = conflict / action, white = open question'),
              chapter: z
                .number()
                .int()
                .describe(`Chapter number this card belongs to (1-${Math.max(1, r.chapters.length)}), or 0 if none`)
            })
          )
          .describe(`About ${n} new cards`),
        note: note()
      })
      const existing = r.cards.length ? `CARDS ALREADY ON THE BOARD (do not repeat): ${r.cards.map((c) => c.title).join('; ')}` : ''
      const res = await run(
        s,
        [
          chapterNames.length ? `CHAPTERS: ${chapterNames.join(' | ')}` : '',
          existing,
          `TASK: Propose ${n} new index cards for the cork board: scenes, character moments, reveals and open questions that would make this story stronger.`
        ]
          .filter(Boolean)
          .join('\n\n'),
        'medium',
        8000
      )
      const cards = res.data.cards.slice(0, n).map((c) => ({
        title: c.title.trim(),
        text: c.text.trim(),
        color: c.color,
        ...(c.chapter >= 1 && c.chapter <= r.chapters.length ? { chapterId: r.chapters[c.chapter - 1].id } : {})
      }))
      return { cards, note: res.data.note, usd: res.usd }
    }
    case 'circle': {
      const circle = r.circles.find((c) => c.id === o.circleId)
      if (!circle) throw new Error(L('Döngü bulunamadı', 'Loop not found', '未找到循环'))
      const def = CIRCLES[circle.model]
      const s = z.object({
        steps: z.array(z.string().describe('1-3 sentences: what happens in THIS story at this step')).describe(`Exactly ${circle.steps.length} entries, in order`),
        note: note()
      })
      const stepsBlock = circle.steps.map((st, i) => `${i + 1}. ${st.title} — ${def.steps[i]?.hint ?? ''}${st.text ? ` (current: ${st.text})` : ''}`).join('\n')
      const res = await run(s, `STORY LOOP "${circle.name}" (${def.label}):\n${stepsBlock}\n\nTASK: Fill every step for this story. Keep good current entries, improve weak ones.`, 'medium', 6000)
      const steps = circle.steps.map((st, i) => (res.data.steps[i] ?? st.text).trim())
      return { steps, note: res.data.note, usd: res.usd }
    }
    case 'outline': {
      const n = Math.min(Math.max(o.count ?? 8, 1), 30)
      const s = z.object({
        chapters: z.array(z.object({ title: z.string(), summary: z.string().describe('2-3 sentences: what happens, what changes') })).describe(`About ${n} chapters, in order`),
        note: note()
      })
      const res = await run(
        s,
        `TASK: Plan ${r.chapters.length ? `${n} more chapters after the existing ones` : `the story as ${n} chapters`}. Each chapter must turn something; together they follow the story loop if one is filled in.`,
        'medium',
        8000
      )
      return { chapters: res.data.chapters.slice(0, n).map((c) => ({ title: c.title.trim(), summary: c.summary.trim() })), note: res.data.note, usd: res.usd }
    }
  }
  throw new Error(`unknown story action: ${String(o.action)}`)
}
