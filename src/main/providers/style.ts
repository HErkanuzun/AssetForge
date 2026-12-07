// SPDX-License-Identifier: AGPL-3.0-only
// Tasarım dilini tanıma. Kullanıcı oyununun tasarımlarını yükler (src/shared/gameStyle.ts: kaç görsel, hangi
// bölmeye); görseller proje klasörüne (style_refs/) kopyalanır, büyükler küçültülür. Görsel model hepsine birlikte
// bakıp bir StyleProfile çıkarır: her üretim promptuna eklenecek İngilizce stil cümlesi, şekil / renk / malzeme /
// ışık / detay / oran / arayüz / efekt / ses notları, kaçınılacaklar, palet ve Proje Kitabı için öneriler.
// Sıfırdan başlayan için aynı profil kullanıcının sözlerinden ve seçtiği stil yönlerinden kurulur.
import type Anthropic from '@anthropic-ai/sdk'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { GENRE_IDS, genreProfiles, REF_MAX, type RefSlotId, type StyleAnalyzeInput, type StyleAnalyzeResult } from '../../shared/gameStyle'
import { ensureDir, sniffImage } from '../util'
import { structured, type Content } from './claude'
import { aiLang } from '../../shared/i18n'

export const STYLE_DIR = 'style_refs'
const MAX_BYTES = 4.5 * 1024 * 1024

/** Büyük görseli küçültür (ana süreçte Electron nativeImage); null = olduğu gibi kopyala */
export type Shrink = (file: string) => { buf: Buffer; ext: string } | null

/** Görselleri proje klasörüne kopyalar; zaten oradakiler aynen döner. Görsel olmayanlar atlanır. */
export function importStyleRefs(dir: string, files: string[], shrink?: Shrink): string[] {
  const out = ensureDir(path.join(dir, STYLE_DIR))
  const res: string[] = []
  for (const f of files) {
    try {
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) continue
      if (path.resolve(path.dirname(f)).toLowerCase() === path.resolve(out).toLowerCase()) {
        res.push(f)
        continue
      }
      const head = Buffer.alloc(16)
      const fd = fs.openSync(f, 'r')
      fs.readSync(fd, head, 0, 16, 0)
      fs.closeSync(fd)
      const small = shrink?.(f) ?? null
      if (!small && !sniffImage(head)) continue
      const base =
        path
          .basename(f, path.extname(f))
          .replace(/[^\w.-]+/g, '_')
          .slice(0, 60) || 'ref'
      const ext = small?.ext ?? path.extname(f).toLowerCase()
      let dest = path.join(out, base + ext)
      for (let i = 2; fs.existsSync(dest); i++) dest = path.join(out, `${base}-${i}${ext}`)
      if (small) fs.writeFileSync(dest, small.buf)
      else fs.copyFileSync(f, dest)
      res.push(dest)
    } catch {
      // okunamayan dosya: atla
    }
  }
  return res
}

const SLOT_EN: Record<RefSlotId, string> = { characters: 'character / creature', environment: 'environment / scene', props: 'item / prop', ui: 'user interface', vfx: 'visual effect' }

const StyleSchema = z.object({
  summary: z.string().describe(`2-3 sentences in ${aiLang()}, spoken to the developer: how you understood the game's design language ("Your game uses …")`),
  prompt_style: z
    .string()
    .describe(
      'ONE English sentence (max 45 words) that will be appended to every image / 3D / texture generation prompt so new assets match this game, e.g. "stylized hand-painted low poly, chunky rounded silhouettes, warm saturated palette, soft rim light, thin dark outlines"'
    ),
  shapes: z.string().describe('English, one line: shape language and silhouettes'),
  colors: z.string().describe('English, one line: palette character, saturation, contrast, colour coding'),
  materials: z.string().describe('English, one line: surface treatment (hand-painted, PBR, flat, toon ramps), wear'),
  lighting: z.string().describe('English, one line: lighting mood'),
  detail: z.string().describe('English, one line: detail density, outlines, texture resolution feel, pixel size if pixel art'),
  proportions: z.string().describe('English, one line: character proportions (heads tall, exaggeration)'),
  ui: z.string().describe('English, one line: interface style (frames, shapes, fonts in words); empty if no UI shown and nothing to infer'),
  vfx: z.string().describe('English, one line: how effects should look in this style'),
  audio: z.string().describe('English, one line: what the game should sound like, inferred from the look, mood and genre'),
  avoid: z.array(z.string()).describe('English, 3-8 things new assets must never do in this style (e.g. "photoreal skin pores", "neon colours")'),
  palette: z
    .array(z.object({ name: z.string().describe(`Short colour name in ${aiLang()}`), hex: z.string().describe('#RRGGBB'), usage: z.string().describe(`Where it is used, in ${aiLang()}`) }))
    .describe('5-10 dominant colours of the references'),
  art_direction: z.string().describe('English, max ~150 words: art direction paragraph for the project bible'),
  realism: z.string().describe('e.g. "stylized, hand-painted, low realism"'),
  mood: z.array(z.string()).describe(`3-6 mood keywords in ${aiLang()}`),
  audio_direction: z.string().describe('English, 1-3 sentences: sound design direction for the project bible'),
  genre_profile: z.enum(GENRE_IDS).describe('The closest genre profile'),
  confidence: z.number().describe('0-1: how consistent and sufficient the references are for a reliable design language'),
  gaps: z.array(z.string()).describe(`In ${aiLang()}, 0-4 short items: what the references do not show that would make the design language more reliable (e.g. "a character from the side")`)
})

