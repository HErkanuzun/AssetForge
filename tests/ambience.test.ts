// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi Stüdyosu: sahne ve katman düzeltme, her katman türünün sentezi, kesintisiz döngü, sessiz / yalnız,
// katman önbelleği, akış grafiği zarfları, hazır sahneler, WAV yazma ve ses listesinde "ortam sesleri" grubu
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  AMB_KINDS,
  AMB_PRESETS,
  AMB_RATE,
  ENV_POINTS,
  MAX_LAYERS,
  describeScene,
  newLayer,
  normalizeLayer,
  normalizeScene,
  normalizeScenes,
  presetScene,
  renderScene,
  sceneStats,
  type LayerCache
} from '../src/shared/ambience'
import { normalizeStudio } from '../src/shared/mix'
import { writeWav } from '../src/shared/audioDsp'
import { listSounds, saveMix } from '../src/main/sound'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-amb-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const SR = 22050
const scene = (layers: unknown[], extra: Record<string, unknown> = {}) => normalizeScene({ name: 'T', length: 8, layers, ...extra })

describe('sahne ve katmanlar', () => {
  it('bozuk girdi düzeltilir: tür, aralıklar, tohum, katman sayısı, uzunluk ve ana seviye', () => {
    const l = normalizeLayer({ kind: 'lava', gain: 99, pan: -5, density: 2, tone: -1, width: 'x', seed: -3.7, mute: 1 })
    expect(l).toMatchObject({ kind: 'wind', gain: 6, pan: -1, density: 1, tone: 0, width: 0.7, seed: 4, mute: false })
    const s = normalizeScene({ name: '  ', length: 500, master: -99, layers: Array.from({ length: 12 }, () => ({ kind: 'rain' })) })
    expect(s.layers).toHaveLength(MAX_LAYERS)
    expect([s.length, s.master]).toEqual([60, -24])
    expect(s.name).toBeTruthy()
    expect(normalizeScene({ length: 1 }).length).toBe(8)
    expect(normalizeScenes('x')).toEqual([])
    expect(normalizeStudio({ sessions: [], ambience: [{ name: 'A', layers: [{ kind: 'fire' }] }] }).ambience?.[0].layers[0].kind).toBe('fire')
    expect(normalizeStudio({ sessions: [] }).ambience).toBeUndefined()
  })

  it('yapay zekâ için sahne tarifi her katmanı ayarlarıyla yazar', () => {
    const d = describeScene(
      scene([
        { kind: 'rain', gain: -6 },
        { kind: 'birds', mute: true }
      ])
    )
    expect(d).toContain('- rain: gain -6 dB')
    expect(d).toContain('birds')
    expect(d).toContain('(muted)')
  })
})

