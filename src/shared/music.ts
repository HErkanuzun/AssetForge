// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası: oyun müziği (giriş, ana menü, keşif, savaş, boss, gerilim, zafer, yenilgi) yerelde bestelenir ve
// sentezlenir. Besteci: gama ve akor yürüyüşü, motiften melodi, role göre düzen, ostinato, bas ve epik vurmalılar.
// Ses: yaylılar, staccato yaylılar, bakırlar, koro, piyano, arp, flüt, bas, davullar ve sinematik efektler (braam,
// yükseliş, darbe, uğultu); salon yankısı, yumuşak sınırlayıcı ve kusursuz döngü. Dosya ya da servis gerekmez.
// Saf TypeScript: işçi, dışa aktarma ve testler aynı kodu kullanır.
import { L } from './i18n'
import { NOTE_NAMES } from './loops'
import { rng } from './sfx'
import { loudness } from './audioDsp'
import type { MusicCue, MusicLayer, MusicLead, MusicMode, MusicParams, MusicRole } from './types'

export const MUSIC_RATE = 44100
export const MAX_MUSIC = 60
export const MUSIC_BARS = [4, 8, 12, 16, 24, 32]
/** Bir parçanın en uzun süresi (saniye, kuyruk hariç) */
export const MAX_MUSIC_SECONDS = 150
/** Oyun müziği yüksekliği (LUFS), proje ses denetimiyle aynı */
export const MUSIC_LUFS = -18
export const MUSIC_ROLES: MusicRole[] = ['intro', 'menu', 'explore', 'battle', 'boss', 'tension', 'victory', 'defeat']
export const MUSIC_MODES: MusicMode[] = ['minor', 'harmonic', 'dorian', 'phrygian', 'major', 'lydian', 'mixolydian']
export const MUSIC_LAYERS: MusicLayer[] = ['strings', 'ostinato', 'brass', 'choir', 'keys', 'harp', 'winds', 'bass', 'drums', 'fx']
export const MUSIC_LEADS: MusicLead[] = ['brass', 'strings', 'choir', 'winds', 'keys']
/** Aynı temadan uyarlanabilir müzik katmanları: sakin → gerilim → savaş */
export const STATE_ROLES: MusicRole[] = ['explore', 'tension', 'battle']

export const ROLE_LABEL = (r: MusicRole): string =>
  ({
    intro: L('Giriş', 'Intro', '开场'),
    menu: L('Ana menü', 'Main menu', '主菜单'),
    explore: L('Keşif', 'Exploration', '探索'),
    battle: L('Savaş', 'Battle', '战斗'),
    boss: L('Boss savaşı', 'Boss fight', 'Boss 战'),
    tension: L('Gerilim', 'Tension', '紧张'),
    victory: L('Zafer', 'Victory', '胜利'),
    defeat: L('Yenilgi', 'Defeat', '失败')
  })[r]

export const ROLE_HINT = (r: MusicRole): string =>
  ({
    intro: L('Açılış: yavaşça büyür, braam ve büyük bir vuruşla biter', 'Opening: builds slowly, ends on a braam and a big hit', '开场：缓慢铺陈，以 braam 和一声重击收尾'),
    menu: L('Sakin döngü: piyano, arp ve yumuşak yaylılar', 'Calm loop: piano, harp and soft strings', '平静的循环：钢琴、竖琴与柔和的弦乐'),
    explore: L('Gezinti döngüsü: flüt melodisi, arp ve hafif vurmalı', 'Roaming loop: flute tune, harp and light percussion', '漫游循环：长笛旋律、竖琴与轻打击乐'),
    battle: L('Epik döngü: taiko, staccato yaylılar, bakır melodi', 'Epic loop: taiko, staccato strings, brass tune', '史诗循环：太鼓、断奏弦乐、铜管旋律'),
    boss: L('Ağır döngü: koro, braam, hızlı davullar', 'Heavy loop: choir, braams, fast drums', '厚重循环：合唱、braam、快速鼓点'),
    tension: L('Gizlilik / gerilim: nabız gibi bas, alçak uğultu', 'Stealth / tension: pulsing bass, low drone', '潜行 / 紧张：脉动低音、低沉嗡鸣'),
    victory: L('Kısa zafer fanfarı (döngü değil)', 'Short victory fanfare (not looped)', '简短胜利号角（不循环）'),
    defeat: L('Kısa yenilgi kapanışı (döngü değil)', 'Short defeat cue (not looped)', '简短失败收尾（不循环）')
  })[r]

export const ROLE_GLYPH: Record<MusicRole, string> = { intro: '🎬', menu: '🏰', explore: '🧭', battle: '⚔️', boss: '🐉', tension: '🕯️', victory: '🏆', defeat: '🥀' }

export const MODE_LABEL = (m: MusicMode): string =>
  ({
    minor: L('Minör', 'Minor', '小调'),
    harmonic: L('Armonik minör', 'Harmonic minor', '和声小调'),
    dorian: 'Dorian',
    phrygian: 'Phrygian',
    major: L('Majör', 'Major', '大调'),
    lydian: 'Lydian',
    mixolydian: 'Mixolydian'
  })[m]

export const LAYER_LABEL = (l: MusicLayer): string =>
  ({
    strings: L('Yaylılar', 'Strings', '弦乐'),
    ostinato: L('Ostinato', 'Ostinato', '固定音型'),
    brass: L('Bakırlar', 'Brass', '铜管'),
    choir: L('Koro', 'Choir', '合唱'),
    keys: L('Piyano', 'Piano', '钢琴'),
    harp: L('Arp', 'Harp', '竖琴'),
    winds: L('Flüt', 'Flute', '长笛'),
    bass: L('Bas', 'Bass', '低音'),
    drums: L('Davullar', 'Drums', '鼓'),
    fx: L('Sinematik', 'Cinematic', '电影音效')
  })[l]

export const LAYER_COLOR: Record<MusicLayer, string> = {
  strings: '#60a5fa',
  ostinato: '#22d3ee',
  brass: '#fbbf24',
  choir: '#c084fc',
  keys: '#e5e7eb',
  harp: '#34d399',
  winds: '#a3e635',
  bass: '#f87171',
  drums: '#fb923c',
  fx: '#f472b6'
}

export const MODE_STEPS: Record<MusicMode, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10]
}

/** Gamaya göre akor yürüyüşleri (derece: 0 = I/i … 6 = VII) */
const PROG: Record<MusicMode, number[][]> = {
  minor: [
    [0, 5, 2, 6],
    [0, 5, 3, 4],
    [0, 3, 5, 6],
    [0, 6, 5, 6],
    [0, 2, 6, 3],
    [0, 3, 0, 5]
  ],
  harmonic: [
    [0, 5, 3, 4],
    [0, 3, 4, 4],
    [0, 5, 0, 4],
    [0, 3, 5, 4]
  ],
  dorian: [
    [0, 3, 0, 6],
    [0, 3, 6, 0],
    [0, 6, 3, 4],
    [0, 2, 3, 6]
  ],
  phrygian: [
    [0, 1, 0, 6],
    [0, 1, 6, 0],
    [0, 5, 1, 0],
    [0, 6, 1, 0]
  ],
  major: [
    [0, 4, 5, 3],
    [0, 3, 4, 4],
    [5, 3, 0, 4],
    [0, 5, 3, 4],
    [0, 3, 0, 4],
    [0, 2, 3, 4]
  ],
  lydian: [
    [0, 1, 0, 1],
    [0, 1, 4, 0],
    [0, 1, 5, 4],
    [0, 4, 1, 0]
  ],
  mixolydian: [
    [0, 6, 3, 0],
    [0, 6, 3, 3],
    [0, 3, 6, 0],
    [0, 4, 6, 3]
  ]
}

type Feel = 'build' | 'calm' | 'drive' | 'dark' | 'stinger'
interface RoleSpec {
  bpm: number
  bars: number
  root: number
  mode: MusicMode
  modes: MusicMode[]
  loop: boolean
  chordBars: 1 | 2
  lead: MusicLead
  melody: number
  intensity: number
  reverb: number
  progression: number
  feel: Feel
  levels: Record<MusicLayer, number>
}

const lv = (o: Partial<Record<MusicLayer, number>>): Record<MusicLayer, number> => Object.fromEntries(MUSIC_LAYERS.map((k) => [k, o[k] ?? 0])) as Record<MusicLayer, number>

