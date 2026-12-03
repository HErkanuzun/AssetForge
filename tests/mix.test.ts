// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu: oturum düzeltme, zaman çizelgesi hesapları, yollar; ses listesi, içe aktarma ve miks kaydı
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  MAX_SECONDS,
  audible,
  clipGainAt,
  fmtTime,
  fromProjectPath,
  jobSounds,
  newSession,
  normalizeSession,
  normalizeStudio,
  placeClip,
  safeFileName,
  sessionLength,
  snapTime,
  splitClip,
  toProjectPath
} from '../src/shared/mix'
import { writeWav } from '../src/shared/audioDsp'
import { importSounds, listSounds, saveMix } from '../src/main/sound'
import type { Job } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-mix-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const wav = (secs = 0.1) => writeWav({ sampleRate: 8000, channels: [new Float32Array(Math.round(8000 * secs))] })

describe('miks oturumu', () => {
  it('bozuk oturumu düzeltir: sınırlar, kanalsız klipler düşer, kırpma kaynağı aşmaz', () => {
    const s = normalizeSession({
      bpm: 9999,
      tracks: [{ id: 't1', name: '', volume: 99, pan: -5, color: 'kırmızı', low: 40 }],
      clips: [
        { id: 'a', trackId: 't1', file: 'audio/a.wav', start: -3, offset: 5, length: 50, source: 6, gain: 0, fadeIn: 99, fadeOut: 0 },
        { id: 'b', trackId: 'yok', file: 'audio/b.wav', start: 0, length: 1, source: 1 },
        { id: 'c', trackId: 't1', file: '', start: 0, length: 1, source: 1 }
      ],
      master: { volume: 40, limiter: false, reverbSeconds: 0 }
    })
    expect(s.bpm).toBe(300)
    expect(s.tracks[0]).toMatchObject({ volume: 12, pan: -1, low: 18 })
    expect(s.tracks[0].color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(s.clips.map((c) => c.id)).toEqual(['a'])
    const a = s.clips[0]
    expect(a.start).toBe(0)
    expect(a.offset + a.length).toBeLessThanOrEqual(a.source + 1e-9)
    expect(a.fadeIn).toBeLessThanOrEqual(a.length / 2)
    expect(s.master).toEqual({ volume: 6, limiter: false, reverbSeconds: 0.3 })
    // Kanalsız oturuma varsayılan kanallar gelir
    expect(normalizeSession({}).tracks.length).toBe(4)
    expect(normalizeStudio({ sessions: [{ id: 'x' }], current: 'yok' }).current).toBeUndefined()
  })

  it('yeni klip kanaldaki ilk boş yere oturur ve oturum uzunluğu son klibe göredir', () => {
    const s = newSession('Deneme')
    const t = s.tracks[0].id
    const a = placeClip(s, t, 'a.wav', 'A', 4, 0)
    s.clips.push(a)
    const b = placeClip(s, t, 'b.wav', 'B', 2, 1)
    expect(b.start).toBe(4)
    s.clips.push(b)
    const c = placeClip(s, s.tracks[1].id, 'c.wav', 'C', 3, 1)
    expect(c.start).toBe(1)
    s.clips.push(c)
    expect(sessionLength(s)).toBe(6)
    expect(placeClip(s, t, 'uzun.wav', 'U', 99999, 0).length).toBe(MAX_SECONDS)
  })

  it('ızgara yakınlaştırmaya göre vuruşa ya da ölçüye yapıştırır', () => {
    const s = { bpm: 120, snap: true }
    expect(snapTime(1.13, s, 40)).toBeCloseTo(1.0) // vuruş 0.5 sn
    expect(snapTime(1.13, s, 8)).toBeCloseTo(2.0) // uzakta ölçü (2 sn)
    expect(snapTime(1.13, { ...s, snap: false }, 40)).toBeCloseTo(1.13)
    expect(snapTime(-1, s, 40)).toBe(0)
  })

  it('böler: iki parça kaynağı kesintisiz izler, fade’ler dış uçlarda kalır', () => {
    const s = newSession()
    const c = { ...placeClip(s, s.tracks[0].id, 'a.wav', 'A', 10, 2), offset: 1, length: 8, fadeIn: 1, fadeOut: 2 }
    const [a, b] = splitClip(c, 5)!
    expect(a).toMatchObject({ start: 2, offset: 1, length: 3, fadeIn: 1, fadeOut: 0 })
    expect(b).toMatchObject({ start: 5, offset: 4, length: 5, fadeIn: 0, fadeOut: 2 })
    expect(b.id).not.toBe(a.id)
    expect(splitClip(c, 2.01)).toBeNull()
  })

  it('fade zarfı ve sustur / solo', () => {
    const s = newSession()
    const c = { ...placeClip(s, s.tracks[0].id, 'a.wav', 'A', 4, 0), fadeIn: 1, fadeOut: 1 }
    expect(clipGainAt(c, 0.5)).toBeCloseTo(0.5)
    expect(clipGainAt(c, 2)).toBeCloseTo(1)
    expect(clipGainAt(c, 3.75)).toBeCloseTo(0.25)
    expect(clipGainAt(c, 5)).toBe(0)
    s.tracks[1].solo = true
    expect(audible(s.tracks[0], s)).toBe(false)
    expect(audible(s.tracks[1], s)).toBe(true)
    s.tracks[1].mute = true
    expect(audible(s.tracks[1], s)).toBe(false)
  })

  it('yollar proje klasörüne göre saklanır; dosya adları Windows’ta güvenli', () => {
    expect(toProjectPath('C:\\Oyun\\Proje', 'C:\\Oyun\\Proje\\audio\\a.wav')).toBe('audio/a.wav')
    expect(toProjectPath('C:\\Oyun\\Proje', 'D:\\Başka\\a.wav')).toBe('D:\\Başka\\a.wav')
    expect(toProjectPath('C:\\Oyun\\Proje', 'C:\\Oyun\\Proje2\\a.wav')).toBe('C:\\Oyun\\Proje2\\a.wav')
    expect(fromProjectPath('C:\\Oyun\\Proje', 'audio/a.wav')).toBe('C:\\Oyun\\Proje\\audio\\a.wav')
    expect(fromProjectPath('C:\\Oyun\\Proje', 'D:\\Başka\\a.wav')).toBe('D:\\Başka\\a.wav')
    expect(safeFileName('Çöl: gecesi?/*. ')).toBe('Çöl gecesi')
    expect(safeFileName('CON')).toBe('mix')
    expect(safeFileName('\u0007')).toBe('mix')
    expect(fmtTime(83.256)).toBe('1:23.26')
  })
})

describe('proje sesleri (ana süreç)', () => {
  const dir = path.join(tmp, 'proje')
  const outside = path.join(tmp, 'dışarı')
  fs.mkdirSync(path.join(dir, 'jobs'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'output'), { recursive: true })
  fs.mkdirSync(outside, { recursive: true })

  it('üretilen, dışarıdan alınan ve miks sesleri listeler; proje dışındaki iş çıktısını almaz', () => {
    const made = path.join(dir, 'output', 'kapı.wav')
    fs.writeFileSync(made, wav())
    const foreign = path.join(outside, 'gizli.wav')
    fs.writeFileSync(foreign, wav())
    const job = {
      id: 'j1',
      assetName: 'Kapı',
      status: 'done',
      createdAt: 1,
      finishedAt: 5,
      nodes: {
        n1: { outputs: { a: { kind: 'audio', files: [made, foreign], meta: { purpose: 'sfx' } } } },
        n2: { outputs: { m: { kind: 'musicset', states: [{ file: made, label: 'Savaş' }] } } }
      }
    } as unknown as Job
    fs.writeFileSync(path.join(dir, 'jobs', 'j1.json'), JSON.stringify(job))
    fs.writeFileSync(path.join(dir, 'jobs', 'bozuk.json'), '{')
    expect(jobSounds(job).map((x) => x.file)).toEqual([made, foreign, made])
    const [imp] = importSounds(dir, [foreign])
    saveMix(dir, 'Gece', wav())
    const list = listSounds(dir)
    expect(list.find((f) => f.group === 'generated')).toMatchObject({ file: made, name: 'Kapı', purpose: 'sfx' })
    expect(list.some((f) => f.file === foreign)).toBe(false)
    expect(list.find((f) => f.group === 'imported')?.file).toBe(imp)
    expect(list.find((f) => f.group === 'mix')?.name).toBe('Gece')
  })

  it('içe aktarma: ses olmayanı reddeder, aynı ada numara ekler, projedekini kopyalamaz', () => {
    const txt = path.join(outside, 'not.txt')
    fs.writeFileSync(txt, 'x')
    expect(() => importSounds(dir, [txt])).toThrow()
    const f = path.join(outside, 'yağmur.wav')
    fs.writeFileSync(f, wav())
    const a = importSounds(dir, [f])[0]
    const b = importSounds(dir, [f])[0]
    expect(path.basename(a)).toBe('yağmur.wav')
    expect(path.basename(b)).toBe('yağmur (2).wav')
    expect(importSounds(dir, [a])).toEqual([a])
  })

  it('miks kaydı yalnız WAV kabul eder ve audio/mixes dışına yazmaz', () => {
    expect(() => saveMix(dir, 'x', new Uint8Array(100))).toThrow()
    const out = saveMix(dir, '../../kaçış', wav())
    expect(path.dirname(out)).toBe(path.join(dir, 'audio', 'mixes'))
    expect(fs.readFileSync(out).subarray(0, 4).toString()).toBe('RIFF')
  })
})
