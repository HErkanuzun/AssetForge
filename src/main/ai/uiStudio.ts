// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu için yapay zekâ: tarif edilen oyun arayüzünü tema ayarlarına (renk, biçim, yazı, hareket, ses tınısı)
// çevirir; kaydetmez, dosya yazmaz.
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { UI_EASES, UI_FOCUS, UI_FONTS, UI_STYLES, UI_TIMBRES, describeUi, normalizeUiTheme, type UiAiRequest, type UiAiResult } from '../../shared/uiStudio'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { UiAiRequest, UiAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM =
  () => `You are a game UI designer setting up a UI theme: colors, the look of buttons and panels (drawn as 9-slice textures), a preview font, how buttons move when hovered and pressed, and a matching set of UI sounds (hover, focus move, click, confirm, back, error, toggles, slider ticks, tabs, panel open and close) that all share one timbre, pitch and room.
Keep text readable: text on panel and bg needs strong contrast; accent must stand out from panel. Dark games: dark bg and panel with a bright accent. Cozy games: light warm colors, round corners (radius 14-24), bouncy ease, wood or soft sounds. Sci-fi: glass style, glow 0.5-0.9, condensed font, digital sounds. Fantasy: bevel style, serif font, metal or glass sounds. Retro: pixel style, mono font, retro sounds, linear ease, duration under 100 ms.
Settings:
${describeUi()}
The name and the note are in ${aiLang()}; JSON keys and enum values stay English.`

const hex = () => z.string().describe('#rrggbb')

export async function uiAi(o: UiAiRequest): Promise<UiAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir arayüz istediğinizi yazın', 'Describe the interface you want', '描述你想要的界面'))
  const schema = z.object({
    name: z.string().describe('short theme name'),
    palette: z.object({ bg: hex(), panel: hex(), accent: hex(), text: hex(), muted: hex(), danger: hex(), success: hex() }),
    shape: z.object({ style: z.enum(UI_STYLES as [string, ...string[]]), radius: z.number(), border: z.number(), bevel: z.number(), glow: z.number(), shadow: z.number() }),
    font: z.enum(UI_FONTS as [string, ...string[]]),
    motion: z.object({
      duration: z.number(),
      ease: z.enum(UI_EASES as [string, ...string[]]),
      hoverScale: z.number(),
      hoverLift: z.number(),
      pressScale: z.number(),
      pressDepth: z.number(),
      ripple: z.boolean(),
      focus: z.enum(UI_FOCUS as [string, ...string[]])
    }),
    sounds: z.object({ timbre: z.enum(UI_TIMBRES as [string, ...string[]]), root: z.number(), bright: z.number(), length: z.number(), space: z.number() }),
    note: z.string().describe(`1 ${aiLang()} sentence: what makes it fit the request, and which setting to change for a variation`)
  })
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base ? `CURRENT THEME (change it as asked):\n${describeUi(o.base)}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as Record<string, unknown>
  const sounds = (d.sounds ?? {}) as Record<string, unknown>
  return {
    name: String(d.name ?? '').slice(0, 60) || L('Arayüz', 'Interface', '界面'),
    theme: normalizeUiTheme({
      ...d,
      preset: 'custom',
      sounds: { ...sounds, volume: o.base?.sounds.volume ?? 0.8, seed: o.base?.sounds.seed ?? Math.floor(Math.random() * 1e9) + 1, events: o.base?.sounds.events }
    }),
    note: String(d.note ?? ''),
    usd: res.usd
  }
}
