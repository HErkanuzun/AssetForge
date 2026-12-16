// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu: oyun arayüzü teması (renkler, biçim, yazı, hareket) ve tutarlı bir UI ses seti. Düğme, panel,
// kaydırıcı ve onay kutusu dokuları 9 dilimli olarak burada çizilir (önizleme de aynı görüntüleri kullanır, Unreal'a giden
// ile ekranda görülen aynıdır); bütün UI sesleri aynı tını, perde ve odadan türetilir. Saf TS: arayüz, dışa aktarma ve
// testler aynı kodu kullanır.
import type { AiEngine } from './aiFill'
import { L } from './i18n'
import { rng } from './sfx'
import type { Project, UiDesign, UiEase, UiEvent, UiFocus, UiFont, UiMotion, UiPalette, UiShape, UiShapeStyle, UiSoundEvent, UiSoundSet, UiTheme, UiTimbre } from './types'

export const MAX_UI = 60
export const UI_RATE = 44100

export const UI_EVENTS: UiEvent[] = ['hover', 'move', 'click', 'confirm', 'back', 'error', 'toggleOn', 'toggleOff', 'slider', 'tab', 'open', 'close']
export const UI_TIMBRES: UiTimbre[] = ['glass', 'wood', 'digital', 'soft', 'metal', 'retro']
export const UI_STYLES: UiShapeStyle[] = ['flat', 'bevel', 'glass', 'outline', 'pixel']
export const UI_FONTS: UiFont[] = ['sans', 'serif', 'condensed', 'mono', 'rounded']
export const UI_EASES: UiEase[] = ['smooth', 'snappy', 'bouncy', 'linear']
export const UI_FOCUS: UiFocus[] = ['glow', 'outline', 'arrow', 'underline']
export const UI_PRESETS = ['fantasy', 'scifi', 'minimal', 'cozy', 'horror', 'retro'] as const
export type UiPreset = (typeof UI_PRESETS)[number]
export const PALETTE_KEYS: (keyof UiPalette)[] = ['bg', 'panel', 'accent', 'text', 'muted', 'danger', 'success']

export const EVENT_LABEL = (e: UiEvent): string =>
  ({
    hover: L('Üzerine gelme', 'Hover', '悬停'),
    move: L('Seçim kayması', 'Focus move', '焦点移动'),
    click: L('Tıklama', 'Click', '点击'),
    confirm: L('Onay', 'Confirm', '确认'),
    back: L('Geri', 'Back', '返回'),
    error: L('Hata', 'Error', '错误'),
    toggleOn: L('Aç', 'Toggle on', '开启'),
    toggleOff: L('Kapat', 'Toggle off', '关闭'),
    slider: L('Kaydırıcı', 'Slider', '滑块'),
    tab: L('Sekme', 'Tab', '标签页'),
    open: L('Panel açılışı', 'Panel open', '面板打开'),
    close: L('Panel kapanışı', 'Panel close', '面板关闭')
  })[e]
export const EVENT_HINT = (e: UiEvent): string =>
  ({
    hover: L('Fare düğmenin üzerine gelince', 'When the mouse moves onto a button', '鼠标移到按钮上时'),
    move: L('Ok tuşları ya da gamepad ile seçim bir düğmeden ötekine kayınca', 'When arrow keys or a gamepad move the focus to another button', '方向键或手柄将焦点移到另一个按钮时'),
    click: L('Düğmeye basınca', 'When a button is pressed', '按下按钮时'),
    confirm: L('Bir seçim onaylanınca (Yeni oyun, Evet)', 'When a choice is confirmed (New game, Yes)', '确认选择时（新游戏、是）'),
    back: L('Geri dönünce ya da vazgeçince (Esc)', 'When going back or cancelling (Esc)', '返回或取消时（Esc）'),
    error: L('Kullanılamayan bir şeye basınca', 'When something unavailable is pressed', '按下不可用的控件时'),
    toggleOn: L('Bir anahtar açılınca', 'When a switch turns on', '开关打开时'),
    toggleOff: L('Bir anahtar kapanınca', 'When a switch turns off', '开关关闭时'),
    slider: L('Kaydırıcının her adımında (perde değerle yükselir)', 'On each slider step (the pitch rises with the value)', '滑块的每一档（音高随数值升高）'),
    tab: L('Sekme ya da seçenek değişince', 'When a tab or option changes', '切换标签页或选项时'),
    open: L('Bir panel ya da pencere açılınca', 'When a panel or dialog opens', '打开面板或对话框时'),
    close: L('Bir panel ya da pencere kapanınca', 'When a panel or dialog closes', '关闭面板或对话框时')
  })[e]
export const TIMBRE_LABEL = (t: UiTimbre): string =>
  ({
    glass: L('Cam', 'Glass', '玻璃'),
    wood: L('Ahşap', 'Wood', '木质'),
    digital: L('Dijital', 'Digital', '数字'),
    soft: L('Yumuşak', 'Soft', '柔和'),
    metal: L('Metal', 'Metal', '金属'),
    retro: L('Retro 8-bit', 'Retro 8-bit', '复古 8 位')
  })[t]
export const STYLE_LABEL = (s: UiShapeStyle): string =>
  ({ flat: L('Düz', 'Flat', '扁平'), bevel: L('Kabartma', 'Bevel', '斜角'), glass: L('Cam', 'Glass', '玻璃'), outline: L('Çerçeve', 'Outline', '描边'), pixel: L('Piksel', 'Pixel', '像素') })[s]
export const FONT_LABEL = (f: UiFont): string =>
  ({
    sans: L('Sade', 'Sans', '无衬线'),
    serif: L('Tırnaklı (fantastik)', 'Serif (fantasy)', '衬线（奇幻）'),
    condensed: L('Dar (bilim kurgu)', 'Condensed (sci-fi)', '窄体（科幻）'),
    mono: L('Eş aralıklı (retro)', 'Monospace (retro)', '等宽（复古）'),
    rounded: L('Yuvarlak', 'Rounded', '圆体')
  })[f]
/** Önizleme yazı tipleri: Windows'ta yüklü olanlar önce, yoksa genel aile */
export const FONT_STACK: Record<UiFont, string> = {
  sans: '"Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  condensed: 'Bahnschrift, "Arial Narrow", "Segoe UI", sans-serif',
  mono: 'Consolas, "Cascadia Mono", "Courier New", monospace',
  rounded: '"Segoe UI Variable Display", "Trebuchet MS", "Segoe UI", sans-serif'
}
export const EASE_LABEL = (e: UiEase): string =>
  ({ smooth: L('Yumuşak', 'Smooth', '平滑'), snappy: L('Çevik', 'Snappy', '轻快'), bouncy: L('Yaylı', 'Bouncy', '弹跳'), linear: L('Doğrusal', 'Linear', '线性') })[e]
