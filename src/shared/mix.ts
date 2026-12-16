// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu: miks oturumu verisi, düzeltme, zaman çizelgesi hesapları. Ses motoru arayüzde (Web Audio).
import type { Artifact, Job, MixClip, MixSession, MixTrack, SoundStudio } from './types'
import { newId } from './design'
import { L } from './i18n'
import { normalizeLoops } from './loops'
import { normalizeBank } from './sfx'
import { normalizeScenes } from './ambience'

export const TRACK_COLORS = ['#ff8a3d', '#4cc9ff', '#a78bfa', '#34d399', '#f472b6', '#fbbf24', '#60a5fa', '#f87171']
export const MAX_TRACKS = 16
export const MAX_CLIPS = 400
/** Bir oturumun en uzun hali (sn): dışa aktarma belleği sınırlı kalsın */
export const MAX_SECONDS = 600
export const SOUND_EXTS = ['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac', '.webm']

/** Ses dosyası listesindeki bir kayıt (ana süreç doldurur) */
export interface SoundFile {
  file: string
  name: string
  group: 'generated' | 'sfx' | 'loop' | 'ambience' | 'music' | 'imported' | 'mix'
  /** Üretildiyse asset adı ve amacı */
  asset?: string
  purpose?: string
  at: number
}

/** Bir iş çıktısındaki ses dosyaları (müzik durumları ve motor sesi katmanları dahil) */
export function artifactSounds(a: Artifact): { file: string; label?: string; purpose?: string }[] {
  if (a.kind === 'audio') return a.files.map((file) => ({ file, purpose: a.meta?.purpose }))
  if (a.kind === 'musicset') return a.states.map((s) => ({ file: s.file, label: s.label, purpose: 'music' }))
  if (a.kind === 'audioset') return a.layers.map((s) => ({ file: s.file, label: s.label, purpose: 'sfx' }))
  return []
}

/** Biten bir işin ses dosyaları */
export function jobSounds(j: Job): { file: string; label?: string; purpose?: string }[] {
  if (j.status !== 'done') return []
  return Object.values(j.nodes ?? {}).flatMap((st) => Object.values(st.outputs ?? {}).flatMap(artifactSounds))
}

const num = (v: unknown, d: number, lo: number, hi: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d
  return Math.min(hi, Math.max(lo, n))
}
const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '')
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[]

export function newTrack(i: number, name?: string): MixTrack {
  return {
    id: newId('trk'),
    name: name || L(`Kanal ${i + 1}`, `Track ${i + 1}`, `轨道 ${i + 1}`),
    color: TRACK_COLORS[i % TRACK_COLORS.length],
    volume: 0,
    pan: 0,
    mute: false,
    solo: false,
    low: 0,
    mid: 0,
    high: 0,
    reverb: 0
  }
}

export function newSession(name?: string, tracks = 4): MixSession {
  const names = [L('Müzik', 'Music', '音乐'), L('Ortam', 'Ambience', '环境音'), L('Efekt', 'Effects', '音效'), L('Ses', 'Voice', '配音')]
  return {
    id: newId('mix'),
    name: name || L('Yeni miks', 'New mix', '新建混音'),
    bpm: 120,
    snap: true,
    tracks: Array.from({ length: tracks }, (_, i) => newTrack(i, names[i])),
    clips: [],
    master: { volume: 0, limiter: true, reverbSeconds: 2.2 }
  }
}

