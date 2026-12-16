// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı: 2B parçacık simülasyonundan Niagara için flipbook atlası (kareler satır satır, sol üstten).
// Saf TypeScript: arayüz, işçi, testler ve dışa aktarma aynı kodu kullanır; aynı ayar ve tohum aynı atlası verir.
// "stream" kipinde her şey zamanın 1 periyotlu bir işlevidir: son kareden ilk kareye geçiş kesintisizdir.
import type { FlipbookMeta, VfxBehavior, VfxDesign, VfxEmit, VfxParams, VfxStop } from './types'
import { newId } from './design'
import { L } from './i18n'

export const MAX_VFX = 60
export const VFX_CELLS = [64, 128, 256, 512] as const
export const VFX_GRIDS: readonly (readonly [number, number])[] = [
  [4, 4],
  [5, 5],
  [6, 6],
  [8, 4],
  [8, 8]
]
/** Atlasın en uzun kenarı (Unreal ve çoğu motor için güvenli sınır) */
export const MAX_ATLAS = 4096
export const VFX_BEHAVIORS: VfxBehavior[] = ['burst', 'sparks', 'directional', 'loop', 'ambient', 'weather']
const EMITS: VfxEmit[] = ['burst', 'stream']

type NumKey = Exclude<keyof VfxParams, 'emit' | 'seed' | 'blend' | 'behavior' | 'cols' | 'rows' | 'ramp'>
export type VfxGroup = 'emit' | 'motion' | 'look'
export interface VfxParamSpec {
  key: NumKey
  group: VfxGroup
  label: string
  min: number
  max: number
  def: number
  step: number
  int?: boolean
  hint: string
}

