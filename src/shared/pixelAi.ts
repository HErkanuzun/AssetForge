// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi yapay zekâsı: istek ve yanıt tipleri, yoğunluk ön ayarları, animasyon türleri ve yönergeleri,
// Claude'un piksel ızgarası için karakter alfabesi, ızgara ↔ kare dönüşümü ve görsel modeli istemi. Saf TypeScript.
import type { AiEngine } from './aiFill'
import type { Project } from './types'
import { hexRgb } from './pixel'
import { L } from './i18n'

/** Izgarada saydam piksel */
export const GRID_EMPTY = '.'
/** Palet indeksleri: 0 → ilk renk … 61 → son renk */
export const GRID_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
/** Claude'un tek seferde güvenle çizdiği en büyük kenar ve toplam hücre (kenar × kenar × kare) */
export const AI_MAX_SIDE = 64
export const AI_MAX_CELLS = 16384
export const AI_MAX_FRAMES = 12

export type SpriteKind = 'character' | 'creature' | 'item' | 'prop' | 'tile' | 'icon' | 'effect'
export type SpriteView = 'side' | 'front' | 'three-quarter' | 'top-down' | 'isometric'
export type SpriteAnim = 'none' | 'idle' | 'walk' | 'run' | 'attack' | 'jump' | 'hurt' | 'death' | 'cast' | 'custom'

export const SPRITE_KINDS: { id: SpriteKind; label: string; hint: string }[] = [
  { id: 'character', label: L('Karakter', 'Character', '角色'), hint: 'a game character, full body, readable silhouette, feet resting one pixel above the bottom edge' },
  { id: 'creature', label: L('Yaratık', 'Creature', '生物'), hint: 'a creature or enemy, full body, readable silhouette, standing on the bottom edge area' },
  { id: 'item', label: L('Eşya / silah', 'Item / weapon', '物品 / 武器'), hint: 'a single pickup item or weapon, drawn large, diagonal placement if it is long' },
  { id: 'prop', label: L('Nesne', 'Prop', '道具'), hint: 'a level prop or object such as a chest, barrel or sign, sitting on the bottom edge area' },
  {
    id: 'tile',
    label: L('Döşeme (tile)', 'Tile', '地砖'),
    hint: 'a seamless tileable terrain tile that fills the whole canvas edge to edge with no transparency and no outline; the left edge must continue the right edge and the top edge the bottom edge'
  },
  { id: 'icon', label: L('Arayüz simgesi', 'UI icon', 'UI 图标'), hint: 'a UI icon, bold and simple shape, centered, readable at small size' },
  { id: 'effect', label: L('Efekt', 'Effect', '效果'), hint: 'a visual effect such as a spark, explosion, slash or magic burst; bright core, darker edges, transparent around it, no outline' }
]

export const SPRITE_VIEWS: { id: SpriteView; label: string; hint: string }[] = [
  { id: 'side', label: L('Yandan (platform)', 'Side (platformer)', '侧面（平台游戏）'), hint: 'side view facing right, as in a platformer' },
  { id: 'front', label: L('Önden', 'Front', '正面'), hint: 'front view facing the viewer' },
  { id: 'three-quarter', label: L('3/4 (RPG)', '3/4 (RPG)', '四分之三视角（RPG）'), hint: 'three-quarter top-down view as in classic RPGs, facing down toward the viewer' },
  { id: 'top-down', label: L('Tepeden', 'Top-down', '俯视'), hint: 'straight top-down view' },
  { id: 'isometric', label: L('İzometrik', 'Isometric', '等距'), hint: 'isometric view with 2:1 pixel lines' }
]

export interface SpriteDensity {
  id: string
  label: string
  /** Kenar (piksel) ve renk sayısı */
  size: number
  colors: number
  hint: string
}

