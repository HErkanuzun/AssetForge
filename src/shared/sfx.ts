// SPDX-License-Identifier: AGPL-3.0-only
// Efekt Laboratuvarı: retro / arcade oyun ses efektleri parametrelerden örnek örnek sentezlenir (dosya ya da servis
// gerekmez). Türe göre rastgele üretim, küçük değişiklik (mutasyon), düzeltme ve çizim. Saf TypeScript: arayüzde
// dinletmek, WAV yazmak ve testler aynı kodu kullanır.
import type { SfxDesign, SfxKind, SfxParams, SfxWave } from './types'
import { newId } from './design'
import { L } from './i18n'

export const SFX_KINDS: SfxKind[] = ['coin', 'laser', 'explosion', 'powerup', 'hit', 'jump', 'blip', 'magic', 'click']
export const SFX_WAVES: SfxWave[] = ['square', 'saw', 'triangle', 'sine', 'noise']
export const MAX_SFX = 120
export const SFX_RATE = 44100

export const KIND_LABEL = (k: SfxKind | 'random'): string =>
  ({
    coin: L('Para / toplama', 'Coin / pickup', '金币/拾取'),
    laser: L('Lazer / atış', 'Laser / shot', '激光/射击'),
    explosion: L('Patlama', 'Explosion', '爆炸'),
    powerup: L('Güçlenme', 'Power-up', '强化'),
    hit: L('Vuruş / hasar', 'Hit / hurt', '命中/受伤'),
    jump: L('Zıplama', 'Jump', '跳跃'),
    blip: L('Seçim / blip', 'Blip / select', '提示音/选择'),
    magic: L('Büyü', 'Magic', '魔法'),
    click: L('Arayüz tıkı', 'UI click', '界面点击'),
    random: L('Rastgele', 'Random', '随机')
  })[k]

export const WAVE_LABEL = (w: SfxWave): string =>
  ({ square: L('Kare', 'Square', '方波'), saw: L('Testere', 'Saw', '锯齿波'), triangle: L('Üçgen', 'Triangle', '三角波'), sine: L('Sinüs', 'Sine', '正弦波'), noise: L('Gürültü', 'Noise', '噪声') })[w]

export type SfxGroup = 'env' | 'pitch' | 'tone' | 'filter' | 'fx'
export interface ParamSpec {
  key: Exclude<keyof SfxParams, 'wave' | 'seed'>
  group: SfxGroup
  label: string
  min: number
  max: number
  def: number
  step: number
  unit: string
  log?: boolean
  /** Yapay zekâya açıklama */
  hint: string
}

