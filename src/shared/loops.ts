// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi: adım dizici desenleri (sentezlenen davullar + gamaya kilitli synth kanalları),
// gama / nota ve zamanlama hesapları, yapay zekâ önerisinin desene çevrilmesi. Ses üretimi arayüzde (Web Audio).
import type { DrumLane, DrumVoice, LoopPattern, Project, ScaleId, SynthLane, SynthNote, SynthPreset } from './types'
import type { AiEngine } from './aiFill'
import { newId } from './design'
import { L } from './i18n'

export const DRUM_VOICES: DrumVoice[] = ['kick', 'snare', 'clap', 'hat', 'openhat', 'tom', 'rim', 'shaker']
export const SYNTH_PRESETS: SynthPreset[] = ['bass', 'pluck', 'keys', 'pad', 'lead']
export const MAX_DRUMS = 10
export const MAX_SYNTHS = 4
export const MAX_LOOPS = 40

export const SCALES: Record<ScaleId, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  minorPentatonic: [0, 3, 5, 7, 10],
  majorPentatonic: [0, 2, 4, 7, 9]
}
export const SCALE_IDS = Object.keys(SCALES) as ScaleId[]
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const DRUM_LABEL = (v: DrumVoice): string =>
  ({
    kick: L('Kick', 'Kick', '底鼓'),
    snare: L('Trampet', 'Snare', '军鼓'),
    clap: L('El çırpma', 'Clap', '拍手'),
    hat: L('Hi-hat', 'Hi-hat', '踩镲'),
    openhat: L('Açık hat', 'Open hat', '开镲'),
    tom: 'Tom',
    rim: L('Rim', 'Rim', '边击'),
    shaker: L('Shaker', 'Shaker', '沙锤')
  })[v]

export const PRESET_LABEL = (p: SynthPreset): string => ({ bass: L('Bas', 'Bass', '低音'), pluck: 'Pluck', keys: L('Klavye', 'Keys', '键盘'), pad: 'Pad', lead: 'Lead' })[p]

export const SCALE_LABEL = (s: ScaleId): string =>
  ({
    minor: L('Minör', 'Minor', '小调'),
    major: L('Majör', 'Major', '大调'),
    dorian: 'Dorian',
    phrygian: L('Frigyen', 'Phrygian', '弗里吉亚调式'),
    harmonicMinor: L('Armonik minör', 'Harmonic minor', '和声小调'),
    minorPentatonic: L('Minör pentatonik', 'Minor pentatonic', '小调五声音阶'),
    majorPentatonic: L('Majör pentatonik', 'Major pentatonic', '大调五声音阶')
  })[s]

// ---------------------------------------------------------------------------
// Gama ve nota

/** Piyano rulosundaki satır sayısı: iki oktav ve üstteki kök */
export const rowsFor = (scale: ScaleId) => SCALES[scale].length * 2 + 1

/** Gama derecesi (0 = en alttaki kök) → MIDI. octave 4'te kök C ise C4 = 60. */
export function degreeToMidi(deg: number, root: number, scale: ScaleId, octave: number): number {
  const sc = SCALES[scale]
  const o = Math.floor(deg / sc.length)
  const i = ((deg % sc.length) + sc.length) % sc.length
  return 12 * (octave + 1) + root + sc[i] + 12 * o
}

export const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12)
export const noteName = (m: number) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1)

// ---------------------------------------------------------------------------
// Zaman

/** Bir adım = on altılık nota */
export const stepDur = (bpm: number) => 60 / bpm / 4

/** Adımın desen başından zamanı; swing tek adımları geciktirir (0…0.5 adım) */
export function stepTime(i: number, bpm: number, swing: number): number {
  const d = stepDur(bpm)
  return i * d + (i % 2 === 1 ? swing * d : 0)
}

export const patternSeconds = (p: Pick<LoopPattern, 'steps' | 'bpm'>) => p.steps * stepDur(p.bpm)

// ---------------------------------------------------------------------------
// Düzeltme

const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d
  return Math.min(hi, Math.max(lo, n))
}
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const rec = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>

export function normalizeDrum(v: unknown, steps: number): DrumLane {
  const d = rec(v)
  const voice = DRUM_VOICES.includes(d.voice as DrumVoice) ? (d.voice as DrumVoice) : 'kick'
  const src = arr(d.steps)
  return {
    id: str(d.id, 80) || newId('dr'),
    voice,
    steps: Array.from({ length: steps }, (_, i) => Math.round(num(src[i], 0, 0, 1) * 100) / 100),
    gain: num(d.gain, 0, -30, 6),
    pan: num(d.pan, 0, -1, 1),
    tune: Math.round(num(d.tune, 0, -12, 12)),
    decay: num(d.decay, 1, 0.3, 2),
    mute: d.mute === true
  }
}

