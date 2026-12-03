// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi için yapay zekâ: tariften piksel sanatı paleti (kaydetmez)
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { MAX_COLORS, normalizePalette, type PaletteAiRequest, type PaletteAiResult } from '../../shared/pixel'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { PaletteAiRequest, PaletteAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

export async function paletteAi(o: PaletteAiRequest): Promise<PaletteAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir palet istediğinizi yazın', 'Describe the palette you want'))
  const count = Math.min(MAX_COLORS, Math.max(4, Math.round(o.count || 16)))
  const schema = z.object({
    name: z.string().describe('short palette name'),
    colors: z.array(z.string().describe('#rrggbb')).describe(`exactly ${count} colors`),
    note: z.string().describe(`1 ${aiLang()} sentence on how to use it (outlines, shading ramps, highlights)`)
  })
  const system = `You are a pixel art palette designer. Build palettes that work for game sprites: include a near-black for outlines, a near-white or light highlight, and two or three hue ramps of 3-5 steps each that shift hue as they get darker (cooler shadows, warmer lights). Order colors from dark to light within each ramp, ramps one after another. Answer in ${aiLang()} for the name and the note.`
  const game = clipText(bibleContext(o.project.bible), 1000)
  const task = [game ? `THE GAME\n${game}` : '', `REQUEST: ${prompt}`, `COLORS: ${count}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: system }], [{ type: 'text', text: task }], 'low', 2000, 'prompts', providerOf(o.engine))
  const colors = normalizePalette(res.data.colors).slice(0, count)
  return { name: String(res.data.name ?? '').slice(0, 60) || L('Palet', 'Palette'), colors, note: String(res.data.note ?? ''), usd: res.usd }
}
