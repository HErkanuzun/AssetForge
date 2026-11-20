// SPDX-License-Identifier: AGPL-3.0-only
// v0.8 ses/müzik stüdyosu: durum tarifleri, ses işleme zinciri, ses kadrosu, şablonlar
import { describe, expect, it } from 'vitest'
import { parseStates, processAudio, stateModifier } from '../src/main/engine/audioExec'
import { loudness, seconds, type Audio } from '../src/shared/audioDsp'
import { NODE_DEF_MAP, PROMPT_TARGETS } from '../src/shared/nodes'
import { defaultBible, PIPELINE_TEMPLATES, suggestPipeline } from '../src/shared/templates'
import type { AssetSpec } from '../src/shared/types'
import { castFor, speakerOf } from '../src/shared/voices'

const SR = 44100

function tone(secs: number, freq = 220, amp = 0.3, lead = 0, tail = 0): Audio {
  const n = Math.round((lead + secs + tail) * SR)
  const ch = new Float32Array(n)
  const a = Math.round(lead * SR)
  const b = a + Math.round(secs * SR)
  for (let i = a; i < b; i++) ch[i] = amp * Math.sin((2 * Math.PI * freq * i) / SR)
  return { sampleRate: SR, channels: [ch] }
}

/** 120 BPM vuruş: her 0.5 sn'de kısa, sönümlenen bir darbe + sürekli ton */
function beat(secs: number, bpm = 120): Audio {
  const n = Math.round(secs * SR)
  const ch = new Float32Array(n)
  const step = Math.round((60 / bpm) * SR)
  for (let i = 0; i < n; i++) {
    const k = i % step
    ch[i] = 0.1 * Math.sin((2 * Math.PI * 331.37 * i) / SR) + (k < 2000 ? 0.6 * Math.exp(-k / 300) * Math.sin((2 * Math.PI * 80 * k) / SR) : 0)
  }
  return { sampleRate: SR, channels: [ch, ch.slice()] }
}

const asset = (patch: Partial<AssetSpec> = {}): AssetSpec => ({ id: 'a1', name: 'Selam', kind: 'sfx', category: '', description: '', extra: {}, ...patch }) as unknown as AssetSpec

describe('müzik durumları', () => {
  it('durum listesini ayrıştırır (en fazla 6)', () => {
    expect(parseStates('keşif, gerilim; savaş\nzafer')).toEqual(['keşif', 'gerilim', 'savaş', 'zafer'])
    expect(parseStates('')).toEqual([])
    expect(parseStates('a,b,c,d,e,f,g,h')).toHaveLength(6)
  })
  it('Türkçe ve İngilizce durum adlarını müzikal tarife çevirir', () => {
    expect(stateModifier('Keşif')).toMatch(/calm exploration/)
    expect(stateModifier('stealth')).toMatch(/tension/)
    expect(stateModifier('SAVAŞ')).toMatch(/combat/)
    expect(stateModifier('boss')).toMatch(/combat/)
    expect(stateModifier('rüya')).toBe('rüya variation')
  })
})

describe('processAudio', () => {
  it('efekt: sessizliği kırpar, fade ekler, −16 LUFS’a normalleştirir', () => {
    const r = processAudio(tone(1, 440, 0.05, 0.5, 0.7), { purpose: 'sfx', normalize: true, targetLufs: -16, trim: true, loop: false, bars: 0, crossfadeMs: 40 })
    expect(seconds(r.audio)).toBeLessThan(1.2)
    expect(r.meta.lufs).toBeGreaterThan(-17)
    expect(r.meta.lufs).toBeLessThan(-15)
    expect(Math.abs(r.audio.channels[0][0])).toBeLessThan(1e-3)
    expect(r.notes.join(' ')).toMatch(/kırpıldı/)
  })
  it('müzik: tempoyu bulur ve tam ölçüde döngü keser', () => {
    const r = processAudio(beat(20), { purpose: 'music', normalize: true, targetLufs: -18, trim: false, loop: true, bars: 0, crossfadeMs: 150 })
    expect(r.meta.bpm).toBeGreaterThan(115)
    expect(r.meta.bpm).toBeLessThan(125)
    expect(r.meta.bars).toBeGreaterThan(0)
    // 120 BPM, 4/4: bir ölçü 2 sn → döngü süresi 2'nin katı
    const len = seconds(r.audio)
    expect(Math.abs(len / 2 - Math.round(len / 2))).toBeLessThan(0.02)
    expect(Math.abs(loudness(r.audio) + 18)).toBeLessThan(1)
  })
  it('verilen tempo ve ölçü sayısını kullanır (durum döngüleri eşit uzunlukta)', () => {
    const a = processAudio(beat(20), { purpose: 'music', normalize: false, targetLufs: -18, trim: false, loop: true, bars: 4, crossfadeMs: 150, bpm: 120 })
    const b = processAudio(tone(20, 330, 0.2), { purpose: 'music', normalize: false, targetLufs: -18, trim: false, loop: true, bars: 4, crossfadeMs: 150, bpm: 120 })
    expect(a.meta.bars).toBe(4)
    expect(seconds(a.audio)).toBeCloseTo(seconds(b.audio), 2)
  })
})