/** cubic-bezier(x1, y1, x2, y2): CSS ve Unreal eğrisi için aynı değerler */
export const EASE_BEZIER: Record<UiEase, [number, number, number, number]> = {
  smooth: [0.2, 0.8, 0.2, 1],
  snappy: [0.2, 0, 0, 1],
  bouncy: [0.34, 1.56, 0.64, 1],
  linear: [0, 0, 1, 1]
}
export const easeCss = (e: UiEase): string => (e === 'linear' ? 'linear' : `cubic-bezier(${EASE_BEZIER[e].join(', ')})`)
export const FOCUS_LABEL = (f: UiFocus): string =>
  ({ glow: L('Parıltı', 'Glow', '发光'), outline: L('Çerçeve', 'Outline', '描边'), arrow: L('Ok işareti', 'Arrow', '箭头'), underline: L('Alt çizgi', 'Underline', '下划线') })[f]
export const PALETTE_LABEL = (k: keyof UiPalette): string =>
  ({
    bg: L('Arka plan', 'Background', '背景'),
    panel: L('Panel', 'Panel', '面板'),
    accent: L('Vurgu', 'Accent', '强调色'),
    text: L('Yazı', 'Text', '文本'),
    muted: L('Soluk yazı', 'Muted text', '淡色文字'),
    danger: L('Tehlike', 'Danger', '危险'),
    success: L('Başarı', 'Success', '成功')
  })[k]
export const PRESET_LABEL = (p: string): string =>
  ({
    fantasy: L('Fantastik altın', 'Fantasy gold', '奇幻金'),
    scifi: L('Bilim kurgu neon', 'Sci-fi neon', '科幻霓虹'),
    minimal: L('Sade modern', 'Clean modern', '简约现代'),
    cozy: L('Sıcak pastel', 'Cozy pastel', '温馨粉彩'),
    horror: L('Karanlık korku', 'Dark horror', '暗黑恐怖'),
    retro: L('Retro piksel', 'Retro pixel', '复古像素')
  })[p] ?? L('Özel', 'Custom', '自定义')
export const PRESET_HINT = (p: UiPreset): string =>
  ({
    fantasy: L('Altın kabartma, tırnaklı yazı, metal tınılı sesler', 'Gold bevels, serif type, metallic sounds', '金色斜角、衬线字体、金属音色'),
    scifi: L('Cam paneller, neon parıltı, dijital blipler', 'Glass panels, neon glow, digital blips', '玻璃面板、霓虹光效、数字提示音'),
    minimal: L('Düz renkler, yumuşak gölge, cam tınısı', 'Flat colors, soft shadows, glassy ticks', '扁平纯色、柔和阴影、玻璃质感点击声'),
    cozy: L('Yuvarlak köşeler, yaylı hareket, ahşap tıkırtı', 'Round corners, bouncy motion, wooden taps', '圆角、弹性动效、木质敲击声'),
    horror: L('İnce çerçeve, yavaş geçiş, boğuk sesler', 'Thin outlines, slow fades, muffled sounds', '细描边、缓慢淡入淡出、低沉音效'),
    retro: L('Piksel köşeler, sert gölge, 8-bit sesler', 'Pixel corners, hard shadows, 8-bit sounds', '像素边角、硬阴影、8 位音效')
  })[p]

// ---------------------------------------------------------------------------
// Renk

const HEX = /^#[0-9a-f]{6}$/i
export function rgbOf(h: string): [number, number, number] {
  const v = HEX.test(h) ? h.slice(1) : '808080'
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}
export const hexOf = (c: [number, number, number]): string =>
  '#' +
  c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')
