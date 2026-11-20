// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { estimateBpm, fade, frames, loopSeam, loudness, makeLoop, normalizeLoudness, peakDb, purposeOf, readWav, trimSilence, writeWav, type Audio } from '../src/shared/audioDsp'

const SR = 48000

function sine(freq: number, secs: number, amp = 1, channels = 1): Audio {
  const n = Math.round(secs * SR)
  const c = new Float32Array(n)
  for (let i = 0; i < n; i++) c[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR)
  return { sampleRate: SR, channels: Array.from({ length: channels }, () => c.slice()) }
}

/** Her vuruşta kısa, sönümlenen tık */
function clicks(bpm: number, secs: number): Audio {
  const n = Math.round(secs * SR)
  const c = new Float32Array(n)
  const period = (60 / bpm) * SR
  for (let k = 0; k * period < n; k++) {
    const s = Math.round(k * period)
    for (let i = 0; i < 1200 && s + i < n; i++) c[s + i] = Math.sin((2 * Math.PI * 1500 * i) / SR) * Math.exp(-i / 200) * 0.8
  }
  return { sampleRate: SR, channels: [c] }
}

describe('loudness (BS.1770)', () => {
  it('tek kanalda 0 dBFS 997 Hz sinüs ≈ -3.01 LUFS', () => {
    expect(loudness(sine(997, 3))).toBeCloseTo(-3.01, 1)
  })

  it('-20 dBFS sinüs 20 LU daha kısık', () => {
    expect(loudness(sine(997, 3, 0.1))).toBeCloseTo(-23.01, 1)
  })

  it('sessizlik -Infinity', () => {
    expect(loudness({ sampleRate: SR, channels: [new Float32Array(SR)] })).toBe(-Infinity)
  })
})

describe('normalizeLoudness', () => {
  it('hedefe getirir', () => {
    const r = normalizeLoudness(sine(997, 2, 0.05), -18)
    expect(r.after).toBeCloseTo(-18, 1)
    expect(loudness(r.audio)).toBeCloseTo(-18, 1)
    expect(r.limited).toBe(false)
  })

  it('tepe tavanını aşmaz', () => {
    const r = normalizeLoudness(sine(997, 2, 0.5), 0, -1)
    expect(r.limited).toBe(true)
    expect(peakDb(r.audio)).toBeLessThanOrEqual(-0.99)
  })
})

describe('estimateBpm', () => {
  it.each([90, 128, 140])('%d BPM tık izini bulur', (bpm) => {
    const r = estimateBpm(clicks(bpm, 12))
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(1.5)
  })

  it('sürekli tonda ritim yok sayılır ya da güven düşük', () => {
    const r = estimateBpm(sine(220, 6, 0.5))
    expect(r.confidence).toBeLessThan(0.3)
  })
})

describe('makeLoop', () => {
  it('BPM ile tam ölçüye keser ve dikişi kapatır', () => {
    const src = sine(331.37, 10, 0.5, 2)
    expect(loopSeam(src)).toBeGreaterThan(5)
    const r = makeLoop(src, { bpm: 120, crossfadeMs: 50 })
    // 120 BPM 4/4 → 2 sn ölçü; 10 sn içinde 4 ölçü (2'nin kuvveti)
    expect(r.bars).toBe(4)
    expect(r.seconds).toBeCloseTo(8, 3)
    expect(frames(r.audio)).toBe(8 * SR)
    expect(loopSeam(r.audio)).toBeLessThan(2)
  })

  it('BPM yoksa hedef süreye keser', () => {
    const r = makeLoop(sine(200, 5, 0.5), { targetSeconds: 3 })
    expect(r.seconds).toBeCloseTo(3, 3)
  })
})

describe('trim / fade / wav', () => {
  it('baş ve sondaki sessizliği atar', () => {
    const s = sine(440, 1, 0.5)
    const pad = new Float32Array(SR)
    const c = new Float32Array(SR * 3)
    c.set(pad, 0)
    c.set(s.channels[0], SR)
    const t = trimSilence({ sampleRate: SR, channels: [c] })
    expect(frames(t) / SR).toBeGreaterThan(0.99)
    expect(frames(t) / SR).toBeLessThan(1.1)
  })

  it('fade uçları sıfırlar', () => {
    const f = fade(sine(440, 1, 1), 10, 10)
    expect(Math.abs(f.channels[0][0])).toBe(0)
    expect(Math.abs(f.channels[0][f.channels[0].length - 1])).toBeLessThan(0.01)
  })

  it('16 bit WAV gidiş-dönüş, kanallar korunur', () => {
    const a = sine(440, 0.5, 0.5, 2)
    a.channels[1] = a.channels[1].map((v) => -v)
    const b = readWav(writeWav(a))!
    expect(b.channels).toHaveLength(2)
    expect(b.sampleRate).toBe(SR)
    expect(b.channels[1][100]).toBeCloseTo(a.channels[1][100], 3)
  })
})

describe('purposeOf', () => {
  it('tür ve rolden amaç', () => {
    expect(purposeOf('music')).toBe('music')
    expect(purposeOf('sfx', 'voice_line')).toBe('voice')
    expect(purposeOf('sfx', 'ambience_forest')).toBe('ambience')
    expect(purposeOf('sfx', 'ui_click')).toBe('ui')
    expect(purposeOf('sfx', 'door_open')).toBe('sfx')
  })
})