describe('ses kadrosu', () => {
  const bible = {
    ...defaultBible(),
    voices: [
      { character: 'Kaptan Arda', provider: 'elevenlabs' as const, voice: 'VOICE123' },
      { character: 'Kaptan Arda', provider: 'openai' as const, voice: 'onyx', instructions: 'kısık sesli' }
    ]
  }
  it('konuşanı tablo sütunundan ya da ana karakterden bulur', () => {
    expect(speakerOf(asset({ extra: { karakter: ' Kaptan Arda ' } }))).toBe('Kaptan Arda')
    expect(speakerOf(asset(), asset({ name: 'Kaptan Arda', kind: 'character' }))).toBe('Kaptan Arda')
    expect(speakerOf(asset(), asset({ name: 'Kılıç', kind: 'weapon' }))).toBe('')
  })
  it('sağlayıcıya göre sabit sesi döndürür (büyük/küçük harf ve boşluk duyarsız)', () => {
    const a = asset({ extra: { Speaker: 'kaptan  arda' } })
    expect(castFor(bible, a, undefined, 'elevenlabs')?.voice).toBe('VOICE123')
    expect(castFor(bible, a, undefined, 'openai')?.instructions).toBe('kısık sesli')
    expect(castFor(bible, asset(), undefined, 'openai')).toBeUndefined()
  })
})

describe('v0.8 düğümler ve şablonlar', () => {
  it('yeni düğümler ve müzik prompt hedefi tanımlı', () => {
    for (const t of ['audio.music', 'audio.process', 'audio.voice_eleven']) expect(NODE_DEF_MAP[t], t).toBeTruthy()
    expect(PROMPT_TARGETS.music_track.usesDuration).toBe(true)
  })
  it('müzik ve ses şablonları geçerli düğüm ve bağlantılardan oluşur', () => {
    for (const id of ['tpl_music', 'tpl_music_local', 'tpl_music_adaptive', 'tpl_voice_eleven', 'tpl_sfx', 'tpl_voice_tts']) {
      const t = PIPELINE_TEMPLATES.find((x) => x.id === id)
      expect(t, id).toBeTruthy()
      for (const n of t!.nodes) expect(NODE_DEF_MAP[n.type], `${id}/${n.type}`).toBeTruthy()
      expect(
        t!.nodes.some((n) => n.type === 'audio.process'),
        id
      ).toBe(true)
      for (const e of t!.edges) {
        const from = t!.nodes.find((n) => n.id === e.source)!
        const to = t!.nodes.find((n) => n.id === e.target)!
        expect(
          NODE_DEF_MAP[from.type].outputs.some((o) => o.id === e.sourceHandle),
          `${id} ${e.source}.${e.sourceHandle}`
        ).toBe(true)
        expect(
          NODE_DEF_MAP[to.type].inputs.some((o) => o.id === e.targetHandle),
          `${id} ${e.target}.${e.targetHandle}`
        ).toBe(true)
      }
    }
  })
  it('müzik asset’i müzik hattına, replik konuşma hattına gider', () => {
    expect(suggestPipeline(asset({ kind: 'music' }))).toBe('tpl_music')
    expect(suggestPipeline(asset({ kind: 'sfx', role: 'dialog' }))).toBe('tpl_voice_tts')
    expect(suggestPipeline(asset({ kind: 'sfx', role: 'impact' }))).toBe('tpl_sfx')
  })
})
