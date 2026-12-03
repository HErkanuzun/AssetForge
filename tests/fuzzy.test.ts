// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { fold, fuzzy, rank } from '../src/shared/fuzzy'

describe('fold', () => {
  it('lowercases and strips Turkish and other accents while keeping the length', () => {
    expect(fold('Ses Stüdyosu')).toBe('ses studyosu')
    expect(fold('IĞDIR Şehri')).toBe('igdir sehri')
    expect(fold('İçerik Çöz')).toBe('icerik coz')
    for (const s of ['Proje Kitabı', 'Ünlü İşçi', 'Ambience 🌧️ rain', 'Café']) expect(fold(s)).toHaveLength(s.length)
  })
})

describe('fuzzy', () => {
  it('matches contiguous text anywhere, ignoring case and accents', () => {
    expect(fuzzy('studyo', 'Ses Stüdyosu')).not.toBeNull()
    expect(fuzzy('KITABI', 'Proje Kitabı')).not.toBeNull()
    expect(fuzzy('xyz', 'Proje Kitabı')).toBeNull()
  })

  it('matches letters in order as an abbreviation', () => {
    const m = fuzzy('sst', 'Ses Stüdyosu')
    expect(m).not.toBeNull()
    expect(m!.hits).toEqual([0, 4, 5])
    expect(fuzzy('tss', 'Ses Stüdyosu')).toBeNull()
  })

  it('needs every word of the query, in any order', () => {
    expect(fuzzy('ortam ses', 'Ses Stüdyosu › Ortam Sesi')).not.toBeNull()
    expect(fuzzy('ortam piksel', 'Ses Stüdyosu › Ortam Sesi')).toBeNull()
  })

  it('returns hit positions for highlighting', () => {
    expect(fuzzy('kit', 'Proje Kitabı')!.hits).toEqual([6, 7, 8])
    expect(fuzzy('', 'anything')).toEqual({ score: 0, hits: [] })
  })

  it('scores a word start above a match inside a word, and contiguous above scattered', () => {
    expect(fuzzy('ses', 'Ses Stüdyosu')!.score).toBeGreaterThan(fuzzy('ses', 'Kesesi')!.score)
    expect(fuzzy('doku', 'Doku Lab')!.score).toBeGreaterThan(fuzzy('doku', 'Dört Oyun Kutusu')!.score)
  })
})

describe('rank', () => {
  const items = [
    { title: 'Atölye' },
    { title: 'Ses Stüdyosu', keywords: 'mixer müzik' },
    { title: 'Ses Stüdyosu › Ortam Sesi', keywords: 'ambience yağmur rüzgâr' },
    { title: 'Piksel', keywords: 'pixel sprite' },
    { title: 'Seslendirme kadrosu', boost: -50 }
  ]

  it('orders by score, finds keyword-only matches without highlights, and applies boosts', () => {
    const r = rank('ses', items)
    expect(r.map((x) => x.item.title)).toEqual(['Ses Stüdyosu', 'Ses Stüdyosu › Ortam Sesi', 'Seslendirme kadrosu'])
    const kw = rank('yagmur', items)
    expect(kw).toHaveLength(1)
    expect(kw[0].item.title).toBe('Ses Stüdyosu › Ortam Sesi')
    expect(kw[0].hits).toEqual([])
    expect(rank('sprite', items)[0].item.title).toBe('Piksel')
  })

  it('keeps the given order for an empty query and honours the limit', () => {
    expect(rank('', items).map((x) => x.item.title)).toEqual(items.map((x) => x.title))
    expect(rank('', items, 2)).toHaveLength(2)
  })
})