export function mixHex(a: string, b: string, t: number): string {
  const x = rgbOf(a)
  const y = rgbOf(b)
  return hexOf([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t])
}
export const lighten = (c: string, t: number) => mixHex(c, '#ffffff', t)
export const darken = (c: string, t: number) => mixHex(c, '#000000', t)
/** WCAG göreli parlaklık */
export function luminance(h: string): number {
  const f = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const [r, g, b] = rgbOf(h)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** Dolgu üzerinde en okunur yazı rengi: temanın yazısı yeterliyse o, değilse siyah ya da beyaz */
export function textOn(fill: string, text: string): string {
  if (contrast(fill, text) >= 4.5) return text
  return contrast(fill, '#111111') >= contrast(fill, '#ffffff') ? '#111111' : '#ffffff'
}
function rotateHue(h: string, deg: number): string {
  const [r, g, b] = rgbOf(h).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  let hue = 0
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  if (d) hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  hue = (((hue * 60 + deg) % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  const [a, bb, cc] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x]
  return hexOf([(a + m) * 255, (bb + m) * 255, (cc + m) * 255])
}

// ---------------------------------------------------------------------------
// Temalar

const ev = (gain = 1, pitch = 0, on = true): UiSoundEvent => ({ on, gain, pitch })
export function defaultEvents(): Record<UiEvent, UiSoundEvent> {
  return Object.fromEntries(UI_EVENTS.map((e) => [e, ev(e === 'hover' ? 0.7 : 1)])) as Record<UiEvent, UiSoundEvent>
}

interface PresetSpec {
  palette: UiPalette
  shape: UiShape
  font: UiFont
  motion: UiMotion
  sounds: Omit<UiSoundSet, 'seed' | 'events'>
}
const PRESETS: Record<UiPreset, PresetSpec> = {
  fantasy: {
    palette: { bg: '#120d0a', panel: '#2a1d14', accent: '#d4a24c', text: '#f3e6c8', muted: '#a8916b', danger: '#c0392b', success: '#6ab04c' },
    shape: { style: 'bevel', radius: 6, border: 2, bevel: 0.7, glow: 0.25, shadow: 0.6 },
    font: 'serif',
    motion: { duration: 160, ease: 'smooth', hoverScale: 1.03, hoverLift: 1, pressScale: 0.97, pressDepth: 2, ripple: false, focus: 'glow' },
    sounds: { timbre: 'metal', root: -2, bright: 0.5, length: 1.1, space: 0.5, volume: 0.8 }
  },
  scifi: {
    palette: { bg: '#05070d', panel: '#0b1424', accent: '#22d3ee', text: '#e0f7ff', muted: '#6b8aa3', danger: '#f43f5e', success: '#34d399' },
    shape: { style: 'glass', radius: 4, border: 1, bevel: 0.3, glow: 0.8, shadow: 0.3 },
    font: 'condensed',
    motion: { duration: 110, ease: 'snappy', hoverScale: 1.02, hoverLift: 0, pressScale: 0.98, pressDepth: 1, ripple: true, focus: 'outline' },
    sounds: { timbre: 'digital', root: 3, bright: 0.8, length: 0.8, space: 0.35, volume: 0.8 }
  },
  minimal: {
    palette: { bg: '#f5f5f4', panel: '#ffffff', accent: '#2563eb', text: '#1c1917', muted: '#78716c', danger: '#dc2626', success: '#16a34a' },
    shape: { style: 'flat', radius: 10, border: 1, bevel: 0, glow: 0, shadow: 0.25 },
    font: 'sans',
    motion: { duration: 140, ease: 'smooth', hoverScale: 1, hoverLift: 2, pressScale: 0.98, pressDepth: 0, ripple: false, focus: 'outline' },
    sounds: { timbre: 'glass', root: 5, bright: 0.6, length: 0.7, space: 0.2, volume: 0.75 }
  },
  cozy: {
    palette: { bg: '#fdf2e9', panel: '#fff8f0', accent: '#e9806e', text: '#5b4636', muted: '#a48b78', danger: '#d1495b', success: '#6a9f7f' },
    shape: { style: 'bevel', radius: 18, border: 2, bevel: 0.3, glow: 0, shadow: 0.35 },
    font: 'rounded',
    motion: { duration: 220, ease: 'bouncy', hoverScale: 1.06, hoverLift: 3, pressScale: 0.94, pressDepth: 2, ripple: false, focus: 'glow' },
    sounds: { timbre: 'wood', root: 0, bright: 0.45, length: 1, space: 0.3, volume: 0.8 }
  },
  horror: {
    palette: { bg: '#070606', panel: '#151111', accent: '#9b1c1c', text: '#d6cfc7', muted: '#6f6660', danger: '#ef4444', success: '#65a30d' },
    shape: { style: 'outline', radius: 0, border: 1, bevel: 0, glow: 0.4, shadow: 0.8 },
    font: 'serif',
    motion: { duration: 260, ease: 'smooth', hoverScale: 1, hoverLift: 0, pressScale: 0.99, pressDepth: 1, ripple: false, focus: 'underline' },
    sounds: { timbre: 'soft', root: -7, bright: 0.25, length: 1.6, space: 0.8, volume: 0.8 }
  },
  retro: {
    palette: { bg: '#1a1c2c', panel: '#333c57', accent: '#ffcd75', text: '#f4f4f4', muted: '#94b0c2', danger: '#b13e53', success: '#a7f070' },
    shape: { style: 'pixel', radius: 4, border: 2, bevel: 0.5, glow: 0, shadow: 0.5 },
    font: 'mono',
    motion: { duration: 80, ease: 'linear', hoverScale: 1, hoverLift: 0, pressScale: 1, pressDepth: 2, ripple: false, focus: 'arrow' },
    sounds: { timbre: 'retro', root: 0, bright: 0.7, length: 0.8, space: 0, volume: 0.75 }
  }
}

export function presetTheme(preset: UiPreset, seed = 1): UiTheme {
  const p = PRESETS[preset] ?? PRESETS.fantasy
  return {
    preset,
    palette: { ...p.palette },
    shape: { ...p.shape },
    font: p.font,
    motion: { ...p.motion },
    sounds: { ...p.sounds, seed: Math.max(1, Math.floor(seed)), events: defaultEvents() }
  }
}

const num = (v: unknown, lo: number, hi: number, d: number, step = 0.01): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d
  return Math.round(n / step) * step
}
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const fix = (n: number) => Math.round(n * 100) / 100

export function normalizeUiTheme(v: unknown): UiTheme {
  const o = obj(v)
  const preset = typeof o.preset === 'string' && o.preset.length <= 20 ? o.preset : 'fantasy'
  const base = PRESETS[(UI_PRESETS as readonly string[]).includes(preset) ? (preset as UiPreset) : 'fantasy']
  const pa = obj(o.palette)
  const palette = Object.fromEntries(PALETTE_KEYS.map((k) => [k, typeof pa[k] === 'string' && HEX.test(pa[k] as string) ? (pa[k] as string).toLowerCase() : base.palette[k]])) as unknown as UiPalette
  const sh = obj(o.shape)
  const shape: UiShape = {
    style: pick(sh.style, UI_STYLES, base.shape.style),
    radius: num(sh.radius, 0, 32, base.shape.radius, 1),
    border: num(sh.border, 0, 6, base.shape.border, 1),
    bevel: fix(num(sh.bevel, 0, 1, base.shape.bevel)),
    glow: fix(num(sh.glow, 0, 1, base.shape.glow)),
    shadow: fix(num(sh.shadow, 0, 1, base.shape.shadow))
  }
  const mo = obj(o.motion)
  const motion: UiMotion = {
    duration: num(mo.duration, 40, 500, base.motion.duration, 1),
    ease: pick(mo.ease, UI_EASES, base.motion.ease),
    hoverScale: fix(num(mo.hoverScale, 1, 1.15, base.motion.hoverScale)),
    hoverLift: num(mo.hoverLift, 0, 8, base.motion.hoverLift, 1),
    pressScale: fix(num(mo.pressScale, 0.85, 1, base.motion.pressScale)),
    pressDepth: num(mo.pressDepth, 0, 6, base.motion.pressDepth, 1),
    ripple: typeof mo.ripple === 'boolean' ? mo.ripple : base.motion.ripple,
    focus: pick(mo.focus, UI_FOCUS, base.motion.focus)
  }
  const so = obj(o.sounds)
  const evs = obj(so.events)
  const def = defaultEvents()
  const events = Object.fromEntries(
    UI_EVENTS.map((e) => {
      const x = obj(evs[e])
      return [e, { on: typeof x.on === 'boolean' ? x.on : true, gain: fix(num(x.gain, 0, 1, def[e].gain)), pitch: num(x.pitch, -12, 12, 0, 1) }]
    })
  ) as Record<UiEvent, UiSoundEvent>
  const sounds: UiSoundSet = {
    timbre: pick(so.timbre, UI_TIMBRES, base.sounds.timbre),
    root: num(so.root, -12, 12, base.sounds.root, 1),
    bright: fix(num(so.bright, 0, 1, base.sounds.bright)),
    length: fix(num(so.length, 0.5, 2, base.sounds.length)),
    space: fix(num(so.space, 0, 1, base.sounds.space)),
    volume: fix(num(so.volume, 0, 1, base.sounds.volume)),
    seed: Math.max(1, Math.floor(num(so.seed, 1, 2 ** 31, 1, 1))),
    events
  }
  return { preset, palette, shape, font: pick(o.font, UI_FONTS, base.font), motion, sounds }
}

export function normalizeUiDesign(v: unknown): UiDesign {
  const o = obj(v)
  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 40) : `ui_${Math.random().toString(36).slice(2, 10)}`,
    name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 60) : L('Arayüz', 'Interface', '界面'),
    theme: normalizeUiTheme(o.theme),
    at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0
  }
}
export const normalizeUiBank = (v: unknown): UiDesign[] => (Array.isArray(v) ? v.slice(0, MAX_UI).map(normalizeUiDesign) : [])

