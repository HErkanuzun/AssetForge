// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası: veri düzeltme, kart yerleşimi, kitap dışa aktarımı, yapay zekâ bağlamı ve eylemleri
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BOARD_H,
  BOARD_W,
  CARD_H,
  CARD_W,
  CIRCLES,
  CIRCLE_MODELS,
  arrangeByChapter,
  emptyStoryRoom,
  makeCards,
  newCircle,
  normalizeStoryRoom,
  previousTail,
  readingMinutes,
  storyContext,
  storyMarkdown,
  totals,
  wordCount
} from '../src/shared/story'
import { defaultProject } from '../src/shared/templates'
import type { Project, StoryRoom } from '../src/shared/types'

const structured = vi.fn()
vi.mock('../src/main/providers/claude', () => ({
  structured: (...a: unknown[]) => structured(...a),
  bibleContext: () => 'BIBLE'
}))
vi.mock('../src/main/settings', () => ({
  providerFor: () => ({ id: 'claude', name: 'Claude', kind: 'anthropic', baseUrl: '', model: 'm', vision: true, builtin: true }),
  cliProvider: (e: string) => ({ id: `cli_${e}`, name: e, kind: 'cli', cli: e, baseUrl: '', model: '', vision: true })
}))
const { storyAi } = await import('../src/main/ai/story')

const room = (): StoryRoom => ({
  chapters: [
    { id: 'c1', title: 'Kum', summary: 'Kervan çölde kaybolur.', text: 'Rüzgâr dindi.\n\nKimse konuşmadı.', status: 'draft' },
    { id: 'c2', title: 'Kuyu', summary: '', text: '', status: 'idea' }
  ],
  cards: [
    { id: 'k1', title: 'Harita yanıyor', text: 'Rehber haritayı yakar.', color: 'green', x: 40, y: 40, rot: 1, chapterId: 'c1' },
    { id: 'k2', title: 'Kuyudaki ses', text: '', color: 'white', x: 300, y: 40, rot: -1 }
  ],
  links: [{ id: 'l1', from: 'k1', to: 'k2' }],
  circles: [newCircle('quest', 'Ana döngü')],
  voice: 'Üçüncü şahıs, geçmiş zaman'
})

const project = (r: StoryRoom = room()): Project => {
  const p = defaultProject('/tmp/x')
  p.bible.projectName = 'Kum Yolu'
  p.storyRoom = r
  return p
}

describe('Hikâye Odası verisi', () => {
  it('bozuk veriyi düzeltir: kartlar panoda kalır, kırık iplerle bağlar düşer', () => {
    const r = normalizeStoryRoom({
      chapters: [{ id: 'a', title: 'A', text: 'x', status: 'nope' } as never],
      cards: [{ id: 'k', title: 'K', text: '', color: 'mor', x: 99999, y: -50, rot: 40, chapterId: 'yok' } as never, { id: 'm', title: 'M', text: '', color: 'pink', x: 10, y: 10, rot: 0 } as never],
      links: [
        { id: 'l1', from: 'k', to: 'yok' },
        { id: 'l2', from: 'k', to: 'k' },
        { id: 'l3', from: 'k', to: 'm' }
      ],
      circles: [{ id: 'c', name: '', model: 'garip', steps: [] } as never]
    })
    expect(r.chapters[0].status).toBe('idea')
    expect(r.cards[0]).toMatchObject({ color: 'yellow', x: BOARD_W - CARD_W, y: 0, rot: 6 })
    expect(r.cards[0].chapterId).toBeUndefined()
    expect(r.links.map((l) => l.id)).toEqual(['l3'])
    expect(r.circles[0].model).toBe('harmon')
    expect(r.circles[0].steps).toHaveLength(CIRCLES.harmon.steps.length)
    expect(normalizeStoryRoom(undefined)).toEqual(emptyStoryRoom())
  })

  it('her döngü kalıbının adımları dolu ve yeni döngü onları kopyalar', () => {
    for (const m of CIRCLE_MODELS) {
      const def = CIRCLES[m]
      expect(def.steps.length).toBeGreaterThanOrEqual(4)
      for (const s of def.steps) expect(s.title && s.hint).toBeTruthy()
      const c = newCircle(m)
      expect(c.steps.map((s) => s.title)).toEqual(def.steps.map((s) => s.title))
      expect(new Set(c.steps.map((s) => s.id)).size).toBe(c.steps.length)
    }
    expect(CIRCLES.harmon.steps).toHaveLength(8)
    expect(CIRCLES.hero.steps).toHaveLength(12)
  })

  it('kelime sayar, okuma süresi en az bir dakika', () => {
    expect(wordCount('  bir iki\n\nüç  ')).toBe(3)
    expect(wordCount('')).toBe(0)
    expect(readingMinutes(0)).toBe(1)
    expect(readingMinutes(2300)).toBe(10)
    expect(totals(room())).toMatchObject({ chapters: 2, words: 4 })
  })

  it('yeni kartlar üst üste binmez ve panonun içinde kalır', () => {
    const existing = room().cards
    const made = makeCards(
      existing,
      Array.from({ length: 30 }, (_, i) => ({ title: `K${i}`, text: '' }))
    )
    const all = [...existing, ...made]
    for (const c of made) {
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.x).toBeLessThanOrEqual(BOARD_W - CARD_W)
      expect(c.y).toBeLessThanOrEqual(BOARD_H - CARD_H)
      const hit = all.filter((o) => o !== c && Math.abs(o.x - c.x) < CARD_W && Math.abs(o.y - c.y) < CARD_H)
      expect(hit).toEqual([])
    }
  })

  it('bölümlere göre dizince her bölüm kendi sütununda, bölümsüzler en sonda', () => {
    const r = room()
    r.cards.push({ id: 'k3', title: 'İkinci', text: '', color: 'pink', x: 900, y: 900, rot: 0, chapterId: 'c2' })
    const cards = arrangeByChapter(r)
    const x = (id: string) => cards.find((c) => c.id === id)!.x
    expect(x('k1')).toBeLessThan(x('k3'))
    expect(x('k3')).toBeLessThan(x('k2'))
  })

  it('kitap dosyası: başlık, bölümler, boş bölümde özet ve döngüler', () => {
    const r = room()
    r.chapters[1].summary = 'Kuyuya inerler.'
    r.circles[0].steps[0].text = 'Kervan yola çıkar.'
    const md = storyMarkdown(project(r))
    expect(md.startsWith('# Kum Yolu\n')).toBe(true)
    expect(md).toContain('## Kum\n\nRüzgâr dindi.\n\nKimse konuşmadı.')
    expect(md).toContain('*Kuyuya inerler.*')
    expect(md).toContain('### Ana döngü')
    expect(md).toContain('Kervan yola çıkar.')
    expect(md).not.toMatch(/\n{3,}/)
  })

  it('yapay zekâ bağlamı: üslup, odak bölümün kartları, dolu döngü adımları', () => {
    const r = room()
    r.circles[0].steps[1].text = 'Suyu bulmak'
    const ctx = storyContext(r, 'c1')
    expect(ctx).toContain('NARRATIVE VOICE: Üçüncü şahıs')
    expect(ctx).toContain('1. Kum [draft, 4 words] ← THIS CHAPTER')
    expect(ctx).toContain('SCENE CARDS FOR THIS CHAPTER:\n- Harita yanıyor')
    expect(ctx).toContain('IDEA CARDS ON THE BOARD:\n- Kuyudaki ses')
    expect(ctx).toContain('Suyu bulmak')
    expect(previousTail(r, 'c2')).toBe('Rüzgâr dindi.\n\nKimse konuşmadı.')
    expect(previousTail(r, 'c1')).toBe('')
  })
})

