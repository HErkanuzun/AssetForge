// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi için yapay zekâ: tarif edilen tarzda davul deseni, bas ve melodi önerir ya da mevcut
// deseni istenen yönde değiştirir. Hiçbir şeyi kaydetmez: arayüz dinletir, beğenilirse uygular.
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { describePattern, DRUM_VOICES, patternFromAi, SCALE_IDS, SYNTH_PRESETS, type LoopAiDraft, type LoopAiRequest, type LoopAiResult } from '../../shared/loops'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { LoopAiRequest, LoopAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = (steps: number) => `You are a music producer and game composer programming a ${steps}-step loop on a drum machine with a small synth.
Each step is a 16th note, so ${steps} steps is ${steps / 16} bar(s) of 4/4. Write grooves that sound good on their own and loop seamlessly.
Drum patterns are strings of exactly ${steps} characters: "x" accent, "o" normal hit, "-" ghost / soft hit, "." rest. Use 3-7 drum voices; leave out voices the style does not need.
Available drum voices: ${DRUM_VOICES.join(', ')}. Synth presets: ${SYNTH_PRESETS.join(', ')} (bass = mono bass, pluck = short melodic, keys = electric piano chords, pad = slow sustained chords, lead = melody).
Synth notes use scale degrees: 0 is the root at the lane's octave, 7 an octave up in a 7-note scale (5 in a pentatonic scale); degrees go up to two octaves plus the root. A chord is several notes on the same step.
Give 1-3 synth lanes: usually a bass (octave 1-2) and one melodic lane (octave 3-5). Notes: step 0..${steps - 1}, length in steps (1..${steps}), velocity 0.3-1.
Keep it musical: a clear rhythmic idea, bass locked with the kick, a short memorable motif with space, tension and release across the loop.
Scales: ${SCALE_IDS.join(', ')}. Root is a note name like A, C#, Eb.
Names and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function loopAi(o: LoopAiRequest): Promise<LoopAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt && !o.base) throw new Error(L('Nasıl bir döngü istediğinizi yazın', 'Describe the loop you want', '描述你想要的循环'))
  const steps = o.steps === 32 ? 32 : 16
  const hits = z.string().describe(`exactly ${steps} characters of x o - .`)
  const schema = z.object({
    name: z.string().describe('short loop name'),
    bpm: z.number().int().min(50).max(200),
    swing: z.number().min(0).max(0.5).describe('0 straight, 0.15 light shuffle, 0.33 heavy swing'),
    root: z.string(),
    scale: z.enum(SCALE_IDS as [string, ...string[]]),
    drums: z.array(z.object({ voice: z.enum(DRUM_VOICES as [string, ...string[]]), pattern: hits })).max(8),
    synths: z
      .array(
        z.object({
          preset: z.enum(SYNTH_PRESETS as [string, ...string[]]),
          octave: z.number().int().min(1).max(6),
          notes: z.array(z.object({ step: z.number().int(), length: z.number().int(), degree: z.number().int(), velocity: z.number() })).max(64)
        })
      )
      .max(3),
    note: z.string().describe(`1-2 ${aiLang()} sentences: the idea of the loop and one tip for using it in the game`)
  })
  const game = clipText(bibleContext(o.project.bible), 1500)
  const task = [
    game ? `THE GAME\n${game}` : '',
    o.base ? `CURRENT LOOP (change it as asked, keep what is not mentioned):\n${describePattern(o.base)}` : '',
    `REQUEST: ${prompt || 'make a fresh variation of the current loop'}`
  ]
    .filter(Boolean)
    .join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM(steps) }], [{ type: 'text', text: task }], 'medium', 6000, 'prompts', providerOf(o.engine))
  const draft = res.data as LoopAiDraft
  const pattern = patternFromAi(draft, steps, o.base ? { id: o.base.id } : undefined)
  if (!pattern.drums.length && !pattern.synths.some((s) => s.notes.length))
    throw new Error(L('Yapay zekâ boş bir desen döndürdü, yeniden deneyin', 'The AI returned an empty pattern; try again', 'AI 返回了空模式，请重试'))
  return { pattern, note: draft.note ?? '', usd: res.usd }
}