export const ROLE_SPEC: Record<MusicRole, RoleSpec> = {
  intro: {
    bpm: 72,
    bars: 16,
    root: 2,
    mode: 'minor',
    modes: ['minor', 'harmonic', 'dorian', 'phrygian'],
    loop: false,
    chordBars: 2,
    lead: 'brass',
    melody: 0.5,
    intensity: 0.9,
    reverb: 0.7,
    progression: 0,
    feel: 'build',
    levels: lv({ strings: 0.8, ostinato: 0.55, brass: 0.85, choir: 0.7, bass: 0.75, drums: 0.9, fx: 0.85 })
  },
  menu: {
    bpm: 76,
    bars: 16,
    root: 4,
    mode: 'minor',
    modes: ['minor', 'dorian', 'major', 'lydian'],
    loop: true,
    chordBars: 2,
    lead: 'keys',
    melody: 0.45,
    intensity: 0.35,
    reverb: 0.65,
    progression: 2,
    feel: 'calm',
    levels: lv({ strings: 0.65, choir: 0.35, keys: 0.8, harp: 0.55, winds: 0.35, bass: 0.45 })
  },
  explore: {
    bpm: 92,
    bars: 16,
    root: 2,
    mode: 'dorian',
    modes: ['dorian', 'major', 'lydian', 'mixolydian', 'minor'],
    loop: true,
    chordBars: 2,
    lead: 'winds',
    melody: 0.5,
    intensity: 0.45,
    reverb: 0.55,
    progression: 0,
    feel: 'calm',
    levels: lv({ strings: 0.6, ostinato: 0.4, harp: 0.7, winds: 0.8, bass: 0.5, drums: 0.5 })
  },
  battle: {
    bpm: 150,
    bars: 16,
    root: 2,
    mode: 'minor',
    modes: ['minor', 'harmonic', 'phrygian', 'dorian'],
    loop: true,
    chordBars: 1,
    lead: 'brass',
    melody: 0.6,
    intensity: 0.9,
    reverb: 0.45,
    progression: 0,
    feel: 'drive',
    levels: lv({ strings: 0.6, ostinato: 0.85, brass: 0.95, choir: 0.5, winds: 0.3, bass: 0.75, drums: 0.95, fx: 0.55 })
  },
  boss: {
    bpm: 160,
    bars: 16,
    root: 1,
    mode: 'harmonic',
    modes: ['harmonic', 'phrygian', 'minor'],
    loop: true,
    chordBars: 1,
    lead: 'choir',
    melody: 0.55,
    intensity: 1,
    reverb: 0.5,
    progression: 0,
    feel: 'drive',
    levels: lv({ strings: 0.65, ostinato: 0.9, brass: 0.85, choir: 0.85, bass: 0.9, drums: 1, fx: 0.8 })
  },
  tension: {
    bpm: 100,
    bars: 16,
    root: 4,
    mode: 'phrygian',
    modes: ['phrygian', 'minor', 'harmonic'],
    loop: true,
    chordBars: 2,
    lead: 'strings',
    melody: 0.2,
    intensity: 0.55,
    reverb: 0.6,
    progression: 0,
    feel: 'dark',
    levels: lv({ strings: 0.7, ostinato: 0.8, choir: 0.3, bass: 0.7, drums: 0.7, fx: 0.65 })
  },
  victory: {
    bpm: 116,
    bars: 4,
    root: 10,
    mode: 'major',
    modes: ['major', 'mixolydian', 'lydian'],
    loop: false,
    chordBars: 1,
    lead: 'brass',
    melody: 0.8,
    intensity: 0.85,
    reverb: 0.55,
    progression: 1,
    feel: 'stinger',
    levels: lv({ strings: 0.7, ostinato: 0.4, brass: 0.95, choir: 0.4, harp: 0.5, winds: 0.4, bass: 0.6, drums: 0.8 })
  },
  defeat: {
    bpm: 62,
    bars: 4,
    root: 2,
    mode: 'minor',
    modes: ['minor', 'dorian', 'harmonic'],
    loop: false,
    chordBars: 1,
    lead: 'keys',
    melody: 0.5,
    intensity: 0.35,
    reverb: 0.7,
    progression: 2,
    feel: 'stinger',
    levels: lv({ strings: 0.75, choir: 0.35, keys: 0.8, bass: 0.5, drums: 0.3, fx: 0.3 })
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const r2 = (v: number) => Math.round(v * 100) / 100
const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def)
const md7 = (d: number) => ((d % 7) + 7) % 7

/** Derecenin köke uzaklığı (yarım ses; oktav geçişleri dahil) */
export function degSemis(mode: MusicMode, d: number): number {
  return MODE_STEPS[mode][md7(d)] + 12 * Math.floor(d / 7)
}

/** Akorun perde sınıfları (0..11): kök, üçlü, beşli (+ istenirse ikili) */
export function chordPcs(mode: MusicMode, root: number, degree: number, add2 = false): number[] {
  const ds = add2 ? [degree, degree + 1, degree + 2, degree + 4] : [degree, degree + 2, degree + 4]
  return ds.map((d) => (((root + degSemis(mode, d)) % 12) + 12) % 12)
}

const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
/** Gamanın majör karşılığı (dorian → 2 aşağı …); bemollü tonlarda nota adları bemolle yazılır */
const PARENT: Record<MusicMode, number> = { major: 0, dorian: 2, phrygian: 4, lydian: 5, mixolydian: 7, minor: 9, harmonic: 9 }
export function noteNameIn(mode: MusicMode, root: number, pc: number): string {
  const parent = (((root - PARENT[mode]) % 12) + 12) % 12
  return ([5, 10, 3, 8, 1, 6].includes(parent) ? FLAT_NAMES : NOTE_NAMES)[((pc % 12) + 12) % 12]
}

export function chordName(mode: MusicMode, root: number, degree: number): string {
  const a = degSemis(mode, degree)
  const third = degSemis(mode, degree + 2) - a
  const fifth = degSemis(mode, degree + 4) - a
  const q = third === 3 ? (fifth === 6 ? '°' : 'm') : fifth === 8 ? '+' : ''
  return noteNameIn(mode, root, root + a) + q
}

/** Tonun adı: "D minör", "Bb majör" */
export const keyName = (mode: MusicMode, root: number): string => `${noteNameIn(mode, root, root)} ${MODE_LABEL(mode).toLowerCase()}`

export const progressionsFor = (mode: MusicMode): number[][] => PROG[mode]

export function progressionLabel(mode: MusicMode, root: number, idx: number): string {
  const list = PROG[mode]
  return list[((idx % list.length) + list.length) % list.length].map((d) => chordName(mode, root, d)).join(' – ')
}

export const musicSeconds = (p: Pick<MusicParams, 'bars' | 'bpm'>) => (p.bars * 4 * 60) / p.bpm

export function defaultMusic(role: MusicRole = 'battle', seed = 1): MusicParams {
  const s = ROLE_SPEC[role]
  return {
    role,
    seed,
    root: s.root,
    mode: s.mode,
    bpm: s.bpm,
    bars: s.bars,
    loop: s.loop,
    intensity: s.intensity,
    progression: s.progression,
    chordBars: s.chordBars,
    lead: s.lead,
    melody: s.melody,
    reverb: s.reverb,
    levels: { ...s.levels }
  }
}

export function normalizeMusic(v: unknown): MusicParams {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const role = MUSIC_ROLES.includes(o.role as MusicRole) ? (o.role as MusicRole) : 'battle'
  const d = defaultMusic(role)
  const mode = MUSIC_MODES.includes(o.mode as MusicMode) ? (o.mode as MusicMode) : d.mode
  const lvIn = (o.levels && typeof o.levels === 'object' ? o.levels : {}) as Record<string, unknown>
  const levels = Object.fromEntries(MUSIC_LAYERS.map((k) => [k, r2(num(lvIn[k], 0, 1, d.levels[k]))])) as Record<MusicLayer, number>
  const bpm = Math.round(num(o.bpm, 50, 180, d.bpm))
  const want = typeof o.bars === 'number' && Number.isFinite(o.bars) ? o.bars : d.bars
  // En yakın ölçü sayısı; çok uzun olursa sığan en uzun
  let bars = MUSIC_BARS.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), MUSIC_BARS[0])
  while (bars > MUSIC_BARS[0] && musicSeconds({ bars, bpm }) > MAX_MUSIC_SECONDS) bars = MUSIC_BARS[MUSIC_BARS.indexOf(bars) - 1]
  const plen = PROG[mode].length
  return {
    role,
    seed: Math.round(num(o.seed, 1, 2 ** 31 - 1, d.seed)),
    root: Math.round(num(o.root, 0, 11, d.root)),
    mode,
    bpm,
    bars,
    loop: typeof o.loop === 'boolean' ? o.loop : d.loop,
    intensity: r2(num(o.intensity, 0, 1, d.intensity)),
    progression: Math.round(num(o.progression, 0, 999, d.progression)) % plen,
    chordBars: o.chordBars === 1 || o.chordBars === 2 ? o.chordBars : d.chordBars,
    lead: MUSIC_LEADS.includes(o.lead as MusicLead) ? (o.lead as MusicLead) : d.lead,
    melody: r2(num(o.melody, 0, 1, d.melody)),
    reverb: r2(num(o.reverb, 0, 1, d.reverb)),
    levels
  }
}

export function normalizeMusicCue(v: unknown): MusicCue {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    id: typeof o.id === 'string' && o.id ? o.id.slice(0, 40) : `mus_${Math.random().toString(36).slice(2, 10)}`,
    name: (typeof o.name === 'string' ? o.name : '').slice(0, 60) || L('Müzik', 'Music', '音乐'),
    params: normalizeMusic(o.params),
    at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0
  }
}

export const normalizeMusicBank = (v: unknown): MusicCue[] => (Array.isArray(v) ? v.slice(0, MAX_MUSIC).map(normalizeMusicCue) : [])

/** Rol hazır ayarı: rolün temposu, tonu, gaması ve katmanları; melodiyi tohum belirler */
export const fromRole = (role: MusicRole, seed: number): MusicParams => defaultMusic(role, seed)

/** Aynı temanın başka bir katmanı (uyarlanabilir müzik): ton, gama, tempo, akorlar ve melodi aynı kalır */
export function themeVariant(p: MusicParams, role: MusicRole): MusicParams {
  const s = ROLE_SPEC[role]
  return normalizeMusic({ ...p, role, loop: true, intensity: s.intensity, lead: s.lead, melody: s.melody, levels: { ...s.levels } })
}

export function randomMusic(seed: number): MusicParams {
  const r = rng(seed * 977 + 13)
  const role = MUSIC_ROLES[Math.floor(r() * MUSIC_ROLES.length)]
  const s = ROLE_SPEC[role]
  const mode = s.modes[Math.floor(r() * s.modes.length)]
  const levels = Object.fromEntries(MUSIC_LAYERS.map((k) => [k, s.levels[k] > 0 ? clamp(s.levels[k] + (r() - 0.5) * 0.3, 0.15, 1) : 0])) as Record<MusicLayer, number>
  return normalizeMusic({
    ...s,
    role,
    seed,
    mode,
    root: Math.floor(r() * 12),
    bpm: s.bpm * (0.9 + r() * 0.2),
    progression: Math.floor(r() * PROG[mode].length),
    intensity: clamp(s.intensity + (r() - 0.5) * 0.3, 0.2, 1),
    melody: clamp(s.melody + (r() - 0.5) * 0.3, 0.15, 1),
    reverb: clamp(s.reverb + (r() - 0.5) * 0.2, 0.2, 0.9),
    levels
  })
}

// ---------------------------------------------------------------------------
// Beste

export interface MusicNote {
  layer: MusicLayer
  /** 'pad' | 'lead' | 'stab' | 'swell' | 'stacc' | 'sus' | 'spic' | 'pizz' | 'dbl' | 'hit' | davul / efekt türü */
  kind: string
  /** Başlangıç ve süre (vuruş) */
  t: number
  d: number
  /** MIDI nota */
  m: number
  /** 0..1 */
  v: number
  /** -1..1 */
  pan?: number
}

export interface MusicBar {
  chord: number
  name: string
  /** Rol ve yoğunlukla ölçeklenmiş enerji (0..1) */
  energy: number
  section: 'A' | 'B' | 'build' | 'end'
}

export interface MusicScore {
  beats: number
  bars: MusicBar[]
  notes: MusicNote[]
}

const LEAD_REG: Record<MusicLead, number> = { brass: 62, strings: 69, choir: 64, winds: 74, keys: 69 }

// Melodi ritimleri: 16 adımlık bir melodi ölçüsünde [başlangıç, süre]
const CALM_RHYTHMS: [number, number][][] = [
  [
    [0, 6],
    [6, 2],
    [8, 8]
  ],
  [
    [0, 4],
    [4, 4],
    [8, 4],
    [12, 4]
  ],
  [
    [0, 8],
    [8, 4],
    [12, 4]
  ],
  [
    [0, 2],
    [2, 2],
    [4, 4],
    [8, 8]
  ],
  [
    [0, 6],
    [6, 6],
    [12, 4]
  ]
]
const DRIVE_RHYTHMS: [number, number][][] = [
  [
    [0, 6],
    [6, 2],
    [8, 6],
    [14, 2]
  ],
  [
    [0, 3],
    [3, 3],
    [6, 2],
    [8, 8]
  ],
  [
    [0, 4],
    [4, 2],
    [6, 2],
    [8, 4],
    [12, 4]
  ],
  [
    [0, 2],
    [2, 2],
    [4, 2],
    [6, 2],
    [8, 8]
  ],
  [
    [0, 8],
    [8, 6],
    [14, 2]
  ],
  [
    [0, 6],
    [6, 6],
    [12, 2],
    [14, 2]
  ]
]
const CADENCE: [number, number][] = [
  [0, 4],
  [4, 12]
]

