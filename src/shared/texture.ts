// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı: dikişsiz (döşenebilir) prosedürel dokular ve PBR haritaları (renk, normal, ORM, yükseklik).
// Her desen periyodik gürültüyle kurulur: doku kenarlarında iz kalmadan tekrar eder. Saf TypeScript: arayüz,
// testler ve dışa aktarma aynı kodu kullanır.
import type { TexDesign, TexParams, TexPattern, TexStop } from './types'
import { newId } from './design'
import { L } from './i18n'

export const TEX_PATTERNS: TexPattern[] = ['clouds', 'rock', 'cells', 'bricks', 'tiles', 'wood', 'marble', 'weave']
export const STRUCTURED: TexPattern[] = ['cells', 'bricks', 'tiles', 'wood', 'weave']
export const MAX_TEX = 80
export const TEX_SIZES = [512, 1024, 2048] as const
export type TexMap = 'BaseColor' | 'Normal' | 'ORM' | 'Height'
export const TEX_MAPS: TexMap[] = ['BaseColor', 'Normal', 'ORM', 'Height']

export const PATTERN_LABEL = (p: TexPattern): string =>
  ({
    clouds: L('Bulut / toprak', 'Clouds / soil', '云层/土壤'),
    rock: L('Kaya', 'Rock', '岩石'),
    cells: L('Hücre / kaldırım', 'Cells / cobble', '单元/鹅卵石'),
    bricks: L('Tuğla', 'Bricks', '砖块'),
    tiles: L('Karo', 'Tiles', '瓷砖'),
    wood: L('Ahşap', 'Wood', '木材'),
    marble: L('Mermer', 'Marble', '大理石'),
    weave: L('Dokuma', 'Weave', '编织')
  })[p]

export const MAP_LABEL = (m: TexMap): string => ({ BaseColor: L('Renk', 'Base color', '基础色'), Normal: 'Normal', ORM: 'ORM', Height: L('Yükseklik', 'Height', '高度') })[m]

type NumKey = Exclude<keyof TexParams, 'pattern' | 'seed' | 'ramp'>
export type TexGroup = 'shape' | 'build' | 'surface'
export interface TexParamSpec {
  key: NumKey
  group: TexGroup
  label: string
  min: number
  max: number
  def: number
  step: number
  int?: boolean
  /** Yalnız bu desenlerde anlamlı */
  only?: TexPattern[]
  hint: string
}