/** Piksel yoğunluğu: aynı konu farklı ayrıntı düzeyinde. Claude yolunda kenar AI_MAX_SIDE ile sınırlı. */
export const SPRITE_DENSITIES: SpriteDensity[] = [
  {
    id: 'tiny',
    label: L('Mini · 16×16 · 8 renk', 'Tiny · 16×16 · 8 colors', '极小 · 16×16 · 8 色'),
    size: 16,
    colors: 8,
    hint: '8-bit era look: very few pixels, bold silhouette, only the most essential details, 1 highlight and 1 shadow tone per material'
  },
  {
    id: '16bit',
    label: L('16-bit · 32×32 · 16 renk', '16-bit · 32×32 · 16 colors', '16 位 · 32×32 · 16 色'),
    size: 32,
    colors: 16,
    hint: '16-bit console look: clear shapes, 2-3 tones per material, small details like eyes and buckles as single pixels'
  },
  {
    id: 'detailed',
    label: L('Ayrıntılı · 48×48 · 24 renk', 'Detailed · 48×48 · 24 colors', '精细 · 48×48 · 24 色'),
    size: 48,
    colors: 24,
    hint: 'detailed modern pixel art: 3-4 tones per material, selective outline, clear material contrast'
  },
  {
    id: 'hd',
    label: L('Yüksek · 64×64 · 32 renk', 'High · 64×64 · 32 colors', '高清 · 64×64 · 32 色'),
    size: 64,
    colors: 32,
    hint: 'high-resolution modern pixel art: smooth hue-shifted ramps, fine details, careful clusters'
  },
  {
    id: 'xl',
    label: L('HD piksel · 128×128 · 48 renk', 'HD pixel · 128×128 · 48 colors', 'HD 像素 · 128×128 · 48 色'),
    size: 128,
    colors: 48,
    hint: 'HD pixel art illustration: rich detail with clean pixel clusters and no noise'
  }
]

export interface AnimSpec {
  id: SpriteAnim
  label: string
  frames: number
  loop: boolean
  /** Claude'a verilen üretim yönergesi */
  guide: string
}

export const SPRITE_ANIMS: AnimSpec[] = [
  { id: 'none', label: L('Animasyon yok', 'No animation', '无动画'), frames: 1, loop: false, guide: '' },
  {
    id: 'idle',
    label: L('Bekleme (nefes)', 'Idle (breathing)', '待机（呼吸）'),
    frames: 4,
    loop: true,
    guide:
      'Idle loop: the body stays in place; head and chest sink by one pixel and rise again (breathing), hair or cloth may sway one pixel later than the body (follow-through). Frame 1 is the neutral pose.'
  },
  {
    id: 'walk',
    label: L('Yürüme', 'Walk', '行走'),
    frames: 6,
    loop: true,
    guide:
      'Walk cycle: contact (legs apart, heel down), down (weight drops, body one pixel lower), passing (legs cross, body back up), up (highest point), then the same with the other leg. Arms swing opposite to the legs. The character walks in place, never drifting across the canvas.'
  },
  {
    id: 'run',
    label: L('Koşma', 'Run', '奔跑'),
    frames: 6,
    loop: true,
    guide: 'Run cycle: torso leans forward, longer strides than a walk, at least one frame with both feet off the ground, arms bent and pumping, head bobs one or two pixels. Runs in place.'
  },
  {
    id: 'attack',
    label: L('Saldırı', 'Attack', '攻击'),
    frames: 5,
    loop: false,
    guide:
      'Attack: anticipation (wind-up, weapon pulled back), action (a fast smear frame where the weapon arc is drawn as a stretched streak), impact (held, strongest pose), then recovery back to the neutral pose. Keep the feet planted.'
  },
  {
    id: 'jump',
    label: L('Zıplama', 'Jump', '跳跃'),
    frames: 6,
    loop: false,
    guide:
      'Jump: crouch (squash, anticipation), take-off (stretch upward), rising, peak (limbs tucked), falling (stretch), landing (squash). The body moves up within the canvas and comes back to the starting position.'
  },
  {
    id: 'hurt',
    label: L('Hasar alma', 'Hurt', '受击'),
    frames: 3,
    loop: false,
    guide: 'Hurt: recoil away from the hit with the head thrown back, the first frame lighter (hit flash using the lightest palette colors), then back toward the neutral pose.'
  },
  {
    id: 'death',
    label: L('Ölme', 'Death', '死亡'),
    frames: 6,
    loop: false,
    guide: 'Death: stagger, knees buckle, fall to the ground, lying flat on the bottom of the canvas in the last frames.'
  },
  {
    id: 'cast',
    label: L('Büyü / yetenek', 'Cast / ability', '施法 / 技能'),
    frames: 6,
    loop: false,
    guide: 'Cast: raise the arms or weapon (anticipation), a glowing energy appears and grows using the brightest palette colors, release, then return to the neutral pose.'
  },
  { id: 'custom', label: L('Kendi tarifim', 'My own description', '自定义描述'), frames: 4, loop: true, guide: '' }
]