/** Kök + akor tonlarından sıkı bir dizilim; önceki dizilime en az hareketle */
function voicing(pcs: number[], lo: number, hi: number, count: number, prev: number[] | null): number[] {
  const cands: number[] = []
  for (let m = lo; m <= hi; m++) if (pcs.includes(m % 12)) cands.push(m)
  let best = cands.slice(0, count)
  let cost = Infinity
  const center = (lo + hi) / 2
  for (let i = 0; i + count <= cands.length; i++) {
    const v = cands.slice(i, i + count)
    const c = prev && prev.length === count ? v.reduce((s, m, j) => s + Math.abs(m - prev[j]), 0) : Math.abs(v.reduce((s, m) => s + m, 0) / count - center)
    if (c < cost) {
      cost = c
      best = v
    }
  }
  return best
}

const lowRoot = (root: number, mode: MusicMode, degree: number, lo: number) => lo + ((((root + degSemis(mode, degree) - lo) % 12) + 12) % 12)

export function composeMusic(p: MusicParams): MusicScore {
  const spec = ROLE_SPEC[p.role]
  const feel = spec.feel
  const prog = PROG[p.mode][p.progression % PROG[p.mode].length]
  const cb = p.chordBars === 2 && p.bars >= 8 ? 2 : 1
  const scale = 0.4 + 0.6 * p.intensity
  const bars: MusicBar[] = []
  for (let b = 0; b < p.bars; b++) {
    const end = !p.loop && b === p.bars - 1
    const chord = end ? 0 : prog[Math.floor(b / cb) % prog.length]
    let section: MusicBar['section']
    let e: number
    if (feel === 'build') {
      section = end ? 'end' : 'build'
      e = end ? 1 : 0.2 + 0.8 * (b / Math.max(1, p.bars - 1)) ** 1.15
    } else if (feel === 'stinger') {
      section = end ? 'end' : 'A'
      e = 1
    } else {
      section = end ? 'end' : p.bars >= 8 && b >= p.bars / 2 ? 'B' : 'A'
      e = section === 'A' ? 0.72 : 1
    }
    bars.push({ chord, name: chordName(p.mode, p.root, chord), energy: Math.round(e * scale * 1000) / 1000, section })
  }
  const beats = p.bars * 4
  const notes: MusicNote[] = []
  const on = (l: MusicLayer) => p.levels[l] > 0
  const stream = (k: number) => rng(((p.seed * 2654435761) ^ (k * 40503)) >>> 0 || k)
  // İnsanlaştırma her katmanda ayrı akıştan: bir katmanı açıp kapatmak ötekileri değiştirmez
  const hums = new Map(MUSIC_LAYERS.map((l, i) => [l, stream(100 + i)]))
  const add = (n: MusicNote, jitter = true) => {
    const hum = hums.get(n.layer)!
    if (jitter && n.layer !== 'drums' && n.layer !== 'ostinato' && n.layer !== 'fx') {
      n.t = Math.max(0, n.t + (hum() - 0.5) * 0.02)
      n.v = clamp(n.v + (hum() - 0.5) * 0.08, 0.05, 1)
    }
    notes.push(n)
  }

  // Akor bölümleri: akor değişince ya da akor süresi dolunca yeni bölüm
  const segs: { b0: number; n: number; chord: number }[] = []
  bars.forEach((bar, b) => {
    const last = segs[segs.length - 1]
    if (!last || b % cb === 0 || bar.chord !== last.chord || bar.section === 'end') segs.push({ b0: b, n: 1, chord: bar.chord })
    else last.n++
  })
  const pcsOf = (deg: number) => chordPcs(p.mode, p.root, deg, feel === 'dark')
  const isEnd = (b: number) => bars[b].section === 'end'
  const ring = (b: number, d: number) => (isEnd(b) ? d + 4 : d)

  // Yaylılar: akor yatağı
  if (on('strings')) {
    let prev: number[] | null = null
    for (const s of segs) {
      const e = bars[s.b0].energy
      const v = voicing(pcsOf(s.chord), 50, 76, 4, prev)
      prev = v
      for (const m of v) add({ layer: 'strings', kind: 'pad', t: s.b0 * 4, d: ring(s.b0, s.n * 4 + 0.08), m, v: 0.45 + 0.45 * e })
    }
  }

  // Bas
  if (on('bass')) {
    for (const s of segs) {
      const e = bars[s.b0].energy
      const m = lowRoot(p.root, p.mode, s.chord, 36)
      const pulse = !isEnd(s.b0) && ((feel === 'drive' && e >= 0.5) || feel === 'dark')
      if (!pulse) {
        add({ layer: 'bass', kind: 'sus', t: s.b0 * 4, d: ring(s.b0, s.n * 4 + 0.05), m, v: 0.6 + 0.3 * e })
        continue
      }
      for (let i = 0; i < s.n * 8; i++) {
        const oct = feel === 'drive' && i % 4 === 2 ? 12 : 0
        add({ layer: 'bass', kind: 'stacc', t: s.b0 * 4 + i * 0.5, d: 0.42, m: m + oct, v: (i % 2 === 0 ? 0.85 : 0.65) * (0.7 + 0.3 * e) }, false)
      }
    }
  }

  // Ostinato (staccato yaylılar) ya da sakin rollerde pizzicato
  if (on('ostinato')) {
    for (let b = 0; b < bars.length; b++) {
      const bar = bars[b]
      if (bar.section === 'end') continue
      const e = bar.energy
      const calm = feel === 'calm' || feel === 'stinger'
      if (e < (calm ? 0.2 : 0.35)) continue
      const r3 = lowRoot(p.root, p.mode, bar.chord, 48)
      const fifth = r3 + degSemis(p.mode, bar.chord + 4) - degSemis(p.mode, bar.chord)
      let steps: number[]
      let seq: number[]
      if (calm) {
        steps = [0, 2, 4, 6, 8, 10, 12, 14]
        seq = [r3, fifth, r3 + 12, fifth]
      } else if (feel === 'dark') {
        steps = [0, 3, 6, 8, 11, 14]
        seq = [r3 - 12, r3 - 12, r3, r3 - 12, r3 - 12, fifth - 12]
      } else if (e >= 0.85) {
        steps = Array.from({ length: 16 }, (_, i) => i)
        seq = [r3, r3, r3 + 12, r3, fifth, r3, r3 + 12, fifth]
      } else if (e >= 0.6) {
        steps = [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]
        seq = [r3, r3, r3, r3 + 12, r3, r3, fifth, r3, r3, r3 + 12, fifth, r3]
      } else {
        steps = [0, 2, 4, 6, 8, 10, 12, 14]
        seq = [r3, r3 + 12, fifth, r3 + 12]
      }
      steps.forEach((st, i) =>
        add({ layer: 'ostinato', kind: calm ? 'pizz' : 'spic', t: b * 4 + st * 0.25, d: calm ? 0.5 : 0.2, m: seq[i % seq.length], v: (st % 4 === 0 ? 0.95 : 0.68) * (0.65 + 0.35 * e) }, false)
      )
    }
  }

  // Melodi
  const mel = melodyNotes(p, bars, stream(1))
  for (const n of mel) add(n)
  // Bakırlar melodide değilse: vuruşlar / kabaran akorlar
  if (on('brass') && p.lead !== 'brass') {
    let prev: number[] | null = null
    for (const s of segs) {
      const e = bars[s.b0].energy
      const pcs = chordPcs(p.mode, p.root, s.chord).filter((_, i) => i !== 1)
      if ((feel === 'drive' || feel === 'dark') && e >= 0.8 && !isEnd(s.b0)) {
        for (let b = s.b0; b < s.b0 + s.n; b++) {
          const v = voicing(pcs, 43, 62, 3, prev)
          prev = v
          for (const m of v) {
            add({ layer: 'brass', kind: 'stab', t: b * 4, d: 1.2, m, v: 0.85 })
            add({ layer: 'brass', kind: 'stab', t: b * 4 + 2.5, d: 0.6, m, v: 0.7 })
          }
        }
      } else if ((feel === 'build' && e >= 0.55) || feel === 'stinger' || isEnd(s.b0)) {
        const v = voicing(chordPcs(p.mode, p.root, s.chord), 48, 67, 3, prev)
        prev = v
        for (const m of v) add({ layer: 'brass', kind: 'swell', t: s.b0 * 4, d: ring(s.b0, s.n * 4), m, v: 0.55 + 0.35 * e })
      }
    }
  }

  // Koro: melodi koroda değilse akor yatağı; boss'ta alçak erkek korosu
  if (on('choir')) {
    let prev: number[] | null = null
    for (const s of segs) {
      const e = bars[s.b0].energy
      if (p.lead === 'choir') {
        if (e >= 0.85)
          for (const m of voicing(
            chordPcs(p.mode, p.root, s.chord).filter((_, i) => i !== 1),
            43,
            57,
            2,
            null
          ))
            add({ layer: 'choir', kind: 'pad', t: s.b0 * 4, d: ring(s.b0, s.n * 4), m, v: 0.6 })
        continue
      }
      if (e < (feel === 'calm' ? 0.25 : 0.5)) continue
      const v = voicing(chordPcs(p.mode, p.root, s.chord), 55, 74, 3, prev)
      prev = v
      for (const m of v) add({ layer: 'choir', kind: 'pad', t: s.b0 * 4, d: ring(s.b0, s.n * 4 + 0.08), m, v: 0.45 + 0.4 * e })
    }
  }

  // Piyano: sakin rollerde kırık akor eşliği; hızlı rollerde alçak oktav vuruşları
  if (on('keys')) {
    let prev: number[] | null = null
    for (let b = 0; b < bars.length; b++) {
      const bar = bars[b]
      const pcs = chordPcs(p.mode, p.root, bar.chord)
      if (bar.section === 'end') {
        const v = voicing(pcs, 48, 67, 4, prev)
        add({ layer: 'keys', kind: 'pad', t: b * 4, d: 6, m: lowRoot(p.root, p.mode, bar.chord, 36), v: 0.7 })
        for (const m of v) add({ layer: 'keys', kind: 'pad', t: b * 4, d: 6, m, v: 0.6 })
        continue
      }
      if (feel === 'drive' || feel === 'build') {
        if (bar.energy < 0.7) continue
        const m = lowRoot(p.root, p.mode, bar.chord, 36)
        add({ layer: 'keys', kind: 'hit', t: b * 4, d: 2, m, v: 0.85 })
        add({ layer: 'keys', kind: 'hit', t: b * 4, d: 2, m: m + 12, v: 0.75 })
        continue
      }
      const v = voicing(pcs, 48, 67, 4, prev)
      prev = v
      const arp = [v[0], v[1], v[2], v[3], v[2], v[1], v[2], v[3]]
      arp.forEach((m, i) => add({ layer: 'keys', kind: 'arp', t: b * 4 + i * 0.5, d: 1.4, m, v: (i % 4 === 0 ? 0.55 : 0.42) * (0.7 + 0.3 * bar.energy) }))
    }
  }

  // Arp: iki oktav yukarı-aşağı arpej; kapanışta tarama akor
  if (on('harp')) {
    for (let b = 0; b < bars.length; b++) {
      const bar = bars[b]
      const pcs = chordPcs(p.mode, p.root, bar.chord)
      const asc: number[] = []
      for (let m = 55; m <= 84; m++) if (pcs.includes(m % 12)) asc.push(m)
      if (bar.section === 'end') {
        asc.slice(0, 7).forEach((m, k) => add({ layer: 'harp', kind: 'pluck', t: b * 4 + k * 0.08, d: 4, m, v: 0.6 }))
        continue
      }
      const fast = p.bpm < 84
      const n = fast ? 16 : 8
      const path = [...asc.slice(0, 6), ...asc.slice(1, 5).reverse()]
      for (let i = 0; i < n; i++) add({ layer: 'harp', kind: 'pluck', t: b * 4 + i * (4 / n), d: 2, m: path[i % path.length], v: (i === 0 ? 0.65 : 0.48) * (0.7 + 0.3 * bar.energy) })
    }
  }

  // Flüt melodide değilse: enerjik bölümlerde melodiyi oktav üstten ikiler, sakin rollerde uzun üçlüler
  if (on('winds') && p.lead !== 'winds') {
    if (feel === 'calm') {
      for (const s of segs) {
        const third = chordPcs(p.mode, p.root, s.chord)[1]
        const m = 67 + ((third - 67 + 120) % 12)
        add({ layer: 'winds', kind: 'pad', t: s.b0 * 4, d: s.n * 4, m, v: 0.4 })
      }
    } else {
      for (const n of mel) {
        const bar = bars[Math.min(bars.length - 1, Math.floor(n.t / 4))]
        if (bar.energy >= 0.85 && n.kind === 'lead' && n.m + 12 <= 93) add({ layer: 'winds', kind: 'dbl', t: n.t, d: n.d, m: n.m + 12, v: n.v * 0.6 }, false)
      }
    }
  }

  if (on('drums')) drumNotes(p, bars, feel, stream(2)).forEach((n) => add(n, false))
  if (on('fx')) fxNotes(p, bars, feel).forEach((n) => add(n, false))

  for (const n of notes) {
    // Döngüde bitişi aşan sesler kuyrukla başa sarar; döngü olmayan parçada kapanış çalabilir
    if (n.t >= beats) n.t = beats - 0.01
  }
  notes.sort((a, b) => a.t - b.t || a.m - b.m)
  return { beats, bars, notes }
}

