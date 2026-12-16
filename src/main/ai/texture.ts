// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı için yapay zekâ: tarif edilen yüzeyi prosedürel doku ayarlarına çevirir (kaydetmez).
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { TEX_PARAMS, TEX_PATTERNS, describeTexParams, normalizeTex, type TexAiRequest, type TexAiResult } from '../../shared/texture'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { TexAiRequest, TexAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = () => `You are a game texture artist programming a procedural, seamlessly tiling PBR texture generator.
The generator builds a height field (0 = low, 1 = high) from a pattern, colors it with a color ramp over height (dark crevices at 0, raised surfaces at 1), and derives normal, ambient occlusion, roughness and height maps.
Patterns: clouds (fbm noise: soil, sand, rust, moss, plaster), rock (ridged noise: cliffs, cracks, lava crust), cells (Voronoi stones: cobblestone, scales, cracked mud), bricks (offset rows; cols x rows per tile), tiles (grid), wood (rings along planks; cols = planks), marble (veins), weave (fabric threads; cols x rows).
Parameters:
${describeTexParams()}
The ramp has 2-6 stops ordered by "at" (0..1), colors as #rrggbb. Put mortar / crevice colors at low "at", surface colors high. Use realistic, slightly desaturated colors unless asked for stylized ones.
The name and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function texAi(o: TexAiRequest): Promise<TexAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir yüzey istediğinizi yazın', 'Describe the surface you want', '描述你想要的表面'))
  const shape: Record<string, z.ZodTypeAny> = {
    name: z.string().describe('short texture name'),
    pattern: z.enum(TEX_PATTERNS as [string, ...string[]])
  }
  for (const s of TEX_PARAMS) shape[s.key] = z.number().describe(`${s.min}..${s.max}`)
  shape.ramp = z.array(z.object({ at: z.number(), color: z.string().describe('#rrggbb') })).describe('2-6 color stops')
  shape.note = z.string().describe(`1 ${aiLang()} sentence: what makes it read as the requested surface, and which setting to change for a variation`)
  const schema = z.object(shape)
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base ? `CURRENT TEXTURE (change it as asked):\n${describeTexParams(o.base)}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as Record<string, unknown>
  return {
    name: String(d.name ?? '').slice(0, 60) || L('Doku', 'Texture', '纹理'),
    params: normalizeTex({ ...d, seed: o.base?.seed ?? Math.floor(Math.random() * 1e9) + 1 }),
    note: String(d.note ?? ''),
    usd: res.usd
  }
}