export const PARAMS: ParamSpec[] = [
  {
    key: 'attack',
    group: 'env',
    label: L('Atak', 'Attack', '起音'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.001,
    unit: 's',
    hint: L('seconds to reach full volume', 'seconds to reach full volume', '达到最大音量所需秒数')
  },
  {
    key: 'sustain',
    group: 'env',
    label: L('Süre', 'Sustain', '保持'),
    min: 0,
    max: 2,
    def: 0.1,
    step: 0.001,
    unit: 's',
    hint: L('seconds held at full volume', 'seconds held at full volume', '维持最大音量的秒数')
  },
  {
    key: 'punch',
    group: 'env',
    label: L('Vurgu', 'Punch', '冲击'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.01,
    unit: '',
    hint: L('extra loudness at the start of sustain, fading out', 'extra loudness at the start of sustain, fading out', '保持段起始处的额外响度，随后逐渐衰减')
  },
  { key: 'decay', group: 'env', label: L('Sönüm', 'Decay', '衰减'), min: 0.01, max: 3, def: 0.3, step: 0.001, unit: 's', hint: L('seconds to fade out', 'seconds to fade out', '淡出所需秒数') },
  {
    key: 'freq',
    group: 'pitch',
    label: L('Perde', 'Pitch', '音高'),
    min: 30,
    max: 4000,
    def: 440,
    step: 1,
    unit: 'Hz',
    log: true,
    hint: L('start frequency in Hz', 'start frequency in Hz', '起始频率（Hz）')
  },
  {
    key: 'slide',
    group: 'pitch',
    label: L('Kayma', 'Slide', '滑音'),
    min: -8,
    max: 8,
    def: 0,
    step: 0.01,
    unit: 'oct/s',
    hint: L('pitch glide in octaves per second (negative falls)', 'pitch glide in octaves per second (negative falls)', '音高滑动速度（八度/秒，负值表示下降）')
  },
  {
    key: 'deltaSlide',
    group: 'pitch',
    label: L('İvme', 'Curve', '加速度'),
    min: -20,
    max: 20,
    def: 0,
    step: 0.1,
    unit: 'oct/s²',
    hint: L('acceleration of the slide', 'acceleration of the slide', '滑音加速度')
  },
  {
    key: 'minFreq',
    group: 'pitch',
    label: L('Taban', 'Floor', '下限'),
    min: 20,
    max: 2000,
    def: 20,
    step: 1,
    unit: 'Hz',
    log: true,
    hint: L('a falling sound stops below this frequency', 'a falling sound stops below this frequency', '音高下降到此频率以下时停止')
  },
  {
    key: 'vibDepth',
    group: 'pitch',
    label: L('Titreme', 'Vibrato', '颤音'),
    min: 0,
    max: 3,
    def: 0,
    step: 0.01,
    unit: 'st',
    hint: L('vibrato depth in semitones', 'vibrato depth in semitones', '颤音深度（半音）')
  },
  { key: 'vibSpeed', group: 'pitch', label: L('Titreme hızı', 'Vib. speed', '颤音速度'), min: 0.5, max: 40, def: 6, step: 0.1, unit: 'Hz', hint: L('vibrato rate', 'vibrato rate', '颤音速率') },
  {
    key: 'arpMult',
    group: 'pitch',
    label: L('Sıçrama', 'Jump', '跳变'),
    min: 0.25,
    max: 4,
    def: 1,
    step: 0.01,
    unit: '×',
    hint: L(
      'pitch multiplier applied at jump time (1 = none, 1.5 = a fifth up)',
      'pitch multiplier applied at jump time (1 = none, 1.5 = a fifth up)',
      '跳变时的音高倍率（1 保持不变，1.5 升高一个五度）'
    )
  },
  {
    key: 'arpTime',
    group: 'pitch',
    label: L('Sıçrama anı', 'Jump at', '跳变时刻'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.001,
    unit: 's',
    hint: L('when the pitch jump happens (0 = never)', 'when the pitch jump happens (0 = never)', '音高跳变的时刻（0 表示不跳变）')
  },
  {
    key: 'repeat',
    group: 'pitch',
    label: L('Tekrar', 'Repeat', '重复'),
    min: 0,
    max: 1,
    def: 0,
    step: 0.001,
    unit: 's',
    hint: L('restart pitch effects every N seconds (0 = off)', 'restart pitch effects every N seconds (0 = off)', '每 N 秒重新触发音高效果（0 表示关闭）')
  },
  {
    key: 'duty',
    group: 'tone',
    label: L('Darbe', 'Duty', '占空比'),
    min: 0.05,
    max: 0.5,
    def: 0.5,
    step: 0.01,
    unit: '',
    hint: L('square wave width (0.5 hollow, 0.1 thin and nasal)', 'square wave width (0.5 hollow, 0.1 thin and nasal)', '方波脉冲宽度（0.5 音色空洞，0.1 音色尖细、带鼻音）')
  },
  {
    key: 'dutySweep',
    group: 'tone',
    label: L('Darbe kayması', 'Duty sweep', '占空比变化'),
    min: -1,
    max: 1,
    def: 0,
    step: 0.01,
    unit: '/s',
    hint: L('change of square width per second', 'change of square width per second', '方波脉冲宽度每秒的变化量')
  },
  {
    key: 'lpf',
    group: 'filter',
    label: L('Alçak geçiren', 'Low-pass', '低通'),
    min: 100,
    max: 20000,
    def: 20000,
    step: 1,
    unit: 'Hz',
    log: true,
    hint: L('low-pass cutoff; 20000 = off', 'low-pass cutoff; 20000 = off', '低通截止频率，20000 表示关闭')
  },
  {
    key: 'lpfSweep',
    group: 'filter',
    label: L('Filtre kayması', 'Filter sweep', '滤波扫描'),
    min: -8,
    max: 8,
    def: 0,
    step: 0.01,
    unit: 'oct/s',
    hint: L('low-pass cutoff glide', 'low-pass cutoff glide', '低通截止频率的扫描速度')
  },
  { key: 'resonance', group: 'filter', label: L('Rezonans', 'Resonance', '共振'), min: 0, max: 0.95, def: 0, step: 0.01, unit: '', hint: L('low-pass resonance', 'low-pass resonance', '低通共振') },
  {
    key: 'hpf',
    group: 'filter',
    label: L('Yüksek geçiren', 'High-pass', '高通'),
    min: 10,
    max: 8000,
    def: 10,
    step: 1,
    unit: 'Hz',
    log: true,
    hint: L('high-pass cutoff; 10 = off', 'high-pass cutoff; 10 = off', '高通截止频率，10 表示关闭')
  },
  {
    key: 'flanger',
    group: 'fx',
    label: L('Flanger', 'Flanger', 'Flanger'),
    min: 0,
    max: 20,
    def: 0,
    step: 0.01,
    unit: 'ms',
    hint: L('comb delay in ms (0 = off), metallic / swooshy', 'comb delay in ms (0 = off), metallic / swooshy', '梳状滤波延迟（毫秒，0 表示关闭），产生金属感或呼啸声')
  },
  {
    key: 'flangerSweep',
    group: 'fx',
    label: L('Flanger kayması', 'Flanger sweep', 'Flanger 扫描'),
    min: -20,
    max: 20,
    def: 0,
    step: 0.1,
    unit: 'ms/s',
    hint: L('change of the comb delay per second', 'change of the comb delay per second', '梳状滤波延迟每秒的变化量')
  },
  {
    key: 'crushBits',
    group: 'fx',
    label: L('Bit', 'Bits', '位数'),
    min: 2,
    max: 16,
    def: 16,
    step: 1,
    unit: 'bit',
    hint: L('bit depth; 16 = clean, 4 = crunchy', 'bit depth; 16 = clean, 4 = crunchy', '位深，16 为清晰音质，4 带有失真颗粒感')
  },
  {
    key: 'crushRate',
    group: 'fx',
    label: L('Örnek düşür', 'Downsample', '降采样'),
    min: 1,
    max: 32,
    def: 1,
    step: 1,
    unit: '×',
    hint: L('hold every Nth sample; 1 = clean, 8 = lo-fi', 'hold every Nth sample; 1 = clean, 8 = lo-fi', '每隔 N 个采样点保留一个值，1 为清晰音质，8 为低保真')
  },
  { key: 'gain', group: 'fx', label: L('Seviye', 'Level', '电平'), min: -24, max: 12, def: 0, step: 0.1, unit: 'dB', hint: L('output level', 'output level', '输出电平') }
]

export const GROUP_LABEL = (g: SfxGroup): string =>
  ({ env: L('Zarf', 'Envelope', '包络'), pitch: L('Perde', 'Pitch', '音高'), tone: L('Dalga', 'Wave', '波形'), filter: L('Filtre', 'Filter', '滤波'), fx: L('Efekt', 'Effects', '效果') })[g]

export function defaultSfx(): SfxParams {
  const p = { wave: 'square', seed: 1 } as SfxParams
  for (const s of PARAMS) p[s.key] = s.def
  return p
}

// ---------------------------------------------------------------------------
// Rastgele sayı: tohumlu, aynı tohum aynı sesi verir

export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function normalizeSfx(v: unknown): SfxParams {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const p = defaultSfx()
  p.wave = SFX_WAVES.includes(r.wave as SfxWave) ? (r.wave as SfxWave) : 'square'
  p.seed = typeof r.seed === 'number' && Number.isFinite(r.seed) ? Math.abs(Math.round(r.seed)) % 2 ** 31 || 1 : 1
  for (const s of PARAMS) {
    const n = r[s.key]
    p[s.key] = typeof n === 'number' && Number.isFinite(n) ? clamp(n, s.min, s.max) : s.def
  }
  return p
}

export function normalizeSfxDesign(v: unknown): SfxDesign {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 80) : newId('sfx'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : L('Efekt', 'Effect', '效果'),
    kind: SFX_KINDS.includes(r.kind as SfxKind) ? (r.kind as SfxKind) : 'blip',
    params: normalizeSfx(r.params),
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export const normalizeBank = (v: unknown): SfxDesign[] => (Array.isArray(v) ? v.slice(0, MAX_SFX).map(normalizeSfxDesign) : [])

/** Sesin süresi (sn) */
export const sfxSeconds = (p: SfxParams) => Math.min(5, p.attack + p.sustain + p.decay)

// ---------------------------------------------------------------------------
// Üretim: her tür için kulağa uygun aralıklar

type R = () => number
const between = (r: R, a: number, b: number) => a + (b - a) * r()
const pick = <T>(r: R, xs: T[]): T => xs[Math.floor(r() * xs.length) % xs.length]
const chance = (r: R, p: number) => r() < p

export function generate(kind: SfxKind | 'random', seed: number): SfxParams {
  const r = rng(seed)
  const p = defaultSfx()
  p.seed = seed
  const set = (o: Partial<SfxParams>) => Object.assign(p, o)
  switch (kind) {
    case 'coin':
      set({
        wave: pick(r, ['square', 'square', 'sine', 'triangle'] as SfxWave[]),
        freq: between(r, 700, 1500),
        sustain: between(r, 0.02, 0.08),
        decay: between(r, 0.15, 0.4),
        punch: between(r, 0.3, 0.6),
        duty: between(r, 0.3, 0.5)
      })
      if (chance(r, 0.75)) set({ arpMult: pick(r, [1.335, 1.5, 1.26, 2]), arpTime: between(r, 0.04, 0.09) })
      break
    case 'laser':
      set({
        wave: pick(r, ['square', 'saw', 'saw', 'sine'] as SfxWave[]),
        freq: between(r, 500, 2000),
        slide: between(r, -6, -1.5),
        sustain: between(r, 0.04, 0.14),
        decay: between(r, 0.05, 0.25),
        duty: between(r, 0.1, 0.5),
        dutySweep: between(r, -0.5, 0.5)
      })
      if (chance(r, 0.4)) set({ minFreq: between(r, 80, 300) })
      if (chance(r, 0.3)) set({ hpf: between(r, 100, 600) })
      if (chance(r, 0.25)) set({ flanger: between(r, 0.5, 4), flangerSweep: between(r, -5, 5) })
      break
    case 'explosion':
      set({ wave: 'noise', freq: between(r, 40, 300), slide: between(r, -1.2, 0.1), sustain: between(r, 0.08, 0.3), decay: between(r, 0.4, 1.4), punch: between(r, 0.3, 0.8) })
      if (chance(r, 0.5)) set({ lpf: between(r, 600, 4000), lpfSweep: between(r, -2, 0) })
      if (chance(r, 0.3)) set({ flanger: between(r, 1, 8), flangerSweep: between(r, -6, 6) })
      if (chance(r, 0.25)) set({ repeat: between(r, 0.15, 0.4) })
      if (chance(r, 0.3)) set({ crushRate: Math.round(between(r, 2, 6)) })
      break
    case 'powerup':
      set({
        wave: pick(r, ['square', 'triangle', 'sine', 'saw'] as SfxWave[]),
        freq: between(r, 180, 500),
        slide: between(r, 0.8, 3),
        sustain: between(r, 0.15, 0.4),
        decay: between(r, 0.15, 0.45),
        duty: between(r, 0.2, 0.5)
      })
      if (chance(r, 0.5)) set({ vibDepth: between(r, 0.2, 0.8), vibSpeed: between(r, 8, 18) })
      if (chance(r, 0.5)) set({ repeat: between(r, 0.07, 0.18) })
      break
    case 'hit':
      set({
        wave: pick(r, ['square', 'saw', 'noise', 'noise'] as SfxWave[]),
        freq: between(r, 90, 500),
        slide: between(r, -4, -1),
        sustain: between(r, 0.01, 0.06),
        decay: between(r, 0.08, 0.22),
        punch: between(r, 0.2, 0.7)
      })
      if (chance(r, 0.5)) set({ hpf: between(r, 60, 400) })
      if (chance(r, 0.25)) set({ crushBits: Math.round(between(r, 5, 9)) })
      break
    case 'jump':
      set({
        wave: pick(r, ['square', 'square', 'triangle'] as SfxWave[]),
        freq: between(r, 220, 520),
        slide: between(r, 1.2, 3.2),
        sustain: between(r, 0.05, 0.15),
        decay: between(r, 0.08, 0.25),
        duty: between(r, 0.25, 0.5)
      })
      if (chance(r, 0.4)) set({ hpf: between(r, 100, 300) })
      break
    case 'blip':
      set({
        wave: pick(r, ['square', 'sine', 'triangle'] as SfxWave[]),
        freq: between(r, 500, 1600),
        sustain: between(r, 0.02, 0.06),
        decay: between(r, 0.03, 0.1),
        duty: between(r, 0.25, 0.5),
        hpf: between(r, 80, 300)
      })
      if (chance(r, 0.3)) set({ arpMult: pick(r, [1.5, 2, 0.75]), arpTime: between(r, 0.02, 0.05) })
      break
    case 'magic':
      set({
        wave: pick(r, ['sine', 'triangle', 'triangle', 'square'] as SfxWave[]),
        freq: between(r, 700, 2200),
        slide: between(r, -0.5, 1.5),
        sustain: between(r, 0.2, 0.5),
        decay: between(r, 0.4, 1.1),
        vibDepth: between(r, 0.4, 2),
        vibSpeed: between(r, 7, 16),
        flanger: between(r, 1.5, 6),
        flangerSweep: between(r, -12, 12),
        duty: 0.35
      })
      if (chance(r, 0.6)) set({ arpMult: pick(r, [1.25, 1.335, 1.5, 2]), arpTime: between(r, 0.05, 0.15) })
      if (chance(r, 0.4)) set({ repeat: between(r, 0.12, 0.3) })
      break
    case 'click':
      set({
        wave: pick(r, ['sine', 'triangle', 'square'] as SfxWave[]),
        freq: between(r, 1200, 3200),
        sustain: between(r, 0.003, 0.012),
        decay: between(r, 0.015, 0.05),
        hpf: between(r, 200, 800),
        punch: between(r, 0, 0.4),
        gain: -4
      })
      break
    case 'random':
      set({
        wave: pick(r, SFX_WAVES),
        freq: 30 * (4000 / 30) ** r(),
        slide: r() < 0.5 ? 0 : between(r, -5, 5),
        deltaSlide: r() < 0.8 ? 0 : between(r, -8, 8),
        attack: r() < 0.7 ? 0 : between(r, 0, 0.3),
        sustain: between(r, 0.02, 0.5),
        punch: r() < 0.5 ? 0 : r(),
        decay: between(r, 0.05, 1),
        vibDepth: r() < 0.7 ? 0 : between(r, 0, 2),
        vibSpeed: between(r, 1, 20),
        arpMult: r() < 0.7 ? 1 : between(r, 0.5, 2.5),
        arpTime: between(r, 0, 0.3),
        repeat: r() < 0.8 ? 0 : between(r, 0.05, 0.4),
        duty: between(r, 0.05, 0.5),
        dutySweep: r() < 0.7 ? 0 : between(r, -1, 1),
        lpf: r() < 0.6 ? 20000 : 200 * 100 ** r(),
        lpfSweep: r() < 0.7 ? 0 : between(r, -4, 4),
        resonance: r() < 0.7 ? 0 : between(r, 0, 0.8),
        hpf: r() < 0.7 ? 10 : 10 * 80 ** r(),
        flanger: r() < 0.7 ? 0 : between(r, 0, 10),
        flangerSweep: r() < 0.8 ? 0 : between(r, -10, 10)
      })
      break
  }
  return normalizeSfx(p)
}

/** Küçük değişiklik: değerler aralığının ~%amount'ı kadar oynar, dalga ve tohum aynı kalır */
export function mutate(p: SfxParams, seed: number, amount = 0.08): SfxParams {
  const r = rng(seed)
  const q = { ...p }
  for (const s of PARAMS) {
    if (s.key === 'gain' || r() < 0.4) continue
    const v = p[s.key]
    if (s.log) q[s.key] = v * 2 ** ((r() * 2 - 1) * amount * 4)
    else q[s.key] = v + (r() * 2 - 1) * amount * (s.max - s.min) * (v === s.def ? 0.25 : 1)
  }
  return normalizeSfx(q)
}

// ---------------------------------------------------------------------------
// Sentez

/** Parametrelerden mono ses (−1…1). Tümüyle belirlenimci: aynı parametre ve tohum aynı örnekleri verir. */
export function renderSfx(p: SfxParams, sr = SFX_RATE): Float32Array {
  const n = Math.max(1, Math.round(sfxSeconds(p) * sr))
  const out = new Float32Array(n)
  const rand = rng(p.seed || 1)
  let phase = 0
  let noise = rand() * 2 - 1
  // Durum değişkenli filtre (Chamberlin) ve tek kutuplu yüksek geçiren
  let low = 0
  let band = 0
  let hpIn = 0
  let hpOut = 0
  const lpOn = p.lpf < 19900 || p.lpfSweep !== 0 || p.resonance > 0
  const hpA = p.hpf > 12 ? Math.exp((-2 * Math.PI * p.hpf) / sr) : 0
  const buf = new Float32Array(Math.ceil(0.045 * sr) + 2)
  let wi = 0
  const flOn = p.flanger > 0 || p.flangerSweep !== 0
  let hold = 0
  let holdLeft = 0
  const q = 2 ** (Math.round(p.crushBits) - 1)
  const tEnd = p.attack + p.sustain
  let len = n
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const tl = p.repeat > 0 ? t % p.repeat : t
    let f = p.freq * 2 ** (p.slide * tl + 0.5 * p.deltaSlide * tl * tl)
    if (p.arpTime > 0 && tl >= p.arpTime) f *= p.arpMult
    if (p.vibDepth > 0) f *= 2 ** ((p.vibDepth * Math.sin(2 * Math.PI * p.vibSpeed * t)) / 12)
    if (f < p.minFreq && (p.slide < 0 || p.deltaSlide < 0)) {
      len = Math.max(1, i)
      break
    }
    f = Math.min(f, sr * 0.45)
    phase += f / sr
    if (phase >= 1) {
      phase -= Math.floor(phase)
      noise = rand() * 2 - 1
    }
    let s: number
    switch (p.wave) {
      case 'square': {
        const duty = clamp(p.duty + p.dutySweep * t, 0.02, 0.98)
        s = phase < duty ? 0.6 : -0.6
        break
      }
      case 'saw':
        s = 0.7 * (1 - 2 * phase)
        break
      case 'triangle':
        s = 1 - 4 * Math.abs(phase - 0.5)
        break
      case 'sine':
        s = Math.sin(2 * Math.PI * phase)
        break
      default:
        s = noise * 0.8
    }
    // Zarf
    let env: number
    if (t < p.attack) env = t / p.attack
    else if (t < tEnd) env = 1 + p.punch * (1 - (t - p.attack) / Math.max(1e-4, p.sustain))
    else env = Math.max(0, 1 - (t - tEnd) / p.decay) ** 1.5
    s *= env
    if (lpOn) {
      // Kararlılık için iki kat örneklemeyle çalışır; taşarsa sıfırlanır
      const fc = clamp(p.lpf * 2 ** (p.lpfSweep * t), 30, sr / 3.2)
      const F = 2 * Math.sin((Math.PI * fc) / (2 * sr))
      const damp = 1.9 * (1 - p.resonance) + 0.1
      for (let k = 0; k < 2; k++) {
        low += F * band
        const high = s - low - damp * band
        band += F * high
      }
      if (!Number.isFinite(low) || Math.abs(low) > 20) {
        low = 0
        band = 0
      }
      s = low
    }
    if (hpA) {
      hpOut = hpA * (hpOut + s - hpIn)
      hpIn = s
      s = hpOut
    }
    if (flOn) {
      const d = (clamp(p.flanger + p.flangerSweep * t, 0, 40) / 1000) * sr
      buf[wi] = s
      const ri = (wi - Math.round(d) + buf.length * 4) % buf.length
      s = 0.6 * s + 0.6 * buf[ri]
      wi = (wi + 1) % buf.length
    }
    if (p.crushRate > 1) {
      if (holdLeft <= 0) {
        hold = s
        holdLeft = Math.round(p.crushRate)
      }
      holdLeft--
      s = hold
    }
    if (p.crushBits < 16) s = Math.round(s * q) / q
    out[i] = s
  }
  // Seviye, yumuşak sınırlama ve tıkırtısız bitiş
  const res = len < n ? out.slice(0, len) : out
  const g = 10 ** (p.gain / 20)
  for (let i = 0; i < len; i++) res[i] = Math.tanh(res[i] * g * 0.9)
  const fade = Math.min(len, Math.round(sr * 0.004))
  for (let i = 0; i < fade; i++) res[len - 1 - i] *= i / fade
  return res
}

/** Dalga biçimi çizimi için kova başına tepe değerleri */
export function sfxPeaks(samples: Float32Array, buckets: number): Float32Array {
  const out = new Float32Array(Math.max(1, buckets))
  const per = samples.length / out.length
  for (let b = 0; b < out.length; b++) {
    let m = 0
    const a = Math.floor(b * per)
    const e = Math.min(samples.length, Math.floor((b + 1) * per) + 1)
    for (let i = a; i < e; i++) if (Math.abs(samples[i]) > m) m = Math.abs(samples[i])
    out[b] = m
  }
  return out
}

// ---------------------------------------------------------------------------
// Yapay zekâ: tarif → parametreler

export interface SfxAiRequest {
  project: import('./types').Project
  engine: import('./aiFill').AiEngine
  prompt: string
  /** Varsa: bu sesi temel al, istenen yönde değiştir */
  base?: SfxParams
}

export interface SfxAiResult {
  name: string
  kind: SfxKind
  params: SfxParams
  note: string
  usd: number
}

/** Yapay zekâya parametrelerin kısa anlatımı */
export function describeParams(p?: SfxParams): string {
  return PARAMS.map((s) => `${s.key} (${s.min}..${s.max} ${s.unit}, default ${s.def}): ${s.hint}${p ? ` = ${+p[s.key].toFixed(3)}` : ''}`).join('\n')
}