export interface SpriteAiRequest {
  project: Project
  engine: AiEngine
  prompt: string
  w: number
  h: number
  palette: string[]
  kind: SpriteKind
  view: SpriteView
  /** Ayrıntı düzeyi yönergesi (SPRITE_DENSITIES[].id) */
  density: string
  anim: SpriteAnim
  frames: number
  /** Kendi tarifim seçiliyse hareket tarifi */
  motion?: string
  /** Temel alınacak kare (RLE, encodeFrame): varyasyon ya da mevcut çizimi canlandırma */
  base?: string
  outline: boolean
}

export interface SpriteAiResult {
  name: string
  /** RLE kareler (encodeFrame) */
  frames: string[]
  note: string
  usd: number
}

export interface SpriteImageRequest {
  project: Project
  /** 'meshy' ya da OpenAI uyumlu sağlayıcının kimliği ('' ilk sağlayıcı) */
  source: string
  prompt: string
  kind: SpriteKind
  view: SpriteView
  density: string
  colors: number
}

export interface SpriteImageResult {
  files: string[]
  credits: number
  model: string
}

export function gridChar(v: number): string {
  return v > 0 && v <= GRID_ALPHABET.length ? GRID_ALPHABET[v - 1] : GRID_EMPTY
}

/** Kare → satırlar (Claude'a temel kare olarak verilir) */
export function frameToGrid(data: Uint8Array, w: number, h: number): string[] {
  const rows: string[] = []
  for (let y = 0; y < h; y++) {
    let s = ''
    for (let x = 0; x < w; x++) s += gridChar(data[y * w + x])
    rows.push(s)
  }
  return rows
}

/**
 * Satırlar → kare. Eksik satır ve sütunlar saydam kalır, fazlası kesilir, alfabede olmayan ya da paletin dışına
 * düşen karakter saydam sayılır. Satır başındaki ve sonundaki boşluklar ile yaygın ayraçlar atılır.
 */
export function gridToFrame(rows: unknown, w: number, h: number, colors: number): Uint8Array {
  const out = new Uint8Array(w * h)
  if (!Array.isArray(rows)) return out
  const max = Math.min(colors, GRID_ALPHABET.length)
  for (let y = 0; y < Math.min(h, rows.length); y++) {
    const r = typeof rows[y] === 'string' ? (rows[y] as string).replace(/[\s|,"]/g, '') : ''
    for (let x = 0; x < Math.min(w, r.length); x++) {
      const k = GRID_ALPHABET.indexOf(r[x])
      if (k >= 0 && k < max) out[y * w + x] = k + 1
    }
  }
  return out
}

function luma(hex: string): number {
  const [r, g, b] = hexRgb(hex)
  return Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) / 2.55)
}

/** Paleti karakter kodlarıyla anlatır: "0 #1a1c2c (lightness 11)" */
export function paletteLegend(palette: string[]): string {
  return palette
    .slice(0, GRID_ALPHABET.length)
    .map((c, i) => `${GRID_ALPHABET[i]} ${c} (lightness ${luma(c)})`)
    .join('\n')
}

export function spriteSystem(outline: boolean): string {
  return [
    'You are an expert pixel artist who draws game sprites directly as pixel grids.',
    'You answer with rows of characters: each character is one pixel. "." is a transparent pixel; every other character is a palette color code from the legend. Every row has exactly the requested width and there are exactly the requested number of rows per frame.',
    'Pixel art rules you always follow:',
    '- Silhouette first: the subject must read clearly as a dark shape before any detail.',
    outline
      ? '- A clean 1-pixel outline in the darkest color around the silhouette; inside, use darker shades of the local color instead of black lines (selective outline).'
      : '- No black outline around the subject; separate shapes by value contrast.',
    '- One light source from the top left: lit planes use lighter codes, shadows on the bottom right use darker codes of the same hue ramp. Never pillow-shade (darkening every edge evenly).',
    '- Use clusters: group pixels of the same color into readable shapes; avoid isolated single pixels except intentional details like eyes or sparkles; avoid checkerboard noise.',
    '- Clean lines: diagonal lines advance in even steps (1:1, 2:1, 1:2); no jagged doubled corners.',
    '- Few colors per material (2 to 4 tones), strong contrast between neighbouring materials, the lightest colors only for highlights.',
    '- Center the subject and use the space well; leave transparent margin around it unless the subject is a tile.',
    'For an animation, every frame keeps the exact same proportions, palette usage, size and position of the subject; only the moving parts change, by one or two pixels at a time, and loops end where they begin.'
  ].join('\n')
}