/** Rastgele tema: bir hazır temanın renkleri (vurgu tonu kaydırılmış), başka birinin biçimi, hareketi ve sesleri */
export function randomUiTheme(seed: number): UiTheme {
  const r = rng(seed)
  const at = <T>(list: readonly T[]) => list[Math.floor(r() * list.length) % list.length]
  const colors = PRESETS[at(UI_PRESETS)]
  const look = PRESETS[at(UI_PRESETS)]
  const feel = PRESETS[at(UI_PRESETS)]
  const hue = (r() - 0.5) * 140
  return normalizeUiTheme({
    preset: 'custom',
    palette: { ...colors.palette, accent: rotateHue(colors.palette.accent, hue) },
    shape: { ...look.shape, radius: Math.round(look.shape.radius * (0.6 + r() * 0.8)), glow: look.shape.glow * (0.5 + r()) },
    font: look.font,
    motion: { ...feel.motion },
    sounds: { ...feel.sounds, timbre: at(UI_TIMBRES), root: Math.round((r() - 0.5) * 12), seed: Math.floor(r() * 2 ** 30) + 1, events: defaultEvents() }
  })
}

// ---------------------------------------------------------------------------
// Dokular: 9 dilimli düğme / panel / kaydırıcı / onay kutusu (önçarpımlı RGBA, uzaklık alanıyla yumuşatılmış kenar)

export type UiPart = 'button' | 'buttonHover' | 'buttonPressed' | 'buttonDisabled' | 'panel' | 'sliderBar' | 'sliderFill' | 'sliderThumb' | 'checkOff' | 'checkOn'
export const UI_PARTS: UiPart[] = ['button', 'buttonHover', 'buttonPressed', 'buttonDisabled', 'panel', 'sliderBar', 'sliderFill', 'sliderThumb', 'checkOff', 'checkOn']
/** Gerilebilen parçalar (9 dilim); başparmak ve onay kutusu olduğu gibi çizilir */
export const NINE_PARTS: UiPart[] = ['button', 'buttonHover', 'buttonPressed', 'buttonDisabled', 'panel', 'sliderBar', 'sliderFill']
export const PART_LABEL = (p: UiPart): string =>
  ({
    button: L('Düğme', 'Button', '按钮'),
    buttonHover: L('Düğme · üzerinde', 'Button · hovered', '按钮 · 悬停'),
    buttonPressed: L('Düğme · basılı', 'Button · pressed', '按钮 · 按下'),
    buttonDisabled: L('Düğme · kapalı', 'Button · disabled', '按钮 · 禁用'),
    panel: L('Panel', 'Panel', '面板'),
    sliderBar: L('Kaydırıcı yolu', 'Slider track', '滑块轨道'),
    sliderFill: L('Kaydırıcı dolgusu', 'Slider fill', '滑块填充'),
    sliderThumb: L('Kaydırıcı topuzu', 'Slider thumb', '滑块手柄'),
    checkOff: L('Onay kutusu', 'Check box', '复选框'),
    checkOn: L('Onay kutusu · işaretli', 'Check box · ticked', '复选框 · 已勾选')
  })[p]
/** Dosya ve Unreal adlarında kullanılan parça adı */
export const PART_FILE: Record<UiPart, string> = {
  button: 'Button_Normal',
  buttonHover: 'Button_Hovered',
  buttonPressed: 'Button_Pressed',
  buttonDisabled: 'Button_Disabled',
  panel: 'Panel',
  sliderBar: 'Slider_Bar',
  sliderFill: 'Slider_Fill',
  sliderThumb: 'Slider_Thumb',
  checkOff: 'Check_Off',
  checkOn: 'Check_On'
}
export const EVENT_FILE: Record<UiEvent, string> = {
  hover: 'Hover',
  move: 'Move',
  click: 'Click',
  confirm: 'Confirm',
  back: 'Back',
  error: 'Error',
  toggleOn: 'ToggleOn',
  toggleOff: 'ToggleOff',
  slider: 'Slider',
  tab: 'Tab',
  open: 'Open',
  close: 'Close'
}

/** Parçanın iç kutusu (mantıksal px, parıltı payı hariç) */
export function partBox(part: UiPart): [number, number] {
  if (part === 'panel') return [160, 160]
  if (part === 'sliderBar' || part === 'sliderFill') return [200, 10]
  if (part === 'sliderThumb') return [22, 22]
  if (part === 'checkOff' || part === 'checkOn') return [26, 26]
  return [200, 52]
}
/** Parıltı ve gölge için kutunun çevresinde bırakılan pay (mantıksal px) */
export function uiPad(t: UiTheme): number {
  const s = t.shape
  return Math.ceil(s.glow * 10 + s.shadow * 6) + 1
}

export interface UiImage {
  part: UiPart
  /** piksel boyutu (ölçekli) */
  w: number
  h: number
  /** önçarpımsız RGBA */
  data: Uint8ClampedArray
  /** mantıksal boyut (ölçeksiz) */
  size: [number, number]
  /** 9 dilim kenarları, mantıksal px: sol, üst, sağ, alt (gerilmeyen parçalarda 0) */
  nine: [number, number, number, number]
  /** yazının iç boşluğu (düğme), mantıksal px: sol, üst, sağ, alt */
  padding: [number, number, number, number]
}

interface Look {
  fill: string
  fillA: number
  border: string
  borderA: number
  bw: number
  glow: number
  glowColor: string
  shadow: number
  radius: number
  bevel: number
  gloss: number
  lip: number
  shift: number
  check?: string
}

