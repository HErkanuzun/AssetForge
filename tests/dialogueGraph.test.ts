// SPDX-License-Identifier: AGPL-3.0-only
// Diyalog haritası: oklar, başlangıçlar, ulaşılamayan halkalar, çakışmasız otomatik yerleşim, bağlama / çözme / silme /
// yeniden adlandırma (oklar korunur), boş yere bırakınca yeni satır, oyuncu gibi oynatma ve birleştirmede konumun korunması
import { describe, expect, it } from 'vitest'
import {
  COL_W,
  addAfter,
  autoLayout,
  cardHeight,
  connect,
  dialogueEdges,
  dialogueStarts,
  disconnect,
  freeId,
  playStep,
  positions,
  removeLine,
  renameLine,
  speakerHue,
  unreachable
} from '../src/shared/dialogueGraph'
import { mergeGameData, normalizeGameData } from '../src/shared/gamedata'
import type { DialogueLine } from '../src/shared/types'

const line = (id: string, p: Partial<DialogueLine> = {}): DialogueLine => ({ id, speaker: 'Ayla', text: '', next: '', choices: [], quest: '', event: '', ...p })

const sample = (): DialogueLine[] => [
  line('hello', {
    text: 'Welcome, traveller. Your sword looks rusty.',
    choices: [
      { text: 'Can you fix it?', next: 'repair' },
      { text: 'Heard about the wolves?', next: 'wolves' },
      { text: 'Bye.', next: '' }
    ]
  }),
  line('repair', { next: 'thanks', event: 'open_shop' }),
  line('thanks', { speaker: 'Player' }),
  line('wolves', {
    choices: [
      { text: 'I accept.', next: 'accept' },
      { text: 'Not now.', next: 'missing_line' }
    ],
    quest: 'q1'
  }),
  line('accept', { event: 'quest_accept', next: 'repair' }),
  line('loop_a', { speaker: 'Guard', next: 'loop_b' }),
  line('loop_b', { speaker: 'Guard', next: 'loop_a' }),
  line('ignored_next', { next: 'thanks', choices: [{ text: 'Only choice', next: 'repair' }] })
]

describe('edges and starts', () => {
  it('draws next arrows, one arrow per linked choice, and skips broken links', () => {
    const e = dialogueEdges(sample())
    expect(e.map((x) => x.id)).toEqual(['hello>c0', 'hello>c1', 'repair>next', 'wolves>c0', 'accept>next', 'loop_a>next', 'loop_b>next', 'ignored_next>c0'])
    expect(e.find((x) => x.id === 'hello>c1')).toMatchObject({ from: 'hello', to: 'wolves', handle: 'c1', label: 'Heard about the wolves?' })
  })

  it('starts at quest first lines and at lines nothing points to; loops alone are unreachable', () => {
    const ls = sample()
    expect(dialogueStarts(ls)).toEqual(['hello', 'ignored_next'])
    expect(dialogueStarts(ls, [{ dialogue: 'wolves' }])).toEqual(['hello', 'wolves', 'ignored_next'])
    expect(unreachable(ls)).toEqual(['loop_a', 'loop_b'])
  })
})

describe('layout', () => {
  it('places every line, columns by depth, without overlapping cards in a column', () => {
    const ls = sample()
    const pos = autoLayout(ls)
    expect([...pos.keys()].sort()).toEqual(ls.map((l) => l.id).sort())
    expect(pos.get('hello')).toEqual({ x: 0, y: 0 })
    expect(pos.get('repair')!.x).toBe(COL_W)
    expect(pos.get('thanks')!.x).toBe(2 * COL_W)
    const byX = new Map<number, { y: number; h: number }[]>()
    for (const l of ls) {
      const p = pos.get(l.id)!
      byX.set(p.x, [...(byX.get(p.x) ?? []), { y: p.y, h: cardHeight(l) }])
    }
    for (const col of byX.values()) {
      col.sort((a, b) => a.y - b.y)
      for (let i = 1; i < col.length; i++) expect(col[i].y).toBeGreaterThanOrEqual(col[i - 1].y + col[i - 1].h)
    }
    // Ulaşılamayan halka ilk konuşmanın altında
    const firstBottom = Math.max(...['hello', 'repair', 'thanks', 'wolves', 'accept'].map((id) => pos.get(id)!.y + cardHeight(ls.find((l) => l.id === id)!)))
    expect(pos.get('loop_a')!.y).toBeGreaterThan(firstBottom)
    expect(autoLayout(ls)).toEqual(pos)
  })

  it('keeps saved positions and lays out the rest', () => {
    const ls = sample().map((l) => (l.id === 'thanks' ? { ...l, x: 999, y: -5 } : l))
    const pos = positions(ls)
    expect(pos.get('thanks')).toEqual({ x: 999, y: -5 })
    expect(pos.get('hello')).toEqual(autoLayout(ls).get('hello'))
  })
})