function melodyNotes(p: MusicParams, bars: MusicBar[], r: () => number): MusicNote[] {
  if (p.melody < 0.05 || p.levels[p.lead] <= 0) return []
  const feel = ROLE_SPEC[p.role].feel
  const half = p.bpm >= 118
  const unit = half ? 0.5 : 0.25
  const mbar = 16 * unit
  const count = Math.floor((p.bars * 4) / mbar)
  const lib = p.bpm < 100 ? CALM_RHYTHMS : DRIVE_RHYTHMS
  const reg = LEAD_REG[p.lead]
  const rootMidi = reg - ((((reg - p.root) % 12) + 12) % 12)
  const midi = (d: number) => rootMidi + degSemis(p.mode, d)
  const chordAt = (beat: number) => bars[Math.min(bars.length - 1, Math.floor(beat / 4))].chord
  const isTone = (d: number, deg: number) => [md7(deg), md7(deg + 2), md7(deg + 4)].includes(md7(d))
  const toTone = (d: number, deg: number, up: boolean) => {
    for (const o of up ? [0, 1, -1, 2, -2, 3, -3] : [0, -1, 1, -2, 2, -3, 3]) if (isTone(d + o, deg)) return d + o
    return d
  }
  const pick = () => lib[Math.floor(r() * lib.length)]
  const out: MusicNote[] = []
  let d = toTone(2, bars[0].chord, true)
  let rA = pick()
  let rB = pick()
  let motif: number[] = []
  for (let mb = 0; mb < count; mb++) {
    const pos = mb % 4
    if (pos === 0 && mb > 0) {
      // Yeni cümle: aynı motif, ikinci cümlede farklı ikinci ritim
      rB = pick()
      if (r() < 0.3) rA = pick()
    }
    const last = mb === count - 1
    const rh = pos === 3 || last ? CADENCE : pos === 2 ? rB : rA
    const sec = bars[Math.min(bars.length - 1, Math.floor((mb * mbar) / 4))]
    if (feel === 'build' && sec.energy < 0.45 * (0.4 + 0.6 * p.intensity)) {
      // Girişin ilk yarısı melodisiz; yürüyüş yine de ilerler (aynı tohum aynı melodiyi verir)
      for (let i = 0; i < rh.length; i++) r()
      continue
    }
    if (pos === 0) motif = []
    rh.forEach(([s, len], i) => {
      const beat = mb * mbar + s * unit
      const deg = chordAt(beat)
      const strong = s === 0 || s === 8
      let step: number
      if (pos === 1 && motif.length === rh.length) step = motif[i]
      else {
        const w = r()
        step = w < 0.12 ? -2 : w < 0.4 ? -1 : w < 0.52 ? 0 : w < 0.8 ? 1 : w < 0.9 ? 2 : r() < 0.5 ? 3 : -3
        if (d > 6) step = -Math.abs(step) || -1
        if (d < -1) step = Math.abs(step) || 1
        if (p.role === 'defeat' && step > 0 && r() < 0.6) step = -step
      }
      if (pos === 0) motif.push(step)
      d += step
      if (strong) d = toTone(d, deg, step >= 0)
      if ((pos === 3 || last) && i === rh.length - 1) d = toTone(d - (md7(d) === md7(deg) ? 0 : 1), deg, false)
      d = clamp(d, -3, 9)
      const drop = r() < (1 - p.melody) * 0.6
      if (drop && !strong && i > 0) return
      const legato = p.lead === 'strings' || p.lead === 'choir' || p.lead === 'winds'
      const durB = len * unit * (legato ? 1 : 0.92)
      const v = (strong ? 0.85 : 0.7) * (0.75 + 0.25 * sec.energy)
      out.push({ layer: p.lead, kind: 'lead', t: beat, d: last && !p.loop ? durB + 4 : durB, m: midi(d), v })
      // Enerjik bölümde bakırlar üçlü alttan ikinci ses
      if (p.lead === 'brass' && sec.energy >= 0.85)
        out.push({ layer: 'brass', kind: 'lead', t: beat, d: last && !p.loop ? durB + 4 : durB, m: midi(toTone(d - 2, deg, false)), v: v * 0.7, pan: -0.25 })
    })
  }
  return out
}

function drumNotes(p: MusicParams, bars: MusicBar[], feel: Feel, r: () => number): MusicNote[] {
  const out: MusicNote[] = []
  const hit = (kind: string, t: number, v: number, m = 0, d = 0.5) => out.push({ layer: 'drums', kind, t, d, m, v: clamp(v + (r() - 0.5) * 0.08, 0.05, 1), pan: (r() - 0.5) * 0.35 })
  const timpM = (deg: number) => lowRoot(p.root, p.mode, deg, 41)
  bars.forEach((bar, b) => {
    const e = bar.energy
    const t0 = b * 4
    const st = (s: number) => t0 + s * 0.25
    const prevSec = b > 0 ? bars[b - 1].section : bars[bars.length - 1].section
    const newSection = b === 0 || bar.section !== prevSec
    const fill = b % 4 === 3 && bar.section !== 'end' && b !== bars.length - 1
    if (bar.section === 'end') {
      hit('crash', t0, 1)
      hit('taiko', t0, 1)
      hit('timp', t0, 1, timpM(bar.chord))
      if (feel === 'stinger' && p.role === 'defeat') return
      hit('taiko', t0 + 0.5, 0.6)
      return
    }
    if (feel === 'drive') {
      if (e < 0.3) return
      if (newSection && e >= 0.6) hit('crash', t0, 0.9)
      const boss = p.role === 'boss' && e >= 0.85
      const taiko = boss ? [0, 2, 3, 6, 8, 10, 11, 14] : e >= 0.85 ? [0, 3, 6, 8, 10, 11, 14] : e >= 0.55 ? [0, 3, 8, 11] : [0, 8]
      for (const s of taiko) if (!fill || s < 8) hit('taiko', st(s), s === 0 || s === 8 ? 0.95 : 0.7)
      if (e >= 0.55) {
        for (const s of [4, 12]) if (!fill || s < 8) hit('tom', st(s), 0.8)
        for (const s of [7, 15]) if (!fill || s < 8) hit('tom', st(s), 0.4)
      }
      if (e >= 0.85) for (const s of [4, 12]) if (!fill || s < 8) hit('snare', st(s), 0.65)
      if (e >= 0.7) hit('timp', t0, 0.85, timpM(bar.chord))
      if (fill) {
        for (let s = 8; s < 16; s++) hit(s % 2 ? 'tom' : 'taiko', st(s), 0.5 + (s - 8) * 0.06)
        for (let k = 0; k < 8; k++) hit('snare', t0 + 3 + k * 0.125, 0.3 + k * 0.08)
      }
    } else if (feel === 'build') {
      const next = bars[b + 1]
      if (next?.section === 'end') {
        for (let k = 0; k < 32; k++) hit('timp', t0 + k * 0.125, 0.2 + (k / 31) * 0.75, timpM(bar.chord))
        for (let k = 0; k < 16; k++) hit('snare', t0 + 2 + k * 0.125, 0.2 + (k / 15) * 0.7)
        hit('swell', t0, 0.9, 0, 4)
        return
      }
      if (e >= 0.45) for (const s of [0, 8]) hit('taiko', st(s), 0.5 + 0.4 * e)
      if (e >= 0.7) for (const s of [3, 11]) hit('taiko', st(s), 0.6)
      if (e >= 0.85) for (const s of [4, 12]) hit('tom', st(s), 0.7)
      if (e >= 0.6 && b % 2 === 0) hit('timp', t0, 0.7, timpM(bar.chord))
    } else if (feel === 'dark') {
      if (e < 0.25) return
      hit('taiko', st(0), 0.7)
      hit('taiko', st(3), 0.5)
      if (e >= 0.55) hit('tom', st(10), 0.35)
      if (e >= 0.5) for (let s = 2; s < 16; s += 4) hit('shaker', st(s), 0.25)
      if (b % 4 === 3) hit('swell', t0, 0.5, 0, 4)
    } else if (feel === 'calm') {
      if (e < 0.2) return
      for (const [s, v] of [
        [0, 0.55],
        [6, 0.35],
        [8, 0.5]
      ])
        hit('frame', st(s), v)
      const every = e >= 0.5 ? 1 : 2
      for (let s = 0; s < 16; s += every) hit('shaker', st(s), s % 4 === 2 ? 0.3 : 0.18)
    } else {
      // Kısa kapanış (zafer / yenilgi)
      const next = bars[b + 1]
      if (p.role === 'defeat') {
        if (b === 0) hit('timp', t0, 0.5, timpM(bar.chord))
        return
      }
      for (const s of [0, 6, 8]) hit('timp', st(s), s === 0 ? 0.85 : 0.6, timpM(bar.chord))
      if (b === 0) hit('crash', t0, 0.8)
      if (next?.section === 'end') for (let k = 0; k < 16; k++) hit('snare', t0 + 2 + k * 0.125, 0.25 + (k / 15) * 0.65)
    }
  })
  return out
}

