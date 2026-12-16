// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı için yapay zekâ: tarif edilen efekti parçacık ayarlarına çevirir (kaydetmez).
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { VFX_BEHAVIORS, VFX_GRIDS, VFX_PARAMS, describeVfxParams, normalizeVfx, type VfxAiRequest, type VfxAiResult } from '../../shared/vfxLab'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { VfxAiRequest, VfxAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM = () => `You are a game VFX artist programming a 2D particle simulator that renders a flipbook atlas for Unreal Niagara.
The frame is a square; positions are in frame widths with the emitter near the center. Time runs over one clip (0..1).
"emit": "burst" spawns everything at the start (explosions, hits, puffs); "stream" spawns continuously and loops seamlessly (fire, auras, portals, ambient dust).
"blend": "additive" for light (fire, sparks, magic, energy: dark colors become invisible); "translucent" for matter (smoke, blood, dust, bubbles: colors and alpha both matter).
"behavior" picks the Niagara emitter template: burst, sparks (omnidirectional spray), directional (spurt), loop (in place), ambient (floating), weather.
The color ramp runs over each particle's life (0 = birth, 1 = death); each stop has a #rrggbb color and an alpha. Start a stream with alpha 0 to fade in, and end every ramp with alpha 0.
Grids (cols x rows): ${VFX_GRIDS.map(([c, r]) => `${c}x${r}`).join(', ')}; more frames = smoother but smaller frames.
Parameters:
${describeVfxParams()}
The name and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function vfxAi(o: VfxAiRequest): Promise<VfxAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir efekt istediğinizi yazın', 'Describe the effect you want', '描述你想要的效果'))
  const shape: Record<string, z.ZodTypeAny> = {
    name: z.string().describe('short effect name'),
    emit: z.enum(['burst', 'stream']),
    blend: z.enum(['additive', 'translucent']),
    behavior: z.enum(VFX_BEHAVIORS as [string, ...string[]]),
    grid: z.enum(VFX_GRIDS.map(([c, r]) => `${c}x${r}`) as [string, ...string[]])
  }
  for (const s of VFX_PARAMS) shape[s.key] = z.number().describe(`${s.min}..${s.max}`)
  shape.ramp = z.array(z.object({ at: z.number(), color: z.string().describe('#rrggbb'), alpha: z.number() })).describe('2-6 stops over particle life')
  shape.note = z.string().describe(`1 ${aiLang()} sentence: what makes it read as the requested effect, and which setting to change for a variation`)
  const schema = z.object(shape)
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base ? `CURRENT EFFECT (change it as asked):\n${describeVfxParams(o.base)}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as Record<string, unknown>
  const [cols, rows] = String(d.grid ?? '')
    .split('x')
    .map(Number)
  return {
    name: String(d.name ?? '').slice(0, 60) || L('Efekt', 'Effect', '效果'),
    params: normalizeVfx({ ...d, cols, rows, seed: o.base?.seed ?? Math.floor(Math.random() * 1e9) + 1 }),
    note: String(d.note ?? ''),
    usd: res.usd
  }
}
