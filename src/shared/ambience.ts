// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi Stüdyosu: yağmur, rüzgâr, ateş, deniz, dere, kuş, cırcır, damla, uğultu ve gök gürültüsü katmanları
// örnek örnek sentezlenir ve kesintisiz döngü olarak birleştirilir. Saf TypeScript (işçi, dışa aktarma ve testler).
import type { AmbKind, AmbLayer, AmbScene } from './types'
import { newId } from './design'
import { L } from './i18n'

export const AMB_KINDS: AmbKind[] = ['rain', 'wind', 'fire', 'ocean', 'stream', 'birds', 'crickets', 'drips', 'hum', 'thunder']
export const MAX_LAYERS = 8
export const MAX_SCENES = 40
export const AMB_RATE = 44100

export const AMB_LABEL = (k: AmbKind): string =>
  ({
    rain: L('Yağmur', 'Rain', '雨声'),
    wind: L('Rüzgâr', 'Wind', '风'),
    fire: L('Ateş', 'Fire', '火焰'),
    ocean: L('Deniz', 'Ocean', '海洋'),
    stream: L('Dere', 'Stream', '溪流'),
    birds: L('Kuşlar', 'Birds', '鸟鸣'),
    crickets: L('Cırcır böceği', 'Crickets', '蟋蟀'),
    drips: L('Mağara damlası', 'Cave drips', '洞穴滴水声'),
    hum: L('Uğultu / makine', 'Hum / machine', '嗡鸣 / 机器'),
    thunder: L('Gök gürültüsü', 'Thunder', '雷声')
  })[k]

export const AMB_GLYPH: Record<AmbKind, string> = {
  rain: '🌧️',
  wind: '🌬️',
  fire: '🔥',
  ocean: '🌊',
  stream: '💧',
  birds: '🐦',
  crickets: '🦗',
  drips: '🕳️',
  hum: '⚙️',
  thunder: '⛈️'
}

/** Akış grafiğinde katman rengi */
export const AMB_COLOR: Record<AmbKind, string> = {
  rain: '#5eb3ff',
  wind: '#a5b4fc',
  fire: '#ff7a3d',
  ocean: '#2dd4bf',
  stream: '#67e8f9',
  birds: '#facc15',
  crickets: '#a3e635',
  drips: '#818cf8',
  hum: '#f472b6',
  thunder: '#e2e8f0'
}

/** Katman ayarlarının yapay zekâ ve arayüz için anlamı */
export const AMB_PARAMS = [
  { key: 'gain', label: L('Seviye', 'Level', '电平'), min: -30, max: 6, def: -6, step: 0.5, hint: L('layer level in dB', 'layer level in dB', '音层电平（dB）') },
  { key: 'pan', label: L('Pan', 'Pan', '声像'), min: -1, max: 1, def: 0, step: 0.01, hint: L('stereo position, -1 left, 1 right', 'stereo position, -1 left, 1 right', '立体声位置，-1 为左，1 为右') },
  {
    key: 'density',
    label: L('Yoğunluk', 'Density', '密度'),
    min: 0,
    max: 1,
    def: 0.5,
    step: 0.01,
    hint: L(
      'how much happens: heavier rain, stronger gusts, more birds, more crackles, more frequent thunder',
      'how much happens: heavier rain, stronger gusts, more birds, more crackles, more frequent thunder',
      '控制环境声的强度或频率，如雨势、阵风、鸟鸣、噼啪声和雷声'
    )
  },
  {
    key: 'tone',
    label: L('Ton', 'Tone', '音色'),
    min: 0,
    max: 1,
    def: 0.5,
    step: 0.01,
    hint: L(
      'darker (0) to brighter (1); for hum and drips also lower to higher pitch',
      'darker (0) to brighter (1); for hum and drips also lower to higher pitch',
      '音色从暗（0）到亮（1）。对嗡鸣和滴水声，也控制音高由低到高。'
    )
  },
  {
    key: 'width',
    label: L('Genişlik', 'Width', '宽度'),
    min: 0,
    max: 1,
    def: 0.7,
    step: 0.01,
    hint: L('stereo width, 0 mono, 1 wide', 'stereo width, 0 mono, 1 wide', '立体声宽度，0 为单声道，1 为宽声场')
  }
] as const
export type AmbParamKey = (typeof AMB_PARAMS)[number]['key']

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function normalizeLayer(v: unknown): AmbLayer {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const num = (k: AmbParamKey) => {
    const s = AMB_PARAMS.find((p) => p.key === k)!
    return typeof r[k] === 'number' && Number.isFinite(r[k]) ? clamp(r[k] as number, s.min, s.max) : s.def
  }
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 80) : newId('amb'),
    kind: AMB_KINDS.includes(r.kind as AmbKind) ? (r.kind as AmbKind) : 'wind',
    gain: num('gain'),
    pan: num('pan'),
    density: num('density'),
    tone: num('tone'),
    width: num('width'),
    seed: typeof r.seed === 'number' && Number.isFinite(r.seed) ? Math.abs(Math.round(r.seed)) % 2 ** 31 || 1 : 1,
    mute: r.mute === true
  }
}