function fxNotes(p: MusicParams, bars: MusicBar[], feel: Feel): MusicNote[] {
  const out: MusicNote[] = []
  const beats = bars.length * 4
  const braamBeats = Math.max(2, Math.round(2.6 / (60 / p.bpm)))
  const low = (deg: number) => lowRoot(p.root, p.mode, deg, 26)
  const bStart = bars.findIndex((b) => b.section === 'B')
  const endBar = bars.findIndex((b) => b.section === 'end')
  if (feel === 'drive') {
    bars.forEach((bar, b) => {
      const start = b === 0 || b === bStart || (p.role === 'boss' && b % 4 === 0)
      if (start && bar.energy >= 0.75) out.push({ layer: 'fx', kind: 'braam', t: b * 4, d: braamBeats, m: low(bar.chord), v: 0.9 })
    })
    if (bStart > 0) {
      out.push({ layer: 'fx', kind: 'riser', t: (bStart - 1) * 4, d: 4, m: 0, v: 0.8 })
      out.push({ layer: 'fx', kind: 'impact', t: bStart * 4, d: 4, m: 0, v: 0.9 })
    }
    if (p.loop && bars.length >= 8) out.push({ layer: 'fx', kind: 'riser', t: beats - 4, d: 4, m: 0, v: 0.6 })
  } else if (feel === 'build') {
    out.push({ layer: 'fx', kind: 'drone', t: 0, d: endBar > 0 ? endBar * 4 : beats, m: low(0) + 12, v: 0.8 })
    out.push({ layer: 'fx', kind: 'braam', t: 0, d: braamBeats, m: low(bars[0].chord), v: 0.75 })
    if (endBar > 0) {
      out.push({ layer: 'fx', kind: 'riser', t: Math.max(0, (endBar - 2) * 4), d: Math.min(8, endBar * 4), m: 0, v: 0.9 })
      out.push({ layer: 'fx', kind: 'impact', t: endBar * 4, d: 4, m: 0, v: 1 })
      out.push({ layer: 'fx', kind: 'braam', t: endBar * 4, d: braamBeats + 4, m: low(0), v: 1 })
    }
  } else if (feel === 'dark') {
    out.push({ layer: 'fx', kind: 'drone', t: 0, d: beats, m: low(0) + 12, v: 0.7 })
    if (bStart > 0) out.push({ layer: 'fx', kind: 'braam', t: bStart * 4, d: braamBeats, m: low(bars[bStart].chord), v: 0.55 })
  } else if (feel === 'stinger' && endBar >= 0) {
    out.push({ layer: 'fx', kind: 'impact', t: endBar * 4, d: 4, m: 0, v: p.role === 'defeat' ? 0.55 : 0.8 })
  }
  return out
}

// ---------------------------------------------------------------------------
// Ses

export interface Stem {
  l: Float32Array
  r: Float32Array
}
interface Ctx {
  sr: number
  spb: number
  len: number
  rnd: () => number
}

const TAU = Math.PI * 2
const SINE_N = 4096
const SINE = new Float32Array(SINE_N + 1)
for (let i = 0; i <= SINE_N; i++) SINE[i] = Math.sin((TAU * i) / SINE_N)
/** Tablodan sinüs; faz döngü biriminde (1 = tam tur) */
function fsin(cycles: number): number {
  const x = (cycles - Math.floor(cycles)) * SINE_N
  const i = x | 0
  return SINE[i] + (SINE[i + 1] - SINE[i]) * (x - i)
}
/** Yumuşak doyum (tanh yaklaşığı) */
const soft = (x: number) => (x <= -3 ? -1 : x >= 3 ? 1 : (x * (27 + x * x)) / (27 + 9 * x * x))
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)
const panL = (p: number) => Math.cos(((clamp(p, -1, 1) + 1) * Math.PI) / 4)
const panR = (p: number) => Math.sin(((clamp(p, -1, 1) + 1) * Math.PI) / 4)

function polySaw(ph: number, dt: number): number {
  let v = 2 * ph - 1
  if (ph < dt) {
    const t = ph / dt
    v -= t + t - t * t - 1
  } else if (ph > 1 - dt) {
    const t = (ph - 1) / dt
    v -= t * t + t + t + 1
  }
  return v
}

/** Durum değişkenli filtre (TPT): alçak, bant (tepe kazancı 1) ve yüksek geçiren */
class Svf {
  private s1 = 0
  private s2 = 0
  private a1 = 0
  private a2 = 0
  private a3 = 0
  private k = 1
  private v1 = 0
  private v2 = 0
  set(fc: number, q: number, sr: number): void {
    const g = Math.tan((Math.PI * clamp(fc, 10, sr * 0.45)) / sr)
    this.k = 1 / q
    this.a1 = 1 / (1 + g * (g + this.k))
    this.a2 = g * this.a1
    this.a3 = g * this.a2
  }
  // Örnek başına dizi ayırmamak için ara sonuçlar alanlarda tutulur
  private tick(x: number): void {
    const v3 = x - this.s2
    const v1 = this.a1 * this.s1 + this.a2 * v3
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3
    this.s1 = 2 * v1 - this.s1
    this.s2 = 2 * v2 - this.s2
    this.v1 = v1
    this.v2 = v2
  }
  lp(x: number): number {
    this.tick(x)
    return this.v2
  }
  bp(x: number): number {
    this.tick(x)
    return this.v1 * this.k
  }
  hp(x: number): number {
    this.tick(x)
    return x - this.k * this.v1 - this.v2
  }
}

function adsr(t: number, dur: number, a: number, d: number, s: number, r: number): number {
  const at = (x: number) => (x < a ? x / a : x < a + d ? 1 - ((1 - s) * (x - a)) / d : s)
  if (t < dur) return at(t)
  const k = (t - dur) / r
  return k >= 1 ? 0 : at(dur) * (1 - k) * (1 - k)
}

function span(c: Ctx, n: MusicNote, seconds: number): [number, number] {
  const i0 = Math.max(0, Math.round(n.t * c.spb * c.sr))
  return [i0, Math.max(0, Math.min(c.len - i0, Math.ceil(seconds * c.sr)))]
}

const noise = (c: Ctx) => c.rnd() * 2 - 1

function strings(st: Stem, n: MusicNote, c: Ctx): void {
  const lead = n.kind === 'lead'
  const att = lead ? 0.09 : 0.32
  const rel = lead ? 0.35 : 0.9
  const dur = n.d * c.spb
  const [i0, cnt] = span(c, n, dur + rel)
  const det = lead ? [-0.06, 0, 0.06] : [-0.11, -0.05, 0, 0.05, 0.11]
  const pans = lead ? [-0.3, 0, 0.3] : [-0.8, -0.35, 0, 0.35, 0.8]
  const f = mtof(n.m)
  const ph = det.map(() => c.rnd())
  const inc = det.map((x) => (f * 2 ** (x / 12)) / c.sr)
  const gl = pans.map(panL)
  const gr = pans.map(panR)
  const cut = Math.min(f * 16, 900 + 3600 * n.v * (lead ? 1.15 : 1))
  const fl = [new Svf(), new Svf()]
  const fr = [new Svf(), new Svf()]
  fl[0].set(cut, 0.6, c.sr)
  fr[0].set(cut, 0.6, c.sr)
  fl[1].set(cut * 1.6, 0.6, c.sr)
  fr[1].set(cut * 1.6, 0.6, c.sr)
  const amp = ((lead ? 0.16 : 0.1) * (0.4 + 0.6 * n.v)) / Math.sqrt(det.length)
  const vph0 = c.rnd()
  let vib = 1
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    const env = adsr(t, dur, att, 0.3, 0.9, rel) * amp
    if ((k & 15) === 0) vib = 1 + 0.0022 * Math.min(1, t / 0.6) * fsin(vph0 + 5.1 * t)
    let sl = 0
    let sr = 0
    for (let v = 0; v < det.length; v++) {
      const dt = inc[v] * vib
      let p = ph[v] + dt
      if (p >= 1) p -= 1
      ph[v] = p
      const s = polySaw(p, dt)
      sl += s * gl[v]
      sr += s * gr[v]
    }
    st.l[i0 + k] += fl[1].lp(fl[0].lp(sl)) * env
    st.r[i0 + k] += fr[1].lp(fr[0].lp(sr)) * env
  }
}

function spiccato(st: Stem, n: MusicNote, c: Ctx): void {
  const dec = 0.11
  const [i0, cnt] = span(c, n, dec * 4 + 0.05)
  const f = mtof(n.m)
  const det = [-0.07, 0, 0.07]
  const ph = det.map(() => c.rnd())
  const inc = det.map((x) => (f * 2 ** (x / 12)) / c.sr)
  const fl = new Svf()
  const pan = n.pan ?? (c.rnd() - 0.5) * 0.5
  const gL = panL(pan)
  const gR = panR(pan)
  const amp = 0.22 * n.v
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    if (k % 32 === 0) fl.set(500 + 3800 * n.v * Math.exp(-t / 0.045), 0.8, c.sr)
    const env = (t < 0.003 ? t / 0.003 : Math.exp(-(t - 0.003) / dec)) * amp
    let s = 0
    for (let v = 0; v < 3; v++) {
      let p = ph[v] + inc[v]
      if (p >= 1) p -= 1
      ph[v] = p
      s += polySaw(p, inc[v])
    }
    const y = fl.lp(s) * env
    st.l[i0 + k] += y * gL
    st.r[i0 + k] += y * gR
  }
}