export const TEX_PARAMS: TexParamSpec[] = [
  {
    key: 'scale',
    group: 'shape',
    label: L('Ölçek', 'Scale', '缩放'),
    min: 1,
    max: 32,
    def: 4,
    step: 1,
    int: true,
    hint: L(
      'base noise cells per tile (bigger = smaller features); for wood: rings per tile; for marble: veins per tile',
      'base noise cells per tile (bigger = smaller features); for wood: rings per tile; for marble: veins per tile',
      '每个图块的基础噪声单元数（数值越大，细节越小）。木材对应年轮数，大理石对应纹脉数。'
    )
  },
  {
    key: 'octaves',
    group: 'shape',
    label: L('Katman', 'Octaves', '倍频'),
    min: 1,
    max: 8,
    def: 5,
    step: 1,
    int: true,
    hint: L('noise layers; more = finer detail', 'noise layers; more = finer detail', '噪声层数，越多则细节越细腻')
  },
  {
    key: 'detail',
    group: 'shape',
    label: L('Ayrıntı', 'Detail', '细节'),
    min: 0.2,
    max: 0.85,
    def: 0.5,
    step: 0.01,
    hint: L('strength of each finer layer (persistence)', 'strength of each finer layer (persistence)', '每一层更细噪声的强度（持续度）')
  },
  {
    key: 'warp',
    group: 'shape',
    label: L('Bükme', 'Warp', '扭曲'),
    min: 0,
    max: 2,
    def: 0.3,
    step: 0.01,
    hint: L(
      'domain warp: swirls noise, makes bricks and tiles hand-made and uneven',
      'domain warp: swirls noise, makes bricks and tiles hand-made and uneven',
      '扭曲噪声，让砖块和瓷砖呈现不规则的手工质感'
    )
  },
  { key: 'contrast', group: 'shape', label: L('Kontrast', 'Contrast', '对比度'), min: 0.3, max: 3, def: 1, step: 0.01, hint: L('height contrast', 'height contrast', '高度对比度') },
  {
    key: 'bias',
    group: 'shape',
    label: L('Kaydır', 'Bias', '偏移'),
    min: -0.5,
    max: 0.5,
    def: 0,
    step: 0.01,
    hint: L('shifts all heights up or down (moves colors along the ramp)', 'shifts all heights up or down (moves colors along the ramp)', '整体提高或降低高度，并沿渐变色带移动颜色')
  },
  {
    key: 'cols',
    group: 'build',
    label: L('Sütun', 'Columns', '列数'),
    min: 1,
    max: 16,
    def: 4,
    step: 1,
    int: true,
    only: ['bricks', 'tiles', 'wood', 'weave'],
    hint: L('bricks / tiles / planks / threads across', 'bricks / tiles / planks / threads across', '横向的砖块、瓷砖、木板或织物线数量')
  },
  {
    key: 'rows',
    group: 'build',
    label: L('Satır', 'Rows', '行数'),
    min: 1,
    max: 32,
    def: 8,
    step: 1,
    int: true,
    only: ['bricks', 'tiles', 'weave'],
    hint: L('rows down (bricks use an even number)', 'rows down (bricks use an even number)', '纵向行数，砖块需要偶数行')
  },
  {
    key: 'gap',
    group: 'build',
    label: L('Derz', 'Gap', '缝隙'),
    min: 0,
    max: 0.4,
    def: 0.08,
    step: 0.005,
    only: ['cells', 'bricks', 'tiles', 'wood'],
    hint: L('mortar / seam width', 'mortar / seam width', '灰缝宽度')
  },
  {
    key: 'bevel',
    group: 'build',
    label: L('Pah', 'Bevel', '斜角'),
    min: 0,
    max: 0.6,
    def: 0.15,
    step: 0.01,
    only: ['cells', 'bricks', 'tiles'],
    hint: L('how rounded the edges are', 'how rounded the edges are', '边缘圆角程度')
  },
  {
    key: 'jitter',
    group: 'build',
    label: L('Çeşitlilik', 'Variety', '多样性'),
    min: 0,
    max: 1,
    def: 0.4,
    step: 0.01,
    only: ['cells', 'bricks', 'tiles', 'wood', 'weave'],
    hint: L('color and height difference between bricks / stones / planks', 'color and height difference between bricks / stones / planks', '砖块、石块或木板之间的颜色和高度差异')
  },
  {
    key: 'noise',
    group: 'build',
    label: L('Yüzey', 'Surface', '表面'),
    min: 0,
    max: 1,
    def: 0.25,
    step: 0.01,
    only: ['cells', 'bricks', 'tiles', 'wood', 'weave'],
    hint: L('noise on top of the shapes (wear, grain)', 'noise on top of the shapes (wear, grain)', '叠加在表面上的噪声（磨损、颗粒）')
  },
  {
    key: 'grime',
    group: 'surface',
    label: L('Kir', 'Grime', '污垢'),
    min: 0,
    max: 1,
    def: 0.35,
    step: 0.01,
    hint: L('darkens low areas (dirt in cracks) and ambient occlusion', 'darkens low areas (dirt in cracks) and ambient occlusion', '加深低洼区域，用于缝隙污渍和环境光遮蔽')
  },
  { key: 'normal', group: 'surface', label: L('Kabartı', 'Bump', '凹凸'), min: 0, max: 10, def: 3, step: 0.05, hint: L('normal map strength', 'normal map strength', '法线贴图强度') },
  {
    key: 'roughLo',
    group: 'surface',
    label: L('Pürüz (çukur)', 'Rough low', '粗糙度（低处）'),
    min: 0,
    max: 1,
    def: 0.9,
    step: 0.01,
    hint: L('roughness in low areas', 'roughness in low areas', '低洼区域的粗糙度')
  },
  {
    key: 'roughHi',
    group: 'surface',
    label: L('Pürüz (tepe)', 'Rough high', '粗糙度（高处）'),
    min: 0,
    max: 1,
    def: 0.7,
    step: 0.01,
    hint: L('roughness on high areas (lower = shinier)', 'roughness on high areas (lower = shinier)', '凸起区域的粗糙度，数值越低越有光泽')
  },
  {
    key: 'metal',
    group: 'surface',
    label: L('Metal', 'Metal', '金属'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.01,
    hint: L('metalness (0 stone / wood, 1 bare metal)', 'metalness (0 stone / wood, 1 bare metal)', '金属度，0 为石材或木材，1 为裸露金属')
  }
]

export const TEX_GROUP_LABEL = (g: TexGroup): string => ({ shape: L('Desen', 'Pattern', '图案'), build: L('Yapı', 'Layout', '布局'), surface: L('Yüzey', 'Surface', '表面') })[g]

const DEF_RAMP: TexStop[] = [
  { at: 0, color: '#2a2622' },
  { at: 0.55, color: '#6f655a' },
  { at: 1, color: '#b9ad9b' }
]

export function defaultTex(): TexParams {
  const p = { pattern: 'clouds', seed: 1, ramp: DEF_RAMP.map((s) => ({ ...s })) } as TexParams
  for (const s of TEX_PARAMS) p[s.key] = s.def
  return p
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const HEX = /^#[0-9a-f]{6}$/i

export function normalizeRamp(v: unknown): TexStop[] {
  const out: TexStop[] = []
  if (Array.isArray(v))
    for (const s of v.slice(0, 8)) {
      const r = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
      const color = typeof r.color === 'string' && HEX.test(r.color.trim()) ? r.color.trim().toLowerCase() : null
      if (!color) continue
      out.push({ at: typeof r.at === 'number' && Number.isFinite(r.at) ? clamp(r.at, 0, 1) : out.length ? 1 : 0, color })
    }
  if (out.length < 2) return DEF_RAMP.map((s) => ({ ...s }))
  return out.sort((a, b) => a.at - b.at)
}

export function normalizeTex(v: unknown): TexParams {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const p = defaultTex()
  p.pattern = TEX_PATTERNS.includes(r.pattern as TexPattern) ? (r.pattern as TexPattern) : 'clouds'
  p.seed = typeof r.seed === 'number' && Number.isFinite(r.seed) ? Math.abs(Math.round(r.seed)) % 2 ** 31 || 1 : 1
  for (const s of TEX_PARAMS) {
    const n = r[s.key]
    let x = typeof n === 'number' && Number.isFinite(n) ? clamp(n, s.min, s.max) : s.def
    if (s.int) x = Math.round(x)
    p[s.key] = x
  }
  p.ramp = normalizeRamp(r.ramp)
  return p
}

export function normalizeTexDesign(v: unknown): TexDesign {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 80) : newId('tex'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : L('Doku', 'Texture', '纹理'),
    params: normalizeTex(r.params),
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export const normalizeTexBank = (v: unknown): TexDesign[] => (Array.isArray(v) ? v.slice(0, MAX_TEX).map(normalizeTexDesign) : [])

// ---------------------------------------------------------------------------
// Periyodik gürültü

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 982451653)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const GX = new Float32Array(16)
const GY = new Float32Array(16)
for (let i = 0; i < 16; i++) {
  GX[i] = Math.cos((i / 16) * Math.PI * 2)
  GY[i] = Math.sin((i / 16) * Math.PI * 2)
}
const mod = (a: number, n: number) => ((a % n) + n) % n
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Gradyan gürültü; x yönünde px, y yönünde py periyotla tekrar eder. Yaklaşık −0.7…0.7 */
function pnoise(x: number, y: number, px: number, py: number, seed: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const ax = mod(x0, px)
  const ay = mod(y0, py)
  const bx = (ax + 1) % px
  const by = (ay + 1) % py
  const g = (ix: number, iy: number, dx: number, dy: number) => {
    const k = (hash(ix, iy, seed) * 16) | 0
    return GX[k] * dx + GY[k] * dy
  }
  const u = fade(fx)
  const v = fade(fy)
  const a = g(ax, ay, fx, fy) + u * (g(bx, ay, fx - 1, fy) - g(ax, ay, fx, fy))
  const b = g(ax, by, fx, fy - 1) + u * (g(bx, by, fx - 1, fy - 1) - g(ax, by, fx, fy - 1))
  return a + v * (b - a)
}

/** Kesirli Brown hareketi: u, v ∈ [0,1) aralığında 1 periyotla döşenir. −1…1 civarı */
function fbm(u: number, v: number, sx: number, sy: number, oct: number, pers: number, seed: number): number {
  let sum = 0
  let amp = 1
  let norm = 0
  let fx = sx
  let fy = sy
  for (let i = 0; i < oct; i++) {
    sum += amp * pnoise(u * fx, v * fy, fx, fy, seed + i * 131)
    norm += amp
    amp *= pers
    fx *= 2
    fy *= 2
  }
  return (sum / norm) * 1.5
}

/** Sırtlı gürültü (kaya, çatlak): 0…1 */
function ridged(u: number, v: number, s: number, oct: number, pers: number, seed: number): number {
  let sum = 0
  let amp = 1
  let norm = 0
  let f = s
  let prev = 1
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(pnoise(u * f, v * f, f, f, seed + i * 131) * 1.4)
    n *= n
    sum += amp * n * prev
    prev = clamp(n * 1.2, 0, 1)
    norm += amp
    amp *= pers
    f *= 2
  }
  return sum / norm
}

/** Periyodik Worley: en yakın iki öznitelik noktasına uzaklık ve hücre kimliği */
function worley(u: number, v: number, n: number, seed: number, jit: number): [number, number, number] {
  const x = u * n
  const y = v * n
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  let f1 = 9
  let f2 = 9
  let id = 0
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const ix = mod(cx + i, n)
      const iy = mod(cy + j, n)
      const h = hash(ix, iy, seed)
      const px = cx + i + 0.5 + (hash(ix, iy, seed + 7) - 0.5) * jit
      const py = cy + j + 0.5 + (hash(ix, iy, seed + 13) - 0.5) * jit
      const d = Math.hypot(x - px, y - py)
      if (d < f1) {
        f2 = f1
        f1 = d
        id = h
      } else if (d < f2) f2 = d
    }
  return [f1, f2, id]
}