const SYSTEM = `You are the lead art director of a game studio. You study a game's existing art (or the team's description when starting from scratch) and write its DESIGN LANGUAGE: a short, concrete style guide that AI generators (image, 3D, texture, sprite, VFX, audio) will follow so that every new asset looks like it belongs to the same game.

Rules:
- Be concrete and visual: name shapes, proportions, colour behaviour, surface treatment, outline and detail density. Avoid vague praise.
- Describe what is common to the references; if they disagree, say which way is dominant and lower the confidence.
- Never name real studios, games, artists or copyrighted characters in prompt_style or the notes; describe the look in plain words.
- The genre profiles are: ${genreProfiles()
  .map((g) => `${g.id} (${g.label})`)
  .join(', ')}.`

export async function analyzeStyle(dir: string, input: StyleAnalyzeInput): Promise<StyleAnalyzeResult> {
  const content: Content = []
  const refs: string[] = []
  const groups: string[] = []
  const skipped: string[] = []
  const root = path.resolve(dir, STYLE_DIR).toLowerCase()
  for (const r of input.refs.slice(0, REF_MAX)) {
    const file = path.resolve(path.isAbsolute(r.path) ? r.path : path.join(dir, r.path))
    // Yalnız projeye alınmış görseller (importStyleRefs): başka yerdeki dosya modele gitmesin
    if (!file.toLowerCase().startsWith(root + path.sep)) {
      skipped.push(path.basename(file))
      continue
    }
    try {
      const buf = fs.readFileSync(file)
      const media = sniffImage(buf)
      if (!media || buf.length > MAX_BYTES) {
        skipped.push(path.basename(file))
        continue
      }
      content.push({ type: 'text', text: `Reference ${refs.length + 1} (${SLOT_EN[r.slot] ?? r.slot}): ${path.basename(file)}` })
      content.push({ type: 'image', source: { type: 'base64', media_type: media, data: buf.toString('base64') } })
      refs.push(file)
      groups.push(r.slot)
    } catch {
      skipped.push(path.basename(file))
    }
  }
  const prev = input.prev
  const text = [
    input.source === 'existing'
      ? refs.length
        ? `These ${refs.length} images are the existing art of the game. Learn its design language from them.`
        : 'The developer has a game but attached no readable images: build the design language from their words.'
      : 'The developer is starting a new game from scratch. Build its design language from their words and chosen directions' +
        (refs.length ? ' (the attached images are inspiration, not their own art).' : '.'),
    `GAME NAME: ${input.name || '(not given)'}`,
    `GENRE: ${input.genre || '(not given)'}${input.genreProfile ? ` → profile chosen by the developer: ${input.genreProfile}` : ''}`,
    input.description.trim() && `ABOUT THE GAME (developer's words): ${input.description.trim()}`,
    input.directions?.length ? `CHOSEN STYLE DIRECTIONS: ${input.directions.join('; ')}` : '',
    prev?.promptStyle ? `PREVIOUS RESULT: ${prev.promptStyle}\nPrevious notes: shapes ${prev.shapes}; colours ${prev.colors}; materials ${prev.materials}; proportions ${prev.proportions}` : '',
    input.correction?.trim() ? `THE DEVELOPER CORRECTS THE PREVIOUS RESULT (this wins over the images): ${input.correction.trim()}` : ''
  ]
    .filter(Boolean)
    .join('\n')
  content.push({ type: 'text', text })
  const system: Anthropic.Beta.BetaTextBlockParam[] = [{ type: 'text', text: SYSTEM }]
  const { data, usd } = await structured(StyleSchema, system, content, 'medium', 8000, refs.length ? 'vision' : 'prompts')
  const relRefs = refs.map((f) => path.relative(dir, f).split(path.sep).join('/'))
  return {
    profile: {
      source: input.source,
      genreProfile: input.genreProfile || data.genre_profile,
      summary: data.summary.trim(),
      promptStyle: data.prompt_style.trim(),
      shapes: data.shapes,
      colors: data.colors,
      materials: data.materials,
      lighting: data.lighting,
      detail: data.detail,
      proportions: data.proportions,
      ui: data.ui,
      vfx: data.vfx,
      audio: data.audio,
      avoid: data.avoid.map((a) => a.trim()).filter(Boolean),
      refs: relRefs,
      refGroups: groups,
      analyzedAt: Date.now()
    },
    suggest: {
      artDirection: data.art_direction,
      realism: data.realism,
      mood: data.mood,
      audioDirection: data.audio_direction,
      palette: data.palette.filter((p) => /^#[0-9a-f]{6}$/i.test(p.hex.trim())).map((p) => ({ ...p, hex: p.hex.trim().toUpperCase() }))
    },
    confidence: Math.max(0, Math.min(1, data.confidence)),
    gaps: data.gaps.slice(0, 4),
    skipped,
    usd
  }
}
