// SPDX-License-Identifier: AGPL-3.0-only
// Diyalog haritası: satırlar düğüm, "sonra" ve seçenekler ok. Başlangıçları bulur, katmanlı otomatik yerleşim yapar,
// okları bağlar / çözer ve konuşmayı oyuncu gibi adım adım oynatır. Saf TypeScript (arayüz ve testler aynı kodu kullanır).
import type { DialogueLine, GameQuest } from './types'
import { L } from './i18n'

/** Kaynak tutamağı: 'next' ya da seçenek sırası 'c0', 'c1'… */
export type DialogueHandle = 'next' | `c${number}`

export interface DialogueEdge {
  id: string
  from: string
  to: string
  handle: DialogueHandle
  /** Seçeneğin metni ('' = düz devam) */
  label: string
}

export const COL_W = 320
export const ROW_H = 190

export function dialogueEdges(lines: DialogueLine[]): DialogueEdge[] {
  const ids = new Set(lines.map((l) => l.id))
  const out: DialogueEdge[] = []
  for (const l of lines) {
    if (l.choices.length)
      l.choices.forEach((c, i) => {
        if (c.next && ids.has(c.next)) out.push({ id: `${l.id}>c${i}`, from: l.id, to: c.next, handle: `c${i}`, label: c.text })
      })
    else if (l.next && ids.has(l.next)) out.push({ id: `${l.id}>next`, from: l.id, to: l.next, handle: 'next', label: '' })
  }
  return out
}

/** Konuşmanın başladığı satırlar: bir görevin ilk satırı ya da hiçbir satırın göstermediği satırlar (sırayla) */
export function dialogueStarts(lines: DialogueLine[], quests: Pick<GameQuest, 'dialogue'>[] = []): string[] {
  const pointed = new Set(dialogueEdges(lines).map((e) => e.to))
  const fromQuest = new Set(quests.map((q) => q.dialogue).filter(Boolean))
  return lines.filter((l) => fromQuest.has(l.id) || !pointed.has(l.id)).map((l) => l.id)
}

/** Hiçbir başlangıçtan ulaşılamayan satırlar (yalnızca kendi aralarında dönen halkalar) */
export function unreachable(lines: DialogueLine[], quests: Pick<GameQuest, 'dialogue'>[] = []): string[] {
  const adj = adjacency(lines)
  const seen = new Set<string>()
  const stack = [...dialogueStarts(lines, quests)]
  while (stack.length) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...(adj.get(id) ?? []))
  }
  return lines.filter((l) => !seen.has(l.id)).map((l) => l.id)
}

function adjacency(lines: DialogueLine[]): Map<string, string[]> {
  const adj = new Map<string, string[]>(lines.map((l) => [l.id, []]))
  for (const e of dialogueEdges(lines)) adj.get(e.from)!.push(e.to)
  return adj
}

/** Kartın yaklaşık yüksekliği (piksel): başlık, en çok 4 satır metin, rozetler, seçenekler ya da "sonra", kimlik */
export function cardHeight(l: DialogueLine): number {
  const textLines = Math.min(4, Math.max(1, Math.ceil(l.text.length / 34)))
  const badges = l.event || l.quest || l.voice ? 24 : 0
  return 34 + textLines * 17 + 10 + badges + Math.max(1, l.choices.length) * 28 + 22
}

const GAP = 28

/**
 * Katmanlı yerleşim: her başlangıçtan genişlik öncelikli, sütun = ilk ulaşıldığı derinlik; kartlar sütunda kendi
 * yükseklikleriyle alt alta. Her konuşma kendi bandında kalır; ulaşılamayan halkalar en alta dizilir.
 * Sonuç kimlik → sol üst köşe.
 */
export function autoLayout(lines: DialogueLine[], quests: Pick<GameQuest, 'dialogue'>[] = []): Map<string, { x: number; y: number }> {
  const adj = adjacency(lines)
  const byId = new Map(lines.map((l) => [l.id, l]))
  const pos = new Map<string, { x: number; y: number }>()
  let top = 0
  const place = (root: string) => {
    if (pos.has(root)) return
    const colY = new Map<number, number>()
    const queue: [string, number][] = [[root, 0]]
    const local = new Set<string>([root])
    let bottom = top
    while (queue.length) {
      const [id, d] = queue.shift()!
      const y = colY.get(d) ?? top
      pos.set(id, { x: d * COL_W, y })
      const h = cardHeight(byId.get(id)!)
      colY.set(d, y + h + GAP)
      bottom = Math.max(bottom, y + h)
      for (const n of adj.get(id) ?? [])
        if (!pos.has(n) && !local.has(n)) {
          local.add(n)
          queue.push([n, d + 1])
        }
    }
    top = bottom + GAP * 2
  }
  for (const s of dialogueStarts(lines, quests)) place(s)
  for (const l of lines) place(l.id)
  return pos
}