const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const frac = (x: number) => x - Math.floor(x)

export interface TexFields {
  size: number
  /** 0…1 yükseklik */
  height: Float32Array
  /** 0…1 parça (tuğla, taş, tahta) kimliği: renk çeşitliliği için */
  tint: Float32Array
}

/** Yükseklik ve parça alanları; n×n, kenarlarda dikişsiz */
export function texFields(p: TexParams, n: number): TexFields {
  const height = new Float32Array(n * n)
  const tint = new Float32Array(n * n)
  const o = { t: 0.5 }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      height[y * n + x] = heightAt(p, (x + 0.5) / n, (y + 0.5) / n, o)
      tint[y * n + x] = o.t
    }
  return { size: n, height, tint }
}

/** Tek noktada yükseklik (0…1); u ve v'de 1 periyotla tekrar eder. Parça kimliği out.t'ye yazılır */
export function heightAt(p: TexParams, u0: number, v0: number, out: { t: number } = { t: 0.5 }): number {
  const s = p.scale
  const oct = p.octaves
  const per = p.detail
  const seed = p.seed
  const warp = p.warp
  const rows = p.pattern === 'bricks' ? Math.max(2, p.rows + (p.rows % 2)) : p.rows
  const cols = p.cols
  let u = u0
  let v = v0
  if (warp > 0) {
    const k = STRUCTURED.includes(p.pattern) ? 0.02 : 0.12
    const wu = fbm(u, v, 3, 3, 3, 0.5, seed + 991)
    const wv = fbm(u, v, 3, 3, 3, 0.5, seed + 1777)
    u += wu * warp * k
    v += wv * warp * k
  }
  let h = 0
  let t = 0.5
  switch (p.pattern) {
    case 'clouds':
      h = 0.5 + 0.5 * fbm(u, v, s, s, oct, per, seed)
      break
    case 'rock':
      h = ridged(u, v, s, oct, per, seed)
      break
    case 'cells': {
      const [f1, f2, id] = worley(u, v, s, seed, 0.85)
      const edge = f2 - f1
      const g = p.gap * 0.8
      const stone = smooth(g * 0.5, g * 0.5 + p.bevel * 0.8 + 0.01, edge)
      h = stone * (0.72 + 0.28 * (1 - Math.min(1, f1))) * (1 - p.jitter * 0.35 * id)
      t = id
      break
    }
    case 'bricks':
    case 'tiles': {
      const yy = v * rows
      const row = Math.floor(yy)
      const xx = u * cols + (p.pattern === 'bricks' && mod(row, 2) === 1 ? 0.5 : 0)
      const col = mod(Math.floor(xx), cols)
      const fx = frac(xx)
      const fy = frac(yy)
      const cw = 1 / cols
      const ch = 1 / rows
      const unit = Math.min(cw, ch)
      const d = Math.min(Math.min(fx, 1 - fx) * cw, Math.min(fy, 1 - fy) * ch)
      const m = p.gap * unit * 0.5
      const id = hash(col, mod(row, rows), seed + 5)
      h = smooth(m, m + p.bevel * unit * 0.5 + 1e-4, d) * (1 - p.jitter * 0.25 * id)
      t = id
      break
    }
    case 'wood': {
      const plank = Math.floor(u * cols)
      const pf = frac(u * cols)
      const id = hash(mod(plank, cols), 0, seed + 5)
      const ring = frac(u * s + 0.6 * fbm(u, v, 2, 1, 3, 0.5, seed + 3) + id * 3.7)
      const grain = 0.5 + 0.5 * fbm(u, v, s * 8, 2, 3, 0.5, seed + 11)
      h = 0.25 + 0.5 * Math.pow(ring, 2.2) + 0.25 * grain
      if (cols > 1 && p.gap > 0) h *= smooth(0, p.gap * 0.25 + 1e-4, Math.min(pf, 1 - pf) / cols)
      t = id
      break
    }
    case 'marble': {
      const a = Math.max(1, Math.round(s / 2))
      const ph = 2 * Math.PI * (u * a + v) + warp * 4 * fbm(u, v, 4, 4, oct, per, seed)
      h = Math.pow(Math.abs(Math.sin(ph)), 0.35) * (0.85 + 0.15 * (0.5 + 0.5 * fbm(u, v, s, s, 3, 0.5, seed + 29)))
      break
    }
    case 'weave': {
      const xx = u * cols
      const yy = v * rows
      const i = Math.floor(xx)
      const j = Math.floor(yy)
      const fx = frac(xx)
      const fy = frac(yy)
      const over = (mod(i, cols) + mod(j, rows)) % 2 === 0
      const across = over ? Math.sin(Math.PI * fy) : Math.sin(Math.PI * fx)
      const along = over ? Math.sin(Math.PI * fx) : Math.sin(Math.PI * fy)
      h = 0.15 + 0.6 * Math.pow(across, 0.6) * (0.7 + 0.3 * along) + (over ? 0.15 : 0)
      t = over ? 0.3 : 0.7
      break
    }
  }
  if (STRUCTURED.includes(p.pattern) && p.noise > 0) h += p.noise * 0.3 * fbm(u, v, s * 4, s * 4, oct, per, seed + 77)
  h = clamp((h - 0.5) * p.contrast + 0.5 + p.bias, 0, 1)
  out.t = t
  return h
}

