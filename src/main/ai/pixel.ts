// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi için yapay zekâ: tariften piksel sanatı paleti, Claude'un doğrudan çizdiği sprite ve animasyon
// kareleri, görsel modelinden (OpenAI uyumlu ya da Meshy) pikselleştirilecek kaynak görsel
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { AiEngine } from '../../shared/aiFill'
import { MAX_COLORS, decodeFrame, encodeFrame, normalizePalette, type PaletteAiRequest, type PaletteAiResult } from '../../shared/pixel'
import {
  AI_MAX_CELLS,
  AI_MAX_FRAMES,
  AI_MAX_SIDE,
  GRID_ALPHABET,
  frameToGrid,
  gridToFrame,
  spriteImagePrompt,
  spriteSystem,
  spriteTask,
  type SpriteAiRequest,
  type SpriteAiResult,
  type SpriteImageRequest,
  type SpriteImageResult
} from '../../shared/pixelAi'
import type { LlmProvider } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, getSettings, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'
import { createTask, waitTask } from '../providers/meshy'
import { openaiImage } from '../providers/openaiMedia'
import { chatOnlyHost } from '../../shared/aiCatalog'
import { downloadTo } from '../util'
import { clipText } from '../../shared/story'

export type { PaletteAiRequest, PaletteAiResult, SpriteAiRequest, SpriteAiResult, SpriteImageRequest, SpriteImageResult }

function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

export async function paletteAi(o: PaletteAiRequest): Promise<PaletteAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir palet istediğinizi yazın', 'Describe the palette you want', '请描述你想要的调色板'))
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
  return { name: String(res.data.name ?? '').slice(0, 60) || L('Palet', 'Palette', '调色板'), colors, note: String(res.data.note ?? ''), usd: res.usd }
}

// ---------------------------------------------------------------------------
// Tariften sprite: Claude piksel ızgarasını doğrudan çizer (kaydetmez)

export async function spriteAi(o: SpriteAiRequest): Promise<SpriteAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt && !o.base) throw new Error(L('Ne çizileceğini yazın', 'Describe what to draw', '请描述要画什么'))
  const w = Math.round(o.w)
  const h = Math.round(o.h)
  if (!(w >= 4 && h >= 4 && w <= AI_MAX_SIDE && h <= AI_MAX_SIDE))
    throw new Error(
      L(
        `Claude en çok ${AI_MAX_SIDE}×${AI_MAX_SIDE} çizer. Daha büyük sprite için görsel modeli yolunu seçin ya da sonra Tuval → Ölçekle ile büyütün.`,
        `Claude draws up to ${AI_MAX_SIDE}×${AI_MAX_SIDE}. For a larger sprite pick the image model route, or scale it up later with Canvas → Scale.`,
        `Claude 最多只能绘制 ${AI_MAX_SIDE}×${AI_MAX_SIDE}。如需更大的精灵图，请选择图像模型方式，或稍后通过“画布 → 缩放”放大。`
      )
    )
  const palette = normalizePalette(o.palette).slice(0, GRID_ALPHABET.length)
  const frames = Math.min(AI_MAX_FRAMES, Math.max(1, Math.round(o.frames || 1)))
  if (w * h * frames > AI_MAX_CELLS)
    throw new Error(
      L(
        `Bu boyutta en çok ${Math.max(1, Math.floor(AI_MAX_CELLS / (w * h)))} kare üretilebilir; kare sayısını azaltın.`,
        `At this size at most ${Math.max(1, Math.floor(AI_MAX_CELLS / (w * h)))} frames can be made; lower the frame count.`,
        `此尺寸下最多只能生成 ${Math.max(1, Math.floor(AI_MAX_CELLS / (w * h)))} 帧；请减少帧数。`
      )
    )
  const baseRows = o.base ? frameToGrid(decodeFrame(o.base, w * h, palette.length), w, h) : undefined
  const schema = z.object({
    name: z.string().describe('short sprite name, 1-3 words'),
    frames: z.array(z.object({ rows: z.array(z.string()).describe(`exactly ${h} strings of exactly ${w} characters`) })).describe(`exactly ${frames} frame${frames > 1 ? 's' : ''}`),
    note: z.string().describe(`1-2 ${aiLang()} sentences: what you drew and which pixel art choices you made`)
  })
  const game = clipText(bibleContext(o.project.bible), 800)
  const task = spriteTask({
    prompt: prompt || L('Mevcut çizim', 'The existing drawing', '现有画作'),
    w,
    h,
    palette,
    kind: o.kind,
    view: o.view,
    density: o.density,
    anim: o.anim,
    frames,
    motion: o.motion,
    baseRows,
    game
  })
  const system = `${spriteSystem(o.outline !== false)}\nAnswer in ${aiLang()} for the name and the note.`
  const res = await structured(schema, [{ type: 'text', text: system }], [{ type: 'text', text: task }], 'medium', Math.min(32000, 4000 + w * h * frames), 'prompts', providerOf(o.engine))
  const got = (res.data.frames ?? []).slice(0, frames).map((f) => gridToFrame(f?.rows, w, h, palette.length))
  const drawn = got.filter((f) => f.some((v) => v !== 0))
  if (!drawn.length)
    throw new Error(
      L(
        'Yapay zekâ boş bir ızgara döndürdü; tarifi biraz daha açık yazıp yeniden deneyin.',
        'The AI returned an empty grid; describe it a little more clearly and try again.',
        'AI 返回了空网格；请将描述写得更清楚一些后重试。'
      )
    )
  return {
    name: String(res.data.name ?? '').slice(0, 60) || L('Sprite', 'Sprite', '精灵'),
    frames: got.map(encodeFrame),
    note: String(res.data.note ?? '') + (got.length < frames ? L(` (${got.length}/${frames} kare geldi)`, ` (${got.length}/${frames} frames came back)`, `（返回 ${got.length}/${frames} 帧）`) : ''),
    usd: res.usd
  }
}

