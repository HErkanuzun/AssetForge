// SPDX-License-Identifier: AGPL-3.0-only
// "Yapay zekâ ile doldur": herhangi bir formu ya da listeyi bir istekten (ve gerekirse yapay zekânın kendi
// sorularından) doldurur. Form kendini alanlarıyla tarif eder; model bu tarife uyan değerler döndürür,
// kullanıcı önizlemede seçtiklerini uygular. Bu dosya iki tarafın ortak tipleri ve değer düzeltme kuralları.

export type AiEngine = 'api' | 'claude-code' | 'codex'

export type AiFieldType = 'text' | 'textarea' | 'number' | 'select' | 'list' | 'bool' | 'color'

export type AiValue = string | number | boolean | string[]

export interface AiField {
  key: string
  /** Kullanıcının gördüğü etiket (önizlemede de görünür) */
  label: string
  type: AiFieldType
  /** select: izin verilen değerler (etiketleri modele anlamını anlatır) */
  options?: { value: string; label: string }[]
  /** Modele kısa yönerge (İngilizce): biçim, birim, örnek */
  hint?: string
  min?: number
  max?: number
}

export interface AiFormSpec {
  /** ör. "bible.identity", "assets.add" */
  id: string
  /** Pencere başlığı ve modele formun adı */
  title: string
  /** Formun amacı ve iyi değerin tarifi (İngilizce, modele) */
  goal: string
  /** single: tek formun alanları; list: listeye eklenecek yeni satırlar */
  mode: 'single' | 'list'
  fields: AiField[]
  /** single: formun şu anki değerleri */
  current?: Record<string, AiValue>
  /** list: listede zaten olan satırlar (tekrar etmesin, üslubu korusun) */
  existing?: Record<string, AiValue>[]
  /** list: en çok kaç satır eklenecek */
  maxItems?: number
  /** İstek kutusunun altında örnek istekler */
  examples?: string[]
}

export interface AiQuestion {
  question: string
  options: string[]
  /** options içindeki önerilen seçeneğin sırası */
  recommended: number
}

export interface AiAnswer {
  question: string
  answer: string
}

export interface AiFillResult {
  /** single */
  values?: Record<string, AiValue>
  /** list */
  items?: Record<string, AiValue>[]
  /** Modelin kısa açıklaması: neyi neden seçti */
  note: string
  usd: number
}

export const DEFAULT_MAX_ITEMS = 12
export const MAX_ITEMS_LIMIT = 40

export function maxItemsOf(spec: AiFormSpec): number {
  return Math.max(1, Math.min(MAX_ITEMS_LIMIT, Math.round(spec.maxItems ?? DEFAULT_MAX_ITEMS)))
}

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i

/** Modelden gelen değeri alanın türüne zorlar: sayı sınırı, izinli seçenek, liste, renk biçimi */
export function coerceValue(f: AiField, v: unknown): AiValue {
  switch (f.type) {
    case 'number': {
      let n =
        typeof v === 'number'
          ? v
          : Number(
              String(v ?? '')
                .replace(',', '.')
                .replace(/[^\d.+-]/g, '')
            )
      if (!Number.isFinite(n)) n = f.min ?? 0
      if (f.min !== undefined) n = Math.max(f.min, n)
      if (f.max !== undefined) n = Math.min(f.max, n)
      return n
    }
    case 'bool':
      return typeof v === 'boolean' ? v : /^(true|1|yes|evet|on)$/i.test(String(v ?? '').trim())
    case 'list': {
      const arr = Array.isArray(v) ? v : String(v ?? '').split(',')
      return [...new Set(arr.map((x) => String(x).trim()).filter(Boolean))]
    }
    case 'select': {
      const opts = f.options ?? []
      const s = String(v ?? '')
      if (opts.some((o) => o.value === s)) return s
      // Model etiketi döndürdüyse değere çevir
      const byLabel = opts.find((o) => o.label.toLocaleLowerCase() === s.toLocaleLowerCase())
      return byLabel ? byLabel.value : (opts[0]?.value ?? '')
    }
    case 'color': {
      const s = String(v ?? '').trim()
      if (!HEX.test(s)) return s
      let h = s.replace('#', '').toUpperCase()
      if (h.length === 3) h = [...h].map((c) => c + c).join('')
      return `#${h}`
    }
    default:
      return String(v ?? '').trim()
  }
}

export function coerceRow(fields: AiField[], raw: unknown): Record<string, AiValue> {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: Record<string, AiValue> = {}
  for (const f of fields) out[f.key] = coerceValue(f, src[f.key])
  return out
}

export function isEmptyValue(v: AiValue | undefined): boolean {
  if (v === undefined) return true
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'string') return v.trim() === ''
  return false
}

export function sameValue(a: AiValue | undefined, b: AiValue | undefined): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? [])
  if (typeof a === 'string' || typeof b === 'string') return String(a ?? '').trim() === String(b ?? '').trim()
  return a === b
}

/** Önizlemede gösterilecek alanlar: yeni değeri boş olmayan ve şimdikinden farklı olanlar */
export function changedFields(spec: AiFormSpec, values: Record<string, AiValue>): AiField[] {
  return spec.fields.filter((f) => !isEmptyValue(values[f.key]) && !sameValue(spec.current?.[f.key], values[f.key]))
}

/** Listede zaten olan satırları ayıklar (ilk metin alanı, büyük/küçük harf ve boşluk farkı yok sayılarak) */
export function dropDuplicates(spec: AiFormSpec, items: Record<string, AiValue>[]): Record<string, AiValue>[] {
  const keyField = spec.fields.find((f) => f.type === 'text') ?? spec.fields[0]
  if (!keyField) return items
  const norm = (v: AiValue | undefined) =>
    String(v ?? '')
      .toLocaleLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  const seen = new Set((spec.existing ?? []).map((r) => norm(r[keyField.key])).filter(Boolean))
  const out: Record<string, AiValue>[] = []
  for (const it of items) {
    const k = norm(it[keyField.key])
    if (k && seen.has(k)) continue
    if (k) seen.add(k)
    out.push(it)
  }
  return out
}

/** Önizlemede bir değerin kısa metni */
export function showValue(f: AiField, v: AiValue | undefined): string {
  if (v === undefined) return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? '✓' : '—'
  if (f.type === 'select') return f.options?.find((o) => o.value === v)?.label ?? String(v)
  return String(v)
}

/** Seçilen sorulara verilen yanıtlar boşsa atlanır */
export function cleanAnswers(a: AiAnswer[]): AiAnswer[] {
  return a.map((x) => ({ question: x.question.trim(), answer: x.answer.trim() })).filter((x) => x.question && x.answer)
}
