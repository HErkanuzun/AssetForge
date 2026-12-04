// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası: ayar düzeltme, her rolün bestesi (gama, akor yürüyüşü, kapanış toniği, enerji), aynı temanın katmanlarında
// akor ve melodinin korunması, katmanların birbirinden bağımsız olması, döngü dikişi, yükseklik, önbellek ile aynı ses,
// akor adları ve parçanın audio/music altına yazılıp yalnız oradan Unreal'a gönderilebilmesi
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  MAX_MUSIC_SECONDS,
  MODE_STEPS,
  MUSIC_BARS,
  MUSIC_LAYERS,
  MUSIC_ROLES,
  STATE_ROLES,
  canStateSet,
  chordName,
  composeMusic,
  describeMusic,
  fromRole,
  keyName,
  musicSeconds,
  normalizeMusic,
  normalizeMusicBank,
  progressionsFor,
  randomMusic,
  renderMusic,
  themeVariant,
  type MusicCache
} from '../src/shared/music'
import { musicBase, saveMusic, sendMusicToUe } from '../src/main/music'
import type { MusicParams, Project } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-music-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const SR = 22050
const short = (p: MusicParams): MusicParams => ({ ...p, bars: 4 })
const inScale = (p: MusicParams, m: number) => MODE_STEPS[p.mode].includes((((m - p.root) % 12) + 12) % 12)

describe('settings', () => {
  it('clamps numbers, falls back on unknown values and keeps cues short enough', () => {
    const p = normalizeMusic({
      role: 'party',
      mode: 'blues',
      lead: 'kazoo',
      bpm: 999,
      bars: 7,
      root: 15.6,
      seed: -3,
      intensity: 4,
      melody: -1,
      reverb: 2,
      chordBars: 3,
      levels: { drums: 9, strings: -2 }
    })
    expect([p.role, p.mode, p.lead, p.bpm, p.bars, p.root, p.seed, p.intensity, p.melody, p.reverb, p.chordBars]).toEqual(['battle', 'minor', 'brass', 180, 8, 11, 1, 1, 0, 1, 1])
    expect([p.levels.drums, p.levels.strings]).toEqual([1, 0])
    const slow = normalizeMusic({ bpm: 50, bars: 32 })
    expect(musicSeconds(slow)).toBeLessThanOrEqual(MAX_MUSIC_SECONDS)
    expect(MUSIC_BARS).toContain(slow.bars)
    expect(normalizeMusic({ mode: 'lydian', progression: 13 }).progression).toBe(13 % progressionsFor('lydian').length)
    expect(normalizeMusicBank([{ name: 'x' }, null]).length).toBe(2)
  })

  it('role presets and random cues are valid and repeatable', () => {
    for (const role of MUSIC_ROLES) {
      const p = fromRole(role, 5)
      expect(normalizeMusic(p), role).toEqual(p)
    }
    for (const seed of [1, 2, 3, 77, 9001]) {
      const p = randomMusic(seed)
      expect(normalizeMusic(p)).toEqual(p)
      expect(randomMusic(seed)).toEqual(p)
    }
  })

  it('names chords and keys with flats in flat keys', () => {
    expect(progressionsFor('minor')[0].map((d) => chordName('minor', 2, d))).toEqual(['Dm', 'Bb', 'F', 'C'])
    expect(chordName('harmonic', 9, 4)).toBe('E')
    expect(chordName('major', 7, 6)).toBe('F#°')
    expect(keyName('major', 10)).toContain('Bb')
  })

  it('describes every setting for the AI', () => {
    const text = describeMusic(fromRole('boss', 1))
    for (const k of ['role', 'root', 'mode', 'bpm', 'bars', 'loop', 'intensity', 'progression', 'chordBars', 'lead', 'melody', 'reverb', 'levels']) expect(text).toContain(`${k}:`)
    expect(text).toContain('role = boss')
  })
})

