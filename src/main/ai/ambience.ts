// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi Stüdyosu için yapay zekâ: tarif edilen yeri ve havayı katmanlara çevirir (kaydetmez).
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { AMB_KINDS, AMB_PARAMS, MAX_LAYERS, describeScene, normalizeScene, type AmbAiRequest, type AmbAiResult } from '../../shared/ambience'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { AmbAiRequest, AmbAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = () => `You are a game sound designer building a looping ambience bed from procedural layers.
Layer kinds: rain (steady rain with drops), wind (gusting wind, tone sets howl pitch), fire (crackling fire or torch), ocean (waves washing in and out), stream (running water, brook), birds (bird calls), crickets (night insects), drips (water drops in a cave with echo), hum (engine, machinery, electrical or spaceship drone; tone sets pitch), thunder (distant or near thunder strikes).
Settings per layer:
${AMB_PARAMS.map((p) => `- ${p.key}: ${p.min}..${p.max}, ${p.hint}`).join('\n')}
Use 2 to ${MAX_LAYERS} layers. Give the main bed (rain, wind, ocean, fire or hum) the loudest level (around -10 to -4 dB) and details (birds, crickets, drips, thunder) lower; spread details with pan. The same kind may appear twice with different settings (for example a low and a high hum). Loop length 12..40 seconds; longer for sparse events such as thunder.
Names and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function ambAi(o: AmbAiRequest): Promise<AmbAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir ortam istediğinizi yazın', 'Describe the place you want to hear', '描述你想听到的场景'))
  const layer = z.object({
    kind: z.enum(AMB_KINDS as [string, ...string[]]),
    gain: z.number(),
    pan: z.number(),
    density: z.number(),
    tone: z.number(),
    width: z.number()
  })
  const schema = z.object({
    name: z.string().describe('short name for the place'),
    length: z.number().describe('loop length in seconds'),
    layers: z.array(layer).min(1).max(MAX_LAYERS),
    note: z.string().describe(`1 ${aiLang()} sentence: what each layer adds and what to change for a variation`)
  })
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base?.layers.length ? `CURRENT SCENE (change it as asked):\n${describeScene(o.base)}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as z.infer<typeof schema>
  const seed = Math.floor(Math.random() * 1e9) + 1
  const scene = normalizeScene({
    name: String(d.name ?? '').slice(0, 60) || L('Ortam', 'Ambience', '环境音'),
    length: d.length,
    layers: (d.layers ?? []).map((l, i) => ({ ...l, seed: seed + i * 7919 })),
    at: Date.now()
  })
  return { scene, note: String(d.note ?? ''), usd: res.usd }
}