describe('editing', () => {
  it('connects next and choices, but not a line to itself, an unknown line or next on a line with choices', () => {
    let ls = sample()
    ls = connect(ls, 'thanks', 'next', 'hello')
    expect(ls.find((l) => l.id === 'thanks')!.next).toBe('hello')
    ls = connect(ls, 'hello', 'c2', 'thanks')
    expect(ls.find((l) => l.id === 'hello')!.choices[2].next).toBe('thanks')
    expect(connect(ls, 'hello', 'next', 'thanks')).toEqual(ls)
    expect(connect(ls, 'hello', 'c0', 'hello')).toEqual(ls)
    expect(connect(ls, 'hello', 'c0', 'nope')).toEqual(ls)
    expect(connect(ls, 'hello', 'c9', 'thanks')).toEqual(ls)
  })

  it('disconnects an arrow, keeping the line and the choice', () => {
    const ls = disconnect(disconnect(sample(), 'hello>c1'), 'repair>next')
    expect(ls.find((l) => l.id === 'hello')!.choices[1]).toEqual({ text: 'Heard about the wolves?', next: '' })
    expect(ls.find((l) => l.id === 'repair')!.next).toBe('')
  })

  it('removes a line and clears the arrows into it', () => {
    const ls = removeLine(sample(), 'repair')
    expect(ls.some((l) => l.id === 'repair')).toBe(false)
    expect(ls.find((l) => l.id === 'hello')!.choices[0].next).toBe('')
    expect(ls.find((l) => l.id === 'accept')!.next).toBe('')
  })

  it('renames a line and every arrow into it, but never onto an existing id', () => {
    const ls = renameLine(sample(), 'repair', 'smith_repair')
    expect(ls.find((l) => l.id === 'hello')!.choices[0].next).toBe('smith_repair')
    expect(ls.find((l) => l.id === 'accept')!.next).toBe('smith_repair')
    expect(dialogueEdges(ls).length).toBe(dialogueEdges(sample()).length)
    expect(renameLine(sample(), 'repair', 'thanks')).toEqual(sample())
  })

  it('opens a new linked line when an arrow is dropped on an empty spot', () => {
    const r = addAfter(sample(), 'wolves', 'c1', { x: 700, y: 300 })
    const made = r.lines.find((l) => l.id === r.id)!
    expect(r.id).toBe('wolves_reply')
    expect(made).toMatchObject({ speaker: 'Ayla', quest: 'q1', x: 700, y: 300, text: '' })
    expect(r.lines.find((l) => l.id === 'wolves')!.choices[1].next).toBe('wolves_reply')
    expect(freeId(r.lines, 'wolves_reply')).toBe('wolves_reply_2')
    expect(freeId([], 'çok garip id!')).toBe('ok_garip_id')
  })
})

describe('playing', () => {
  it('offers choices, a single continue, or the end when a link is broken', () => {
    const ls = sample()
    expect(playStep(ls, 'hello')!.options.map((o) => o.next)).toEqual(['repair', 'wolves', ''])
    expect(playStep(ls, 'repair')).toMatchObject({ options: [{ next: 'thanks' }], ends: false })
    expect(playStep(ls, 'thanks')).toMatchObject({ options: [{ next: '' }], ends: true })
    expect(playStep(ls, 'wolves')!.options[1].next).toBe('')
    expect(playStep(ls, 'nope')).toBeNull()
  })

  it('gives each speaker a stable color', () => {
    expect(speakerHue('Ayla')).toBe(speakerHue(' ayla '))
    expect(speakerHue('Ayla')).toBeGreaterThanOrEqual(0)
    expect(speakerHue('Ayla')).toBeLessThan(360)
  })
})

describe('game data', () => {
  it('keeps a line where it was on the map when the AI updates it', () => {
    const cur = normalizeGameData({ dialogue: [line('a', { text: 'old', x: 10, y: 20 }), line('b')] })
    const out = mergeGameData(cur, { dialogue: [line('a', { text: 'new' }), line('c')] })
    expect(out.dialogue.map((l) => [l.id, l.text, l.x, l.y])).toEqual([
      ['a', 'new', 10, 20],
      ['b', '', undefined, undefined],
      ['c', '', undefined, undefined]
    ])
  })
})