function look(t: UiTheme, part: UiPart): Look {
  const { palette: P, shape: S } = t
  const st = S.style
  const pixel = st === 'pixel'
  const dark = mixHex(P.bg, '#000000', 0.5)
  const base: Look = {
    fill: P.accent,
    fillA: 1,
    border: darken(P.accent, 0.25),
    borderA: 1,
    bw: S.border,
    glow: 0,
    glowColor: P.accent,
    shadow: S.shadow,
    radius: S.radius,
    bevel: S.bevel,
    gloss: 0,
    lip: 0,
    shift: 0
  }
  if (part.startsWith('button')) {
    const b: Look = { ...base, glow: S.glow * 0.5 }
    if (st === 'bevel') Object.assign(b, { fill: mixHex(P.panel, P.accent, 0.6), border: darken(P.accent, 0.45) })
    if (st === 'glass') Object.assign(b, { fillA: 0.2, border: P.accent, borderA: 0.85, gloss: 0.18, bw: Math.max(1, S.border) })
    if (st === 'outline') Object.assign(b, { fillA: 0, border: P.accent, bw: Math.max(1, S.border) })
    if (pixel) Object.assign(b, { border: dark, lip: Math.max(2, Math.round(2 + S.border)) })
    if (part === 'buttonHover') {
      b.fill = lighten(b.fill, 0.12)
      b.border = lighten(b.border, 0.12)
      b.glow = S.glow
      if (st === 'glass' || st === 'outline') b.fillA += 0.14
    } else if (part === 'buttonPressed') {
      b.fill = darken(b.fill, 0.14)
      b.glow = S.glow * 0.6
      b.bevel = -S.bevel * 0.6
      if (st === 'glass') b.fillA += 0.25
      if (st === 'outline') b.fillA = 0.28
      if (pixel) {
        b.shift = b.lip
        b.lip = 0
      }
    } else if (part === 'buttonDisabled') {
      b.fill = mixHex(b.fill, P.muted, 0.7)
      b.fillA *= st === 'outline' ? 1 : 0.55
      b.border = P.muted
      b.borderA = 0.5
      b.glow = 0
      b.gloss = 0
      b.shadow *= 0.4
    }
    return b
  }
  if (part === 'panel') {
    const glassy = st === 'glass' || st === 'outline'
    return {
      ...base,
      fill: P.panel,
      fillA: st === 'glass' ? 0.72 : st === 'outline' ? 0.85 : 0.96,
      border: glassy ? P.accent : st === 'bevel' ? darken(P.panel, 0.4) : pixel ? dark : mixHex(P.panel, P.text, 0.12),
      borderA: glassy ? 0.6 : 1,
      glow: S.glow * 0.3,
      radius: Math.min(40, Math.round(S.radius * 1.25)),
      bevel: S.bevel * 0.4,
      gloss: st === 'glass' ? 0.06 : 0
    }
  }
  if (part === 'sliderBar' || part === 'sliderFill') {
    const track = mixHex(P.bg, P.text, 0.12)
    const fill = part === 'sliderFill'
    return {
      ...base,
      fill: fill ? P.accent : track,
      border: fill ? darken(P.accent, 0.2) : mixHex(P.bg, P.text, 0.22),
      bw: Math.min(S.border, 1),
      glow: fill ? S.glow * 0.5 : 0,
      shadow: 0,
      radius: Math.min(S.radius, 5),
      bevel: fill ? S.bevel * 0.4 : -S.bevel * 0.5
    }
  }
  if (part === 'sliderThumb')
    return {
      ...base,
      fill: pixel ? P.accent : lighten(P.accent, 0.15),
      border: darken(P.accent, 0.3),
      bw: Math.max(1, S.border),
      glow: S.glow * 0.6,
      radius: pixel ? Math.min(S.radius, 4) : S.radius >= 6 ? 11 : S.radius
    }
  const on = part === 'checkOn'
  const off = mixHex(P.bg, P.text, 0.06)
  return {
    ...base,
    fill: on ? P.accent : off,
    border: on ? darken(P.accent, 0.25) : mixHex(P.bg, P.text, 0.4),
    bw: Math.max(1, S.border),
    glow: on ? S.glow * 0.5 : 0,
    radius: Math.round(Math.min(S.radius, 8) * 0.7),
    check: on ? textOn(P.accent, P.text) : undefined
  }
}

