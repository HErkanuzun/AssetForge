// SPDX-License-Identifier: AGPL-3.0-only
// Kalite politikası (Ayarlar → Kalite): üretim türüne göre eşik, deneme sayısı, eşik tutmazsa ne olacağı ve art arda
// kalite hatasında kalan işlerin durdurulması. Arayüzden ve süreçten bağımsız; runner ve testler kullanır.
import type { Pipeline } from './types'
import { parseSizeMeters } from './templates'

export type ProductionKind = 'model3d' | 'image' | 'texture' | 'sound' | 'music' | 'animation' | 'vfx' | 'other'
export const PRODUCTION_KINDS: ProductionKind[] = ['model3d', 'image', 'texture', 'sound', 'music', 'animation', 'vfx', 'other']

export type Strictness = 'lenient' | 'balanced' | 'strict'
export type Emphasis = 'ignore' | 'normal' | 'important'
export type QualityCriterion = 'brief' | 'palette' | 'proportions' | 'style' | 'technical' | 'cleanliness'
export const QUALITY_CRITERIA: QualityCriterion[] = ['brief', 'palette', 'proportions', 'style', 'technical', 'cleanliness']

export interface QualityRule {
  /** Aynı üretim grubunda bu türden art arda kaç kalite hatasında kalan işler durur (0 = hiç durma) */
  stopAfter: number
  /** Boşsa hattaki kalite kontrol adımının değeri kullanılır */
  minScore?: number
  retries?: number
  /** Denemeler bitip eşik tutmazsa: işi durdur ya da en yüksek puanlı denemeyle devam et */
  onFail?: 'stop' | 'best'
}

export interface QualitySettings {
  rules: Record<ProductionKind, QualityRule>
  strictness: Strictness
  criteria: Record<QualityCriterion, Emphasis>
  /** Denetçiye eklenen serbest not (ör. "palet hex kodlarına birebir uyum arama") */
  notes: string
}

/** Ayarlar → Kalite: yapay zekâya tarif (kaydetmez, arayüz önizler) */
export interface QualityAiRequest {
  prompt: string
  current: QualitySettings
}
export interface QualityAiResult {
  settings: QualitySettings
  note: string
  usd: number
}

export function defaultQuality(): QualitySettings {
  return {
    rules: Object.fromEntries(PRODUCTION_KINDS.map((k) => [k, { stopAfter: 3 }])) as Record<ProductionKind, QualityRule>,
    strictness: 'balanced',
    criteria: Object.fromEntries(QUALITY_CRITERIA.map((c) => [c, 'normal'])) as Record<QualityCriterion, Emphasis>,
    notes: ''
  }
}

const int = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || !Number.isFinite(n) ? undefined : Math.max(lo, Math.min(hi, Math.round(n * 2) / 2))
}

/** Ayar dosyasından ya da yapay zekâdan gelen değeri güvenli biçime getirir */
export function normalizeQuality(raw: unknown): QualitySettings {
  const d = defaultQuality()
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<QualitySettings>
  for (const k of PRODUCTION_KINDS) {
    const x = (r.rules?.[k] ?? {}) as Partial<QualityRule>
    const rule: QualityRule = { stopAfter: Math.round(int(x.stopAfter, 0, 50) ?? 3) }
    const minScore = int(x.minScore, 1, 10)
    const retries = int(x.retries, 0, 6)
    if (minScore !== undefined) rule.minScore = minScore
    if (retries !== undefined) rule.retries = Math.round(retries)
    if (x.onFail === 'stop' || x.onFail === 'best') rule.onFail = x.onFail
    d.rules[k] = rule
  }
  if (r.strictness === 'lenient' || r.strictness === 'balanced' || r.strictness === 'strict') d.strictness = r.strictness
  for (const c of QUALITY_CRITERIA) {
    const e = r.criteria?.[c]
    if (e === 'ignore' || e === 'normal' || e === 'important') d.criteria[c] = e
  }
  d.notes = typeof r.notes === 'string' ? r.notes.slice(0, 1200) : ''
  return d
}

/** Denetçinin işaretlediği sorun türleri: model karnesinde "bu model en çok neyde zorlanıyor" için */
export const QA_TAGS = [
  'wrong_object',
  'missing_parts',
  'holes',
  'floating_fragments',
  'background',
  'proportions',
  'palette',
  'style',
  'texture',
  'lighting',
  'geometry',
  'hidden_sides',
  'cropped',
  'text_logo',
  'technical',
  'audio',
  'motion'
] as const
export type QaTag = (typeof QA_TAGS)[number]

/** Hattın asıl ürettiği şey: kalite kuralı ve "art arda hata" sayacı bu türe göre işler */
export function productionKind(p: Pick<Pipeline, 'nodes'>): ProductionKind {
  const types = p.nodes.map((n) => n.type)
  const has = (re: RegExp) => types.some((t) => re.test(t))
  if (has(/^anim\./)) return 'animation'
  if (has(/^(model\.|kit\.|world\.terrain|rig\.)/)) return 'model3d'
  if (has(/^audio\.music$/)) return 'music'
  if (has(/^audio\./)) return 'sound'
  if (has(/^vfx\./)) return 'vfx'
  if (has(/^texture\./)) return 'texture'
  if (has(/^image\./)) return 'image'
  return 'other'
}