describe('sentez', () => {
  it('her tür sonlu, duyulur ve [-1, 1] içinde stereo ses üretir; aynı tohum aynı sesi verir', () => {
    for (const k of AMB_KINDS) {
      const sc = scene([newLayer(k, 11, { density: 0.8, gain: 0 })], { length: 8 })
      const a = renderScene(sc, SR)
      expect(a.l.length).toBe(8 * SR)
      expect(a.r.length).toBe(8 * SR)
      const st = sceneStats(a)
      expect(Number.isFinite(st.rms), k).toBe(true)
      expect(st.rms, k).toBeGreaterThan(0.002)
      expect(st.peak, k).toBeLessThan(1)
      const b = renderScene(sc, SR)
      expect(b.l).toEqual(a.l)
    }
    const x = renderScene(scene([newLayer('rain', 1)]), SR)
    const y = renderScene(scene([newLayer('rain', 2)]), SR)
    expect(x.l).not.toEqual(y.l)
  })

  it('döngü kesintisiz: sondan başa geçiş, sesin kendi örnekten örneğe değişiminden büyük değil', () => {
    // Uğultu tonal ve yumuşak olduğu için dikiş olsa hemen görünür
    const a = renderScene(scene([newLayer('hum', 5, { width: 0, gain: 0 })]), SR)
    let max = 0
    for (let i = 1; i < a.l.length; i++) max = Math.max(max, Math.abs(a.l[i] - a.l[i - 1]))
    expect(Math.abs(a.l[0] - a.l[a.l.length - 1])).toBeLessThanOrEqual(max * 1.05)
    // Yağmurda başlangıç sessiz değil (sonun devamı karıştırılmış)
    const r = renderScene(scene([newLayer('rain', 5, { gain: 0 })]), SR)
    const head = Math.sqrt(r.l.subarray(0, 200).reduce((s, v) => s + v * v, 0) / 200)
    expect(head).toBeGreaterThan(sceneStats(r).rms * 0.3)
  })

  it('sessiz katman karışıma girmez; yalnız dinleme yalnız o katmanı verir', () => {
    const rain = newLayer('rain', 3, { gain: -6 })
    const birds = newLayer('birds', 4, { gain: -6 })
    const both = renderScene(scene([rain, birds]), SR)
    const onlyRain = renderScene(scene([rain, { ...birds, mute: true }]), SR)
    const rainAlone = renderScene(scene([rain]), SR)
    expect(onlyRain.l).toEqual(rainAlone.l)
    expect(both.l).not.toEqual(rainAlone.l)
    expect(both.env.map((e) => e.id)).toEqual([rain.id, birds.id])
    const solo = renderScene(scene([rain, birds]), SR, birds.id)
    expect(solo.env.map((e) => e.id)).toEqual([birds.id])
    expect(solo.l).toEqual(renderScene(scene([birds]), SR).l)
  })

  it('önbellek: seviye ve pan değişince katman yeniden sentezlenmez, sonuç önbelleksizle aynı', () => {
    const cache: LayerCache = new Map()
    const ly = newLayer('fire', 9)
    renderScene(scene([ly]), SR, undefined, cache)
    expect(cache.size).toBe(1)
    const moved = scene([{ ...ly, gain: -12, pan: 0.5 }])
    const a = renderScene(moved, SR, undefined, cache)
    expect(cache.size).toBe(1)
    expect(a.l).toEqual(renderScene(moved, SR).l)
    renderScene(scene([{ ...ly, tone: 0.9 }]), SR, undefined, cache)
    expect(cache.size).toBe(2)
    for (let i = 0; i < 20; i++) renderScene(scene([{ ...ly, seed: 100 + i }]), SR, undefined, cache)
    expect(cache.size).toBeLessThanOrEqual(MAX_LAYERS + 2)
  })

  it('akış grafiği zarfları: duyulan katman başına bir tane, değerler 0…1', () => {
    const a = renderScene(scene([newLayer('ocean', 1), newLayer('thunder', 2, { density: 1 }), newLayer('wind', 3, { mute: true })]), SR)
    expect(a.env).toHaveLength(2)
    for (const e of a.env) {
      expect(e.v).toHaveLength(ENV_POINTS)
      expect(e.v.every((x) => x >= 0 && x <= 1)).toBe(true)
      expect(Math.max(...e.v)).toBeGreaterThan(0)
    }
  })

  it('hazır sahneler geçerli ve duyulur', () => {
    for (const p of AMB_PRESETS) {
      const sc = presetScene(p, 7)
      expect(sc.layers.length, p.id).toBe(p.layers.length)
      expect(new Set(sc.layers.map((l) => l.seed)).size).toBe(sc.layers.length)
      const st = sceneStats(renderScene({ ...sc, length: 8 }, SR))
      expect(st.rms, p.id).toBeGreaterThan(0.01)
      expect(st.peak, p.id).toBeLessThan(1)
    }
  })
})

describe('dosyalar', () => {
  it('döngü audio/ambience altına stereo WAV olarak yazılır ve "ortam sesleri" grubunda listelenir', () => {
    const dir = path.join(tmp, 'p')
    fs.mkdirSync(path.join(dir, 'jobs'), { recursive: true })
    const a = renderScene(scene([newLayer('stream', 1)]), AMB_RATE)
    const wav = writeWav({ sampleRate: AMB_RATE, channels: [a.l, a.r] })
    const f = saveMix(dir, 'Elf köyü', wav, 'ambience')
    expect(f).toBe(path.join(dir, 'audio', 'ambience', 'Elf köyü.wav'))
    const b = fs.readFileSync(f)
    expect(b.readUInt16LE(22)).toBe(2)
    expect(b.readUInt32LE(24)).toBe(AMB_RATE)
    expect(b.length).toBe(44 + 8 * AMB_RATE * 2 * 2)
    const item = listSounds(dir).find((x) => x.file === f)
    expect(item?.group).toBe('ambience')
    expect(path.basename(saveMix(dir, 'Elf köyü', wav, 'ambience'))).toBe('Elf köyü (2).wav')
  })
})