function sdBox(px: number, py: number, cx: number, cy: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(px - cx) - (hx - r)
  const qy = Math.abs(py - cy) - (hy - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}
function sdSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax
  const vy = by - ay
  const h = Math.min(1, Math.max(0, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)))
  return Math.hypot(px - ax - vx * h, py - ay - vy * h)
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Bir parçayı çizer. scale: piksel yoğunluğu (2 = keskin ekranlar için iki kat) */
export function rasterUi(t: UiTheme, part: UiPart, scale = 1): UiImage {
  const lk = look(t, part)
  const pixel = t.shape.style === 'pixel'
  const pad = uiPad(t)
  const [bw0, bh0] = partBox(part)
  const W = Math.round((bw0 + pad * 2) * scale)
  const H = Math.round((bh0 + pad * 2) * scale)
  const n = W * H
  const R = new Float32Array(n)
  const G = new Float32Array(n)
  const B = new Float32Array(n)
  const A = new Float32Array(n)
  const over = (i: number, c: [number, number, number], a: number) => {
    if (a <= 0) return
    const k = 1 - a
    R[i] = (c[0] / 255) * a + R[i] * k
    G[i] = (c[1] / 255) * a + G[i] * k
    B[i] = (c[2] / 255) * a + B[i] * k
    A[i] = a + A[i] * k
  }
  const s = scale
  const hx = (bw0 / 2) * s
  const hy = (bh0 / 2) * s
  const cx = W / 2
  const cy = H / 2 + lk.shift * s
  const rad = Math.min(lk.radius * s, hx, hy)
  const bw = lk.bw * s
  const lip = lk.lip * s
  const fill = rgbOf(lk.fill)
  const white: [number, number, number] = [255, 255, 255]
  const black: [number, number, number] = [0, 0, 0]
  const border = rgbOf(lk.border)
  const glowC = rgbOf(lk.glowColor)
  const checkC = lk.check ? rgbOf(lk.check) : null
  const cov = (d: number) => (pixel ? (d <= 0 ? 1 : 0) : clamp01(0.5 - d))
  const top = cy - hy
  const shOff = (pixel ? Math.round(1 + lk.shadow * 3) : 1 + lk.shadow * 3) * s
  const shBlur = (1 + lk.shadow * 5) * s
  const glowR = (2 + lk.glow * 4) * s
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const px = x + 0.5
      const py = y + 0.5
      const d = sdBox(px, py, cx, cy, hx, hy, rad)
      // gölge ve parıltı görüntü kenarında sıfıra iner: 9 dilimli germede kenarda çizgi kalmaz
      const e0 = Math.min(px, py, W - px, H - py)
      const edge = pixel ? (e0 > 1 ? 1 : 0) : smooth(0.5, 2.5 * s, e0)
      // alt gölge
      if (lk.shadow > 0 && lk.shift === 0) {
        const ds = sdBox(px, py, cx, cy + shOff, hx, hy, rad)
        const a = pixel ? (ds <= 0 ? lk.shadow * 0.6 : 0) : lk.shadow * 0.5 * (1 - smooth(-shBlur * 0.5, shBlur, ds))
        over(i, black, a * edge)
      }
      // dış parıltı
      if (lk.glow > 0 && d > -1 && !pixel) over(i, glowC, lk.glow * 0.8 * Math.exp(-Math.max(d, 0) / glowR) * edge)
      const c = cov(d)
      if (c <= 0) continue
      // dolgu: dikey ışık geçişi ve piksel düğmede alt dudak
      const ty = clamp01((py - top) / (hy * 2))
      const shade = lk.bevel * (0.5 - ty) * 0.35
      let col: [number, number, number] = shade >= 0 ? mixRgb(fill, white, shade) : mixRgb(fill, black, -shade)
      if (lip > 0 && py > cy + hy - lip - bw) col = mixRgb(fill, black, 0.35)
      over(i, col, c * lk.fillA)
      if (lk.gloss > 0 && ty < 0.5) over(i, white, c * lk.gloss * (1 - ty * 2))
      // kenarlık
      if (bw > 0) {
        const band = pixel ? (d > -bw ? 1 : 0) : clamp01(d + bw + 0.5)
        over(i, border, c * band * lk.borderA)
        // kabartmada kenarlığın içinde üstte ince ışık çizgisi
        if (lk.bevel > 0.35 && py < cy && d <= -bw && d > -bw - 1.5 * s) over(i, white, c * 0.25 * lk.bevel)
      }
      if (checkC) {
        const u = (v: number) => v * s
        const ox = cx - hx
        const oy = cy - hy
        const bx = bw0 * s
        const by = bh0 * s
        const dm = Math.min(sdSeg(px, py, ox + bx * 0.24, oy + by * 0.52, ox + bx * 0.43, oy + by * 0.71), sdSeg(px, py, ox + bx * 0.43, oy + by * 0.71, ox + bx * 0.77, oy + by * 0.31))
        const th = u(1.6)
        over(i, checkC, pixel ? (dm <= th ? 1 : 0) : clamp01(th - dm + 0.5))
      }
    }
  }
  const data = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    const a = A[i]
    if (a <= 0) continue
    data[i * 4] = (R[i] / a) * 255
    data[i * 4 + 1] = (G[i] / a) * 255
    data[i * 4 + 2] = (B[i] / a) * 255
    data[i * 4 + 3] = a * 255
  }
  const size: [number, number] = [bw0 + pad * 2, bh0 + pad * 2]
  let nine: [number, number, number, number] = [0, 0, 0, 0]
  if (NINE_PARTS.includes(part)) {
    const edge = pad + Math.max(lk.radius, t.shape.border + (part.startsWith('button') ? t.shape.border + 2 : 0)) + 2
    const ex = Math.min(edge, Math.floor(size[0] / 2) - 1)
    const ey = Math.min(edge, Math.floor(size[1] / 2) - 1)
    nine = [ex, ey, ex, ey]
  }
  const pl = pad + Math.max(14, lk.radius)
  const padding: [number, number, number, number] = part.startsWith('button') ? [pl, pad + 6, pl, pad + 6 + (t.shape.style === 'pixel' ? 2 + t.shape.border : 0)] : [pad, pad, pad, pad]
  return { part, w: W, h: H, data, size, nine, padding }
}
function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

// ---------------------------------------------------------------------------
// UI sesleri: her olay aynı tınıdan, perdeden ve odadan türetilir, böylece set birlikte tutarlı duyulur

interface Hit {
  kind: 'tone' | 'click' | 'sweep'
  t: number
  d: number
  g: number
  f?: number
  glide?: number
  to?: number
  buzz?: boolean
}
/** Olaylar arası denge: tepe seviyesi (0..1) */
export const EVENT_GAIN: Record<UiEvent, number> = {
  hover: 0.35,
  move: 0.5,
  click: 0.75,
  confirm: 0.8,
  back: 0.7,
  error: 0.75,
  toggleOn: 0.65,
  toggleOff: 0.6,
  slider: 0.4,
  tab: 0.6,
  open: 0.6,
  close: 0.55
}

function recipe(e: UiEvent, f0: number, len: number): Hit[] {
  switch (e) {
    case 'hover':
      return [{ kind: 'tone', t: 0, f: f0 * 2, d: 0.03 * len, g: 0.6 }]
    case 'move':
      return [
        { kind: 'click', t: 0, d: 0.004, g: 0.5 },
        { kind: 'tone', t: 0, f: f0 * 1.5, d: 0.045 * len, g: 0.85 }
      ]
    case 'click':
      return [
        { kind: 'click', t: 0, d: 0.006, g: 0.9 },
        { kind: 'tone', t: 0, f: f0, d: 0.07 * len, g: 1, glide: 0.85 }
      ]
    case 'confirm':
      return [
        { kind: 'tone', t: 0, f: f0, d: 0.16 * len, g: 0.85 },
        { kind: 'tone', t: 0.075 * len, f: f0 * 1.5, d: 0.24 * len, g: 1 }
      ]
    case 'back':
      return [
        { kind: 'tone', t: 0, f: f0 * 1.5, d: 0.12 * len, g: 0.85 },
        { kind: 'tone', t: 0.065 * len, f: f0, d: 0.16 * len, g: 0.8 }
      ]
    case 'error':
      return [
        { kind: 'tone', t: 0, f: f0 * 0.5, d: 0.09 * len, g: 1, buzz: true },
        { kind: 'tone', t: 0.12 * len, f: f0 * 0.53, d: 0.11 * len, g: 0.95, buzz: true }
      ]
    case 'toggleOn':
      return [
        { kind: 'click', t: 0, d: 0.004, g: 0.4 },
        { kind: 'tone', t: 0, f: f0 * 0.84, d: 0.09 * len, g: 0.9, glide: 1.33 }
      ]
    case 'toggleOff':
      return [
        { kind: 'click', t: 0, d: 0.004, g: 0.4 },
        { kind: 'tone', t: 0, f: f0 * 1.12, d: 0.09 * len, g: 0.85, glide: 0.75 }
      ]
    case 'slider':
      return [{ kind: 'tone', t: 0, f: f0 * 2.5, d: 0.022 * len, g: 0.7 }]
    case 'tab':
      return [
        { kind: 'click', t: 0, d: 0.004, g: 0.5 },
        { kind: 'tone', t: 0, f: f0 * 1.26, d: 0.06 * len, g: 0.85 }
      ]
    case 'open':
      return [
        { kind: 'sweep', t: 0, f: 350, to: 2800, d: 0.22 * len, g: 0.8 },
        { kind: 'tone', t: 0.04 * len, f: f0 * 0.75, d: 0.2 * len, g: 0.45, glide: 1.5 }
      ]
    case 'close':
      return [
        { kind: 'sweep', t: 0, f: 2800, to: 350, d: 0.18 * len, g: 0.7 },
        { kind: 'tone', t: 0, f: f0 * 1.125, d: 0.16 * len, g: 0.4, glide: 0.66 }
      ]
  }
}