const CRITERION_TEXT: Record<QualityCriterion, string> = {
  brief: 'fidelity to the brief (right object, all requested parts present)',
  palette: 'palette and color accuracy',
  proportions: 'proportions and real-world size',
  style: 'art style and realism level',
  technical: 'technical game-readiness (triangles, UVs, clean topology, loop points)',
  cleanliness: 'clean result (no artifacts, floating fragments, background leftovers, holes)'
}
const STRICTNESS_TEXT: Record<Strictness, string> = {
  lenient: 'Be lenient: score what a game artist could use after small fixes; do not fail for minor deviations.',
  balanced: '',
  strict: 'Be strict: only pass results that are ready to ship without fixes.'
}

/** Denetçiye giden ek yönerge: katılık, önemli / önemsiz ölçütler ve kullanıcının notu */
export function qualityFocus(q: QualitySettings): string {
  const important = QUALITY_CRITERIA.filter((c) => q.criteria[c] === 'important').map((c) => CRITERION_TEXT[c])
  const ignore = QUALITY_CRITERIA.filter((c) => q.criteria[c] === 'ignore').map((c) => CRITERION_TEXT[c])
  return [
    STRICTNESS_TEXT[q.strictness],
    important.length ? `Weigh these most: ${important.join('; ')}.` : '',
    ignore.length ? `Do not lower the score for: ${ignore.join('; ')}.` : '',
    q.notes.trim() ? `User's quality notes: ${q.notes.trim()}` : ''
  ]
    .filter(Boolean)
    .join(' ')
}

/** Kuralları hattın kopyasına uygular: kalite kontrol adımlarının eşiği, deneme sayısı, eşik tutmazsa davranışı, odağı */
export function applyQualityRules(p: Pipeline, q: QualitySettings): Pipeline {
  const rule = q.rules[productionKind(p)]
  const focus = qualityFocus(q)
  return {
    ...p,
    nodes: p.nodes.map((n) => {
      if (n.type !== 'qa.review') return n
      const params = { ...n.params }
      if (rule.minScore !== undefined) params.min_score = rule.minScore
      if (rule.retries !== undefined) params.max_retries = rule.retries
      if (rule.onFail) params.on_fail = rule.onFail
      if (focus) params.focus = [String(params.focus ?? '').trim(), focus].filter(Boolean).join(' ')
      return { ...n, params }
    })
  }
}

/**
 * Art arda kalite hatası sayacı: aynı üretim grubunda (aynı anda başlatılan işler) aynı türden `stopAfter` iş üst üste
 * kalite kontrolünü geçemezse kalan işler durdurulur. Geçen bir iş sayacı sıfırlar.
 */
export class QualityStreak {
  private counts = new Map<string, number>()
  record(group: string, kind: ProductionKind, passed: boolean, stopAfter: number): { streak: number; trip: boolean } {
    const key = `${group}|${kind}`
    const streak = passed ? 0 : (this.counts.get(key) ?? 0) + 1
    this.counts.set(key, streak)
    return { streak, trip: !passed && stopAfter > 0 && streak >= stopAfter }
  }
  reset(group: string, kind: ProductionKind): void {
    this.counts.delete(`${group}|${kind}`)
  }
}

/** "#D9D6CF" → 0..1 göreli parlaklık */
export function luminance(hex: string): number | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return undefined
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Konsept görselin arka planı: konunun baskın renklerine zıt. Açık renkli (ör. kırık beyaz) bir nesne açık gri zeminde
 * çizilince arka plan temizliği yüzeyleri de siliyordu (delikli çerçeve kalıyordu).
 */
export function contrastBackground(colors: string[]): { name: string; hex: string } {
  const lum = colors.map(luminance).filter((l): l is number => l !== undefined)
  const light = { name: 'light neutral grey', hex: '#C9CCD1' }
  const dark = { name: 'dark charcoal grey', hex: '#2B2D31' }
  if (!lum.length) return light
  // İlk renkler baskın (ana yüzey) sayılır
  const main = lum.slice(0, 2)
  const avg = main.reduce((a, b) => a + b, 0) / main.length
  return avg > 0.35 ? dark : light
}

/** Nesnenin renkleri, baskın olan önce: asset'in kendi metnindeki hex kodları, sonra Proje Kitabı paleti */
export function subjectColors(asset: { description?: string; materials?: string; extra?: Record<string, string> }, palette: { hex: string }[] = []): string[] {
  const text = [asset.materials ?? '', asset.description ?? '', ...Object.values(asset.extra ?? {})].join(' ')
  const own = [...text.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toUpperCase())
  return [...new Set([...own, ...palette.map((p) => p.hex.toUpperCase()).filter((h) => /^#[0-9A-F]{6}$/.test(h))])]
}

/** Asset boyutundan görsel en-boyu: "4 m × 3 m × 0,2 m" → 4:3. Önden görünüm için genişlik : yükseklik */
export function aspectFromSize(size: string, options = ['1:1', '4:3', '3:4', '16:9', '9:16']): string {
  const d = parseSizeMeters(size)
  if (d.length < 2) return '1:1'
  // Üç boyut "genişlik × yükseklik × kalınlık" da "genişlik × derinlik × yükseklik" de olabilir: en küçüğü (kalınlık ya
  // da derinlik) çıkar, kalan ikisi sırasıyla genişlik : yükseklik
  const dims = d.slice(0, 3)
  if (dims.length === 3) dims.splice(dims.indexOf(Math.min(...dims)), 1)
  const [w, h] = dims
  const r = w / h
  let best = '1:1'
  let err = Infinity
  for (const o of options) {
    const [a, b] = o.split(':').map(Number)
    const e = Math.abs(Math.log(r / (a / b)))
    if (e < err) {
      err = e
      best = o
    }
  }
  return best
}