export function normalizeSession(v: unknown): MixSession {
  const s = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const tracks: MixTrack[] = arr(s.tracks)
    .slice(0, MAX_TRACKS)
    .map((t, i) => ({
      id: str(t.id, 80) || newId('trk'),
      name: str(t.name, 80) || L(`Kanal ${i + 1}`, `Track ${i + 1}`, `轨道 ${i + 1}`),
      color: /^#[0-9a-f]{6}$/i.test(str(t.color)) ? str(t.color) : TRACK_COLORS[i % TRACK_COLORS.length],
      volume: num(t.volume, 0, -60, 12),
      pan: num(t.pan, 0, -1, 1),
      mute: t.mute === true,
      solo: t.solo === true,
      low: num(t.low, 0, -18, 18),
      mid: num(t.mid, 0, -18, 18),
      high: num(t.high, 0, -18, 18),
      reverb: num(t.reverb, 0, 0, 1)
    }))
  const ids = new Set(tracks.map((t) => t.id))
  const clips: MixClip[] = arr(s.clips)
    .slice(0, MAX_CLIPS)
    .filter((c) => ids.has(str(c.trackId, 80)) && str(c.file, 2000))
    .map((c) => {
      const source = num(c.source, num(c.length, 1, 0.01, MAX_SECONDS), 0.01, 3600)
      const offset = num(c.offset, 0, 0, Math.max(0, source - 0.01))
      const length = num(c.length, source - offset, 0.01, Math.max(0.01, source - offset))
      return {
        id: str(c.id, 80) || newId('clip'),
        trackId: str(c.trackId, 80),
        file: str(c.file, 2000),
        name: str(c.name, 200) || baseName(str(c.file, 2000)),
        start: num(c.start, 0, 0, MAX_SECONDS),
        offset,
        length,
        source,
        gain: num(c.gain, 0, -60, 12),
        fadeIn: num(c.fadeIn, 0, 0, length / 2),
        fadeOut: num(c.fadeOut, 0, 0, length / 2)
      }
    })
  const m = (s.master && typeof s.master === 'object' ? s.master : {}) as Record<string, unknown>
  return {
    id: str(s.id, 80) || newId('mix'),
    name: str(s.name, 120) || L('Miks', 'Mix', '混音'),
    bpm: Math.round(num(s.bpm, 120, 30, 300)),
    snap: s.snap !== false,
    tracks: tracks.length ? tracks : newSession().tracks,
    clips,
    master: { volume: num(m.volume, 0, -60, 6), limiter: m.limiter !== false, reverbSeconds: num(m.reverbSeconds, 2.2, 0.3, 8) },
    ...(typeof s.updatedAt === 'number' ? { updatedAt: s.updatedAt } : {})
  }
}

export function normalizeStudio(v: unknown): SoundStudio {
  const s = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const sessions = arr(s.sessions).slice(0, 50).map(normalizeSession)
  const current = str(s.current, 80)
  const loops = normalizeLoops(s.loops)
  const currentLoop = str(s.currentLoop, 80)
  const sfx = normalizeBank(s.sfx)
  const ambience = normalizeScenes(s.ambience)
  return {
    sessions,
    ...(sessions.some((x) => x.id === current) ? { current } : {}),
    ...(loops.length ? { loops } : {}),
    ...(loops.some((x) => x.id === currentLoop) ? { currentLoop } : {}),
    ...(sfx.length ? { sfx } : {}),
    ...(ambience.length ? { ambience } : {})
  }
}

// ---------------------------------------------------------------------------
// Zaman

export const clipEnd = (c: MixClip) => c.start + c.length

/** Oturumun uzunluğu: son klibin bittiği an (boşsa 0) */
export function sessionLength(s: MixSession): number {
  return s.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0)
}

/** Vuruş uzunluğu (sn) */
export const beat = (bpm: number) => 60 / Math.max(30, bpm)

/** Izgaraya yapıştır: yakınlaştırmaya göre vuruş ya da ölçü */
export function snapTime(t: number, s: Pick<MixSession, 'bpm' | 'snap'>, pxPerSec: number): number {
  if (!s.snap) return Math.max(0, t)
  const b = beat(s.bpm)
  const step = b * pxPerSec < 14 ? b * 4 : b * pxPerSec > 120 ? b / 4 : b
  return Math.max(0, Math.round(t / step) * step)
}

