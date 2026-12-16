// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası için yapay zekâ: tarif edilen oyun müziğini besteci ayarlarına çevirir (kaydetmez, ses üretmez).
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { MUSIC_BARS, MUSIC_LAYERS, MUSIC_LEADS, MUSIC_MODES, MUSIC_ROLES, describeMusic, normalizeMusic, type MusicAiRequest, type MusicAiResult } from '../../shared/music'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { clipText } from '../../shared/story'

export type { MusicAiRequest, MusicAiResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

const SYSTEM =
  () => `You are a game composer setting up a procedural orchestral composer. It writes chords, a motif-based tune, ostinatos, bass and percussion from these settings, then plays them with synthesized strings, staccato strings, brass, choir, piano, harp, flute, bass, epic drums (taiko, toms, snare, timpani, cymbals) and cinematic effects (braams, risers, impacts, drones) in a concert hall.
Roles: intro (builds up and ends on a big hit, not looped), menu (calm loop), explore (roaming loop), battle (epic loop), boss (heavy loop with choir and braams), tension (stealth loop with a pulsing bass and drone), victory and defeat (short stingers, not looped).
Epic battle music: minor or harmonic minor, 135-165 bpm, chordBars 1, brass or choir lead, drums and ostinato high. Calm menus: 65-85 bpm, chordBars 2, piano or flute lead, no drums. Dark tension: phrygian, sparse tune (melody 0.1-0.3).
Set a layer to 0 to leave it out. Keep loops at 8-16 bars unless asked otherwise.
Settings:
${describeMusic()}
The name and the note are in ${aiLang()}; JSON keys and enum values stay English.`

export async function musicAi(o: MusicAiRequest): Promise<MusicAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir müzik istediğinizi yazın', 'Describe the music you want', '描述你想要的音乐'))
  const levels = z.object(Object.fromEntries(MUSIC_LAYERS.map((k) => [k, z.number().describe('0..1')])) as Record<string, z.ZodNumber>)
  const schema = z.object({
    name: z.string().describe('short cue name'),
    role: z.enum(MUSIC_ROLES as [string, ...string[]]),
    root: z.number().describe('0..11'),
    mode: z.enum(MUSIC_MODES as [string, ...string[]]),
    bpm: z.number(),
    bars: z.number().describe(MUSIC_BARS.join(' | ')),
    loop: z.boolean(),
    intensity: z.number(),
    progression: z.number(),
    chordBars: z.number().describe('1 or 2'),
    lead: z.enum(MUSIC_LEADS as [string, ...string[]]),
    melody: z.number(),
    reverb: z.number(),
    levels,
    note: z.string().describe(`1 ${aiLang()} sentence: what makes it fit the request, and which setting to change for a variation`)
  })
  const game = clipText(bibleContext(o.project.bible), 1200)
  const task = [game ? `THE GAME\n${game}` : '', o.base ? `CURRENT CUE (change it as asked):\n${describeMusic(o.base)}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts', providerOf(o.engine))
  const d = res.data as Record<string, unknown>
  return {
    name: String(d.name ?? '').slice(0, 60) || L('Müzik', 'Music', '音乐'),
    params: normalizeMusic({ ...d, seed: o.base?.seed ?? Math.floor(Math.random() * 1e9) + 1 }),
    note: String(d.note ?? ''),
    usd: res.usd
  }
}