function brass(st: Stem, n: MusicNote, c: Ctx): void {
  const swell = n.kind === 'swell'
  const stab = n.kind === 'stab'
  const att = swell ? 0.6 : 0.045
  const rel = stab ? 0.18 : 0.3
  const dur = n.d * c.spb
  const [i0, cnt] = span(c, n, dur + rel)
  const f = mtof(n.m)
  const ratios = [2 ** (-0.06 / 12), 2 ** (0.06 / 12), 0.5]
  const gains = [1, 1, 0.45]
  const ph = ratios.map(() => c.rnd())
  const fl = new Svf()
  const pan = n.pan ?? (n.kind === 'lead' ? 0.08 : (c.rnd() - 0.5) * 0.6)
  const gL = panL(pan)
  const gR = panR(pan)
  const amp = 0.3 * n.v
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    if (k % 16 === 0) {
      const fe = swell ? Math.min(1, t / att) : t < 0.07 ? t / 0.07 : 0.62 + 0.38 * Math.exp(-(t - 0.07) / 0.25)
      fl.set(300 + (900 + 3400 * n.v) * fe, 1.1, c.sr)
    }
    const scoop = swell ? 1 : 2 ** ((-0.3 * Math.exp(-t / 0.035)) / 12)
    let s = 0
    for (let v = 0; v < 3; v++) {
      const dt = (f * ratios[v] * scoop) / c.sr
      let p = ph[v] + dt
      if (p >= 1) p -= 1
      ph[v] = p
      s += polySaw(p, dt) * gains[v]
    }
    const y = soft(fl.lp(s) * 2.2) * 0.5 * adsr(t, dur, att, 0.25, 0.8, rel) * amp
    st.l[i0 + k] += y * gL
    st.r[i0 + k] += y * gR
  }
}

function choir(st: Stem, n: MusicNote, c: Ctx): void {
  const lead = n.kind === 'lead'
  const att = lead ? 0.12 : 0.4
  const rel = lead ? 0.4 : 1
  const dur = n.d * c.spb
  const [i0, cnt] = span(c, n, dur + rel)
  const f = mtof(n.m)
  const form: [number, number, number][] =
    n.m < 57
      ? [
          [600, 8, 1],
          [1040, 10, 0.45],
          [2250, 16, 0.12]
        ]
      : [
          [750, 9, 1],
          [1180, 11, 0.5],
          [2850, 20, 0.16]
        ]
  const fL = form.map(([fc, q]) => {
    const x = new Svf()
    x.set(fc, q, c.sr)
    return x
  })
  const fR = form.map(([fc, q]) => {
    const x = new Svf()
    x.set(fc, q, c.sr)
    return x
  })
  const det = [-0.09, 0, 0.09]
  const pans = [-0.55, 0, 0.55]
  const ph = det.map(() => c.rnd())
  const vph = det.map(() => c.rnd())
  const base = det.map((x) => (f * 2 ** (x / 12)) / c.sr)
  const vib = [1, 1, 1]
  const gl = pans.map(panL)
  const gr = pans.map(panR)
  const amp = (lead ? 0.88 : 0.55) * n.v
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    const env = adsr(t, dur, att, 0.3, 0.9, rel) * amp
    if ((k & 15) === 0) {
      const depth = 0.004 * Math.min(1, t / 0.4)
      for (let v = 0; v < 3; v++) vib[v] = 1 + depth * fsin(vph[v] + (4.8 + v * 0.35) * t)
    }
    let sl = 0
    let sr = 0
    for (let v = 0; v < 3; v++) {
      const dt = base[v] * vib[v]
      let p = ph[v] + dt
      if (p >= 1) p -= 1
      ph[v] = p
      const s = polySaw(p, dt)
      sl += s * gl[v]
      sr += s * gr[v]
    }
    const br = noise(c) * 0.12
    let yl = 0
    let yr = 0
    for (let j = 0; j < 3; j++) {
      yl += fL[j].bp(sl + br) * form[j][2]
      yr += fR[j].bp(sr + br) * form[j][2]
    }
    st.l[i0 + k] += yl * env
    st.r[i0 + k] += yr * env
  }
}

interface PluckOpts {
  partials: number
  bright: number
  pos: number
  inharm: number
  t60: number
  decayK: number
  release: number
  hammer: number
  gain: number
  chorus: boolean
}

/** Toplamalı (eklemeli) tel: piyano, arp ve pizzicato. Kısmi sesler yinelemeli sinüsle, ayrı sönümle */
function pluck(st: Stem, n: MusicNote, c: Ctx, o: PluckOpts): void {
  const f = mtof(n.m)
  const dur = n.d * c.spb
  const total = Math.min(o.t60, dur + o.release * 3)
  const [i0, cnt] = span(c, n, total + 0.02)
  const max = o.partials + 2
  const w = new Float64Array(max)
  const a = new Float64Array(max)
  const dk = new Float64Array(max)
  const s1 = new Float64Array(max)
  const s0 = new Float64Array(max)
  let np = 0
  const addPartial = (fk: number, amp: number, t60: number) => {
    if (fk >= c.sr * 0.45 || np >= max) return
    const om = (TAU * fk) / c.sr
    const p0 = c.rnd() * TAU
    w[np] = 2 * Math.cos(om)
    s1[np] = Math.sin(p0)
    s0[np] = Math.sin(p0 - om)
    a[np] = amp
    dk[np] = Math.exp(-6.9 / (t60 * c.sr))
    np++
  }
  for (let k = 1; k <= o.partials; k++) {
    const fk = k * f * Math.sqrt(1 + o.inharm * k * k)
    const amp = (Math.abs(Math.sin(Math.PI * k * o.pos)) + 0.05) / k ** o.bright
    const t60 = o.t60 / (1 + o.decayK * (k - 1))
    addPartial(fk, amp, t60)
    if (o.chorus && k <= 2) addPartial(fk * 2 ** (0.7 / 1200), amp * 0.5, t60 * 1.1)
  }
  let sum = 0
  for (let j = 0; j < np; j++) sum += a[j]
  const norm = 1 / sum
  const relK = Math.exp(-6.9 / (o.release * c.sr))
  const pan = clamp((n.m - 64) / 40, -0.6, 0.6)
  const gL = panL(pan)
  const gR = panR(pan)
  const amp = o.gain * n.v * norm
  let damp = 1
  let lp = 0
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    let y = 0
    for (let j = 0; j < np; j++) {
      const nx = w[j] * s1[j] - s0[j]
      s0[j] = s1[j]
      s1[j] = nx
      y += nx * a[j]
      a[j] *= dk[j]
    }
    if (t > dur) damp *= relK
    if ((k & 255) === 0 && k > 0) {
      let left = 0
      for (let j = 0; j < np; j++) left += a[j]
      if (left * damp * norm < 1e-3) break
    }
    if (t < 0.012) {
      lp += (noise(c) - lp) * 0.3
      y += lp * o.hammer * Math.exp(-t / 0.003) * 4
    }
    const att = t < 0.002 ? t / 0.002 : 1
    const out = y * amp * damp * att
    st.l[i0 + k] += out * gL
    st.r[i0 + k] += out * gR
  }
}

function keys(st: Stem, n: MusicNote, c: Ctx): void {
  pluck(st, n, c, { partials: 9, bright: 1.1 - 0.4 * n.v, pos: 0.12, inharm: 0.0004, t60: clamp(8 - (n.m - 40) * 0.09, 1.5, 7), decayK: 0.5, release: 0.15, hammer: 0.25, gain: 0.32, chorus: true })
}

function harp(st: Stem, n: MusicNote, c: Ctx): void {
  pluck(st, n, c, { partials: 7, bright: 1.4, pos: 0.28, inharm: 0.0001, t60: clamp(3.4 - (n.m - 48) * 0.05, 1, 3), decayK: 0.8, release: 1.2, hammer: 0.08, gain: 0.3, chorus: false })
}

function pizz(st: Stem, n: MusicNote, c: Ctx): void {
  pluck(st, n, c, { partials: 6, bright: 1.3, pos: 0.2, inharm: 0.0002, t60: clamp(0.9 - (n.m - 48) * 0.01, 0.35, 0.9), decayK: 0.6, release: 0.2, hammer: 0.12, gain: 0.95, chorus: false })
}

function winds(st: Stem, n: MusicNote, c: Ctx): void {
  const pad = n.kind === 'pad'
  const att = pad ? 0.25 : 0.07
  const rel = pad ? 0.4 : 0.15
  const dur = n.d * c.spb
  const [i0, cnt] = span(c, n, dur + rel)
  const f = mtof(n.m)
  const bp = new Svf()
  bp.set(Math.min(f * 2, 6000), 2, c.sr)
  const pan = n.pan ?? 0.12
  const gL = panL(pan)
  const gR = panR(pan)
  const amp = 0.2 * n.v
  let ph = 0
  const vph = c.rnd()
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    ph += (f * (1 + 0.004 * Math.min(1, Math.max(0, t - 0.2) / 0.3) * fsin(vph + 5.4 * t))) / c.sr
    if (ph > 1) ph -= 1
    const tone = fsin(ph) + 0.25 * fsin(2 * ph) + 0.08 * fsin(3 * ph)
    const breath = bp.bp(noise(c)) * (0.08 + 0.25 * Math.exp(-t / 0.03))
    const y = (tone + breath) * adsr(t, dur, att, 0.1, 0.85, rel) * amp
    st.l[i0 + k] += y * gL
    st.r[i0 + k] += y * gR
  }
}

function bass(st: Stem, n: MusicNote, c: Ctx): void {
  const stacc = n.kind === 'stacc'
  const att = stacc ? 0.006 : 0.04
  const rel = stacc ? 0.08 : 0.3
  const dur = n.d * c.spb
  const [i0, cnt] = span(c, n, dur + rel)
  const f = mtof(n.m)
  const ratios = [2 ** (-0.05 / 12), 2 ** (0.05 / 12)]
  const ph = [c.rnd(), c.rnd()]
  let sub = 0
  const f1 = new Svf()
  const f2 = new Svf()
  const amp = 0.35 * n.v
  for (let k = 0; k < cnt; k++) {
    const t = k / c.sr
    if (k % 32 === 0) {
      const cut = stacc ? 160 + 900 * n.v * Math.exp(-t / 0.06) : 260 + 500 * n.v
      f1.set(cut, 0.8, c.sr)
      f2.set(cut, 0.7, c.sr)
    }
    let s = 0
    for (let v = 0; v < 2; v++) {
      const dt = (f * ratios[v]) / c.sr
      let p = ph[v] + dt
      if (p >= 1) p -= 1
      ph[v] = p
      s += polySaw(p, dt)
    }
    sub += f / c.sr
    const y = (f2.lp(f1.lp(s)) + 0.6 * fsin(sub)) * adsr(t, dur, att, stacc ? 0.2 : 0.3, stacc ? 0.45 : 0.9, rel) * amp
    st.l[i0 + k] += y
    st.r[i0 + k] += y
  }
}

const METAL = [263, 400, 421, 474, 587, 845].map((x) => x * 2.4)