export const VFX_PARAMS: VfxParamSpec[] = [
  { key: 'count', group: 'emit', label: L('Adet', 'Count', '数量'), min: 1, max: 300, def: 60, step: 1, int: true, hint: L('particles in the clip', 'particles in the clip', '片段中的粒子数') },
  {
    key: 'life',
    group: 'emit',
    label: L('Ömür', 'Life', '寿命'),
    min: 0.1,
    max: 1,
    def: 0.6,
    step: 0.01,
    hint: L('particle lifetime as a fraction of the clip', 'particle lifetime as a fraction of the clip', '粒子寿命占片段长度的比例')
  },
  {
    key: 'lifeVar',
    group: 'emit',
    label: L('Ömür farkı', 'Life var.', '寿命变化'),
    min: 0,
    max: 0.9,
    def: 0.3,
    step: 0.01,
    hint: L('random shortening of each lifetime', 'random shortening of each lifetime', '随机缩短各粒子的寿命')
  },
  {
    key: 'angle',
    group: 'emit',
    label: L('Yön', 'Angle', '角度'),
    min: -180,
    max: 180,
    def: 0,
    step: 1,
    int: true,
    hint: L('emission direction in degrees: 0 = up, 90 = right, 180 = down', 'emission direction in degrees: 0 = up, 90 = right, 180 = down', '发射方向（度）：0 向上，90 向右，180 向下')
  },
  {
    key: 'spread',
    group: 'emit',
    label: L('Açı', 'Spread', '散布'),
    min: 0,
    max: 360,
    def: 360,
    step: 1,
    int: true,
    hint: L('cone width in degrees; 360 = every direction', 'cone width in degrees; 360 = every direction', '发射锥角（度），360 表示全方向')
  },
  {
    key: 'speed',
    group: 'emit',
    label: L('Hız', 'Speed', '速度'),
    min: 0,
    max: 2,
    def: 0.6,
    step: 0.01,
    hint: L('start speed in frame widths per clip', 'start speed in frame widths per clip', '初速度，按每个片段经过的画面宽度计')
  },
  {
    key: 'speedVar',
    group: 'emit',
    label: L('Hız farkı', 'Speed var.', '速度变化'),
    min: 0,
    max: 1,
    def: 0.4,
    step: 0.01,
    hint: L('random slowing of each particle', 'random slowing of each particle', '随机降低各粒子的速度')
  },
  {
    key: 'origin',
    group: 'emit',
    label: L('Kaynak', 'Source', '发射半径'),
    min: 0,
    max: 1,
    def: 0.1,
    step: 0.01,
    hint: L('emitter radius as a fraction of the frame (0 = a point)', 'emitter radius as a fraction of the frame (0 = a point)', '发射器半径占画面的比例（0 为点发射）')
  },
  {
    key: 'originY',
    group: 'emit',
    label: L('Yükseklik', 'Height', '高度'),
    min: -0.4,
    max: 0.4,
    def: 0,
    step: 0.01,
    hint: L('emitter position: negative = higher, positive = lower in the frame', 'emitter position: negative = higher, positive = lower in the frame', '发射器位置：负值偏上，正值偏下')
  },
  {
    key: 'duration',
    group: 'emit',
    label: L('Süre', 'Length', '时长'),
    min: 0.3,
    max: 4,
    def: 1,
    step: 0.05,
    hint: L(
      'clip length in seconds (preview speed and the suggested particle lifetime)',
      'clip length in seconds (preview speed and the suggested particle lifetime)',
      '片段时长（秒），用于预览速度和建议粒子寿命'
    )
  },
  {
    key: 'gravity',
    group: 'motion',
    label: L('Yerçekimi', 'Gravity', '重力'),
    min: -2,
    max: 2,
    def: 0,
    step: 0.01,
    hint: L(
      'positive pulls down (debris, blood), negative lifts (fire, smoke, magic)',
      'positive pulls down (debris, blood), negative lifts (fire, smoke, magic)',
      '正值向下（碎片、血液），负值向上（火焰、烟雾、魔法）'
    )
  },
  {
    key: 'drag',
    group: 'motion',
    label: L('Sürtünme', 'Drag', '阻力'),
    min: 0,
    max: 8,
    def: 1,
    step: 0.05,
    hint: L('air resistance; slows particles down', 'air resistance; slows particles down', '空气阻力，用于降低粒子速度')
  },
  {
    key: 'turbulence',
    group: 'motion',
    label: L('Türbülans', 'Turbulence', '湍流'),
    min: 0,
    max: 2,
    def: 0,
    step: 0.01,
    hint: L('swirling noise: flames and smoke', 'swirling noise: flames and smoke', '旋涡噪声，用于火焰和烟雾')
  },
  {
    key: 'swirl',
    group: 'motion',
    label: L('Girdap', 'Swirl', '旋涡'),
    min: -3,
    max: 3,
    def: 0,
    step: 0.01,
    hint: L(
      'spin around the emitter with a slight pull inwards (portals, vortices); the sign sets the direction',
      'spin around the emitter with a slight pull inwards (portals, vortices); the sign sets the direction',
      '绕发射器旋转并略向内收（用于传送门和旋涡），正负值决定方向'
    )
  },
  {
    key: 'sizeStart',
    group: 'look',
    label: L('İlk boyut', 'Start size', '起始大小'),
    min: 0.01,
    max: 0.6,
    def: 0.08,
    step: 0.005,
    hint: L('particle size at birth, fraction of the frame', 'particle size at birth, fraction of the frame', '生成时的粒子尺寸，占画面的比例')
  },
  {
    key: 'sizeEnd',
    group: 'look',
    label: L('Son boyut', 'End size', '结束大小'),
    min: 0,
    max: 0.8,
    def: 0.02,
    step: 0.005,
    hint: L('particle size at death, fraction of the frame', 'particle size at death, fraction of the frame', '消失时的粒子尺寸，占画面的比例')
  },
  {
    key: 'sizeVar',
    group: 'look',
    label: L('Boyut farkı', 'Size var.', '尺寸变化'),
    min: 0,
    max: 0.9,
    def: 0.3,
    step: 0.01,
    hint: L('random shrinking of each particle', 'random shrinking of each particle', '随机缩小各粒子的尺寸')
  },
  {
    key: 'softness',
    group: 'look',
    label: L('Yumuşaklık', 'Softness', '柔和度'),
    min: 0,
    max: 1,
    def: 0.6,
    step: 0.01,
    hint: L('edge falloff: 0 = hard disc, 1 = soft blob', 'edge falloff: 0 = hard disc, 1 = soft blob', '边缘衰减：0 为硬边圆盘，1 为柔边团块')
  },
  {
    key: 'grain',
    group: 'look',
    label: L('Doku', 'Grain', '颗粒'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.01,
    hint: L('noise inside each particle: puffy smoke, flame licks', 'noise inside each particle: puffy smoke, flame licks', '粒子内部噪声，用于蓬松烟雾和跳动火焰')
  },
  {
    key: 'stretch',
    group: 'look',
    label: L('Uzama', 'Stretch', '拉伸'),
    min: 0,
    max: 4,
    def: 0,
    step: 0.05,
    hint: L('stretches particles along their motion: sparks, streaks', 'stretches particles along their motion: sparks, streaks', '沿运动方向拉伸粒子，用于火花和拖尾')
  },
  {
    key: 'glow',
    group: 'look',
    label: L('Hale', 'Glow', '辉光'),
    min: 0,
    max: 1,
    def: 0.3,
    step: 0.01,
    hint: L('soft halo around each particle', 'soft halo around each particle', '在每个粒子周围绘制柔和光晕')
  },
  {
    key: 'flash',
    group: 'look',
    label: L('Parlama', 'Flash', '闪光'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.01,
    hint: L(
      'bright core: a flash at the start of a burst, a steady glow for a stream',
      'bright core: a flash at the start of a burst, a steady glow for a stream',
      '高亮核心：爆发效果初始闪光，流动效果持续发光'
    )
  },
  {
    key: 'ring',
    group: 'look',
    label: L('Şok halkası', 'Shock ring', '冲击波环'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.01,
    hint: L('expanding shockwave ring', 'expanding shockwave ring', '向外扩张的环形冲击波')
  }
]

export const VFX_GROUP_LABEL = (g: VfxGroup): string => ({ emit: L('Yayım', 'Emission', '发射'), motion: L('Hareket', 'Motion', '运动'), look: L('Görünüm', 'Look', '外观') })[g]

export const BEHAVIOR_NAME = (b: VfxBehavior): string =>
  ({
    burst: L('Tek patlama', 'Single burst', '单发'),
    sparks: L('Kıvılcım saçılması', 'Spark spray', '火花喷射'),
    directional: L('Yönlü fışkırma', 'Directional spurt', '定向喷射'),
    loop: L('Yerinde döngü', 'Looping in place', '原地循环'),
    ambient: L('Havada asılı', 'Floating', '浮动'),
    weather: L('Hava durumu', 'Weather', '天气')
  })[b]

const DEF_RAMP: VfxStop[] = [
  { at: 0, color: '#ffffff', alpha: 1 },
  { at: 0.3, color: '#ffd36b', alpha: 1 },
  { at: 0.7, color: '#ff7a1a', alpha: 0.8 },
  { at: 1, color: '#802000', alpha: 0 }
]

export function defaultVfx(): VfxParams {
  const p = { emit: 'burst', seed: 1, blend: 'additive', behavior: 'burst', cols: 4, rows: 4, ramp: DEF_RAMP.map((s) => ({ ...s })) } as VfxParams
  for (const s of VFX_PARAMS) p[s.key] = s.def
  return p
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const HEX = /^#[0-9a-f]{6}$/i
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

export function normalizeVfxRamp(v: unknown): VfxStop[] {
  const out: VfxStop[] = []
  if (Array.isArray(v))
    for (const s of v.slice(0, 8)) {
      const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
      const color = typeof r.color === 'string' && HEX.test(r.color.trim()) ? r.color.trim().toLowerCase() : null
      if (!color) continue
      out.push({ at: clamp(num(r.at) ?? (out.length ? 1 : 0), 0, 1), color, alpha: clamp(num(r.alpha) ?? 1, 0, 1) })
    }
  if (out.length < 2) return DEF_RAMP.map((s) => ({ ...s }))
  return out.sort((a, b) => a.at - b.at)
}

export function normalizeVfx(v: unknown): VfxParams {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const p = defaultVfx()
  p.emit = EMITS.includes(r.emit as VfxEmit) ? (r.emit as VfxEmit) : 'burst'
  p.blend = r.blend === 'translucent' ? 'translucent' : 'additive'
  p.behavior = VFX_BEHAVIORS.includes(r.behavior as VfxBehavior) ? (r.behavior as VfxBehavior) : p.emit === 'stream' ? 'loop' : 'burst'
  p.seed = num(r.seed) !== null ? Math.abs(Math.round(r.seed as number)) % 2 ** 31 || 1 : 1
  const grid = VFX_GRIDS.find(([c, rw]) => c === r.cols && rw === r.rows)
  ;[p.cols, p.rows] = grid ? [grid[0], grid[1]] : [4, 4]
  for (const s of VFX_PARAMS) {
    let x = clamp(num(r[s.key]) ?? s.def, s.min, s.max)
    if (s.int) x = Math.round(x)
    p[s.key] = x
  }
  p.ramp = normalizeVfxRamp(r.ramp)
  return p
}

export function normalizeVfxDesign(v: unknown): VfxDesign {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 80) : newId('vfx'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : L('Efekt', 'Effect', '效果'),
    params: normalizeVfx(r.params),
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export const normalizeVfxBank = (v: unknown): VfxDesign[] => (Array.isArray(v) ? v.slice(0, MAX_VFX).map(normalizeVfxDesign) : [])

export const vfxFrames = (p: VfxParams): number => p.cols * p.rows

/** İstenen kare boyutu; atlas MAX_ATLAS'ı aşacaksa bir alt boyuta iner */
export function fitCell(p: VfxParams, cell: number): number {
  const sizes = [...VFX_CELLS].reverse()
  return sizes.find((s) => s <= cell && s * Math.max(p.cols, p.rows) <= MAX_ATLAS) ?? VFX_CELLS[0]
}

export function flipbookMeta(p: VfxParams): FlipbookMeta {
  return { rows: p.rows, cols: p.cols, frames: vfxFrames(p), blend: p.blend, behavior: p.behavior, loop: p.emit === 'stream', loops: 1 }
}

// ---------------------------------------------------------------------------
// Gürültü ve rastgelelik

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 982451653)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash(xi, yi, seed)
  const b = hash(xi + 1, yi, seed)
  const c = hash(xi, yi + 1, seed)
  const d = hash(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const TAU = Math.PI * 2

/** Zamanda 1 periyotlu akış alanı (iki durağan alanın döngüsel karışımı) → ivme */
function curl(x: number, y: number, time: number, seed: number): [number, number] {
  const c = Math.cos(TAU * time)
  const s = Math.sin(TAU * time)
  const f = (px: number, py: number) => vnoise(px * 3 + 11, py * 3 + 7, seed) * c + vnoise(px * 3 + 53, py * 3 + 29, seed + 1) * s
  const e = 0.02
  const dx = (f(x + e, y) - f(x - e, y)) / (2 * e)
  const dy = (f(x, y + e) - f(x, y - e)) / (2 * e)
  return [dy, -dx]
}

// ---------------------------------------------------------------------------
// Simülasyon: her parçacığın yolu kendi ömrü boyunca S adımda hesaplanır, kareler bu yoldan okunur

const STEPS = 32

interface Particle {
  /** Doğum zamanı (klip 0…1) */
  born: number
  life: number
  size: number
  bright: number
  /** x, y, vx, vy × (STEPS + 1) */
  path: Float32Array
  gx: number
  gy: number
}

export interface VfxSim {
  p: VfxParams
  parts: Particle[]
  /** 256 × RGBA (0…1) */
  lut: Float32Array
}

export function vfxLut(ramp: VfxStop[]): Float32Array {
  const out = new Float32Array(256 * 4)
  const rgb = ramp.map((s) => [1, 3, 5].map((k) => parseInt(s.color.slice(k, k + 2), 16) / 255))
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let k = 0
    while (k < ramp.length - 2 && t > ramp[k + 1].at) k++
    const a = ramp[k]
    const b = ramp[k + 1]
    const f = t <= a.at ? 0 : t >= b.at ? 1 : (t - a.at) / Math.max(1e-6, b.at - a.at)
    for (let c = 0; c < 3; c++) out[i * 4 + c] = rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * f
    out[i * 4 + 3] = a.alpha + (b.alpha - a.alpha) * f
  }
  return out
}

export function simulateVfx(p: VfxParams): VfxSim {
  const r = rng(p.seed)
  const parts: Particle[] = []
  const cx = 0
  const cy = p.originY
  for (let i = 0; i < p.count; i++) {
    const born = p.emit === 'stream' ? (i + r() * 0.85) / p.count : r() * 0.04
    const life = Math.max(0.05, p.life * (1 - p.lifeVar * r()))
    const ang = ((p.angle + (r() - 0.5) * p.spread) * Math.PI) / 180
    const sp = p.speed * (1 - p.speedVar * r())
    const rad = (p.origin / 2) * Math.sqrt(r())
    const th = r() * TAU
    let x = cx + Math.cos(th) * rad
    let y = cy + Math.sin(th) * rad
    let vx = Math.sin(ang) * sp
    let vy = -Math.cos(ang) * sp
    const path = new Float32Array((STEPS + 1) * 4)
    const dt = life / STEPS
    const damp = Math.exp(-p.drag * dt)
    for (let k = 0; k <= STEPS; k++) {
      path.set([x, y, vx, vy], k * 4)
      if (k === STEPS) break
      let ax = 0
      let ay = p.gravity
      if (p.turbulence) {
        const [tx, ty] = curl(x, y, born + k * dt, p.seed)
        ax += tx * p.turbulence * 1.6
        ay += ty * p.turbulence * 1.6
      }
      if (p.swirl) {
        const dx = x - cx
        const dy = y - cy
        ax += (-dy * p.swirl - dx * Math.abs(p.swirl) * 0.35) * 8
        ay += (dx * p.swirl - dy * Math.abs(p.swirl) * 0.35) * 8
      }
      vx = (vx + ax * dt) * damp
      vy = (vy + ay * dt) * damp
      x += vx * dt
      y += vy * dt
    }
    parts.push({ born, life, size: 1 - p.sizeVar * r(), bright: 0.85 + 0.15 * r(), path, gx: r() * 100, gy: r() * 100 })
  }
  return { p, parts, lut: vfxLut(p.ramp) }
}

// ---------------------------------------------------------------------------
// Çizim

/** Kenarda kalan ışığın komşu kareye taşmaması için karenin son %6'sı söner */
function edgeMask(cell: number): Float32Array {
  const m = new Float32Array(cell)
  const band = Math.max(2, cell * 0.06)
  for (let i = 0; i < cell; i++) {
    const e = clamp(Math.min(i + 0.5, cell - i - 0.5) / band, 0, 1)
    m[i] = e * e * (3 - 2 * e)
  }
  return m
}

/** Klip zamanı t'deki (0…1) kareyi out'a (RGBA, satır genişliği stride piksel) ox, oy köşesine yazar */
export function renderVfxFrame(sim: VfxSim, t: number, cell: number, out: Uint8ClampedArray, stride = cell, ox = 0, oy = 0): void {
  const { p, parts, lut } = sim
  const add = p.blend === 'additive'
  const n = cell * cell
  const C = new Float32Array(n * 3)
  const A = new Float32Array(n)
  const px = (u: number) => (u + 0.5) * cell

  const splat = (
    x: number,
    y: number,
    rCore: number,
    rOuter: number,
    field: (d2: number, lx: number, ly: number) => number,
    col: [number, number, number],
    alpha: number,
    dirX = 1,
    dirY = 0,
    elong = 1
  ) => {
    const bx = rOuter * Math.max(1, elong)
    const x0 = Math.max(0, Math.floor(x - bx))
    const x1 = Math.min(cell - 1, Math.ceil(x + bx))
    const y0 = Math.max(0, Math.floor(y - bx))
    const y1 = Math.min(cell - 1, Math.ceil(y + bx))
    const lim = (rOuter / rCore) ** 2
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const dx = i + 0.5 - x
        const dy = j + 0.5 - y
        const along = (dx * dirX + dy * dirY) / elong
        const perp = -dx * dirY + dy * dirX
        const d2 = (along * along + perp * perp) / (rCore * rCore)
        if (d2 >= lim) continue
        const f = field(d2, along / rCore, perp / rCore)
        if (f <= 0) continue
        const k = j * cell + i
        const a = Math.min(1, alpha * f)
        if (add) {
          C[k * 3] += col[0] * alpha * f
          C[k * 3 + 1] += col[1] * alpha * f
          C[k * 3 + 2] += col[2] * alpha * f
        } else {
          C[k * 3] = col[0] * a + C[k * 3] * (1 - a)
          C[k * 3 + 1] = col[1] * a + C[k * 3 + 1] * (1 - a)
          C[k * 3 + 2] = col[2] * a + C[k * 3 + 2] * (1 - a)
          A[k] = a + A[k] * (1 - a)
        }
      }
  }
  const lutAt = (u: number): [number, number, number, number] => {
    const k = Math.round(clamp(u, 0, 1) * 255) * 4
    return [lut[k], lut[k + 1], lut[k + 2], lut[k + 3]]
  }

  // Parlama: patlamada başta söner; akışta hafifçe nabız atar (3 tur / klip: döngü kesintisiz)
  if (p.flash > 0) {
    const burst = p.emit === 'burst'
    const amt = burst ? p.flash * Math.exp(-t * 9) : p.flash * 0.45 * (0.85 + 0.15 * Math.sin(TAU * t * 3))
    if (amt > 0.004) {
      const R = (burst ? (0.1 + 0.18 * p.flash) * (1 + t * 2.5) : 0.12 + 0.12 * p.flash) * cell
      const [r0, g0, b0] = lutAt(0)
      splat(px(0), px(p.originY), R, R, (d2) => Math.exp(-d2 * 3.2) - 0.04, [r0, g0, b0], amt)
    }
  }
  // Şok halkası: ilk %60'ta büyüyüp söner
  if (p.ring > 0 && t < 0.6) {
    const q = t / 0.6
    const rr = 0.46 * (1 - (1 - q) ** 3) * cell
    const th = (0.012 + 0.05 * (1 - q)) * cell
    const amt = p.ring * (1 - q) ** 1.4
    const [r0, g0, b0] = lutAt(0.2)
    if (rr > 0.5)
      splat(
        px(0),
        px(p.originY),
        rr + th,
        rr + th,
        (d2) => {
          const d = Math.sqrt(d2) * (rr + th)
          const e = Math.abs(d - rr) / th
          return e < 1 ? (1 - e) * (1 - e) : 0
        },
        [r0, g0, b0],
        amt
      )
  }

  // Yaşayan parçacıklar; saydamda eskiler arkada
  const live: { q: Particle; u: number }[] = []
  for (const q of parts) {
    const age = p.emit === 'stream' ? (((t - q.born) % 1) + 1) % 1 : t - q.born
    if (age < 0 || age >= q.life) continue
    live.push({ q, u: age / q.life })
  }
  if (!add) live.sort((a, b) => b.u - a.u)
  const soft = p.softness
  const inner = 1 - (0.06 + 0.94 * soft)
  for (const { q, u } of live) {
    const f = u * STEPS
    const k = Math.min(STEPS - 1, Math.floor(f))
    const w = f - k
    const at = (o: number) => q.path[k * 4 + o] * (1 - w) + q.path[(k + 1) * 4 + o] * w
    const x = at(0)
    const y = at(1)
    const vx = at(2)
    const vy = at(3)
    const size = (p.sizeStart + (p.sizeEnd - p.sizeStart) * u) * q.size
    const rc = Math.max(0.6, (size * cell) / 2)
    const [cr, cg, cb, ca] = lutAt(u)
    const alpha = ca * (add ? q.bright : 1)
    if (alpha <= 0.002) continue
    const v = Math.hypot(vx, vy)
    const elong = 1 + p.stretch * Math.min(3, v * 2.2)
    const dirX = v > 1e-5 ? vx / v : 1
    const dirY = v > 1e-5 ? vy / v : 0
    const glowR = p.glow > 0 ? 2.4 : 1
    const gx = q.gx + u * 1.5
    const gy = q.gy
    splat(
      px(x),
      px(y),
      rc,
      rc * glowR,
      (d2, lx, ly) => {
        const d = Math.sqrt(d2)
        let core = 0
        if (d < 1) {
          const e = (1 - d) / Math.max(1e-3, 1 - inner)
          core = e >= 1 ? 1 : e * e * (3 - 2 * e)
          if (p.grain > 0) {
            const g = vnoise(lx * 2.2 + gx, ly * 2.2 + gy, p.seed + 77) * 0.65 + vnoise(lx * 5 + gy, ly * 5 + gx, p.seed + 78) * 0.35
            core *= clamp(1 - p.grain + p.grain * (g * 2.2 - 0.45), 0, 1.4)
          }
        }
        const halo = p.glow > 0 && d < glowR ? p.glow * 0.32 * (1 - d / glowR) ** 2 : 0
        return core + halo
      },
      [cr, cg, cb],
      alpha,
      dirX,
      dirY,
      elong
    )
  }

  // Çıkış: toplamalıda aşırı parlaklık beyaza taşar; kenarlar söner
  const mask = edgeMask(cell)
  for (let j = 0; j < cell; j++)
    for (let i = 0; i < cell; i++) {
      const k = j * cell + i
      const m = mask[i] * mask[j]
      const o = ((oy + j) * stride + ox + i) * 4
      let r = C[k * 3]
      let g = C[k * 3 + 1]
      let b = C[k * 3 + 2]
      if (add) {
        const hi = Math.max(r, g, b)
        if (hi > 1) {
          const spill = (hi - 1) * 0.25
          r += spill
          g += spill
          b += spill
        }
        r = knee(r) * m
        g = knee(g) * m
        b = knee(b) * m
        out[o] = r * 255
        out[o + 1] = g * 255
        out[o + 2] = b * 255
        out[o + 3] = Math.max(r, g, b) * 255
      } else {
        const a = A[k]
        out[o] = a > 1e-4 ? (r / a) * 255 : 0
        out[o + 1] = a > 1e-4 ? (g / a) * 255 : 0
        out[o + 2] = a > 1e-4 ? (b / a) * 255 : 0
        out[o + 3] = a * m * 255
      }
    }
}

/** Yumuşak doyma: 0.75'e kadar doğrusal, sonra 1'e yaklaşır (renk tonu sert kırpmadan daha iyi korunur) */
function knee(c: number): number {
  const k = 0.75
  return c <= k ? c : k + (1 - k) * (1 - Math.exp(-(c - k) / (1 - k)))
}

export interface VfxAtlas {
  w: number
  h: number
  cell: number
  frames: number
  data: Uint8ClampedArray
}

export function renderVfxAtlas(p: VfxParams, cellWanted: number, sim = simulateVfx(p)): VfxAtlas {
  const cell = fitCell(p, cellWanted)
  const w = cell * p.cols
  const h = cell * p.rows
  const data = new Uint8ClampedArray(w * h * 4)
  const frames = vfxFrames(p)
  for (let f = 0; f < frames; f++) renderVfxFrame(sim, f / frames, cell, data, w, (f % p.cols) * cell, Math.floor(f / p.cols) * cell)
  return { w, h, cell, frames, data }
}

// ---------------------------------------------------------------------------
// Hazır efektler

export interface VfxPreset {
  id: string
  name: string
  params: Partial<VfxParams>
}

const st = (...s: [string, number, number][]): VfxStop[] => s.map(([color, alpha, at]) => ({ at, color, alpha }))

export const VFX_PRESETS: VfxPreset[] = [
  {
    id: 'sparks',
    name: L('Kıvılcım', 'Sparks', '火花'),
    params: {
      emit: 'burst',
      behavior: 'sparks',
      count: 70,
      life: 0.7,
      lifeVar: 0.5,
      speed: 1.1,
      speedVar: 0.6,
      origin: 0.02,
      gravity: 0.9,
      drag: 2.2,
      sizeStart: 0.045,
      sizeEnd: 0.012,
      sizeVar: 0.4,
      softness: 0.3,
      stretch: 2.5,
      glow: 0.35,
      flash: 0.6,
      ramp: st(['#ffffff', 1, 0], ['#ffd36b', 1, 0.25], ['#ff7a1a', 0.9, 0.6], ['#b02a00', 0, 1])
    }
  },
  {
    id: 'explosion',
    name: L('Patlama', 'Explosion', '爆炸'),
    params: {
      emit: 'burst',
      behavior: 'burst',
      count: 70,
      life: 0.85,
      lifeVar: 0.4,
      speed: 1,
      speedVar: 0.7,
      origin: 0.06,
      gravity: -0.3,
      drag: 3,
      turbulence: 0.6,
      sizeStart: 0.14,
      sizeEnd: 0.28,
      sizeVar: 0.5,
      softness: 0.8,
      grain: 0.6,
      glow: 0.25,
      flash: 0.7,
      ring: 0.45,
      ramp: st(['#fff6d8', 0.6, 0], ['#ffc04a', 0.5, 0.15], ['#ff5a1a', 0.4, 0.4], ['#4a1a10', 0.2, 0.7], ['#1a1414', 0, 1])
    }
  },
  {
    id: 'fire',
    name: L('Alev', 'Flame', '火焰'),
    params: {
      emit: 'stream',
      behavior: 'loop',
      count: 120,
      life: 0.75,
      lifeVar: 0.4,
      spread: 26,
      speed: 0.95,
      speedVar: 0.4,
      origin: 0.16,
      originY: 0.32,
      gravity: -2,
      drag: 1.2,
      turbulence: 1.2,
      sizeStart: 0.2,
      sizeEnd: 0.04,
      sizeVar: 0.4,
      softness: 0.85,
      grain: 0.5,
      glow: 0.25,
      flash: 0.2,
      ramp: st(['#ffe9a8', 0, 0], ['#ffcf5a', 0.55, 0.08], ['#ff8a1f', 0.5, 0.35], ['#d23a0a', 0.35, 0.65], ['#3a0d05', 0, 1])
    }
  },
  {
    id: 'smoke',
    name: L('Duman', 'Smoke puff', '烟雾'),
    params: {
      emit: 'burst',
      blend: 'translucent',
      behavior: 'burst',
      count: 40,
      life: 1,
      lifeVar: 0.3,
      spread: 140,
      speed: 0.5,
      speedVar: 0.5,
      origin: 0.12,
      gravity: -0.5,
      drag: 1.5,
      turbulence: 0.8,
      sizeStart: 0.16,
      sizeEnd: 0.5,
      sizeVar: 0.4,
      softness: 0.9,
      grain: 0.7,
      glow: 0,
      ramp: st(['#9a9a9a', 0, 0], ['#8a8a8a', 0.55, 0.1], ['#6e6e6e', 0.45, 0.5], ['#555555', 0, 1])
    }
  },
  {
    id: 'magic',
    name: L('Büyü pırıltısı', 'Magic sparkle', '魔法闪烁'),
    params: {
      emit: 'stream',
      behavior: 'loop',
      count: 70,
      life: 0.7,
      lifeVar: 0.5,
      speed: 0.25,
      speedVar: 0.8,
      origin: 0.3,
      gravity: -0.4,
      drag: 1,
      turbulence: 0.4,
      swirl: 1.2,
      sizeStart: 0.05,
      sizeEnd: 0,
      sizeVar: 0.6,
      softness: 0.5,
      stretch: 0.6,
      glow: 0.6,
      flash: 0.3,
      ramp: st(['#ffffff', 0, 0], ['#e0d0ff', 1, 0.15], ['#a070ff', 1, 0.5], ['#4020c0', 0, 1])
    }
  },
  {
    id: 'heal',
    name: L('İyileşme', 'Heal aura', '治疗光环'),
    params: {
      emit: 'stream',
      behavior: 'loop',
      count: 50,
      life: 0.8,
      spread: 40,
      speed: 0.35,
      speedVar: 0.5,
      origin: 0.35,
      originY: 0.25,
      gravity: -0.5,
      turbulence: 0.2,
      sizeStart: 0.06,
      sizeEnd: 0.02,
      softness: 0.6,
      stretch: 0.8,
      glow: 0.5,
      ramp: st(['#ffffff', 0, 0], ['#c8ffd0', 1, 0.2], ['#40e070', 0.9, 0.6], ['#0a6020', 0, 1])
    }
  },
  {
    id: 'shockwave',
    name: L('Şok dalgası', 'Shockwave', '冲击波'),
    params: {
      emit: 'burst',
      behavior: 'burst',
      count: 24,
      life: 0.5,
      speed: 1.4,
      speedVar: 0.3,
      origin: 0,
      drag: 4,
      sizeStart: 0.04,
      sizeEnd: 0.01,
      stretch: 2,
      glow: 0.4,
      flash: 0.7,
      ring: 1,
      ramp: st(['#ffffff', 1, 0], ['#a8e0ff', 1, 0.3], ['#3a80ff', 0.8, 0.7], ['#102060', 0, 1])
    }
  },
  {
    id: 'hit',
    name: L('Darbe', 'Hit impact', '命中冲击'),
    params: {
      emit: 'burst',
      behavior: 'burst',
      count: 18,
      life: 0.35,
      speed: 1.6,
      speedVar: 0.5,
      origin: 0,
      drag: 5,
      sizeStart: 0.05,
      sizeEnd: 0.01,
      stretch: 3,
      glow: 0.5,
      flash: 1,
      ring: 0.6,
      ramp: st(['#ffffff', 1, 0], ['#fff0a0', 1, 0.3], ['#ffa030', 0.8, 0.7], ['#802000', 0, 1])
    }
  },
  {
    id: 'blood',
    name: L('Kan sıçraması', 'Blood splash', '血液飞溅'),
    params: {
      emit: 'burst',
      blend: 'translucent',
      behavior: 'directional',
      count: 45,
      life: 0.75,
      angle: 60,
      spread: 70,
      speed: 1,
      speedVar: 0.6,
      origin: 0.03,
      gravity: 1.6,
      drag: 1.2,
      sizeStart: 0.06,
      sizeEnd: 0.025,
      sizeVar: 0.6,
      softness: 0.2,
      stretch: 1.2,
      glow: 0,
      ramp: st(['#c0101a', 1, 0], ['#9a0a14', 1, 0.6], ['#5a0508', 0, 1])
    }
  },
  {
    id: 'poison',
    name: L('Zehir kabarcığı', 'Poison bubbles', '毒气泡'),
    params: {
      emit: 'stream',
      blend: 'translucent',
      behavior: 'loop',
      count: 30,
      life: 0.9,
      spread: 50,
      speed: 0.3,
      speedVar: 0.5,
      origin: 0.3,
      originY: 0.3,
      gravity: -0.4,
      drag: 0.8,
      turbulence: 0.3,
      sizeStart: 0.04,
      sizeEnd: 0.09,
      sizeVar: 0.5,
      softness: 0.25,
      glow: 0.3,
      ramp: st(['#b8ff60', 0, 0], ['#9cf040', 0.85, 0.15], ['#60c020', 0.7, 0.8], ['#306010', 0, 1])
    }
  },
  {
    id: 'portal',
    name: L('Portal', 'Portal', '传送门'),
    params: {
      emit: 'stream',
      behavior: 'loop',
      count: 120,
      life: 0.7,
      speed: 0.1,
      origin: 0.7,
      drag: 0.3,
      swirl: 2.2,
      sizeStart: 0.04,
      sizeEnd: 0.01,
      stretch: 1.5,
      glow: 0.5,
      flash: 0.4,
      ramp: st(['#ffffff', 0, 0], ['#ffb0ff', 1, 0.15], ['#c040ff', 1, 0.5], ['#3010a0', 0, 1])
    }
  },
  {
    id: 'dust',
    name: L('Toz zerreleri', 'Dust motes', '尘埃微粒'),
    params: {
      emit: 'stream',
      blend: 'translucent',
      behavior: 'ambient',
      count: 40,
      life: 1,
      lifeVar: 0.2,
      speed: 0.08,
      speedVar: 1,
      origin: 0.8,
      drag: 0.5,
      turbulence: 0.5,
      sizeStart: 0.032,
      sizeEnd: 0.032,
      sizeVar: 0.5,
      softness: 0.6,
      glow: 0.25,
      ramp: st(['#fff2d8', 0, 0], ['#fff2d8', 0.85, 0.25], ['#e8d8b8', 0.85, 0.7], ['#d8c8a8', 0, 1])
    }
  }
]

export function fromVfxPreset(pr: VfxPreset, seed: number): VfxParams {
  return normalizeVfx({ ...defaultVfx(), ...pr.params, seed })
}

/** Bir hazırdan başlayıp hareketi ve görünümü karıştırır */
export function randomVfx(seed: number): VfxParams {
  const r = rng(seed ^ 0x5bd1e995)
  const base = VFX_PRESETS[Math.floor(r() * VFX_PRESETS.length) % VFX_PRESETS.length]
  const p = fromVfxPreset(base, seed)
  const jig = (key: NumKey, amt: number) => {
    const s = VFX_PARAMS.find((x) => x.key === key)!
    p[key] = clamp(p[key] + (r() * 2 - 1) * amt * (s.max - s.min), s.min, s.max)
    if (s.int) p[key] = Math.round(p[key])
  }
  jig('speed', 0.12)
  jig('gravity', 0.15)
  jig('turbulence', 0.15)
  jig('swirl', 0.1)
  jig('sizeStart', 0.08)
  jig('glow', 0.2)
  const other = VFX_PRESETS[Math.floor(r() * VFX_PRESETS.length) % VFX_PRESETS.length]
  if (r() < 0.4 && other.params.ramp && (other.params.blend ?? 'additive') === p.blend) p.ramp = normalizeVfxRamp(other.params.ramp)
  return normalizeVfx(p)
}

// ---------------------------------------------------------------------------
// Yapay zekâ: tarif → ayarlar

export interface VfxAiRequest {
  project: import('./types').Project
  engine: import('./aiFill').AiEngine
  prompt: string
  base?: VfxParams
}

export interface VfxAiResult {
  name: string
  params: VfxParams
  note: string
  usd: number
}

/** Yazılan atlas (vfx:save) */
export interface VfxSaved {
  folder: string
  file: string
  base: string
}

/** Unreal'a aktarma sonucu (vfx:ue): içerik yolları, tamamlanan adımlar ve uyarılar */
export interface VfxUeResult {
  system: string
  material: string
  texture: string
  notes: string[]
  warnings: string[]
}

export function describeVfxParams(p?: VfxParams): string {
  const lines = VFX_PARAMS.map((s) => `${s.key} (${s.min}..${s.max}${s.int ? ', integer' : ''}, default ${s.def}): ${s.hint}${p ? ` = ${+p[s.key].toFixed(3)}` : ''}`)
  if (p)
    lines.push(
      `emit = ${p.emit}`,
      `blend = ${p.blend}`,
      `behavior = ${p.behavior}`,
      `grid = ${p.cols}x${p.rows}`,
      `ramp = ${p.ramp.map((s) => `${s.color}/${+s.alpha.toFixed(2)}@${+s.at.toFixed(2)}`).join(', ')}`
    )
  return lines.join('\n')
}