/** Tınının kısmi sesleri: [oran, genlik, sönüm çarpanı] */
const PARTIALS: Record<UiTimbre, [number, number, number][]> = {
  glass: [
    [1, 1, 1],
    [2.4, 0.45, 0.55],
    [4.1, 0.25, 0.35]
  ],
  wood: [
    [1, 1, 1],
    [3.9, 0.5, 0.25],
    [9.2, 0.2, 0.12]
  ],
  digital: [],
  soft: [
    [1, 1, 1],
    [2, 0.15, 0.6]
  ],
  metal: [
    [1, 1, 1],
    [2.76, 0.6, 0.7],
    [5.4, 0.4, 0.5],
    [8.93, 0.25, 0.35]
  ],
  retro: []
}

export function uiSoundSeconds(set: UiSoundSet, e: UiEvent): number {
  const hits = recipe(e, 880, set.length)
  const end = Math.max(...hits.map((h) => h.t + h.d * (set.timbre === 'metal' ? 1.6 : 1.2)))
  return end + set.space * 0.35 + 0.02
}

/** Bir olayın sesi (mono). pitch: önizlemede ek perde (ör. kaydırıcının değeri) */
export function renderUiSound(set: UiSoundSet, e: UiEvent, sr = UI_RATE, o: { pitch?: number } = {}): Float32Array {
  const evs = set.events[e]
  const f0 = 880 * 2 ** ((set.root + evs.pitch + (o.pitch ?? 0)) / 12)
  const hits = recipe(e, f0, set.length)
  const n = Math.max(1, Math.round(uiSoundSeconds(set, e) * sr))
  const out = new Float32Array(n)
  const r = rng(set.seed * 31 + UI_EVENTS.indexOf(e) + 1)
  const br = set.bright
  const nyq = sr / 2
  for (const h of hits) {
    const i0 = Math.round(h.t * sr)
    if (h.kind === 'click') {
      // kısa, tiz gürültü: tuşun "tık"ı; ahşapta gövdeli, yumuşakta boğuk
      const fc = (set.timbre === 'soft' ? 1200 : set.timbre === 'wood' ? 1500 : 2500) + br * 5000
      const len = Math.round((h.d + (set.timbre === 'wood' ? 0.01 : 0)) * sr)
      const bp = biquadBand(Math.min(fc, nyq * 0.9), set.timbre === 'wood' ? 6 : 1.2, sr)
      for (let k = 0; k < len && i0 + k < n; k++) {
        const env = Math.exp(-k / sr / (h.d * 0.35))
        out[i0 + k] += bp(r() * 2 - 1) * env * h.g * 0.9
      }
      continue
    }
    if (h.kind === 'sweep') {
      // fısıltı geçişi: süzgeci kayan gürültü (retroda kayan kare dalga)
      const len = Math.round(h.d * sr)
      const lo = set.timbre === 'soft' ? 0.6 : 1
      const bp = biquadVar(sr)
      let ph = 0
      for (let k = 0; k < len && i0 + k < n; k++) {
        const u = k / len
        const env = Math.sin(Math.PI * u) ** 1.5
        const fc = Math.min(nyq * 0.9, h.f! * (h.to! / h.f!) ** u * lo * (0.7 + br * 0.6))
        let v: number
        if (set.timbre === 'retro') {
          ph += (fc * 0.35) / sr
          v = (ph % 1 < 0.5 ? 1 : -1) * 0.35
        } else v = bp(r() * 2 - 1, fc, 2.5)
        out[i0 + k] += v * env * h.g
      }
      continue
    }
    const f = h.f!
    const d = h.d
    const len = Math.round(d * (set.timbre === 'metal' ? 1.6 : 1.2) * sr)
    const glide = h.glide ?? 1
    const parts = PARTIALS[set.timbre]
    const atk = (set.timbre === 'soft' ? 0.004 : set.timbre === 'wood' || set.timbre === 'metal' ? 0.0005 : 0.001) * sr
    const ph = new Float64Array(Math.max(1, parts.length))
    let phase = 0
    for (let k = 0; k < len && i0 + k < n; k++) {
      const u = Math.min(1, k / (d * sr))
      const fr = f * glide ** u
      const tt = k / sr
      const a = Math.min(1, k / Math.max(1, atk))
      let v = 0
      if (set.timbre === 'digital' || set.timbre === 'retro') {
        // dijital: kapılı üçgen / kare (parlaklık harmonikleri açar); retro: perdesi basamaklı yalın kare
        const gate = tt < d * 0.7 ? 1 : Math.max(0, 1 - (tt - d * 0.7) / 0.015)
        if (set.timbre === 'retro') {
          const fq = f * glide ** (Math.floor(u * 3) / 3)
          phase += fq / sr
          v = (phase % 1 < (br > 0.5 ? 0.5 : 0.25) ? 1 : -1) * 0.5
        } else {
          phase += fr / sr
          const lim = Math.min(nyq * 0.9, 2000 + br * 12000)
          const square = br >= 0.5
          for (let m = 1; m * fr < lim && m < 40; m += 2) v += Math.sin(2 * Math.PI * m * phase) / (square ? m : m * m * (m % 4 === 3 ? -1 : 1))
          v *= square ? 0.5 : 0.7
        }
        v *= gate * a
      } else {
        for (let p = 0; p < parts.length; p++) {
          const [ratio, amp, dec] = parts[p]
          if (fr * ratio >= nyq * 0.95) continue
          ph[p] += (fr * ratio) / sr
          const w = p === 0 ? amp : amp * (0.3 + br * 1.4)
          v += Math.sin(2 * Math.PI * ph[p]) * w * Math.exp(-tt / (d * 0.45 * dec))
        }
        v *= a * 0.6
      }
      if (h.buzz) v *= 0.55 + 0.45 * Math.sign(Math.sin(2 * Math.PI * 38 * tt))
      out[i0 + k] += v * h.g
    }
  }
  if (set.space > 0) room(out, sr, set.space)
  // tepe dengesi ve son 4 ms yumuşak bitiş
  let peak = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  const target = 0.89 * EVENT_GAIN[e] * evs.gain * set.volume
  const k = peak > 0 ? target / peak : 0
  const fade = Math.min(n, Math.round(0.004 * sr))
  for (let i = 0; i < n; i++) {
    out[i] *= k
    if (i >= n - fade) out[i] *= (n - 1 - i) / fade
  }
  return out
}