function drum(st: Stem, n: MusicNote, c: Ctx): void {
  const pan = n.pan ?? 0
  const gL = panL(pan)
  const gR = panR(pan)
  const v = n.v
  const body = (f0: number, bend: number, tau: number, skin: number, skinLp: number, len: number, gain: number, mode2: number) => {
    const [i0, cnt] = span(c, n, len)
    const lp = new Svf()
    lp.set(skinLp, 0.7, c.sr)
    let ph = 0
    let ph2 = 0
    const dB = Math.exp(-1 / (0.015 * c.sr))
    const d1 = Math.exp(-1 / (tau * c.sr))
    const d2 = Math.exp(-1 / (tau * 0.5 * c.sr))
    const dS = Math.exp(-1 / (0.025 * c.sr))
    let eB = 1
    let e1 = 1
    let e2 = 1
    let eS = skin
    for (let k = 0; k < cnt; k++) {
      const f = f0 * (1 + bend * eB)
      ph += f / c.sr
      ph2 += (f * mode2) / c.sr
      const y = fsin(ph) * e1 + 0.35 * fsin(ph2) * e2 + (eS > 1e-4 ? lp.lp(noise(c)) * eS : 0)
      eB *= dB
      e1 *= d1
      e2 *= d2
      eS *= dS
      const out = soft(y * 1.5) * gain * v
      st.l[i0 + k] += out * gL
      st.r[i0 + k] += out * gR
    }
  }
  switch (n.kind) {
    case 'taiko':
      return body(v > 0.9 ? 58 : 72, 1, 0.32, 0.5, 1100, 1.3, 0.8, 1.58)
    case 'tom':
      return body(140, 0.8, 0.18, 0.6, 2500, 0.7, 0.55, 1.5)
    case 'frame':
      return body(105, 0.3, 0.2, 0.35, 1800, 0.5, 1.1, 1.6)
    case 'snare': {
      const [i0, cnt] = span(c, n, 0.35)
      const bp = new Svf()
      bp.set(2800, 0.7, c.sr)
      let ph = 0
      const dn = Math.exp(-1 / (0.11 * c.sr))
      const dt = Math.exp(-1 / (0.04 * c.sr))
      let en = 1
      let et = 0.5
      for (let k = 0; k < cnt; k++) {
        ph += 185 / c.sr
        const y = (bp.bp(noise(c)) * en + fsin(ph) * et) * 0.45 * v
        en *= dn
        et *= dt
        st.l[i0 + k] += y * gL
        st.r[i0 + k] += y * gR
      }
      return
    }
    case 'shaker': {
      const [i0, cnt] = span(c, n, 0.12)
      const hp = new Svf()
      hp.set(7000, 0.7, c.sr)
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        const y = hp.hp(noise(c)) * (t < 0.008 ? t / 0.008 : Math.exp(-(t - 0.008) / 0.05)) * 0.36 * v
        st.l[i0 + k] += y * gL
        st.r[i0 + k] += y * gR
      }
      return
    }
    case 'crash': {
      const [i0, cnt] = span(c, n, 3)
      const hl = new Svf()
      const hr = new Svf()
      hl.set(4500, 0.7, c.sr)
      hr.set(4500, 0.7, c.sr)
      const mb = new Svf()
      mb.set(7500, 1.2, c.sr)
      const ph = METAL.map(() => c.rnd())
      const inc = METAL.map((x) => x / c.sr)
      const dn = Math.exp(-1 / (1.1 * c.sr))
      const dm = Math.exp(-1 / (0.9 * c.sr))
      let en = 1
      let em = 0.4
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        let m = 0
        for (let j = 0; j < 6; j++) {
          let q = ph[j] + inc[j]
          if (q >= 1) q -= 1
          ph[j] = q
          m += q < 0.5 ? 1 : -1
        }
        const env = (t < 0.002 ? t / 0.002 : 1) * en
        const metal = mb.bp(m * 0.15) * em
        en *= dn
        em *= dm
        st.l[i0 + k] += (hl.hp(noise(c)) * env + metal) * 0.35 * v
        st.r[i0 + k] += (hr.hp(noise(c)) * env + metal) * 0.35 * v
      }
      return
    }
    case 'swell': {
      const T = n.d * c.spb
      const [i0, cnt] = span(c, n, T)
      const hl = new Svf()
      const hr = new Svf()
      hl.set(3000, 0.7, c.sr)
      hr.set(3000, 0.7, c.sr)
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        const env = (t / T) ** 2.5 * Math.min(1, (T - t) / 0.005) * 0.3 * v
        st.l[i0 + k] += hl.hp(noise(c)) * env
        st.r[i0 + k] += hr.hp(noise(c)) * env
      }
      return
    }
    case 'timp': {
      const [i0, cnt] = span(c, n, 2.5)
      const f = mtof(n.m)
      const modes = [1, 1.504, 1.742, 2.0]
      const amps = [1, 0.45, 0.25, 0.18]
      const taus = [1.3, 0.8, 0.55, 0.4]
      const ph = modes.map(() => 0)
      const lp = new Svf()
      lp.set(700, 0.7, c.sr)
      const tg = panL(-0.25)
      const tr = panR(-0.25)
      const env = amps.slice()
      const dk = taus.map((x) => Math.exp(-1 / (x * c.sr)))
      const dg = Math.exp(-1 / (0.05 * c.sr))
      const dm = Math.exp(-1 / (0.01 * c.sr))
      let eg = 0.03
      let em = 0.3
      for (let k = 0; k < cnt; k++) {
        const glide = 1 + eg
        eg *= dg
        let y = em > 1e-4 ? lp.lp(noise(c)) * em : 0
        em *= dm
        for (let j = 0; j < 4; j++) {
          ph[j] += (f * modes[j] * glide) / c.sr
          y += fsin(ph[j]) * env[j]
          env[j] *= dk[j]
        }
        const out = y * 0.5 * v
        st.l[i0 + k] += out * tg
        st.r[i0 + k] += out * tr
      }
      return
    }
  }
}

function fx(st: Stem, n: MusicNote, c: Ctx): void {
  const dur = n.d * c.spb
  switch (n.kind) {
    case 'braam': {
      const [i0, cnt] = span(c, n, dur + 1.6)
      const f = mtof(n.m)
      const ratios: number[] = []
      for (const iv of [0, 7, 12]) for (const d of [-0.1, 0, 0.1]) ratios.push(2 ** ((iv + d) / 12))
      const pans = ratios.map((_, i) => ((i % 3) - 1) * 0.6)
      const ph = ratios.map(() => c.rnd())
      const fl = new Svf()
      const fr = new Svf()
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        if (k % 32 === 0) {
          const cut = 120 + 2000 * (0.6 + 0.4 * n.v) * (t < 0.25 ? t / 0.25 : Math.exp(-(t - 0.25) / 1.2))
          fl.set(cut, 1.5, c.sr)
          fr.set(cut, 1.5, c.sr)
        }
        let sl = 0
        let sr = 0
        for (let j = 0; j < ratios.length; j++) {
          const dt = (f * ratios[j]) / c.sr
          let p = ph[j] + dt
          if (p >= 1) p -= 1
          ph[j] = p
          const s = polySaw(p, dt)
          sl += s * panL(pans[j])
          sr += s * panR(pans[j])
        }
        const env = adsr(t, dur, 0.03, 0.4, 0.8, 1.6) * 0.35 * n.v
        st.l[i0 + k] += soft(fl.lp(sl) * 0.9) * env
        st.r[i0 + k] += soft(fr.lp(sr) * 0.9) * env
      }
      return
    }
    case 'riser': {
      const [i0, cnt] = span(c, n, dur)
      const bl = new Svf()
      const br = new Svf()
      let ph = 0
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        const x = t / dur
        if (k % 32 === 0) {
          bl.set(300 * 20 ** x, 1.5, c.sr)
          br.set(330 * 20 ** x, 1.5, c.sr)
        }
        ph += (120 * 10 ** x) / c.sr
        const env = x * x * Math.min(1, (dur - t) / 0.004) * 0.3 * n.v
        const tone = fsin(ph) * 0.12
        st.l[i0 + k] += (bl.bp(noise(c)) + tone) * env
        st.r[i0 + k] += (br.bp(noise(c)) + tone) * env
      }
      return
    }
    case 'impact': {
      const [i0, cnt] = span(c, n, 3)
      const lp = new Svf()
      lp.set(2500, 0.7, c.sr)
      let ph = 0
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        ph += (30 + 30 * Math.exp(-t / 0.25)) / c.sr
        const y = (fsin(ph) * Math.exp(-t / 0.9) + lp.lp(noise(c)) * 0.6 * Math.exp(-t / 0.06)) * 0.6 * n.v
        st.l[i0 + k] += y
        st.r[i0 + k] += y
      }
      return
    }
    case 'drone': {
      const [i0, cnt] = span(c, n, dur + 2.5)
      const f = mtof(n.m)
      const ph = [c.rnd(), c.rnd()]
      const ratios = [2 ** (-0.08 / 12), 2 ** (0.08 / 12)]
      let sub = 0
      const fl = new Svf()
      const fr = new Svf()
      for (let k = 0; k < cnt; k++) {
        const t = k / c.sr
        if (k % 64 === 0) {
          const cut = 220 + 160 * (0.5 + 0.5 * Math.sin(TAU * 0.13 * t))
          fl.set(cut, 1, c.sr)
          fr.set(cut, 1, c.sr)
        }
        const s: number[] = [0, 0]
        for (let j = 0; j < 2; j++) {
          const dt = (f * ratios[j]) / c.sr
          let p = ph[j] + dt
          if (p >= 1) p -= 1
          ph[j] = p
          s[j] = polySaw(p, dt)
        }
        sub += (f * 0.5) / c.sr
        const env = adsr(t, dur, 2.5, 0, 1, 2.5) * 0.18 * n.v
        st.l[i0 + k] += (fl.lp(s[0]) + 0.5 * fsin(sub)) * env
        st.r[i0 + k] += (fr.lp(s[1]) + 0.5 * fsin(sub)) * env
      }
      return
    }
  }
}

const INSTR: Record<MusicLayer, (st: Stem, n: MusicNote, c: Ctx) => void> = {
  strings,
  ostinato: (st, n, c) => (n.kind === 'pizz' ? pizz(st, n, c) : spiccato(st, n, c)),
  brass,
  choir,
  keys,
  harp,
  winds,
  bass,
  drums: drum,
  fx
}

/** Katman başına kazanç: her katman seviye 1'de kendi rol bağlamında yaklaşık -16 LUFS (ölçülerek ayarlandı); yankı gönderimi */
export const LAYER_GAIN: Record<MusicLayer, number> = { strings: 1.45, ostinato: 1.46, brass: 1.55, choir: 0.69, keys: 3.5, harp: 2.43, winds: 1.41, bass: 0.73, drums: 0.42, fx: 0.89 }
const SEND: Record<MusicLayer, number> = { strings: 0.55, ostinato: 0.3, brass: 0.4, choir: 0.6, keys: 0.4, harp: 0.45, winds: 0.45, bass: 0.1, drums: 0.35, fx: 0.45 }

/** Seviye (0..1) → kazanç: 1 = 0 dB, 0.5 ≈ -9 dB */
export const levelGain = (level: number) => (level <= 0 ? 0 : 10 ** (((level - 1) * 18) / 20))