export function spriteTask(o: {
  prompt: string
  w: number
  h: number
  palette: string[]
  kind: SpriteKind
  view: SpriteView
  density: string
  anim: SpriteAnim
  frames: number
  motion?: string
  baseRows?: string[]
  game?: string
}): string {
  const kind = SPRITE_KINDS.find((k) => k.id === o.kind) ?? SPRITE_KINDS[0]
  const view = SPRITE_VIEWS.find((v) => v.id === o.view) ?? SPRITE_VIEWS[0]
  const dens = SPRITE_DENSITIES.find((d) => d.id === o.density)
  const anim = SPRITE_ANIMS.find((a) => a.id === o.anim) ?? SPRITE_ANIMS[0]
  const parts = [
    o.game ? `THE GAME\n${o.game}` : '',
    `SUBJECT: ${o.prompt}`,
    `TYPE: ${kind.hint}`,
    o.kind === 'tile' || o.kind === 'icon' || o.kind === 'effect' ? '' : `VIEW: ${view.hint}`,
    dens ? `DETAIL LEVEL: ${dens.hint}` : '',
    `CANVAS: ${o.w} pixels wide, ${o.h} pixels tall (${o.h} rows of ${o.w} characters per frame)`,
    `PALETTE (code, color, lightness 0-100):\n${paletteLegend(o.palette)}`
  ]
  if (o.baseRows) parts.push(`STARTING FRAME (the existing sprite; keep its design, colors and proportions):\n${o.baseRows.join('\n')}`)
  if (o.frames > 1) {
    const guide = o.anim === 'custom' ? `Motion: ${o.motion || o.prompt}` : anim.guide
    parts.push(
      `ANIMATION: ${o.frames} frames. ${guide}${anim.loop || o.anim === 'custom' ? ' The last frame must flow back into the first.' : ''}${o.baseRows ? ' Frame 1 is the starting frame or very close to it.' : ''}`
    )
  } else if (o.baseRows) parts.push('Draw one improved or varied version of the starting frame as asked in SUBJECT.')
  parts.push(`Return ${o.frames} frame${o.frames > 1 ? 's' : ''}.`)
  return parts.filter(Boolean).join('\n\n')
}

/** Görsel modeli için istem: düz zemin, sert kenarlı pikseller, sınırlı palet; sonra uygulama pikselleştirir */
export function spriteImagePrompt(o: { prompt: string; kind: SpriteKind; view: SpriteView; density: string; colors: number }): string {
  const kind = SPRITE_KINDS.find((k) => k.id === o.kind) ?? SPRITE_KINDS[0]
  const view = SPRITE_VIEWS.find((v) => v.id === o.view) ?? SPRITE_VIEWS[0]
  const dens = SPRITE_DENSITIES.find((d) => d.id === o.density) ?? SPRITE_DENSITIES[1]
  const tile = o.kind === 'tile'
  return [
    `Pixel art game asset: ${o.prompt.trim()}.`,
    `It is ${kind.hint}.`,
    tile || o.kind === 'icon' || o.kind === 'effect' ? '' : `Seen from the ${view.hint}.`,
    `Style: ${dens.hint}; it looks like a ${dens.size}x${dens.size} pixel sprite scaled up with large square pixels, about ${o.colors} colors in total.`,
    'Crisp hard-edged square pixels, no anti-aliasing, no blur, no soft gradients, no dithering noise, flat cel shading with one light source from the top left.',
    tile
      ? 'The texture fills the whole square image edge to edge and tiles seamlessly.'
      : 'A single subject with a dark outline, centered, completely visible with empty space around it, on a plain flat solid magenta (#ff00ff) background. No ground shadow, no text, no border, no frame.'
  ]
    .filter(Boolean)
    .join(' ')
}