describe('composition', () => {
  it('keeps every role in its key, inside the cue, on its chords; stingers and intros end on the tonic', () => {
    for (const role of MUSIC_ROLES) {
      const p = fromRole(role, 11)
      const s = composeMusic(p)
      expect(s.beats, role).toBe(p.bars * 4)
      expect(s.bars.length).toBe(p.bars)
      const pitched = s.notes.filter((n) => n.layer !== 'drums' && n.layer !== 'fx')
      expect(pitched.length, role).toBeGreaterThan(10)
      for (const n of s.notes) {
        expect(n.t, role).toBeGreaterThanOrEqual(0)
        expect(n.t, role).toBeLessThan(s.beats)
        expect(n.v).toBeGreaterThan(0)
      }
      // Melodi ve yataklar gamada (bas, ostinato, piyano akor tonu)
      for (const n of pitched) expect(inScale(p, n.m), `${role} ${n.layer} ${n.m}`).toBe(true)
      // Bas her zaman o ölçünün akor kökünde (ya da oktavında)
      for (const n of s.notes.filter((x) => x.layer === 'bass')) {
        const bar = s.bars[Math.min(s.bars.length - 1, Math.floor((n.t + 0.05) / 4))]
        const root = (((p.root + MODE_STEPS[p.mode][bar.chord]) % 12) + 12) % 12
        expect(((n.m % 12) + 12) % 12, `${role} bass`).toBe(root)
      }
      if (!p.loop) {
        expect(s.bars[s.bars.length - 1].chord, role).toBe(0)
        expect(s.bars[s.bars.length - 1].section).toBe('end')
      }
    }
  })

  it('follows the progression, one chord per chordBars', () => {
    const p = { ...fromRole('menu', 3), chordBars: 2 as const }
    const s = composeMusic(p)
    const prog = progressionsFor(p.mode)[p.progression]
    s.bars.forEach((b, i) => expect(b.chord).toBe(prog[Math.floor(i / 2) % prog.length]))
    expect(
      composeMusic({ ...p, chordBars: 1 })
        .bars.map((b) => b.chord)
        .slice(0, 4)
    ).toEqual(prog)
  })

  it('builds energy: loops get louder in the second half, intros rise to the end', () => {
    const b = composeMusic(fromRole('battle', 1)).bars
    expect(b[b.length - 1].energy).toBeGreaterThan(b[0].energy)
    expect(b[0].section).toBe('A')
    expect(b[b.length - 1].section).toBe('B')
    const intro = composeMusic(fromRole('intro', 1)).bars
    for (let i = 1; i < intro.length; i++) expect(intro[i].energy).toBeGreaterThanOrEqual(intro[i - 1].energy)
    // Savaşta davul, menüde davul yok; boss'ta braam var
    expect(composeMusic(fromRole('battle', 1)).notes.filter((n) => n.kind === 'taiko').length).toBeGreaterThan(40)
    expect(composeMusic(fromRole('menu', 1)).notes.some((n) => n.layer === 'drums')).toBe(false)
    expect(composeMusic(fromRole('boss', 1)).notes.some((n) => n.kind === 'braam')).toBe(true)
  })

  it('is repeatable for a seed and makes a new tune for a new seed', () => {
    const p = fromRole('explore', 21)
    expect(composeMusic(p)).toEqual(composeMusic(p))
    const tune = (q: MusicParams) =>
      composeMusic(q)
        .notes.filter((n) => n.kind === 'lead')
        .map((n) => n.m)
        .join(',')
    expect(tune({ ...p, seed: 22 })).not.toBe(tune(p))
  })

  it('keeps chords and tune across the layers of one theme, so they can cross-fade', () => {
    const base = fromRole('battle', 8)
    const vs = STATE_ROLES.map((r) => themeVariant(base, r))
    for (const v of vs) {
      expect([v.bpm, v.bars, v.root, v.mode, v.progression, v.chordBars, v.seed, v.loop]).toEqual([base.bpm, base.bars, base.root, base.mode, base.progression, base.chordBars, base.seed, true])
      expect(composeMusic(v).bars.map((b) => b.name)).toEqual(composeMusic(base).bars.map((b) => b.name))
    }
    const tune = (q: MusicParams) =>
      composeMusic(q)
        .notes.filter((n) => n.kind === 'lead' && n.pan === undefined)
        .map((n) => `${Math.round(n.t * 20)}:${n.m % 12}`)
    const calm = new Set(tune(vs[0]))
    const fight = new Set(tune(vs[2]))
    expect(calm.size).toBeGreaterThan(4)
    // Melodisi daha yoğun katman, sakin katmanın her notasını aynı yerde ve aynı perde sınıfında çalar
    for (const x of calm) expect(fight.has(x), x).toBe(true)
    expect(canStateSet(vs.map((v) => ({ loop: v.loop, bpm: v.bpm, bars: v.bars })))).toBe(true)
    expect(
      canStateSet([
        { loop: true, bpm: 120, bars: 16 },
        { loop: true, bpm: 121, bars: 16 }
      ])
    ).toBe(false)
    expect(canStateSet([{ loop: true, bpm: 120, bars: 16 }])).toBe(false)
  })

  it('turning one layer off leaves the others note for note', () => {
    const p = fromRole('battle', 4)
    const without = { ...p, levels: { ...p.levels, drums: 0, choir: 0 } }
    const pick = (q: MusicParams) => composeMusic(q).notes.filter((n) => n.layer === 'strings' || n.layer === 'ostinato')
    expect(pick(without)).toEqual(pick(p))
  })
})

