// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye haritası: kaynak, kapsam, otomatik yerleşim, önerinin uygulanması, yapay zekâ özeti
import { describe, expect, it } from 'vitest'
import type { Project, WorldMap } from '../src/shared/types'
import { newMap } from '../src/shared/worldMap'
import { analyzeMap, navGrid, type HeightGrid } from '../src/shared/mapRaster'
import { applyPlacement, autoPlace, mapDigest, regionSpots, snapper, storyCoverage, storyDigest, storySource, type StoryPlacement } from '../src/shared/mapStory'

const flat = (res: number, v = 0.3): HeightGrid => ({ res, h: new Float32Array(res * res).fill(v) })

function testMap(o: Partial<WorldMap> = {}): WorldMap {
  const m = newMap('Test', { sizeM: 2000, heightM: 100, res: 505 })
  m.stages = [{ id: 's1', name: 'Bir' }]
  return { ...m, ...o }
}

const project = {
  design: {
    story: {
      acts: [
        { id: 'a1', title: 'Uyanış', summary: 'Köyde başlar', beats: [] },
        { id: 'a2', title: 'Çatlak', summary: 'Kuzeye geçilir', beats: [] },
        { id: 'a3', title: 'Kırılma', summary: 'Son', beats: [] }
      ],
      characters: [
        { id: 'c1', name: 'Mara', role: 'Rehber', description: '', arc: '' },
        { id: 'c2', name: 'Oren', role: 'Kötü', description: '', arc: '' }
      ]
    }
  },
  storyRoom: {
    chapters: [
      { id: 'ch1', title: 'Köy', summary: 'Mara ile tanışma', text: '', status: 'draft' },
      { id: 'ch2', title: 'Orman', summary: 'İz sürme', text: '', status: 'draft' },
      { id: 'ch3', title: 'Geçit', summary: 'Oren görünür', text: '', status: 'draft' },
      { id: 'ch4', title: 'Kale', summary: 'Son yüzleşme', text: '', status: 'draft' }
    ]
  },
  gameData: {
    quests: [{ id: 'q1', title: 'Kayıp kuzu', summary: 'Kuzuyu bul', region: '', giver: 'Demirci Aslı', objectives: [], requires: '', dialogue: '' }],
    dialogue: [
      { speaker: 'Mara', text: 'Merhaba' },
      { speaker: 'Player', text: 'Selam' },
      { speaker: 'Yaşlı Kadın', text: '...' }
    ]
  }
} as unknown as Project

describe('storySource', () => {
  it('collects acts, chapters, characters, quest givers and speakers once', () => {
    const s = storySource(project)
    expect(s.acts).toHaveLength(3)
    expect(s.chapters).toHaveLength(4)
    expect(s.npcs.map((n) => n.name)).toEqual(['Mara', 'Oren', 'Demirci Aslı', 'Yaşlı Kadın'])
    expect(s.npcs.find((n) => n.name === 'Demirci Aslı')?.quests).toEqual(['q1'])
  })
  it('works on an empty project', () => {
    const s = storySource({} as Project)
    expect(s.acts.length + s.chapters.length + s.npcs.length + s.quests.length).toBe(0)
  })
})

describe('coverage', () => {
  it('reports unplaced chapters and chapters out of stage order', () => {
    const src = storySource(project)
    const m = testMap({
      stages: [
        { id: 's1', name: 'Bir' },
        { id: 's2', name: 'İki' }
      ],
      pois: [
        { id: 'p1', name: 'Köy', kind: 'story', x: 0.2, y: 0.2, stage: 's2', note: '', chapter: 'ch1' },
        { id: 'p2', name: 'Orman', kind: 'story', x: 0.4, y: 0.4, stage: 's1', note: '', chapter: 'ch2' },
        { id: 'p3', name: '', kind: 'npc', x: 0.5, y: 0.5, stage: 's1', note: '' }
      ]
    })
    const c = storyCoverage(m, src)
    expect(c.chapters.filter((x) => x.poi)).toHaveLength(2)
    expect(c.issues.some((i) => i.text.includes('2 hikâye bölümü'))).toBe(true)
    expect(c.issues.some((i) => i.level === 'warn' && i.ref === 'p2')).toBe(true)
    expect(c.issues.some((i) => i.ref === 'p3')).toBe(true)
    expect(c.issues.some((i) => i.text.includes('Kayıp kuzu'))).toBe(true)
  })

  it('what is placed on another map of the project is not missing here', () => {
    const src = storySource(project)
    const far = testMap({ id: 'far', name: 'Uzak', pois: src.chapters.map((c, i) => ({ id: `f${i}`, name: c.title, kind: 'story', x: 0.5, y: 0.5, stage: 's1', chapter: c.id, note: '' })) })
    const c = storyCoverage(testMap(), src, [far])
    expect(c.chapters.every((x) => !x.poi && x.on === 'Uzak')).toBe(true)
    expect(c.issues.some((i) => i.text.includes('hikâye bölümü haritada yok'))).toBe(false)
  })
})