describe('Hikâye Odası yapay zekâsı', () => {
  beforeEach(() => structured.mockReset())

  it('devam ettirirken bölümün sonunu ve önceki bölümü verir, seçili motoru kullanır', async () => {
    structured.mockResolvedValue({ data: { text: '  Yeni paragraf.  ', note: 'not' }, usd: 0 })
    const r = room()
    r.chapters[1].text = 'Kuyunun dibi karanlıktı.'
    const res = await storyAi({ action: 'continue', project: project(r), engine: 'codex', chapterId: 'c2' })
    expect(res.text).toBe('Yeni paragraf.')
    const [, , content, , , , prov] = structured.mock.calls[0]
    const prompt = (content as { text: string }[])[0].text
    expect(prompt).toContain('Kuyunun dibi karanlıktı.')
    expect(prompt).toContain('BIBLE')
    expect((prov as { id: string }).id).toBe('cli_codex')
  })

  it('bölüm gerekmeyen eylem dışında bölümsüz isteği reddeder; yeniden yazma istek ister', async () => {
    await expect(storyAi({ action: 'draft', project: project(), engine: 'api' })).rejects.toThrow()
    await expect(storyAi({ action: 'rewrite', project: project(), engine: 'api', chapterId: 'c1' })).rejects.toThrow()
    await expect(storyAi({ action: 'expand', project: project(), engine: 'api', chapterId: 'c2' })).rejects.toThrow()
    expect(structured).not.toHaveBeenCalled()
  })

  it('kart önerilerinde bölüm numarasını bölüm kimliğine çevirir, sayıyı sınırlar', async () => {
    structured.mockResolvedValue({
      data: {
        cards: [
          { title: 'A', text: 'a', color: 'pink', chapter: 2 },
          { title: 'B', text: 'b', color: 'blue', chapter: 0 },
          { title: 'C', text: 'c', color: 'green', chapter: 9 }
        ],
        note: ''
      },
      usd: 0.01
    })
    const res = await storyAi({ action: 'cards', project: project(), engine: 'api', count: 2 })
    expect(res.cards).toEqual([
      { title: 'A', text: 'a', color: 'pink', chapterId: 'c2' },
      { title: 'B', text: 'b', color: 'blue' }
    ])
    expect(res.usd).toBe(0.01)
  })

  it('döngü doldururken adım sayısını korur, eksik adımda eski metin kalır', async () => {
    const r = room()
    r.circles[0].steps[5].text = 'eski ödül'
    structured.mockResolvedValue({ data: { steps: ['1', '2', '3'], note: '' }, usd: 0 })
    const res = await storyAi({ action: 'circle', project: project(r), engine: 'api', circleId: r.circles[0].id })
    expect(res.steps).toHaveLength(r.circles[0].steps.length)
    expect(res.steps!.slice(0, 3)).toEqual(['1', '2', '3'])
    expect(res.steps![5]).toBe('eski ödül')
  })
})