function biquadBand(fc: number, q: number, sr: number): (x: number) => number {
  const w = (2 * Math.PI * fc) / sr
  const al = Math.sin(w) / (2 * q)
  const a0 = 1 + al
  const b0 = al / a0
  const b2 = -al / a0
  const a1 = (-2 * Math.cos(w)) / a0
  const a2 = (1 - al) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  return (x) => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    return y
  }
}
/** Merkezi her örnekte değişebilen bant geçiren (durum değişkenli süzgeç) */
function biquadVar(sr: number): (x: number, fc: number, q: number) => number {
  let ic1 = 0
  let ic2 = 0
  return (x, fc, q) => {
    const g = Math.tan((Math.PI * fc) / sr)
    const k = 1 / q
    const a1 = 1 / (1 + g * (g + k))
    const v3 = x - ic2
    const v1 = a1 * ic1 + g * a1 * v3
    const v2 = ic2 + g * v1
    ic1 = 2 * v1 - ic1
    ic2 = 2 * v2 - ic2
    return v1 * k
  }
}
/** Küçük oda yankısı: dört geri beslemeli tarak + iki tüm geçiren */
function room(buf: Float32Array, sr: number, space: number): void {
  const n = buf.length
  const wet = new Float32Array(n)
  const fb = 0.6 + space * 0.25
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const D = Math.round((ms / 1000) * sr)
    const line = new Float32Array(D)
    let idx = 0
    let lp = 0
    for (let i = 0; i < n; i++) {
      const y = line[idx]
      lp = y * 0.7 + lp * 0.3
      line[idx] = buf[i] + lp * fb
      idx = (idx + 1) % D
      wet[i] += y * 0.25
    }
  }
  for (const ms of [5, 1.7]) {
    const D = Math.round((ms / 1000) * sr)
    const line = new Float32Array(D)
    let idx = 0
    for (let i = 0; i < n; i++) {
      const y = line[idx]
      const x = wet[i]
      line[idx] = x + y * 0.5
      wet[i] = y - x * 0.5
      idx = (idx + 1) % D
    }
  }
  const mix = space * 0.35
  for (let i = 0; i < n; i++) buf[i] = buf[i] * (1 - mix * 0.3) + wet[i] * mix
}

// ---------------------------------------------------------------------------
// Dışa aktarma: tema bilgisi (her motor için) ve yapay zekâ tarifi

export interface UiTextureOut {
  part: UiPart
  png: Uint8Array
  size: [number, number]
  nine: [number, number, number, number]
  padding: [number, number, number, number]
  scale: number
}
export interface UiSoundOut {
  event: UiEvent
  wav: Uint8Array
}
export interface UiSaved {
  folder: string
  textures: number
  sounds: number
}
export interface UiUeResult {
  assets: string[]
  styles: string[]
  notes: string[]
  warnings: string[]
}
export interface UiAiRequest {
  prompt: string
  base?: UiTheme
  engine: AiEngine
  project: Project
}
export interface UiAiResult {
  name: string
  theme: UiTheme
  note: string
  usd?: number
}

/** Oyun motoruna taşınacak tema bilgisi: renkler, biçim, hareket süreleri ve eğrisi, ses dosyaları */
export function uiThemeInfo(t: UiTheme, name: string) {
  return {
    name,
    preset: t.preset,
    palette: t.palette,
    text: { onPanel: textOn(t.palette.panel, t.palette.text), onButton: buttonText(t), font: t.font },
    shape: t.shape,
    motion: { ...t.motion, durationSeconds: t.motion.duration / 1000, bezier: EASE_BEZIER[t.motion.ease] },
    sounds: { timbre: t.sounds.timbre, events: Object.fromEntries(UI_EVENTS.filter((e) => t.sounds.events[e].on).map((e) => [e, `sounds/${EVENT_FILE[e]}.wav`])) }
  }
}
/** Normal düğmenin görünen dolgusu (saydam biçimlerde panelin üstünde) */
export function buttonFill(t: UiTheme): string {
  const st = t.shape.style
  if (st === 'outline') return t.palette.panel
  if (st === 'glass') return mixHex(t.palette.panel, t.palette.accent, 0.2)
  return st === 'bevel' ? mixHex(t.palette.panel, t.palette.accent, 0.6) : t.palette.accent
}
/** Düğme yazısının rengi: dolguya göre en okunur olan */
export function buttonText(t: UiTheme): string {
  return textOn(buttonFill(t), t.palette.text)
}

export function describeUi(t?: UiTheme): string {
  if (!t)
    return [
      `palette: hex colors ${PALETTE_KEYS.join(', ')}`,
      `shape.style: ${UI_STYLES.join(' | ')}; radius 0-32 px; border 0-6 px; bevel, glow, shadow 0-1`,
      `font: ${UI_FONTS.join(' | ')}`,
      `motion: duration 40-500 ms; ease ${UI_EASES.join(' | ')}; hoverScale 1-1.15; hoverLift 0-8 px; pressScale 0.85-1; pressDepth 0-6 px; ripple true/false; focus ${UI_FOCUS.join(' | ')}`,
      `sounds.timbre: ${UI_TIMBRES.join(' | ')}; root -12..12 semitones; bright 0-1; length 0.5-2; space 0-1; volume 0-1`
    ].join('\n')
  return JSON.stringify({ palette: t.palette, shape: t.shape, font: t.font, motion: t.motion, sounds: { ...t.sounds, events: undefined, seed: undefined } })
}
