// SPDX-License-Identifier: AGPL-3.0-only
// Efekt Laboratuvarı: türe göre üretim, tohumla tekrarlanabilirlik, sentezin sağlamlığı (NaN yok, sessiz değil,
// sınırlı), parametre düzeltme, mutasyon; bankanın projede saklanması ve WAV'ların audio/sfx'e yazılması
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { PARAMS, SFX_KINDS, SFX_RATE, defaultSfx, describeParams, generate, mutate, normalizeBank, normalizeSfx, renderSfx, sfxPeaks, sfxSeconds } from '../src/shared/sfx'
import { normalizeStudio } from '../src/shared/mix'
import { writeWav } from '../src/shared/audioDsp'
import { listSounds, saveMix } from '../src/main/sound'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-sfx-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const stats = (s: Float32Array) => {
  let peak = 0
  let sum = 0
  let bad = 0
  for (const v of s) {
    if (!Number.isFinite(v)) bad++
    else {
      peak = Math.max(peak, Math.abs(v))
      sum += v * v
    }
  }
  return { peak, rms: Math.sqrt(sum / s.length), bad }
}

describe('üretim', () => {
  it('her tür, her tohumda duyulur, sınırlı ve NaN içermeyen bir ses verir', () => {
    for (const k of [...SFX_KINDS, 'random' as const])
      for (let seed = 1; seed <= 40; seed++) {
        const p = generate(k, seed)
        const s = renderSfx(p)
        const { peak, bad } = stats(s)
        expect(bad, `${k} ${seed}`).toBe(0)
        expect(peak, `${k} ${seed}`).toBeGreaterThan(0.02)
        expect(peak, `${k} ${seed}`).toBeLessThanOrEqual(1)
        expect(s.length).toBeLessThanOrEqual(Math.round(sfxSeconds(p) * SFX_RATE))
      }
  })

  it('aynı tür ve tohum aynı sesi verir, farklı tohum farklı', () => {
    expect(renderSfx(generate('explosion', 9))).toEqual(renderSfx(generate('explosion', 9)))
    expect(generate('laser', 1)).not.toEqual(generate('laser', 2))
  })

  it('türler kendi karakterinde: tık kısa, patlama uzun ve gürültülü, lazer aşağı kayar, güçlenme yükselir', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(sfxSeconds(generate('click', seed))).toBeLessThan(0.1)
      const ex = generate('explosion', seed)
      expect(ex.wave).toBe('noise')
      expect(sfxSeconds(ex)).toBeGreaterThan(0.45)
      expect(generate('laser', seed).slide).toBeLessThan(0)
      expect(generate('powerup', seed).slide).toBeGreaterThan(0)
    }
  })

  it('düşen ses taban frekansın altında durur', () => {
    const p = normalizeSfx({ ...defaultSfx(), freq: 800, slide: -8, minFreq: 200, sustain: 1, decay: 1 })
    expect(renderSfx(p).length / SFX_RATE).toBeLessThan(0.3)
  })
})

describe('düzeltme ve değişiklik', () => {
  it('bozuk değerler aralığa çekilir, eksikler varsayılan olur', () => {
    const p = normalizeSfx({ wave: 'kazoo', freq: 1e9, decay: -3, crushBits: 'x', seed: -5.4 })
    expect(p.wave).toBe('square')
    expect(p.freq).toBe(4000)
    expect(p.decay).toBe(0.01)
    expect(p.crushBits).toBe(16)
    expect(p.seed).toBe(5)
    for (const s of PARAMS) expect(normalizeSfx({})[s.key]).toBe(s.def)
  })

  it('mutasyon dalgayı ve seviyeyi korur, değerleri aralıkta tutar, sesi biraz değiştirir', () => {
    const p = generate('coin', 3)
    const m = mutate(p, 11)
    expect(m.wave).toBe(p.wave)
    expect(m.gain).toBe(p.gain)
    expect(m).not.toEqual(p)
    for (const s of PARAMS) {
      expect(m[s.key]).toBeGreaterThanOrEqual(s.min)
      expect(m[s.key]).toBeLessThanOrEqual(s.max)
    }
    expect(Math.abs(Math.log2(m.freq / p.freq))).toBeLessThan(0.5)
  })

  it('dalga biçimi tepeleri ve yapay zekâ için parametre anlatımı', () => {
    const pk = sfxPeaks(renderSfx(generate('blip', 2)), 50)
    expect(pk.length).toBe(50)
    expect(Math.max(...pk)).toBeGreaterThan(0.1)
    const d = describeParams(generate('blip', 2))
    expect(d.split('\n')).toHaveLength(PARAMS.length)
    expect(d).toContain('freq (30..4000 Hz')
  })
})

describe('projede ve diskte', () => {
  it('ses bankası stüdyo verisinde saklanır, bozuk kayıtlar düzeltilir', () => {
    const st = normalizeStudio({ sessions: [], sfx: [{ id: 'a', name: 'Para', kind: 'coin', params: generate('coin', 1), at: 1 }, { kind: 'yok' }] })
    expect(st.sfx).toHaveLength(2)
    expect(st.sfx?.[0].name).toBe('Para')
    expect(st.sfx?.[1].kind).toBe('blip')
    expect(normalizeStudio({ sessions: [] }).sfx).toBeUndefined()
    expect(normalizeBank(Array.from({ length: 200 }, () => ({})))).toHaveLength(120)
  })

  it('efekt WAV’ı audio/sfx’e yazılır ve listede kendi grubunda görünür', () => {
    const dir = path.join(tmp, 'proje')
    const wav = writeWav({ sampleRate: SFX_RATE, channels: [renderSfx(generate('coin', 4))] })
    const f = saveMix(dir, 'Para 01', wav, 'sfx')
    expect(path.dirname(f)).toBe(path.join(dir, 'audio', 'sfx'))
    expect(listSounds(dir).find((x) => x.file === f)?.group).toBe('sfx')
  })
})