// ---------------------------------------------------------------------------
// Görsel modeliyle sprite kaynağı: OpenAI uyumlu (gpt-image vb.) ya da Meshy; pikselleştirmeyi arayüz yapar

function imageProvider(id: string): LlmProvider {
  const list = getSettings().llmProviders.filter((x) => x.kind === 'openai')
  // Seçim yoksa yalnızca sohbet sunan uçlar (Gemini, Grok, OpenRouter …) varsayılan olmaz
  const found = id ? list.find((x) => x.id === id) : (list.find((x) => !chatOnlyHost(x.baseUrl)) ?? list[0])
  if (found) return found
  throw new Error(
    L(
      'OpenAI uyumlu görsel sağlayıcı yok. Ayarlar → Yapay zeka modelleri’nden ekleyin ya da Meshy anahtarı girip Meshy’yi seçin.',
      'No OpenAI-compatible image provider. Add one under Settings → AI models, or enter a Meshy key and pick Meshy.',
      '尚未配置兼容 OpenAI 的图像服务商。请在“设置 → AI 模型”中添加，或输入 Meshy 密钥并选择 Meshy。'
    )
  )
}

export async function spriteImage(dir: string, o: SpriteImageRequest): Promise<SpriteImageResult> {
  if (!(o.prompt ?? '').trim()) throw new Error(L('Ne çizileceğini yazın', 'Describe what to draw', '请描述要画什么'))
  const prompt = spriteImagePrompt(o)
  const out = path.join(dir, 'pixel', 'refs')
  fs.mkdirSync(out, { recursive: true })
  const base = `ref_${Date.now().toString(36)}`
  if (o.source === 'meshy') {
    const model = 'nano-banana-2'
    const id = await createTask('text-to-image', { ai_model: model, prompt, aspect_ratio: '1:1', remove_background: o.kind !== 'tile' })
    const task = await waitTask('text-to-image', id, () => undefined, undefined, 10 * 60 * 1000)
    const urls = task.image_urls ?? []
    if (!urls.length) throw new Error(L('Meshy görsel döndürmedi', 'Meshy returned no image', 'Meshy 未返回图像'))
    const files: string[] = []
    for (const [i, u] of urls.slice(0, 4).entries()) files.push(await downloadTo(u, path.join(out, `${base}_${i + 1}.png`)))
    return { files, credits: task.consumed_credits ?? 0, model: `Meshy · ${model}` }
  }
  const provider = imageProvider(o.source)
  const model = 'gpt-image-1'
  const files = await openaiImage({ provider, model, prompt, n: 1, size: '1024x1024', outDir: out, baseName: base })
  return { files, credits: 0, model: `${provider.name} · ${model}` }
}