export function normalizeSynth(v: unknown, steps: number, rows: number): SynthLane {
  const s = rec(v)
  const notes: SynthNote[] = []
  for (const raw of arr(s.notes).slice(0, 256)) {
    const n = rec(raw)
    const step = Math.round(num(n.step, -1, -1, steps))
    const deg = Math.round(num(n.deg, -1, -1, rows))
    if (step < 0 || step >= steps || deg < 0 || deg >= rows) continue
    // Aynı adım ve satırda tek nota
    if (notes.some((x) => x.step === step && x.deg === deg)) continue
    notes.push({ step, deg, len: Math.round(num(n.len, 1, 1, steps - step)), vel: Math.round(num(n.vel, 0.8, 0.1, 1) * 100) / 100 })
  }
  notes.sort((a, b) => a.step - b.step || a.deg - b.deg)
  return {
    id: str(s.id, 80) || newId('sy'),
    preset: SYNTH_PRESETS.includes(s.preset as SynthPreset) ? (s.preset as SynthPreset) : 'pluck',
    octave: Math.round(num(s.octave, 3, 1, 6)),
    notes,
    gain: num(s.gain, 0, -30, 6),
    pan: num(s.pan, 0, -1, 1),
    cutoff: num(s.cutoff, 0.6, 0, 1),
    mute: s.mute === true
  }
}

export function normalizePattern(v: unknown): LoopPattern {
  const p = rec(v)
  const steps = p.steps === 32 ? 32 : 16
  const scale = SCALE_IDS.includes(p.scale as ScaleId) ? (p.scale as ScaleId) : 'minor'
  const rows = rowsFor(scale)
  return {
    id: str(p.id, 80) || newId('loop'),
    name: str(p.name, 80) || L('Döngü', 'Loop', '循环'),
    bpm: Math.round(num(p.bpm, 120, 40, 220)),
    steps,
    swing: num(p.swing, 0, 0, 0.5),
    root: Math.round(num(p.root, 9, 0, 11)),
    scale,
    drums: arr(p.drums)
      .slice(0, MAX_DRUMS)
      .map((d) => normalizeDrum(d, steps)),
    synths: arr(p.synths)
      .slice(0, MAX_SYNTHS)
      .map((s) => normalizeSynth(s, steps, rows)),
    ...(typeof p.updatedAt === 'number' ? { updatedAt: p.updatedAt } : {})
  }
}

export const normalizeLoops = (v: unknown): LoopPattern[] => arr(v).slice(0, MAX_LOOPS).map(normalizePattern)

const hits = (steps: number, on: number[], vel = 0.8) => Array.from({ length: steps }, (_, i) => (on.includes(i) ? vel : 0))

/** Yeni desen: çalınca hemen kulağa hoş gelen bir başlangıç ritmi ve bas */
export function newPattern(name?: string, bpm = 120): LoopPattern {
  const steps = 16
  return normalizePattern({
    name: name ?? L('Yeni döngü', 'New loop', '新建循环'),
    bpm,
    steps,
    swing: 0.08,
    root: 9,
    scale: 'minor',
    drums: [
      { voice: 'kick', steps: hits(steps, [0, 6, 8, 11], 0.9) },
      { voice: 'snare', steps: hits(steps, [4, 12], 0.85) },
      { voice: 'hat', steps: Array.from({ length: steps }, (_, i) => (i % 2 === 0 ? 0.7 : 0.3)), gain: -6 },
      { voice: 'openhat', steps: hits(steps, [14], 0.6), gain: -8 },
      { voice: 'clap', steps: hits(steps, [], 0.8), gain: -4 }
    ],
    synths: [
      {
        preset: 'bass',
        octave: 2,
        cutoff: 0.45,
        notes: [
          { step: 0, deg: 0, len: 3, vel: 0.9 },
          { step: 3, deg: 0, len: 1, vel: 0.6 },
          { step: 6, deg: 7, len: 2, vel: 0.8 },
          { step: 8, deg: 5, len: 3, vel: 0.9 },
          { step: 11, deg: 5, len: 1, vel: 0.6 },
          { step: 14, deg: 4, len: 2, vel: 0.8 }
        ]
      },
      { preset: 'pluck', octave: 4, cutoff: 0.6, notes: [], gain: -4 }
    ]
  })
}