/** 0:03.25 biçimi */
export function fmtTime(sec: number): string {
  const s = Math.max(0, sec)
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r.toFixed(2).padStart(5, '0')}`
}

export const dbToGain = (db: number) => (db <= -60 ? 0 : Math.pow(10, db / 20))
export const gainToDb = (g: number) => (g <= 0.001 ? -60 : 20 * Math.log10(g))

/** Kanal duyulur mu: biri solodaysa yalnız solodakiler; susturulan hiç */
export function audible(t: MixTrack, s: MixSession): boolean {
  if (t.mute) return false
  return s.tracks.some((x) => x.solo) ? t.solo : true
}

/** Klibin t anındaki kazancı (fade dahil, doğrusal) */
export function clipGainAt(c: MixClip, t: number): number {
  const local = t - c.start
  if (local < 0 || local > c.length) return 0
  let g = dbToGain(c.gain)
  if (c.fadeIn > 0 && local < c.fadeIn) g *= local / c.fadeIn
  if (c.fadeOut > 0 && local > c.length - c.fadeOut) g *= (c.length - local) / c.fadeOut
  return g
}

/** Yeni klibi kanalda verilen andan sonra ilk boş yere koyar */
export function placeClip(s: MixSession, trackId: string, file: string, name: string, seconds: number, at = 0): MixClip {
  const len = Math.min(Math.max(0.01, seconds), MAX_SECONDS)
  let start = Math.max(0, at)
  const others = s.clips.filter((c) => c.trackId === trackId).sort((a, b) => a.start - b.start)
  for (const o of others) if (start < clipEnd(o) - 1e-6 && start + len > o.start + 1e-6) start = clipEnd(o)
  return { id: newId('clip'), trackId, file, name, start: Math.min(start, MAX_SECONDS), offset: 0, length: len, source: seconds, gain: 0, fadeIn: 0, fadeOut: 0 }
}

/** Klibi bir anda ikiye böler (anın klibin içinde olması gerekir) */
export function splitClip(c: MixClip, t: number): [MixClip, MixClip] | null {
  const local = t - c.start
  if (local <= 0.02 || local >= c.length - 0.02) return null
  const a: MixClip = { ...c, length: local, fadeOut: 0, fadeIn: Math.min(c.fadeIn, local / 2) }
  const b: MixClip = { ...c, id: newId('clip'), start: t, offset: c.offset + local, length: c.length - local, fadeIn: 0, fadeOut: Math.min(c.fadeOut, (c.length - local) / 2) }
  return [a, b]
}

// ---------------------------------------------------------------------------
// Yollar (proje klasörü taşınsa da oturum bozulmasın)

const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

/** Proje klasörü içindeki dosyayı ona göre yola çevirir; dışındakini olduğu gibi bırakır */
export function toProjectPath(dir: string, file: string): string {
  const d = norm(dir)
  const f = norm(file)
  if (d && f.toLowerCase().startsWith(d.toLowerCase() + '/')) return f.slice(d.length + 1)
  return file
}

/** Kayıttaki yolu tam yola çevirir */
export function fromProjectPath(dir: string, file: string): string {
  if (/^([a-z]:[\\/]|\/|\\\\)/i.test(file)) return file
  const sep = dir.includes('\\') ? '\\' : '/'
  return norm(dir).replace(/\//g, sep) + sep + file.replace(/\//g, sep)
}

export function baseName(file: string): string {
  const b = norm(file).split('/').pop() ?? file
  return b.replace(/\.[a-z0-9]+$/i, '')
}

/** Dosya adı için güvenli ad (Windows'ta yasak karakterler ve sondaki nokta/boşluk atılır) */
export function safeFileName(name: string, fallback = 'mix'): string {
  const s = [...name]
    .filter((ch) => ch.charCodeAt(0) >= 32 && !'<>:"/\\|?*'.includes(ch))
    .join('')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 80)
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) || !s ? fallback : s
}