/** Haritadaki konum: kayıtlıysa o, değilse otomatik yerleşim */
export function positions(lines: DialogueLine[], quests: Pick<GameQuest, 'dialogue'>[] = []): Map<string, { x: number; y: number }> {
  const auto = lines.some((l) => l.x === undefined || l.y === undefined) ? autoLayout(lines, quests) : null
  return new Map(lines.map((l) => [l.id, l.x !== undefined && l.y !== undefined ? { x: l.x, y: l.y } : auto!.get(l.id)!]))
}

/** Oku bağlar: "sonra" ya da seçenek (seçenekli satırın "sonra"sı kullanılmaz). Kendine bağlanmaz. */
export function connect(lines: DialogueLine[], from: string, handle: DialogueHandle, to: string): DialogueLine[] {
  if (from === to || !lines.some((l) => l.id === to)) return lines
  return lines.map((l) => {
    if (l.id !== from) return l
    if (handle === 'next') return l.choices.length ? l : { ...l, next: to }
    const i = Number(handle.slice(1))
    if (!(i >= 0 && i < l.choices.length)) return l
    return { ...l, choices: l.choices.map((c, j) => (j === i ? { ...c, next: to } : c)) }
  })
}

/** Oku çözer (satır ve seçenek kalır, yalnızca hedef boşalır) */
export function disconnect(lines: DialogueLine[], edgeId: string): DialogueLine[] {
  const [from, handle] = edgeId.split('>') as [string, DialogueHandle]
  return lines.map((l) => {
    if (l.id !== from) return l
    if (handle === 'next') return { ...l, next: '' }
    const i = Number(handle?.slice(1))
    return { ...l, choices: l.choices.map((c, j) => (j === i ? { ...c, next: '' } : c)) }
  })
}

/** Satırı siler ve ona giden okları boşaltır (görevin ilk satırı da boşalır) */
export function removeLine(lines: DialogueLine[], id: string): DialogueLine[] {
  return lines
    .filter((l) => l.id !== id)
    .map((l) => (l.next === id || l.choices.some((c) => c.next === id) ? { ...l, next: l.next === id ? '' : l.next, choices: l.choices.map((c) => (c.next === id ? { ...c, next: '' } : c)) } : l))
}

/** Satırın kimliğini değiştirir; ona giden "sonra" ve seçenekler de yeni kimliği gösterir. Kimlik doluysa değişmez. */
export function renameLine(lines: DialogueLine[], from: string, to: string): DialogueLine[] {
  if (!to || to === from || lines.some((l) => l.id === to)) return lines
  return lines.map((l) => ({
    ...l,
    id: l.id === from ? to : l.id,
    next: l.next === from ? to : l.next,
    choices: l.choices.some((c) => c.next === from) ? l.choices.map((c) => (c.next === from ? { ...c, next: to } : c)) : l.choices
  }))
}

/** Kullanılmayan bir kimlik: base, base_2, base_3… */
export function freeId(lines: DialogueLine[], base: string): string {
  const ids = new Set(lines.map((l) => l.id))
  const b =
    base
      .replace(/[^A-Za-z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '') || 'line'
  if (!ids.has(b)) return b
  for (let i = 2; ; i++) if (!ids.has(`${b}_${i}`)) return `${b}_${i}`
}

/** Bir satırdan sonra gelen yeni satır (seçenek tutamağından ya da "sonra"dan), sağına yerleştirilir */
export function addAfter(lines: DialogueLine[], from: string, handle: DialogueHandle, at: { x: number; y: number }): { lines: DialogueLine[]; id: string } {
  const src = lines.find((l) => l.id === from)
  const id = freeId(lines, `${from.replace(/_\d+$/, '')}_${handle === 'next' ? 'next' : 'reply'}`)
  const line: DialogueLine = { id, speaker: src?.speaker ?? '', text: '', next: '', choices: [], quest: src?.quest ?? '', event: '', x: at.x, y: at.y }
  return { lines: connect([...lines, line], from, handle, id), id }
}

// ---------------------------------------------------------------------------
// Oynatma

export interface PlayOption {
  text: string
  /** '' = konuşma biter */
  next: string
}

export interface PlayStep {
  line: DialogueLine
  options: PlayOption[]
  /** Bu satırdan sonra konuşma biter */
  ends: boolean
}

/** Satırın oyuncuya sunduğu seçimler: seçenekler ya da tek bir "Devam"; kırık bağlantılar konuşmayı bitirir */
export function playStep(lines: DialogueLine[], id: string): PlayStep | null {
  const line = lines.find((l) => l.id === id)
  if (!line) return null
  const ids = new Set(lines.map((l) => l.id))
  const ok = (n: string) => (n && ids.has(n) ? n : '')
  const options: PlayOption[] = line.choices.length
    ? line.choices.map((c) => ({ text: c.text.trim() || L('(boş seçenek)', '(empty choice)', '（空选项）'), next: ok(c.next) }))
    : [{ text: ok(line.next) ? L('Devam', 'Continue', '继续') : L('Bitir', 'End', '结束'), next: ok(line.next) }]
  return { line, options, ends: options.every((o) => !o.next) }
}

/** Konuşmacının haritadaki rengi (adından sabit bir ton) */
export function speakerHue(name: string): number {
  let h = 0
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 360
}
