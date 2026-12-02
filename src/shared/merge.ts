// SPDX-License-Identifier: AGPL-3.0-only
// Üç yönlü proje birleştirme: aynı projeyi iki yerde (iki pencere, iki bilgisayar, masaüstü ve web) değiştirince
// farklı asset'leri, hatları, düğümleri, bölümleri düzenleyenlerin değişiklikleri birbirini silmez.
// Kimlikli listeler (id alanı olan) öğe öğe birleşir; aynı alanı iki taraf değiştirdiyse "mine" kazanır.

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Anahtar sırasından bağımsız JSON (birleştirme anahtarları farklı sırayla üretebilir) */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (isObj(v))
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
      .join(',')}}`
  return JSON.stringify(v) ?? 'null'
}
export const same = (a: unknown, b: unknown) => a === b || stable(a) === stable(b)
const hasIds = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === 'string')

function mergeById(base: { id: string }[], mine: { id: string }[], theirs: { id: string }[]): unknown[] {
  const b = new Map(base.map((x) => [x.id, x]))
  const m = new Map(mine.map((x) => [x.id, x]))
  const out: unknown[] = []
  for (const t of theirs) {
    const inBase = b.get(t.id)
    const inMine = m.get(t.id)
    if (inBase && !inMine) continue // ben sildim
    if (inMine) out.push(inBase ? merge3(inBase, inMine, t) : inMine)
    else out.push(t) // onlar ekledi
  }
  const kept = new Set(theirs.map((t) => t.id))
  for (const x of mine) {
    if (kept.has(x.id)) continue
    // Ben ekledim ya da onlar sildi ama ben değiştirdim: emeğim kaybolmasın
    if (!b.has(x.id) || !same(b.get(x.id), x)) out.push(x)
  }
  return out
}

/** Üç yönlü birleştirme: base = istemcinin yüklediği, mine = istemcinin gönderdiği, theirs = diskteki güncel */
export function merge3<T>(base: T, mine: T, theirs: T): T {
  if (same(mine, base)) return theirs
  if (same(theirs, base)) return mine
  if (isObj(base) && isObj(mine) && isObj(theirs)) {
    const out: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge3(base[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out as T
  }
  const arr = (v: unknown) => (Array.isArray(v) ? v : [])
  if ((hasIds(mine) || hasIds(theirs) || hasIds(base)) && Array.isArray(mine) && Array.isArray(theirs)) {
    return mergeById(arr(base) as { id: string }[], mine as { id: string }[], theirs as { id: string }[]) as T
  }
  return mine
}