// ---------------------------------------------------------------------------
// Haritalar

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Renk rampası: 256 girişli RGB tablosu */
export function rampLut(ramp: TexStop[]): Uint8Array {
  const r = normalizeRamp(ramp)
  const out = new Uint8Array(256 * 3)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let k = 0
    while (k < r.length - 1 && r[k + 1].at < t) k++
    const a = r[k]
    const b = r[Math.min(r.length - 1, k + 1)]
    const f = t <= a.at ? 0 : t >= b.at ? 1 : (t - a.at) / Math.max(1e-6, b.at - a.at)
    const ca = hexRgb(a.color)
    const cb = hexRgb(b.color)
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(ca[c] + (cb[c] - ca[c]) * f)
  }
  return out
}

/** Bir haritayı RGBA piksellerine çevirir (n×n×4). Normal: DirectX (Unreal) ya da OpenGL yeşil kanalı */
export function texMap(p: TexParams, f: TexFields, map: TexMap, normalGl = false): Uint8ClampedArray {
  const n = f.size
  const out = new Uint8ClampedArray(n * n * 4)
  const H = f.height
  if (map === 'BaseColor') {
    const lut = rampLut(p.ramp)
    for (let i = 0; i < n * n; i++) {
      const h = H[i]
      const k = Math.round(h * 255) * 3
      const tint = 1 + (f.tint[i] - 0.5) * p.jitter * 0.5
      const dirt = 1 - p.grime * 0.55 * (1 - h) * (1 - h)
      const m = tint * dirt
      out[i * 4] = lut[k] * m
      out[i * 4 + 1] = lut[k + 1] * m
      out[i * 4 + 2] = lut[k + 2] * m
      out[i * 4 + 3] = 255
    }
  } else if (map === 'Normal') {
    const k = p.normal * 0.02 * (n / 2)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = H[y * n + ((x + 1) % n)] - H[y * n + ((x - 1 + n) % n)]
        const dy = H[((y + 1) % n) * n + x] - H[((y - 1 + n) % n) * n + x]
        // Resim y'si aşağı doğru; OpenGL'de yeşil yukarıyı gösterir
        let nx = -dx * k
        let ny = normalGl ? dy * k : -dy * k
        let nz = 1
        const l = Math.hypot(nx, ny, nz)
        nx /= l
        ny /= l
        nz /= l
        const i = (y * n + x) * 4
        out[i] = (nx * 0.5 + 0.5) * 255
        out[i + 1] = (ny * 0.5 + 0.5) * 255
        out[i + 2] = (nz * 0.5 + 0.5) * 255
        out[i + 3] = 255
      }
  } else if (map === 'ORM') {
    for (let i = 0; i < n * n; i++) {
      const h = H[i]
      out[i * 4] = (1 - p.grime * 0.6 * (1 - h) * (1 - h)) * 255
      out[i * 4 + 1] = (p.roughLo + (p.roughHi - p.roughLo) * h) * 255
      out[i * 4 + 2] = p.metal * 255
      out[i * 4 + 3] = 255
    }
  } else {
    for (let i = 0; i < n * n; i++) {
      const g = H[i] * 255
      out[i * 4] = g
      out[i * 4 + 1] = g
      out[i * 4 + 2] = g
      out[i * 4 + 3] = 255
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Hazır başlangıçlar

export interface TexPreset {
  id: string
  name: string
  params: Partial<TexParams>
}

const stops = (...c: string[]): TexStop[] => c.map((color, i) => ({ at: i / (c.length - 1), color }))

export const TEX_PRESETS: TexPreset[] = [
  {
    id: 'stone-wall',
    name: L('Taş duvar', 'Stone wall', '石墙'),
    params: { pattern: 'bricks', cols: 3, rows: 6, gap: 0.12, bevel: 0.35, jitter: 0.6, noise: 0.45, warp: 0.8, grime: 0.6, normal: 4, ramp: stops('#1d1b19', '#5b554d', '#8d8578', '#b3a996') }
  },
  {
    id: 'red-brick',
    name: L('Kırmızı tuğla', 'Red brick', '红砖'),
    params: {
      pattern: 'bricks',
      cols: 4,
      rows: 12,
      gap: 0.14,
      bevel: 0.12,
      jitter: 0.7,
      noise: 0.3,
      warp: 0.2,
      grime: 0.4,
      normal: 3,
      ramp: [
        { at: 0, color: '#3b3632' },
        { at: 0.35, color: '#8c867c' },
        { at: 0.5, color: '#6e2c1e' },
        { at: 1, color: '#b0553a' }
      ]
    }
  },
  {
    id: 'cobble',
    name: L('Kaldırım taşı', 'Cobblestone', '鹅卵石'),
    params: { pattern: 'cells', scale: 6, gap: 0.16, bevel: 0.4, jitter: 0.6, noise: 0.3, warp: 0.5, grime: 0.7, normal: 5, ramp: stops('#1c1a17', '#4a463f', '#7d776c', '#a59f92') }
  },
  {
    id: 'soil',
    name: L('Toprak ve çimen', 'Soil and grass', '土壤和草丛'),
    params: {
      pattern: 'clouds',
      scale: 6,
      octaves: 6,
      detail: 0.55,
      warp: 0.6,
      contrast: 1.3,
      grime: 0.3,
      normal: 2.5,
      roughLo: 0.95,
      roughHi: 0.85,
      ramp: [
        { at: 0, color: '#2b2116' },
        { at: 0.45, color: '#5a4630' },
        { at: 0.55, color: '#4c5a26' },
        { at: 1, color: '#7c9a3c' }
      ]
    }
  },
  {
    id: 'cliff',
    name: L('Kaya yüzü', 'Cliff rock', '崖壁岩石'),
    params: { pattern: 'rock', scale: 3, octaves: 7, detail: 0.55, warp: 0.4, contrast: 1.4, grime: 0.6, normal: 6, ramp: stops('#211f1d', '#54504a', '#8e877d', '#c9c1b3') }
  },
  {
    id: 'sand',
    name: L('Kum', 'Sand', '沙子'),
    params: { pattern: 'clouds', scale: 10, octaves: 6, detail: 0.62, warp: 1.2, contrast: 0.8, grime: 0.15, normal: 1.6, roughLo: 0.95, roughHi: 0.9, ramp: stops('#a27e52', '#c9a372', '#e4c896') }
  },
  {
    id: 'planks',
    name: L('Ahşap döşeme', 'Wood planks', '木板'),
    params: {
      pattern: 'wood',
      cols: 5,
      scale: 7,
      gap: 0.2,
      jitter: 0.5,
      noise: 0.15,
      warp: 0.2,
      grime: 0.35,
      normal: 2.2,
      roughLo: 0.8,
      roughHi: 0.55,
      ramp: stops('#3a2414', '#6b4325', '#9c6a3c', '#c49261')
    }
  },
  {
    id: 'marble',
    name: L('Beyaz mermer', 'White marble', '白色大理石'),
    params: {
      pattern: 'marble',
      scale: 4,
      octaves: 6,
      warp: 1.4,
      grime: 0,
      normal: 0.6,
      roughLo: 0.35,
      roughHi: 0.12,
      ramp: [
        { at: 0, color: '#5e5a57' },
        { at: 0.25, color: '#a9a49d' },
        { at: 0.55, color: '#e3dfd8' },
        { at: 1, color: '#f6f3ee' }
      ]
    }
  },
  {
    id: 'tiles',
    name: L('Çini karo', 'Ceramic tiles', '瓷砖'),
    params: {
      pattern: 'tiles',
      cols: 6,
      rows: 6,
      gap: 0.1,
      bevel: 0.25,
      jitter: 0.35,
      noise: 0.08,
      warp: 0,
      grime: 0.3,
      normal: 3,
      roughLo: 0.9,
      roughHi: 0.18,
      ramp: [
        { at: 0, color: '#4b4842' },
        { at: 0.4, color: '#a39f95' },
        { at: 0.5, color: '#1f5d7a' },
        { at: 1, color: '#3a9ac0' }
      ]
    }
  },
  {
    id: 'rust',
    name: L('Paslı metal', 'Rusty metal', '锈蚀金属'),
    params: {
      pattern: 'clouds',
      scale: 5,
      octaves: 7,
      detail: 0.6,
      warp: 0.9,
      contrast: 1.6,
      grime: 0.4,
      normal: 1.5,
      roughLo: 0.95,
      roughHi: 0.35,
      metal: 0.65,
      ramp: [
        { at: 0, color: '#3a1a0c' },
        { at: 0.4, color: '#8a3d17' },
        { at: 0.55, color: '#6c6a66' },
        { at: 1, color: '#b9b6b0' }
      ]
    }
  },
  {
    id: 'fabric',
    name: L('Keten kumaş', 'Linen', '亚麻布'),
    params: { pattern: 'weave', cols: 16, rows: 16, jitter: 0.3, noise: 0.25, grime: 0.2, normal: 2, roughLo: 1, roughHi: 0.85, ramp: stops('#5a4f43', '#a89a86', '#d6cab5') }
  },
  {
    id: 'lava',
    name: L('Lav', 'Lava', '岩浆'),
    params: {
      pattern: 'rock',
      scale: 4,
      octaves: 6,
      warp: 1,
      contrast: 1.8,
      bias: -0.1,
      grime: 0,
      normal: 4,
      roughLo: 0.4,
      roughHi: 0.95,
      ramp: [
        { at: 0, color: '#ffd24a' },
        { at: 0.12, color: '#ff5a1f' },
        { at: 0.3, color: '#4a1208' },
        { at: 1, color: '#1a1513' }
      ]
    }
  }
]

export function fromPreset(pr: TexPreset, seed: number): TexParams {
  return normalizeTex({ ...defaultTex(), ...pr.params, seed })
}

/** Rastgele, kulağa değil göze hoş gelecek bir başlangıç: bir hazırın deseni ve rengi, karışık ayarlar */
export function randomTex(seed: number): TexParams {
  const r = (k: number) => hash(seed, k, 4242)
  const base = TEX_PRESETS[Math.floor(r(1) * TEX_PRESETS.length) % TEX_PRESETS.length]
  const p = fromPreset(base, seed)
  const jig = (key: NumKey, amt: number) => {
    const s = TEX_PARAMS.find((x) => x.key === key)!
    p[key] = clamp(p[key] + (r(key.length + 7) * 2 - 1) * amt * (s.max - s.min), s.min, s.max)
    if (s.int) p[key] = Math.round(p[key])
  }
  jig('scale', 0.15)
  jig('warp', 0.2)
  jig('contrast', 0.1)
  jig('jitter', 0.2)
  jig('grime', 0.2)
  const other = TEX_PRESETS[Math.floor(r(2) * TEX_PRESETS.length) % TEX_PRESETS.length]
  if (r(3) < 0.4 && other.params.ramp) p.ramp = normalizeRamp(other.params.ramp)
  return normalizeTex(p)
}

// ---------------------------------------------------------------------------
// Yapay zekâ: tarif → ayarlar

export interface TexAiRequest {
  project: import('./types').Project
  engine: import('./aiFill').AiEngine
  prompt: string
  base?: TexParams
}

export interface TexAiResult {
  name: string
  params: TexParams
  note: string
  usd: number
}

export function describeTexParams(p?: TexParams): string {
  const lines = TEX_PARAMS.map(
    (s) => `${s.key} (${s.min}..${s.max}${s.int ? ', integer' : ''}, default ${s.def}${s.only ? `, used by ${s.only.join('/')}` : ''}): ${s.hint}${p ? ` = ${+p[s.key].toFixed(3)}` : ''}`
  )
  if (p) lines.push(`pattern = ${p.pattern}`, `ramp = ${p.ramp.map((s) => `${s.color}@${+s.at.toFixed(2)}`).join(', ')}`)
  return lines.join('\n')
}
