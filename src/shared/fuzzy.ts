// SPDX-License-Identifier: AGPL-3.0-only
// Bulanık arama (komut paleti). Türkçe ve aksanlı harfler katlanır (ş→s, ı→i, ü→u…), büyük / küçük harf fark etmez.
// Sorgudaki her kelime metinde geçmeli: önce bitişik, olmazsa harf harf sırayla ("sst" → "Ses Stüdyosu").
// Kelime başı ve ardışık harfler puanı artırır; eşleşen harflerin yerleri vurgulamak için döner.

const FOLD: Record<string, string> = {
  ı: 'i',
  ş: 's',
  ğ: 'g',
  ü: 'u',
  ö: 'o',
  ç: 'c',
  â: 'a',
  î: 'i',
  û: 'u',
  á: 'a',
  à: 'a',
  ä: 'a',
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  í: 'i',
  ó: 'o',
  ú: 'u',
  ñ: 'n',
  ß: 's'
}

/** Küçük harfe çevirip aksanları atar; uzunluk korunur (her karakter tek karaktere döner) */
export function fold(s: string): string {
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const l = s[i].toLocaleLowerCase('tr')[0] ?? s[i]
    out += FOLD[l] ?? l
  }
  return out
}

const SEP = /[\s\-_/·›>:.,()[\]]/
const isWordStart = (text: string, i: number) => i === 0 || SEP.test(text[i - 1])

export interface FuzzyMatch {
  score: number
  /** Metinde eşleşen karakterlerin yerleri (artan sırada) */
  hits: number[]
}

function matchToken(t: string, text: string): FuzzyMatch | null {
  // Bitişik eşleşme: kelime başında olanı ve öndekini tercih et
  let best: FuzzyMatch | null = null
  for (let at = text.indexOf(t); at !== -1; at = text.indexOf(t, at + 1)) {
    const score = 10 * t.length + (isWordStart(text, at) ? 25 : 0) + (at === 0 ? 10 : 0) - at * 0.05
    if (!best || score > best.score) best = { score, hits: Array.from({ length: t.length }, (_, k) => at + k) }
  }
  if (best) return best
  // Uzun kelime ya da uzun metinde kısaltma araması yapılmaz (geri izleme pahalılaşmasın)
  if (t.length > 24 || text.length > 400) return null
  // Kısaltma: her harf ya bir kelimenin başında ya da bir öncekinin hemen ardında ("sst" → "Ses Stüdyosu").
  // Kelime ortalarına dağılmış harfler eşleşmez; aksi halde neredeyse her şey her şeye uyardı.
  const hits = acronym(t, text, 0, 0, -2)
  if (!hits) return null
  let score = 0
  for (let k = 0; k < hits.length; k++) score += 1 + (k > 0 && hits[k] === hits[k - 1] + 1 ? 4 : 0) + (isWordStart(text, hits[k]) ? 6 : 0)
  return { score, hits }
}

function acronym(t: string, text: string, ti: number, from: number, prev: number): number[] | null {
  if (ti === t.length) return []
  for (let i = from; i < text.length; i++) {
    if (text[i] !== t[ti] || (i !== prev + 1 && !isWordStart(text, i))) continue
    const rest = acronym(t, text, ti + 1, i + 1, i)
    if (rest) return [i, ...rest]
  }
  return null
}

/** Sorgu metne uyuyorsa puan ve vurgulanacak yerler; uymuyorsa null. Boş sorgu her şeye 0 puanla uyar. */
export function fuzzy(query: string, text: string): FuzzyMatch | null {
  const q = fold(query).trim()
  if (!q) return { score: 0, hits: [] }
  const f = fold(text)
  let score = 0
  const hits = new Set<number>()
  for (const t of q.split(/\s+/)) {
    const m = matchToken(t, f)
    if (!m) return null
    score += m.score
    for (const h of m.hits) hits.add(h)
  }
  // Eşit eşleşmede kısa metin öne geçsin
  score -= f.length * 0.02
  return { score, hits: Array.from(hits).sort((a, b) => a - b) }
}

export interface Rankable {
  title: string
  /** Başlıkta görünmeyen ek arama kelimeleri */
  keywords?: string
  /** Sıralamaya eklenen sabit puan (ör. sayfalar asset'lerden önce gelsin) */
  boost?: number
}

export interface Ranked<T> {
  item: T
  score: number
  /** Başlıkta vurgulanacak yerler (yalnız ek kelimelerle bulunduysa boş) */
  hits: number[]
}

/** Öğeleri sorguya göre sıralar; eşit puanda verilen sıra korunur */
export function rank<T extends Rankable>(query: string, items: readonly T[], limit = 60): Ranked<T>[] {
  const out: (Ranked<T> & { i: number })[] = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    const inTitle = fuzzy(query, item.title)
    const inAll = inTitle || !item.keywords ? null : fuzzy(query, `${item.title} ${item.keywords}`)
    if (inTitle) out.push({ item, score: inTitle.score + (item.boost ?? 0), hits: inTitle.hits, i })
    else if (inAll) out.push({ item, score: inAll.score * 0.7 + (item.boost ?? 0), hits: [], i })
  }
  out.sort((a, b) => b.score - a.score || a.i - b.i)
  return out.slice(0, limit).map(({ item, score, hits }) => ({ item, score, hits }))
}
