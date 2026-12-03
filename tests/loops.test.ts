// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi: gama / nota, zamanlama, desen düzeltme, adım ve gama değişimi, yapay zekâ çıktısının
// desene çevrilmesi; döngülerin projede saklanması ve audio/loops'a yazılması
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  changeScale,
  changeSteps,
  degreeToMidi,
  hitsToString,
  midiToFreq,
  newPattern,
  normalizePattern,
  noteName,
  parseHits,
  patternFromAi,
  patternSeconds,
  rootIndex,
  rowsFor,
  stepTime
} from '../src/shared/loops'
import { normalizeStudio } from '../src/shared/mix'
import { writeWav } from '../src/shared/audioDsp'
import { listSounds, saveMix } from '../src/main/sound'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-loops-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('gama ve zaman', () => {
  it('gama derecesini notaya çevirir', () => {
    expect(degreeToMidi(0, 9, 'minor', 4)).toBe(69)
    expect(noteName(69)).toBe('A4')
    expect(midiToFreq(69)).toBeCloseTo(440)
    expect(degreeToMidi(2, 9, 'minor', 4)).toBe(72) // C5
    expect(degreeToMidi(7, 9, 'minor', 4)).toBe(81) // bir oktav yukarı
    expect(degreeToMidi(5, 0, 'minorPentatonic', 3)).toBe(60) // pentatonikte 5. derece oktav
    expect(rowsFor('minor')).toBe(15)
    expect(rowsFor('majorPentatonic')).toBe(11)
  })

  it('on altılık adımlar ve swing', () => {
    expect(patternSeconds({ steps: 16, bpm: 120 })).toBeCloseTo(2)
    expect(stepTime(4, 120, 0.3)).toBeCloseTo(0.5)
    expect(stepTime(1, 120, 0.2)).toBeCloseTo(0.125 + 0.025)
  })
})

describe('desen', () => {
  it('bozuk deseni düzeltir', () => {
    const p = normalizePattern({
      bpm: 999,
      steps: 20,
      swing: 3,
      root: 14,
      scale: 'blues',
      drums: [{ voice: 'cowbell', steps: [1, 2, -1, 0.5], tune: 40 }],
      synths: [
        {
          preset: 'organ',
          octave: 9,
          notes: [
            { step: 0, deg: 0, len: 99, vel: 2 },
            { step: 0, deg: 0, len: 1 },
            { step: 16, deg: 0 },
            { step: 3, deg: 40 }
          ]
        }
      ]
    })
    expect(p).toMatchObject({ bpm: 220, steps: 16, swing: 0.5, root: 11, scale: 'minor' })
    expect(p.drums[0]).toMatchObject({ voice: 'kick', tune: 12 })
    expect(p.drums[0].steps).toHaveLength(16)
    expect(p.drums[0].steps.slice(0, 4)).toEqual([1, 1, 0, 0.5])
    expect(p.synths[0]).toMatchObject({ preset: 'pluck', octave: 6 })
    expect(p.synths[0].notes).toEqual([{ step: 0, deg: 0, len: 16, vel: 1 }])
  })

  it('yeni desen hemen çalınabilir: davul ve bas dolu', () => {
    const p = newPattern('Deneme', 96)
    expect(p.bpm).toBe(96)
    expect(p.drums.filter((d) => d.steps.some((v) => v > 0)).length).toBeGreaterThanOrEqual(3)
    expect(p.synths[0].notes.length).toBeGreaterThan(0)
  })

  it('16 → 32 adım deseni ikinci yarıya kopyalar; 32 → 16 ilk yarıyı tutar', () => {
    const p = newPattern()
    const long = changeSteps(p, 32)
    expect(long.drums[0].steps.slice(16)).toEqual(p.drums[0].steps)
    expect(long.synths[0].notes.length).toBe(p.synths[0].notes.length * 2)
    const back = changeSteps({ ...long, synths: [{ ...long.synths[0], notes: [...long.synths[0].notes, { step: 14, deg: 1, len: 8, vel: 0.5 }] }] }, 16)
    expect(back.drums[0].steps).toEqual(p.drums[0].steps)
    expect(back.synths[0].notes.every((n) => n.step < 16 && n.step + n.len <= 16)).toBe(true)
  })

  it('gama değişince satır dışına düşen notalar atılır', () => {
    const p = normalizePattern({
      ...newPattern(),
      synths: [
        {
          preset: 'lead',
          notes: [
            { step: 0, deg: 3 },
            { step: 1, deg: 13 }
          ]
        }
      ]
    })
    const q = changeScale(p, 'minorPentatonic')
    expect(q.synths[0].notes.map((n) => n.deg)).toEqual([3])
  })
})

describe('yapay zekâ çıktısı', () => {
  it('vuruş dizgisi, ton ve gama adları', () => {
    expect(parseHits('x...o...-...x.x.', 16).slice(0, 9)).toEqual([1, 0, 0, 0, 0.75, 0, 0, 0, 0.4])
    expect(hitsToString(parseHits('x.o.-...', 8))).toBe('x.o.-...')
    expect(parseHits('x', 4)).toEqual([1, 0, 0, 0])
    expect(rootIndex('C#')).toBe(1)
    expect(rootIndex('Eb minor')).toBe(3)
    expect(rootIndex('bb')).toBe(10)
    expect(rootIndex('?')).toBe(9)
  })

  it('öneriyi desene çevirir, temel desenin kimliğini korur', () => {
    const p = patternFromAi(
      {
        name: 'Kovalamaca',
        bpm: 104,
        swing: 0.12,
        root: 'D',
        scale: 'Harmonic Minor',
        drums: [
          { voice: 'kick', pattern: 'x..x..x.x..x..x.' },
          { voice: 'hat', pattern: 'o-o-o-o-o-o-o-o-' }
        ],
        synths: [{ preset: 'bass', octave: 2, notes: [{ step: 0, length: 3, degree: 0, velocity: 0.9 }] }]
      },
      16,
      { id: 'loop_x' }
    )
    expect(p).toMatchObject({ id: 'loop_x', name: 'Kovalamaca', bpm: 104, root: 2, scale: 'harmonicMinor' })
    expect(p.drums[1].gain).toBe(-6)
    expect(p.synths[0].notes[0]).toMatchObject({ step: 0, len: 3, deg: 0, vel: 0.9 })
  })
})

describe('projede ve diskte', () => {
  it('döngüler stüdyo verisinde saklanır', () => {
    const p = newPattern('A')
    const st = normalizeStudio({ sessions: [], loops: [p, { id: 'bozuk' }], currentLoop: p.id })
    expect(st.loops?.map((l) => l.id)).toEqual([p.id, 'bozuk'])
    expect(st.currentLoop).toBe(p.id)
    expect(normalizeStudio({ sessions: [] }).loops).toBeUndefined()
  })

  it('döngü WAV’ı audio/loops’a yazılır ve listede kendi grubunda görünür', () => {
    const dir = path.join(tmp, 'proje')
    const wav = writeWav({ sampleRate: 8000, channels: [new Float32Array(800)] })
    const f = saveMix(dir, 'Kovalamaca 104bpm', wav, 'loops')
    expect(path.dirname(f)).toBe(path.join(dir, 'audio', 'loops'))
    const list = listSounds(dir)
    expect(list.find((x) => x.file === f)?.group).toBe('loop')
  })
})