describe('sound', () => {
  it('loops without a seam and lands on the game music loudness', () => {
    for (const role of ['battle', 'menu', 'tension'] as const) {
      const p = short(fromRole(role, 6))
      const a = renderMusic(p, { sampleRate: SR })
      expect(a.l.length, role).toBe(Math.round(((p.bars * 4 * 60) / p.bpm) * SR))
      let maxJump = 0
      for (let i = 1; i < a.l.length; i++) maxJump = Math.max(maxJump, Math.abs(a.l[i] - a.l[i - 1]), Math.abs(a.r[i] - a.r[i - 1]))
      const seam = Math.max(Math.abs(a.l[0] - a.l[a.l.length - 1]), Math.abs(a.r[0] - a.r[a.r.length - 1]))
      expect(seam, role).toBeLessThanOrEqual(maxJump)
      expect(a.peak, role).toBeLessThanOrEqual(0.9)
      expect(Math.abs(a.lufs + 18), role).toBeLessThan(2)
    }
  })

  it('lets stingers ring out and fade to silence', () => {
    const p = fromRole('victory', 2)
    const a = renderMusic(p, { sampleRate: SR })
    expect(a.seconds).toBeGreaterThan(musicSeconds(p))
    expect(Math.abs(a.l[a.l.length - 1]) + Math.abs(a.r[a.r.length - 1])).toBeLessThan(1e-3)
  })

  it('is deterministic, plays only the chosen layers and mixes from cached layers exactly', () => {
    const p = short(fromRole('battle', 12))
    const a = renderMusic(p, { sampleRate: SR })
    expect(renderMusic(p, { sampleRate: SR }).l).toEqual(a.l)
    const drums = renderMusic(p, { sampleRate: SR, only: ['drums'], master: false })
    const strings = renderMusic(p, { sampleRate: SR, only: ['strings'], master: false })
    expect(drums.l).not.toEqual(strings.l)
    const silent = renderMusic({ ...p, levels: Object.fromEntries(MUSIC_LAYERS.map((k) => [k, 0])) as MusicParams['levels'] }, { sampleRate: SR })
    expect(silent.peak).toBe(0)
    const cache: MusicCache = new Map()
    renderMusic(p, { sampleRate: SR, cache })
    expect(cache.size).toBe(MUSIC_LAYERS.filter((k) => p.levels[k] > 0).length)
    const remix = { ...p, reverb: 0.2, levels: { ...p.levels, drums: 0.3 } }
    expect(renderMusic(remix, { sampleRate: SR, cache }).l).toEqual(renderMusic(remix, { sampleRate: SR }).l)
  })
})

describe('writing and sending', () => {
  const wav = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WAVE'), ...Array.from({ length: 64 }, () => 0)])
  const meta = { role: 'battle', bpm: 150, bars: 16, loop: true, key: 'D minor', seconds: 25.6 }

  it('writes the cue and its info under audio/music/<name>/ with an Unreal-safe name', () => {
    expect(musicBase('Kale kapısı savaşı')).toBe('KaleKapisiSavasi')
    const r = saveMusic(tmp, 'Kale kapısı savaşı', wav, meta)
    expect(r.file).toBe(path.join(tmp, 'audio', 'music', 'KaleKapisiSavasi', 'KaleKapisiSavasi.wav'))
    expect(fs.readFileSync(r.file)).toEqual(Buffer.from(wav))
    const info = JSON.parse(fs.readFileSync(path.join(r.folder, 'KaleKapisiSavasi_music.json'), 'utf8'))
    expect(info).toMatchObject({ file: 'KaleKapisiSavasi.wav', role: 'battle', bpm: 150, bars: 16, loop: true })
    expect(() => saveMusic(tmp, 'x', new Uint8Array(100), meta)).toThrow()
  })

  it('sends only cues written under audio/music to Unreal', async () => {
    const project = { bible: { technical: { ueContentRoot: '/Game/X', naming: { sound: 'A_' }, masterMaterial: '' } } } as unknown as Project
    const outside = path.join(tmp, 'Evil.wav')
    fs.writeFileSync(outside, wav)
    await expect(sendMusicToUe(tmp, project, [{ ...meta, file: outside }])).rejects.toThrow()
    await expect(sendMusicToUe(tmp, project, [{ ...meta, file: path.join(tmp, 'audio', 'music', '..', '..', 'Evil.wav') }])).rejects.toThrow()
    await expect(sendMusicToUe(tmp, project, [{ ...meta, file: path.join(tmp, 'audio', 'music', 'Missing', 'Missing.wav') }])).rejects.toThrow()
    await expect(sendMusicToUe(tmp, project, [])).rejects.toThrow()
  })
})