/** Gama değişince notalar aynı derecede kalır, satır dışına düşenler atılır */
export function changeScale(p: LoopPattern, scale: ScaleId): LoopPattern {
  return normalizePattern({ ...p, scale })
}

/** 16 ↔ 32 adım: 32'ye geçerken desen ikinci yarıya kopyalanır, 16'ya inerken ilk yarı kalır */
export function changeSteps(p: LoopPattern, steps: 16 | 32): LoopPattern {
  if (steps === p.steps) return p
  if (steps === 32)
    return normalizePattern({
      ...p,
      steps,
      drums: p.drums.map((d) => ({ ...d, steps: [...d.steps, ...d.steps] })),
      synths: p.synths.map((s) => ({ ...s, notes: [...s.notes, ...s.notes.map((n) => ({ ...n, step: n.step + 16 }))] }))
    })
  return normalizePattern({ ...p, steps })
}

// ---------------------------------------------------------------------------
// Yapay zekâ önerisi → desen

export interface LoopAiRequest {
  project: Project
  engine: AiEngine
  /** Tarif: "karanlık synthwave kovalamaca", "lo-fi köy akşamı"… */
  prompt: string
  steps: 16 | 32
  /** Varsa: bunu temel al ve isteğe göre değiştir */
  base?: LoopPattern
}

export interface LoopAiResult {
  pattern: LoopPattern
  note: string
  usd: number
}

export interface LoopAiDraft {
  name: string
  bpm: number
  swing: number
  root: string
  scale: string
  drums: { voice: string; pattern: string }[]
  synths: { preset: string; octave: number; notes: { step: number; length: number; degree: number; velocity: number }[] }[]
  note?: string
}

/** "x" vurgu, "o" normal, "-" hafif, "." boş */
export function parseHits(s: string, steps: number): number[] {
  const out = Array.from({ length: steps }, () => 0)
  const chars = [...s.replace(/[\s|]/g, '')]
  for (let i = 0; i < steps && i < chars.length; i++) out[i] = chars[i] === 'x' || chars[i] === 'X' ? 1 : chars[i] === 'o' || chars[i] === 'O' ? 0.75 : chars[i] === '-' ? 0.4 : 0
  return out
}

export const hitsToString = (steps: number[]) => steps.map((v) => (v >= 0.95 ? 'x' : v >= 0.6 ? 'o' : v > 0 ? '-' : '.')).join('')

export function rootIndex(s: string): number {
  const m = /^\s*([A-Ga-g])([#b♯♭]?)/.exec(s)
  if (!m) return 9
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase() as 'C']
  return (base + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0) + 12) % 12
}

export function patternFromAi(ai: LoopAiDraft, steps: 16 | 32, keep?: Pick<LoopPattern, 'id'>): LoopPattern {
  const scale = (SCALE_IDS.find((x) => x.toLowerCase() === ai.scale.replace(/[\s_-]/g, '').toLowerCase()) ?? 'minor') as ScaleId
  return normalizePattern({
    id: keep?.id,
    name: ai.name,
    bpm: ai.bpm,
    steps,
    swing: ai.swing,
    root: rootIndex(ai.root),
    scale,
    drums: ai.drums.map((d) => ({ voice: d.voice, steps: parseHits(d.pattern, steps), gain: d.voice === 'hat' || d.voice === 'shaker' ? -6 : 0 })),
    synths: ai.synths.map((s) => ({
      preset: s.preset,
      octave: s.octave,
      notes: s.notes.map((n) => ({ step: n.step, len: n.length, deg: n.degree, vel: n.velocity }))
    }))
  })
}

/** Yapay zekâya mevcut desenin kısa anlatımı */
export function describePattern(p: LoopPattern): string {
  return [
    `bpm ${p.bpm}, ${p.steps} steps (16th notes), swing ${p.swing.toFixed(2)}, key ${NOTE_NAMES[p.root]} ${p.scale}`,
    ...p.drums.map((d) => `drum ${d.voice}: ${hitsToString(d.steps)}`),
    ...p.synths.map((s) => `synth ${s.preset} (octave ${s.octave}): ${s.notes.map((n) => `${n.step}:${n.deg}x${n.len}`).join(' ') || '(empty)'}`)
  ].join('\n')
}
