// SPDX-License-Identifier: AGPL-3.0-only
// Efekt Laboratuvarı için yapay zekâ: tarif edilen ses efektini sentez parametrelerine çevirir (kaydetmez).
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { describeParams, normalizeSfx, PARAMS, SFX_KINDS, SFX_WAVES, type SfxAiRequest, type SfxAiResult } from '../../shared/sfx'
import type { LlmProvider, SfxKind } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { SfxAiRequest, SfxAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = () => `You are a game sound designer programming a retro / arcade sound effect synthesizer (one oscillator, envelope, pitch slide, vibrato, pitch jump, filters, flanger, bit crusher).
Pick a waveform and parameter values that produce the requested sound. Total length = attack + sustain + decay; keep UI sounds very short, impacts short, explosions and magic longer.
Waves: square (classic chiptune, duty sets thickness), saw (buzzy, aggressive), triangle (soft, round), sine (pure, gentle), noise (explosions, hits, wind; freq sets the noise grain: low = crunchy rumble, high = hiss).
Parameters:
${describeParams()}
Names and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function sfxAi(o: SfxAiRequest): Promise<SfxAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir ses istediğinizi yazın', 'Describe the sound you want', '描述你想要的声音'))
  const shape: Record<string, z.ZodTypeAny> = {
    name: z.string().describe('short name for the sound'),
    kind: z.enum(SFX_KINDS as [string, ...string[]]).describe('closest category'),
    wave: z.enum(SFX_WAVES as [string, ...string[]])
  }
  for (const s of PARAMS) shape[s.key] = z.number().describe(`${s.min}..${s.max} ${s.unit}`)
  shape.note = z.string().describe(`1 ${aiLang()} sentence: what makes it sound right, and which knob to turn for a variation`)
  const schema = z.object(shape)
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base ? `CURRENT SOUND (change it as asked):\n${describeParams(o.base)}\nwave = ${o.base.wave}` : '', `REQUEST: ${prompt}`]
    .filter(Boolean)
    .join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as Record<string, unknown>
  const params = normalizeSfx({ ...d, seed: o.base?.seed ?? Math.floor(Math.random() * 1e9) + 1 })
  return {
    name: String(d.name ?? '').slice(0, 60) || L('Efekt', 'Effect', '音效'),
    kind: (SFX_KINDS.includes(d.kind as SfxKind) ? d.kind : 'blip') as SfxKind,
    params,
    note: String(d.note ?? ''),
    usd: res.usd
  }
}