export function normalizeScene(v: unknown): AmbScene {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    id: typeof r.id === 'string' && r.id ? r.id.slice(0, 80) : newId('ambs'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : L('Ortam', 'Ambience', '环境音'),
    length: typeof r.length === 'number' && Number.isFinite(r.length) ? clamp(Math.round(r.length), 8, 60) : 20,
    master: typeof r.master === 'number' && Number.isFinite(r.master) ? clamp(r.master, -24, 6) : 0,
    layers: (Array.isArray(r.layers) ? r.layers.slice(0, MAX_LAYERS) : []).map(normalizeLayer),
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export const normalizeScenes = (v: unknown): AmbScene[] => (Array.isArray(v) ? v.slice(0, MAX_SCENES).map(normalizeScene) : [])

export function newLayer(kind: AmbKind, seed: number, patch: Partial<AmbLayer> = {}): AmbLayer {
  return normalizeLayer({ kind, seed, ...patch })
}

// ---------------------------------------------------------------------------
// Hazır sahneler

type LayerSpec = [AmbKind, Partial<AmbLayer>]
export interface AmbPreset {
  id: string
  name: string
  layers: LayerSpec[]
}
export const AMB_PRESETS: AmbPreset[] = [
  {
    id: 'rainforest',
    name: L('Yağmurlu orman', 'Rainy forest', '雨天森林'),
    layers: [
      ['rain', { gain: -8, density: 0.55, tone: 0.45 }],
      ['birds', { gain: -14, density: 0.35, tone: 0.55 }],
      ['stream', { gain: -16, density: 0.4 }]
    ]
  },
  {
    id: 'desert-night',
    name: L('Çöl gecesi', 'Desert night', '沙漠之夜'),
    layers: [
      ['wind', { gain: -10, density: 0.3, tone: 0.3 }],
      ['crickets', { gain: -16, density: 0.4, tone: 0.6 }]
    ]
  },
  {
    id: 'cave',
    name: L('Mağara', 'Cave', '洞穴'),
    layers: [
      ['drips', { gain: -4, density: 0.45, tone: 0.5 }],
      ['hum', { gain: -18, density: 0.2, tone: 0.1 }],
      ['wind', { gain: -16, density: 0.15, tone: 0.15, width: 1 }]
    ]
  },
  {
    id: 'campfire',
    name: L('Kamp ateşi', 'Campfire', '营火'),
    layers: [
      ['fire', { gain: -6, density: 0.55, tone: 0.5 }],
      ['crickets', { gain: -20, density: 0.3 }],
      ['wind', { gain: -22, density: 0.2, tone: 0.25 }]
    ]
  },
  {
    id: 'harbor',
    name: L('Sahil', 'Seaside', '海边'),
    layers: [
      ['ocean', { gain: -6, density: 0.5, tone: 0.5 }],
      ['wind', { gain: -16, density: 0.4, tone: 0.45 }],
      ['birds', { gain: -20, density: 0.15, tone: 0.3 }]
    ]
  },
  {
    id: 'storm',
    name: L('Fırtına', 'Storm', '风暴'),
    layers: [
      ['rain', { gain: -4, density: 0.9, tone: 0.55 }],
      ['wind', { gain: -8, density: 0.8, tone: 0.5 }],
      ['thunder', { gain: -4, density: 0.5 }]
    ]
  },
  {
    id: 'spaceship',
    name: L('Uzay gemisi', 'Spaceship', '飞船'),
    layers: [
      ['hum', { gain: -8, density: 0.6, tone: 0.25 }],
      ['hum', { gain: -18, density: 0.3, tone: 0.7, pan: 0.4 }],
      ['wind', { gain: -26, density: 0.1, tone: 0.8 }]
    ]
  },
  {
    id: 'meadow',
    name: L('Yaz çayırı', 'Summer meadow', '夏日草地'),
    layers: [
      ['birds', { gain: -5, density: 0.6, tone: 0.6 }],
      ['wind', { gain: -14, density: 0.25, tone: 0.55 }],
      ['crickets', { gain: -16, density: 0.2, tone: 0.8 }]
    ]
  }
]

export function presetScene(p: AmbPreset, seed: number): AmbScene {
  return normalizeScene({ name: p.name, length: 20, layers: p.layers.map(([kind, patch], i) => ({ kind, seed: seed + i * 7919, ...patch })), at: Date.now() })
}

// ---------------------------------------------------------------------------
// DSP yapı taşları

function rng(seed: number): () => number {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

class Pink {
  private b0 = 0
  private b1 = 0
  private b2 = 0
  constructor(private r: () => number) {}
  next(): number {
    const w = this.r() * 2 - 1
    this.b0 = 0.99765 * this.b0 + w * 0.099046
    this.b1 = 0.963 * this.b1 + w * 0.2965164
    this.b2 = 0.57 * this.b2 + w * 1.0526913
    return (this.b0 + this.b1 + this.b2 + w * 0.1848) * 0.22
  }
}
class Brown {
  private b = 0
  constructor(private r: () => number) {}
  next(): number {
    this.b = (this.b + 0.02 * (this.r() * 2 - 1)) / 1.02
    return this.b * 3.5
  }
}

type BqType = 'lp' | 'hp' | 'bp'
/** RBJ ikinci derece süzgeç */
class Biquad {
  private b0 = 1
  private b1 = 0
  private b2 = 0
  private a1 = 0
  private a2 = 0
  private x1 = 0
  private x2 = 0
  private y1 = 0
  private y2 = 0
  constructor(
    private sr: number,
    private type: BqType,
    f: number,
    q = Math.SQRT1_2
  ) {
    this.set(f, q)
  }
  set(f: number, q = Math.SQRT1_2): void {
    const w = (2 * Math.PI * clamp(f, 10, this.sr * 0.45)) / this.sr
    const c = Math.cos(w)
    const al = Math.sin(w) / (2 * q)
    let b0: number
    let b1: number
    let b2: number
    if (this.type === 'lp') {
      b0 = (1 - c) / 2
      b1 = 1 - c
      b2 = b0
    } else if (this.type === 'hp') {
      b0 = (1 + c) / 2
      b1 = -(1 + c)
      b2 = b0
    } else {
      b0 = al
      b1 = 0
      b2 = -al
    }
    const a0 = 1 + al
    this.b0 = b0 / a0
    this.b1 = b1 / a0
    this.b2 = b2 / a0
    this.a1 = (-2 * c) / a0
    this.a2 = (1 - al) / a0
  }
  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1
    this.x1 = x
    this.y2 = this.y1
    this.y1 = Number.isFinite(y) ? y : 0
    return this.y1
  }
}

/** Yavaş rastgele dalgalanma: 0…1, ortalama period saniyede bir yeni hedefe yumuşakça kayar */
class Drift {
  private from: number
  private to: number
  private t = 0
  private len: number
  constructor(
    private r: () => number,
    private period: number,
    private sr: number
  ) {
    this.from = r()
    this.to = r()
    this.len = Math.max(1, Math.round(period * (0.6 + 0.8 * r()) * sr))
  }
  next(): number {
    if (++this.t >= this.len) {
      this.t = 0
      this.from = this.to
      this.to = this.r()
      this.len = Math.max(1, Math.round(this.period * (0.6 + 0.8 * this.r()) * this.sr))
    }
    const k = 0.5 - 0.5 * Math.cos((Math.PI * this.t) / this.len)
    return this.from + (this.to - this.from) * k
  }
}

/** Olay zamanları: ortalama rate/sn, Poisson */
function events(r: () => number, rate: number, seconds: number): number[] {
  const out: number[] = []
  if (rate <= 0) return out
  let t = (-Math.log(1 - r()) / rate) * 0.5
  while (t < seconds && out.length < 20000) {
    out.push(t)
    t += -Math.log(1 - r()) / rate
  }
  return out
}

interface Stereo {
  l: Float32Array
  r: Float32Array
}
export interface SceneAudio extends Stereo {
  /** Katman başına döngü boyunca RMS zarfı (0…1, ENV_POINTS nokta) */
  env: { id: string; v: number[] }[]
}
export const ENV_POINTS = 240

const panGains = (p: number): [number, number] => {
  const a = ((clamp(p, -1, 1) + 1) * Math.PI) / 4
  return [Math.cos(a), Math.sin(a)]
}

// ---------------------------------------------------------------------------
// Katmanlar (her biri tam uzunlukta stereo üretir; seviye ve pan sonra uygulanır)

function renderLayer(ly: AmbLayer, n: number, sr: number): Stereo {
  const r = rng(ly.seed)
  const l = new Float32Array(n)
  const rr = new Float32Array(n)
  const secs = n / sr
  const d = ly.density
  const tone = ly.tone
  const w = ly.width
  // İki kanal için ilişkisiz gürültüler; genişlik ortak bileşenle karıştırır
  const pinkA = new Pink(rng(ly.seed + 1))
  const pinkB = new Pink(rng(ly.seed + 2))
  const pinkC = new Pink(rng(ly.seed + 3))
  const browns = [new Brown(rng(ly.seed + 4)), new Brown(rng(ly.seed + 5)), new Brown(rng(ly.seed + 6))]
  const mix = (a: number, b: number, c: number): [number, number] => [c * (1 - w) + a * w, c * (1 - w) + b * w]
  const addEvent = (start: number, len: number, pan: number, fn: (i: number, t: number) => number) => {
    const s0 = Math.floor(start * sr)
    const m = Math.min(n - s0, Math.floor(len * sr))
    const [gl, gr] = panGains(pan * w)
    for (let i = 0; i < m; i++) {
      const v = fn(i, i / sr)
      l[s0 + i] += v * gl
      rr[s0 + i] += v * gr
    }
  }
  switch (ly.kind) {
    case 'rain': {
      const hpL = new Biquad(sr, 'hp', 350)
      const hpR = new Biquad(sr, 'hp', 350)
      const lpL = new Biquad(sr, 'lp', 2500 + 7000 * tone)
      const lpR = new Biquad(sr, 'lp', 2500 + 7000 * tone)
      const swell = new Drift(r, 4, sr)
      const level = 0.25 + 0.75 * d
      for (let i = 0; i < n; i++) {
        const [a, b] = mix(pinkA.next(), pinkB.next(), pinkC.next())
        const s = level * (0.8 + 0.2 * swell.next())
        l[i] = lpL.run(hpL.run(a)) * s
        rr[i] = lpR.run(hpR.run(b)) * s
      }
      // Damlalar
      for (const t of events(r, 15 + 160 * d, secs)) {
        const f = 1800 + 4500 * r() * (0.5 + tone)
        const bp = new Biquad(sr, 'bp', f, 4)
        const amp = (0.08 + 0.3 * r() * r()) * (0.5 + d)
        const dec = 0.004 + 0.012 * r()
        addEvent(t, dec * 6, r() * 2 - 1, (_, tt) => bp.run(r() * 2 - 1) * amp * Math.exp(-tt / dec))
      }
      break
    }
    case 'wind': {
      const bpL = new Biquad(sr, 'bp', 400, 0.8)
      const bpR = new Biquad(sr, 'bp', 400, 0.8)
      const lp = new Biquad(sr, 'lp', 300)
      const gust = new Drift(r, 5, sr)
      const gust2 = new Drift(r, 2.3, sr)
      const pitchL = new Drift(r, 3.5, sr)
      const pitchR = new Drift(r, 3.9, sr)
      const base = 180 + 900 * tone
      for (let i = 0; i < n; i++) {
        if (i % 64 === 0) {
          const g = gust.next()
          bpL.set(base * (0.6 + 0.9 * pitchL.next() + 0.5 * g), 0.9 + 2 * d * g)
          bpR.set(base * (0.6 + 0.9 * pitchR.next() + 0.5 * g), 0.9 + 2 * d * g)
        } else {
          gust.next()
          pitchL.next()
          pitchR.next()
        }
        const g = gust2.next()
        const amt = 0.35 + 0.65 * (1 - d + d * g)
        const [a, b] = mix(pinkA.next(), pinkB.next(), pinkC.next())
        const low = lp.run(browns[0].next()) * (0.3 + 0.5 * d)
        l[i] = (bpL.run(a) * 1.8 + low) * amt
        rr[i] = (bpR.run(b) * 1.8 + low) * amt
      }
      break
    }
    case 'fire': {
      const lpL = new Biquad(sr, 'lp', 180 + 200 * tone)
      const lpR = new Biquad(sr, 'lp', 180 + 200 * tone)
      const hiss = new Biquad(sr, 'hp', 3000)
      const flick = new Drift(r, 0.4, sr)
      for (let i = 0; i < n; i++) {
        const [a, b] = mix(browns[0].next(), browns[1].next(), browns[2].next())
        const f = 0.6 + 0.4 * flick.next()
        const h = hiss.run(pinkA.next()) * 0.05 * (0.3 + tone)
        l[i] = lpL.run(a) * 0.9 * f + h
        rr[i] = lpR.run(b) * 0.9 * f + h
      }
      for (const t of events(r, 4 + 45 * d, secs)) {
        const big = r() < 0.12
        const hp = new Biquad(sr, 'hp', 900 + 2500 * tone * r())
        const amp = big ? 0.5 + 0.5 * r() : 0.08 + 0.2 * r()
        const dec = big ? 0.003 + 0.006 * r() : 0.0008 + 0.002 * r()
        addEvent(t, dec * 8, r() * 2 - 1, (_, tt) => hp.run(r() * 2 - 1) * amp * Math.exp(-tt / dec))
      }
      break
    }
    case 'ocean': {
      const lpL = new Biquad(sr, 'lp', 600)
      const lpR = new Biquad(sr, 'lp', 600)
      const period = 6 + 5 * (1 - d)
      const wobble = new Drift(r, period * 1.5, sr)
      for (let i = 0; i < n; i++) {
        const t = i / sr
        const ph = (2 * Math.PI * t) / period
        const sL = Math.max(0, 0.5 - 0.5 * Math.cos(ph)) ** 1.6
        const sR = Math.max(0, 0.5 - 0.5 * Math.cos(ph - 0.6 * w)) ** 1.6
        const k = 0.7 + 0.3 * wobble.next()
        if (i % 64 === 0) {
          lpL.set(250 + 3500 * tone * sL * k + 200)
          lpR.set(250 + 3500 * tone * sR * k + 200)
        }
        const [a, b] = mix(pinkA.next(), pinkB.next(), pinkC.next())
        l[i] = lpL.run(a) * (0.15 + 0.85 * sL * k) * 1.4
        rr[i] = lpR.run(b) * (0.15 + 0.85 * sR * k) * 1.4
      }
      break
    }
    case 'stream': {
      const bpL = new Biquad(sr, 'bp', 900 + 2200 * tone, 0.7)
      const bpR = new Biquad(sr, 'bp', 1000 + 2300 * tone, 0.7)
      for (let i = 0; i < n; i++) {
        const [a, b] = mix(pinkA.next(), pinkB.next(), pinkC.next())
        l[i] = bpL.run(a) * 0.7
        rr[i] = bpR.run(b) * 0.7
      }
      for (const t of events(r, 15 + 70 * d, secs)) {
        const f0 = 300 + 900 * r() * (0.6 + tone)
        const len = 0.015 + 0.04 * r()
        const amp = 0.03 + 0.07 * r()
        let ph = 0
        addEvent(t, len, r() * 2 - 1, (_, tt) => {
          ph += (2 * Math.PI * f0 * (1 + (2 * tt) / len)) / sr
          return Math.sin(ph) * amp * Math.sin((Math.PI * tt) / len)
        })
      }
      break
    }
    case 'birds': {
      for (const t of events(r, 0.12 + 1.4 * d, secs)) {
        const notes = 2 + Math.floor(r() * 5)
        const base = 2200 + 2600 * tone + 600 * (r() - 0.5)
        const pan = r() * 2 - 1
        const amp = 0.08 + 0.12 * r()
        const sweep = (r() - 0.5) * 2400
        let at = t
        for (let k = 0; k < notes; k++) {
          const len = 0.04 + 0.11 * r()
          const f0 = base * (0.85 + 0.3 * r())
          let ph = 0
          addEvent(at, len, pan, (_, tt) => {
            const x = tt / len
            ph += (2 * Math.PI * (f0 + sweep * x + 300 * Math.sin(2 * Math.PI * 40 * tt))) / sr
            return Math.sin(ph) * amp * Math.sin(Math.PI * x) ** 2
          })
          at += len + 0.02 + 0.08 * r()
        }
      }
      break
    }
    case 'crickets': {
      const count = 1 + Math.round(d * 5)
      for (let c = 0; c < count; c++) {
        const f = 3800 + 1600 * tone + 300 * (r() - 0.5)
        const every = 0.45 + 0.6 * r()
        const pulses = 2 + Math.floor(r() * 3)
        const pan = r() * 2 - 1
        const amp = 0.035 + 0.03 * r()
        for (let t = r() * every; t < secs; t += every * (0.95 + 0.1 * r()))
          for (let p = 0; p < pulses; p++) {
            let ph = 0
            addEvent(t + p * 0.033, 0.016, pan, (_, tt) => {
              ph += (2 * Math.PI * f) / sr
              return Math.sin(ph) * amp * Math.sin((Math.PI * tt) / 0.016)
            })
          }
      }
      break
    }
    case 'drips': {
      for (const t of events(r, 0.15 + 2.5 * d, secs)) {
        const f0 = 500 + 1300 * tone + 400 * r()
        const len = 0.03 + 0.05 * r()
        const amp = 0.15 + 0.25 * r()
        let ph = 0
        addEvent(t, len * 3, r() * 2 - 1, (_, tt) => {
          ph += (2 * Math.PI * f0 * (1 + 1.2 * Math.min(1, tt / len))) / sr
          return Math.sin(ph) * amp * Math.exp(-tt / (len * 0.6))
        })
      }
      // Mağara yankısı: iki geri beslemeli gecikme
      const dl = [Math.round(0.113 * sr), Math.round(0.171 * sr)]
      for (let i = 0; i < n; i++) {
        if (i >= dl[0]) l[i] += 0.45 * rr[i - dl[0]]
        if (i >= dl[1]) rr[i] += 0.42 * l[i - dl[1]]
      }
      break
    }
    case 'hum': {
      const f0 = 38 + 110 * tone
      const wob = new Drift(r, 3, sr)
      const lp = new Biquad(sr, 'lp', 220)
      const parts = [1, 0.55, 0.3 + 0.4 * d, 0.15 + 0.3 * d, 0.08 * d]
      let ph = 0
      const det = 1 + 0.004 * w
      let phR = 0
      for (let i = 0; i < n; i++) {
        const f = f0 * (1 + 0.004 * (wob.next() - 0.5))
        ph += (2 * Math.PI * f) / sr
        phR += (2 * Math.PI * f * det) / sr
        let a = 0
        let b = 0
        for (let k = 0; k < parts.length; k++) {
          a += parts[k] * Math.sin(ph * (k + 1))
          b += parts[k] * Math.sin(phR * (k + 1))
        }
        const nz = lp.run(browns[0].next()) * 0.4
        l[i] = a * 0.22 + nz
        rr[i] = b * 0.22 + nz
      }
      break
    }
    case 'thunder': {
      for (const t of events(r, 0.02 + 0.12 * d, secs)) {
        const near = r() < 0.4
        const len = 2.5 + 3 * r()
        const lp = new Biquad(sr, 'lp', near ? 500 + 400 * tone : 150 + 200 * tone)
        const crack = new Biquad(sr, 'hp', 1500)
        const rumble = new Drift(r, 0.25, sr)
        const br = new Brown(r)
        const amp = near ? 0.9 : 0.55
        const att = near ? 0.02 : 0.25
        addEvent(t, len, r() * 2 - 1, (_, tt) => {
          const env = (tt < att ? tt / att : Math.exp(-(tt - att) / (len * 0.3))) * (0.5 + 0.5 * rumble.next())
          const c = near && tt < 0.25 ? crack.run(r() * 2 - 1) * Math.exp(-tt / 0.06) * 0.6 : 0
          return (lp.run(br.next()) * 2.2 + c) * env * amp
        })
      }
      break
    }
  }
  return { l, r: rr }
}

/** Türler arası seviye dengesi: 0 dB'de yoğunluk ortadayken benzer algılanan yükseklik */
const KIND_GAIN: Record<AmbKind, number> = { rain: 1.5, wind: 1, fire: 1.5, ocean: 1, stream: 1.6, birds: 2.5, crickets: 4, drips: 2, hum: 0.8, thunder: 2 }

/** Ham katman önbelleği: yalnız seviye, pan ya da sessiz değişince katman yeniden sentezlenmez */
export type LayerCache = Map<string, Stereo>
const layerKey = (ly: AmbLayer, total: number, sr: number) => [ly.kind, ly.density, ly.tone, ly.width, ly.seed, total, sr].join('|')

/** Sahneyi kesintisiz döngü olarak üretir: sondaki taşma başa eşit güçle karıştırılır */
export function renderScene(sc: AmbScene, sr = AMB_RATE, only?: string, cache?: LayerCache): SceneAudio {
  const n = Math.round(sc.length * sr)
  const fade = Math.min(Math.round(3 * sr), Math.floor(n / 3))
  const total = n + fade
  const L0 = new Float32Array(total)
  const R0 = new Float32Array(total)
  const solo = only ? sc.layers.filter((x) => x.id === only) : sc.layers.filter((x) => !x.mute)
  const env: SceneAudio['env'] = []
  const bucket = Math.max(1, Math.floor(n / ENV_POINTS))
  const used = new Set<string>()
  for (const ly of solo) {
    const key = layerKey(ly, total, sr)
    used.add(key)
    let s = cache?.get(key)
    if (!s) {
      s = renderLayer(ly, total, sr)
      cache?.set(key, s)
    }
    const g = 10 ** (ly.gain / 20) * KIND_GAIN[ly.kind]
    const [gl, gr] = panGains(ly.pan)
    const v = Array.from({ length: ENV_POINTS }, () => 0)
    const pk = Array.from({ length: ENV_POINTS }, () => 0)
    for (let i = 0; i < total; i++) {
      const a = s.l[i] * g * gl * Math.SQRT2
      const b = s.r[i] * g * gr * Math.SQRT2
      L0[i] += a
      R0[i] += b
      // Döngüde i ≥ n olan kuyruk başa bindirilir
      const k = Math.min(ENV_POINTS - 1, Math.floor((i < n ? i : i - n) / bucket))
      v[k] += a * a + b * b
      const m = Math.max(Math.abs(a), Math.abs(b))
      if (m > pk[k]) pk[k] = m
    }
    // RMS gövde, tepe değerleri doku (damla, çıtırtı, gök gürültüsü) verir
    env.push({ id: ly.id, v: v.map((x, k) => Math.min(1, Math.sqrt(x / (2 * bucket)) * 1.6 + pk[k] * 0.45)) })
  }
  if (cache && !only)
    for (const k of cache.keys()) {
      if (cache.size <= MAX_LAYERS + 2) break
      if (!used.has(k)) cache.delete(k)
    }
  const l = L0.slice(0, n)
  const r = R0.slice(0, n)
  for (let i = 0; i < fade; i++) {
    const a = (Math.PI / 2) * (i / fade)
    l[i] = L0[i] * Math.sin(a) + L0[n + i] * Math.cos(a)
    r[i] = R0[i] * Math.sin(a) + R0[n + i] * Math.cos(a)
  }
  const m = 10 ** (sc.master / 20)
  for (let i = 0; i < n; i++) {
    l[i] = Math.tanh(l[i] * m)
    r[i] = Math.tanh(r[i] * m)
  }
  return { l, r, env }
}

export function sceneStats(a: Stereo): { peak: number; rms: number } {
  let peak = 0
  let sum = 0
  for (let i = 0; i < a.l.length; i++) {
    const x = Math.abs(a.l[i])
    const y = Math.abs(a.r[i])
    if (x > peak) peak = x
    if (y > peak) peak = y
    sum += a.l[i] * a.l[i] + a.r[i] * a.r[i]
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, 2 * a.l.length)) }
}

// ---------------------------------------------------------------------------
// Yapay zekâ

export interface AmbAiRequest {
  project: import('./types').Project
  engine: import('./aiFill').AiEngine
  prompt: string
  base?: AmbScene
}
export interface AmbAiResult {
  scene: AmbScene
  note: string
  usd: number
}

export function describeScene(sc: AmbScene): string {
  return [
    `name = ${sc.name}, length = ${sc.length}s`,
    ...sc.layers.map((l) => `- ${l.kind}: gain ${l.gain} dB, pan ${l.pan}, density ${l.density}, tone ${l.tone}, width ${l.width}${l.mute ? ' (muted)' : ''}`)
  ].join('\n')
}