describe('placement', () => {
  const m = testMap()
  const g = flat(81)
  const nav = navGrid(m, g, null)

  it('auto layout: stages from acts, chapters in order outward, a breaking point per act end, NPCs and quests', () => {
    const src = storySource(project)
    const pl = autoPlace({ map: m, src, nav, water: null })
    expect(pl.stages.map((s) => s.actId)).toEqual(['a1', 'a2', 'a3'])
    const story = pl.pois.filter((p) => p.kind === 'story')
    expect(story.map((p) => p.chapter)).toEqual(['ch1', 'ch2', 'ch3', 'ch4'])
    // bölüm aşamaları azalmaz
    for (let i = 1; i < story.length; i++) expect(story[i].stage).toBeGreaterThanOrEqual(story[i - 1].stage)
    const breaks = pl.pois.filter((p) => p.kind === 'breaking')
    expect(breaks.map((b) => b.unlocks)).toEqual([1, 2])
    expect(pl.pois.filter((p) => p.kind === 'spawn')).toHaveLength(1)
    expect(pl.pois.filter((p) => p.kind === 'npc').map((p) => p.npc)).toEqual(['c1', 'c2', 'Demirci Aslı', 'Yaşlı Kadın'])
    expect(pl.pois.find((p) => p.kind === 'quest')?.quest).toBe('q1')
    // kenardan pay
    for (const p of pl.pois.filter((q) => q.kind === 'story' || q.kind === 'breaking')) {
      expect(Math.min(p.x, p.y, 1 - p.x, 1 - p.y)).toBeGreaterThanOrEqual(0.04)
    }

    // uygulanınca hikâye yolu baştan sona yürünebilir ve kırılma noktaları aşamaları açar
    const { map: out, added } = applyPlacement(m, pl, snapper(nav, null))
    expect(added).toBe(pl.pois.length)
    expect(out.stages.map((s) => s.name)).toEqual(['Uyanış', 'Çatlak', 'Kırılma'])
    expect(out.stages[0].id).toBe('s1')
    const r = analyzeMap(out, g, null)
    expect(r.legs.length).toBeGreaterThanOrEqual(4)
    expect(r.legs.every((l) => l.ok)).toBe(true)
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([])
    const br = out.pois.filter((p) => p.kind === 'breaking')
    expect(br.map((b) => out.stages.findIndex((s) => s.id === b.unlocks))).toEqual([1, 2])
    expect(storyCoverage(out, storySource(project)).chapters.every((c) => c.poi)).toBe(true)

    // ikinci kez uygulamak tekrar eklemez
    expect(applyPlacement(out, pl).added).toBe(0)
  })

  it('snaps points off deep water and cliffs', () => {
    const n = 41
    const w = new Float32Array(n * n)
    for (let y = 0; y < n; y++) for (let x = 0; x < 20; x++) w[y * n + x] = 10
    const nv = navGrid(m, flat(n), w)
    const p = snapper(nv, w)({ x: 0.1, y: 0.5 })
    expect(p.x).toBeGreaterThanOrEqual(20 / (n - 1) - 1e-9)
    expect(p.y).toBeCloseTo(0.5, 1)
  })

  it('applies an AI proposal: clamps, links ids, keeps extra stages', () => {
    const pl: StoryPlacement = {
      stages: [{ name: 'A' }, { name: 'B' }],
      pois: [
        { kind: 'breaking', name: 'Çatlak', x: 1.4, y: -2, stage: 0, unlocks: 1 },
        { kind: 'npc', name: 'Mara', x: 0.5, y: 0.5, stage: 0, npc: 'c1' },
        { kind: 'npc', name: 'Mara 2', x: 0.6, y: 0.5, stage: 0, npc: 'c1' }
      ],
      note: ''
    }
    const { map: out, added } = applyPlacement(m, pl)
    expect(added).toBe(2)
    expect(out.stages.map((s) => s.name)).toEqual(['A', 'B'])
    const b = out.pois.find((p) => p.kind === 'breaking')!
    expect([b.x, b.y]).toEqual([1, 0])
    expect(b.unlocks).toBe(out.stages[1].id)
  })
})

describe('digests', () => {
  it('describes the map grid, regions and points for the AI', () => {
    const m = testMap({ pois: [{ id: 'sp', name: 'Başlangıç', kind: 'spawn', x: 0.5, y: 0.5, stage: '', note: '' }] })
    const n = 33
    const w = new Float32Array(n * n)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) w[y * n + x] = 10
    const paint = new Uint8Array(64 * 64).fill(1)
    const spots = regionSpots(paint, 64, () => ({ id: 'r1', name: 'Çayır' }))
    expect(spots).toHaveLength(1)
    expect(spots[0].share).toBeCloseTo(1, 5)
    const d = mapDigest(m, navGrid(m, flat(n), w), w, spots, paint, 64, 8)
    expect(d).toContain('~1111111')
    expect(d).toContain('1 = Çayır')
    expect(d).toContain('spawn "Başlangıç" at 0.50,0.50')
    const s = storyDigest(storySource(project))
    expect(s).toContain('[ch3] Geçit')
    expect(s).toContain('[c1] Mara (Rehber)')
    expect(s).toContain('Giver: Demirci Aslı')
  })
})