/** Freeverb düzeninde salon yankısı (8 tarak + 4 tüm geçiren süzgeç, kanal başına) */
function hall(inL: Float32Array, inR: Float32Array, sr: number, amount: number): [Float32Array, Float32Array] {
  const n = inL.length
  const scale = sr / 44100
  const fb = 0.8 + 0.08 * amount
  const damp = 0.25
  const pre = Math.round(0.025 * sr)
  const input = new Float32Array(n)
  for (let k = pre; k < n; k++) input[k] = (inL[k - pre] + inR[k - pre]) * 0.015
  const outs: Float32Array[] = []
  for (const spread of [0, 23]) {
    const out = new Float32Array(n)
    // Taraklar paralel: her biri girdiyi ayrı işler, çıkışlar toplanır
    for (const len0 of [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]) {
      const buf = new Float32Array(Math.round((len0 + spread) * scale))
      const L = buf.length
      let i = 0
      let store = 0
      for (let k = 0; k < n; k++) {
        const o = buf[i]
        store = o * (1 - damp) + store * damp
        buf[i] = input[k] + store * fb
        if (++i >= L) i = 0
        out[k] += o
      }
    }
    // Tüm geçirenler seri
    for (const len0 of [556, 441, 341, 225]) {
      const buf = new Float32Array(Math.round((len0 + spread) * scale))
      const L = buf.length
      let i = 0
      for (let k = 0; k < n; k++) {
        const y = out[k]
        const b = buf[i]
        buf[i] = y + b * 0.5
        out[k] = b - y
        if (++i >= L) i = 0
      }
    }
    for (let k = 0; k < n; k++) out[k] *= 3
    outs.push(out)
  }
  return [outs[0], outs[1]]
}

/** Tepe sınırlayıcı: kısa ileri bakışla kazancı düşürür, 80 ms'de bırakır. Döngüde baş ve son aynı durumla başlar. */
function limit(l: Float32Array, r: Float32Array, ceilingDb: number, sr: number, loop: boolean): void {
  const th = 10 ** (ceilingDb / 20)
  const n = l.length
  const look = Math.max(8, Math.round(0.0015 * sr))
  const g = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const pk = Math.max(Math.abs(l[i]), Math.abs(r[i]))
    g[i] = pk > th ? th / pk : 1
  }
  for (let i = n - 2; i >= 0; i--) g[i] = Math.min(g[i], g[i + 1] + 1 / look)
  const rel = 1 - Math.exp(-1 / (0.08 * sr))
  let env = 1
  if (loop) for (let i = Math.max(0, n - Math.round(0.5 * sr)); i < n; i++) env = Math.min(g[i], env + (1 - env) * rel)
  for (let i = 0; i < n; i++) {
    env = Math.min(g[i], env + (1 - env) * rel)
    l[i] *= env
    r[i] *= env
  }
}

export interface MusicAudio {
  l: Float32Array
  r: Float32Array
  sampleRate: number
  /** Toplam süre (döngüde tam döngü; değilse kuyruk dahil) */
  seconds: number
  loop: boolean
  lufs: number
  peak: number
}

export interface RenderOpts {
  sampleRate?: number
  /** Yalnızca bu katmanlar (dinleme) */
  only?: MusicLayer[]
  /** Yükseklik normalizasyonu ve sınırlayıcı (varsayılan açık) */
  master?: boolean
  /** Katman sesleri önbelleği: seviye ve yankı değişince katmanlar yeniden sentezlenmez */
  cache?: MusicCache
}

export type MusicCache = Map<string, Stem>

/** Bir katmanın sesini belirleyen ayarlar (seviyeler ve yankı hariç) */
export function stemKey(p: MusicParams, layer: MusicLayer, sr: number): string {
  const { levels, reverb: _reverb, ...rest } = p
  return `${layer}|${sr}|${levels[p.lead] > 0 ? 1 : 0}|${JSON.stringify(rest)}`
}

export function renderMusic(p: MusicParams, o: RenderOpts = {}, score: MusicScore = composeMusic(p)): MusicAudio {
  const sr = o.sampleRate ?? MUSIC_RATE
  const spb = 60 / p.bpm
  const n = Math.round(score.beats * spb * sr)
  const tail = Math.round(sr * 4)
  const len = n + tail
  const stems = new Map<MusicLayer, Stem>()
  const fresh = new Map<MusicLayer, Stem>()
  for (const layer of MUSIC_LAYERS) {
    if (p.levels[layer] <= 0 || (o.only && !o.only.includes(layer))) continue
    const hit = o.cache?.get(stemKey(p, layer, sr))
    if (hit && hit.l.length === len) stems.set(layer, hit)
    else {
      const st = { l: new Float32Array(len), r: new Float32Array(len) }
      stems.set(layer, st)
      fresh.set(layer, st)
    }
  }
  const ctxs = new Map(MUSIC_LAYERS.map((l, i) => [l, { sr, spb, len, rnd: rng(p.seed * 31 + 7 + i * 7919) } as Ctx]))
  for (const note of score.notes) {
    const st = fresh.get(note.layer)
    if (st) INSTR[note.layer](st, note, ctxs.get(note.layer)!)
  }
  if (o.cache) for (const [layer, st] of fresh) o.cache.set(stemKey(p, layer, sr), st)
  const l = new Float32Array(len)
  const r = new Float32Array(len)
  const sl = new Float32Array(len)
  const sr2 = new Float32Array(len)
  for (const [layer, st] of stems) {
    const g = levelGain(p.levels[layer]) * LAYER_GAIN[layer]
    const s = g * SEND[layer] * p.reverb * 1.4
    for (let i = 0; i < len; i++) {
      l[i] += st.l[i] * g
      r[i] += st.r[i] * g
      sl[i] += st.l[i] * s
      sr2[i] += st.r[i] * s
    }
  }
  if (p.reverb > 0) {
    const [wl, wr] = hall(sl, sr2, sr, p.reverb)
    for (let i = 0; i < len; i++) {
      l[i] += wl[i]
      r[i] += wr[i]
    }
  }
  let outL: Float32Array
  let outR: Float32Array
  if (p.loop) {
    // Kuyruk (yankı ve bitişi aşan sesler) döngünün başına eklenir: son örnekten ilk örneğe kesintisiz
    outL = l.slice(0, n)
    outR = r.slice(0, n)
    for (let i = 0; i < tail; i++) {
      outL[i % n] += l[n + i]
      outR[i % n] += r[n + i]
    }
  } else {
    let end = len
    while (end > n && Math.max(Math.abs(l[end - 1]), Math.abs(r[end - 1])) < 1e-4) end--
    outL = l.slice(0, end)
    outR = r.slice(0, end)
    const fade = Math.min(Math.round(0.5 * sr), end - n)
    for (let i = 0; i < fade; i++) {
      const k = (fade - i) / fade
      outL[end - fade + i] *= k
      outR[end - fade + i] *= k
    }
  }
  let lufs = loudness({ sampleRate: sr, channels: [outL, outR] })
  if (o.master !== false && Number.isFinite(lufs)) {
    const g = 10 ** ((MUSIC_LUFS - lufs) / 20)
    for (let i = 0; i < outL.length; i++) {
      outL[i] *= g
      outR[i] *= g
    }
    limit(outL, outR, -1, sr, p.loop)
    lufs = loudness({ sampleRate: sr, channels: [outL, outR] })
  }
  let peak = 0
  for (let i = 0; i < outL.length; i++) peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]))
  return { l: outL, r: outR, sampleRate: sr, seconds: outL.length / sr, loop: p.loop, lufs, peak }
}

/** Dalga biçimi özeti (tepe değerleri) */
export function musicPeaks(a: Pick<MusicAudio, 'l' | 'r'>, buckets: number): Float32Array {
  const out = new Float32Array(buckets)
  const n = a.l.length
  for (let b = 0; b < buckets; b++) {
    const i0 = Math.floor((b * n) / buckets)
    const i1 = Math.max(i0 + 1, Math.floor(((b + 1) * n) / buckets))
    let m = 0
    for (let i = i0; i < i1 && i < n; i++) m = Math.max(m, Math.abs(a.l[i]), Math.abs(a.r[i]))
    out[b] = m
  }
  return out
}

// ---------------------------------------------------------------------------
// Yapay zekâ ve Unreal

export interface MusicAiRequest {
  prompt: string
  base?: MusicParams
  engine: import('./aiFill').AiEngine
  project: import('./types').Project
}
export interface MusicAiResult {
  name: string
  params: MusicParams
  note: string
  usd?: number
}

export interface MusicSaved {
  file: string
  folder: string
}

/** Unreal'a gönderilen parça: dosya, ad ve döngü bilgisi */
export interface MusicUeItem {
  file: string
  name: string
  role: MusicRole
  loop: boolean
  bpm: number
  bars: number
}
export interface MusicUeResult {
  sounds: string[]
  metasound?: string
  notes: string[]
  warnings: string[]
}

/** Aynı tempo, ölçü ve döngüdeki parçalar birlikte çalıp geçiş yapabilir */
export function canStateSet(items: Pick<MusicUeItem, 'loop' | 'bpm' | 'bars'>[]): boolean {
  return items.length >= 2 && items.length <= 4 && items.every((x) => x.loop && x.bpm === items[0].bpm && x.bars === items[0].bars)
}

export function describeMusic(p?: MusicParams): string {
  const lines = [
    `role: ${MUSIC_ROLES.join(' | ')} (where it plays; sets the arrangement and drum style)`,
    `root: 0..11 (0 = C, 2 = D, 9 = A)`,
    `mode: ${MUSIC_MODES.join(' | ')}`,
    `bpm: 50..180`,
    `bars: ${MUSIC_BARS.join(' | ')} (loop length)`,
    `loop: true for background loops, false for intros and stingers`,
    `intensity: 0..1 (how early layers enter, drum density)`,
    `progression: index of the chord progression for the mode (0..${Math.max(...MUSIC_MODES.map((m) => PROG[m].length)) - 1})`,
    `chordBars: 1 | 2 (bars per chord; 2 = slower harmony)`,
    `lead: ${MUSIC_LEADS.join(' | ')} (instrument playing the tune)`,
    `melody: 0..1 (tune density; 0 = no tune)`,
    `reverb: 0..1 (hall size)`,
    `levels: ${MUSIC_LAYERS.join(', ')} each 0..1 (0 = off)`
  ]
  if (p) {
    lines.push('', 'CURRENT:')
    lines.push(
      `role = ${p.role}, root = ${p.root}, mode = ${p.mode}, bpm = ${p.bpm}, bars = ${p.bars}, loop = ${p.loop}, intensity = ${p.intensity}, progression = ${p.progression} (${progressionLabel(p.mode, p.root, p.progression)}), chordBars = ${p.chordBars}, lead = ${p.lead}, melody = ${p.melody}, reverb = ${p.reverb}`
    )
    lines.push(`levels: ${MUSIC_LAYERS.map((k) => `${k} ${p.levels[k]}`).join(', ')}`)
  }
  return lines.join('\n')
}
