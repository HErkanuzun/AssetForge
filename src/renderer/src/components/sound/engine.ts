// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu motoru (Web Audio): kanal başına 3 bant EQ → pan → ses seviyesi (+ yankı gönderimi) → master
// → limiter → ölçer. Aynı grafik canlı çalma ve dışa aktarma (OfflineAudioContext) için kurulur.
import type { MixClip, MixSession, MixTrack } from '../../../../shared/types'
import { audible, clipEnd, dbToGain, fromProjectPath, sessionLength } from '../../../../shared/mix'
import { normalizeLoudness, writeWav, type Audio } from '../../../../shared/audioDsp'
import { forgeUrl } from '../../store'

export const EXPORT_RATE = 48000

interface TrackNodes {
  low: BiquadFilterNode
  mid: BiquadFilterNode
  high: BiquadFilterNode
  pan: StereoPannerNode
  gain: GainNode
  send: GainNode
}

interface Graph {
  master: GainNode
  reverb: ConvolverNode
  tracks: Map<string, TrackNodes>
  sources: AudioBufferSourceNode[]
}

/** Yankı için yapay oda tepkisi: üstel sönen, iki kanalda farklı gürültü */
function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.max(1, Math.round(ctx.sampleRate * seconds))
  const buf = ctx.createBuffer(2, n, ctx.sampleRate)
  let seed = 1234567
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) d[i] = rnd() * Math.pow(1 - i / n, 3.2)
  }
  return buf
}

function setTrack(nodes: TrackNodes, t: MixTrack, s: MixSession, ctx: BaseAudioContext, smooth: boolean) {
  const at = ctx.currentTime
  const set = (p: AudioParam, v: number) => (smooth ? p.setTargetAtTime(v, at, 0.02) : (p.value = v))
  set(nodes.low.gain, t.low)
  set(nodes.mid.gain, t.mid)
  set(nodes.high.gain, t.high)
  set(nodes.pan.pan, t.pan)
  set(nodes.gain.gain, audible(t, s) ? dbToGain(t.volume) : 0)
  set(nodes.send.gain, t.reverb)
}

function buildGraph(ctx: BaseAudioContext, s: MixSession, out: AudioNode): Graph {
  const master = ctx.createGain()
  master.gain.value = dbToGain(s.master.volume)
  if (s.master.limiter) {
    const lim = ctx.createDynamicsCompressor()
    lim.threshold.value = -2
    lim.knee.value = 0
    lim.ratio.value = 20
    lim.attack.value = 0.002
    lim.release.value = 0.12
    master.connect(lim).connect(out)
  } else master.connect(out)
  const reverb = ctx.createConvolver()
  reverb.buffer = impulse(ctx, s.master.reverbSeconds)
  const wet = ctx.createGain()
  wet.gain.value = 0.7
  reverb.connect(wet).connect(master)
  const tracks = new Map<string, TrackNodes>()
  for (const t of s.tracks) {
    const low = ctx.createBiquadFilter()
    low.type = 'lowshelf'
    low.frequency.value = 220
    const mid = ctx.createBiquadFilter()
    mid.type = 'peaking'
    mid.frequency.value = 1200
    mid.Q.value = 0.8
    const high = ctx.createBiquadFilter()
    high.type = 'highshelf'
    high.frequency.value = 4500
    const pan = ctx.createStereoPanner()
    const gain = ctx.createGain()
    const send = ctx.createGain()
    low.connect(mid).connect(high).connect(pan).connect(gain).connect(master)
    gain.connect(send).connect(reverb)
    const nodes = { low, mid, high, pan, gain, send }
    setTrack(nodes, t, s, ctx, false)
    tracks.set(t.id, nodes)
  }
  return { master, reverb, tracks, sources: [] }
}

/** Klibi `when` anında (bağlam saati) zaman çizelgesindeki `from` noktasından başlatır */
function schedule(ctx: BaseAudioContext, g: Graph, c: MixClip, buf: AudioBuffer, when: number, from: number) {
  const nodes = g.tracks.get(c.trackId)
  if (!nodes || clipEnd(c) <= from) return
  const skip = Math.max(0, from - c.start)
  const startAt = when + Math.max(0, c.start - from)
  const dur = c.length - skip
  if (dur <= 0.001) return
  const src = ctx.createBufferSource()
  src.buffer = buf
  const vol = ctx.createGain()
  const peak = dbToGain(c.gain)
  const p = vol.gain
  // Fade zarfı: klibin yerel zamanına göre
  const at = (local: number) => startAt + (local - skip)
  const level = (local: number) => {
    let v = peak
    if (c.fadeIn > 0 && local < c.fadeIn) v *= local / c.fadeIn
    if (c.fadeOut > 0 && local > c.length - c.fadeOut) v *= Math.max(0, (c.length - local) / c.fadeOut)
    return v
  }
  p.setValueAtTime(level(skip), startAt)
  if (c.fadeIn > 0 && skip < c.fadeIn) p.linearRampToValueAtTime(peak, at(c.fadeIn))
  if (c.fadeOut > 0) {
    const fo = Math.max(skip, c.length - c.fadeOut)
    p.setValueAtTime(level(fo), at(fo))
    p.linearRampToValueAtTime(0, at(c.length))
  }
  src.connect(vol).connect(nodes.low)
  src.start(startAt, Math.min(buf.duration, c.offset + skip), Math.min(dur, buf.duration))
  g.sources.push(src)
}

const clipsKey = (s: MixSession) => JSON.stringify([s.clips.map((c) => [c.id, c.trackId, c.file, c.start, c.offset, c.length, c.gain, c.fadeIn, c.fadeOut]), s.tracks.map((t) => t.id), s.master])

export class MixEngine {
  private ctx: AudioContext | null = null
  private graph: Graph | null = null
  private analysers: AnalyserNode[] = []
  private out: GainNode | null = null
  private buffers = new Map<string, Promise<AudioBuffer>>()
  private peaksCache = new Map<string, Float32Array>()
  private t0 = 0
  private from = 0
  private key = ''
  private session: MixSession | null = null
  playing = false

  /** dir: proje klasörü; oturumdaki göreli yollar buna göre çözülür */
  constructor(readonly dir: string) {}

  private audio(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' })
    return this.ctx
  }

  /** Dosyayı çözer (önbellekli). Yol oturumdaki biçimde (projeye göre) ya da tam yol olabilir */
  load(file: string): Promise<AudioBuffer> {
    const abs = fromProjectPath(this.dir, file)
    let p = this.buffers.get(abs)
    if (!p) {
      p = fetch(forgeUrl(abs))
        .then((r) => {
          if (!r.ok) throw new Error(`${r.status}`)
          return r.arrayBuffer()
        })
        .then((b) => this.audio().decodeAudioData(b))
      p.catch(() => this.buffers.delete(abs))
      this.buffers.set(abs, p)
    }
    return p
  }

  /** Dosya dışarıda değişti: çözülmüş ses ve dalga biçimi yeniden okunsun */
  forget(file: string): void {
    const abs = fromProjectPath(this.dir, file)
    this.buffers.delete(abs)
    this.peaksCache.delete(abs)
  }

  /** Dalga biçimi için tepe değerleri: saniyede 200 kova (tek kanal) */
  async peaks(file: string): Promise<Float32Array> {
    const abs = fromProjectPath(this.dir, file)
    const hit = this.peaksCache.get(abs)
    if (hit) return hit
    const buf = await this.load(file)
    const per = Math.max(1, Math.floor(buf.sampleRate / 200))
    const n = Math.ceil(buf.length / per)
    const out = new Float32Array(n)
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c)
      for (let i = 0; i < n; i++) {
        let m = out[i]
        const end = Math.min(d.length, (i + 1) * per)
        for (let j = i * per; j < end; j += 4) {
          const v = d[j] < 0 ? -d[j] : d[j]
          if (v > m) m = v
        }
        out[i] = m
      }
    }
    this.peaksCache.set(abs, out)
    return out
  }

  get time(): number {
    if (!this.playing || !this.ctx) return this.from
    return this.from + (this.ctx.currentTime - this.t0)
  }

  /** Çalmadan önce tüm klipleri yükle; yüklenemeyenleri bildir */
  private async buffersFor(s: MixSession): Promise<{ map: Map<string, AudioBuffer>; missing: string[] }> {
    const map = new Map<string, AudioBuffer>()
    const missing: string[] = []
    await Promise.all(
      [...new Set(s.clips.map((c) => c.file))].map(async (f) => {
        try {
          map.set(f, await this.load(f))
        } catch {
          missing.push(f)
        }
      })
    )
    return { map, missing }
  }

  async play(s: MixSession, from: number): Promise<string[]> {
    this.stopSources()
    const ctx = this.audio()
    await ctx.resume()
    const { map, missing } = await this.buffersFor(s)
    const split = ctx.createChannelSplitter(2)
    this.analysers = [ctx.createAnalyser(), ctx.createAnalyser()]
    this.analysers.forEach((a, i) => {
      a.fftSize = 1024
      split.connect(a, i)
    })
    const out = ctx.createGain()
    out.connect(ctx.destination)
    out.connect(split)
    this.out = out
    this.graph = buildGraph(ctx, s, out)
    const when = ctx.currentTime + 0.05
    for (const c of s.clips) {
      const b = map.get(c.file)
      if (b) schedule(ctx, this.graph, c, b, when, from)
    }
    this.t0 = when
    this.from = from
    this.key = clipsKey(s)
    this.session = s
    this.playing = true
    return missing
  }

  /** Çalarken oturum değişti: ses seviyesi gibi ayarlar yerinde, klip değişikliği baştan zamanlanır */
  async update(s: MixSession): Promise<void> {
    if (!this.playing || !this.graph || !this.ctx) {
      this.session = s
      return
    }
    if (clipsKey(s) !== this.key || s.tracks.length !== this.graph.tracks.size) {
      const t = this.time
      await this.play(s, t)
      return
    }
    for (const t of s.tracks) {
      const n = this.graph.tracks.get(t.id)
      if (n) setTrack(n, t, s, this.ctx, true)
    }
    this.session = s
  }

  pause(): number {
    const t = this.time
    this.stopSources()
    this.from = t
    this.playing = false
    return t
  }

  seek(t: number): void {
    this.from = Math.max(0, t)
    if (this.playing && this.session) void this.play(this.session, this.from)
  }

  /** Bitişe gelindi mi (arayüz döngüsü sorar) */
  ended(s: MixSession): boolean {
    return this.playing && this.time > sessionLength(s) + 0.3
  }

  /** Sol / sağ tepe seviyesi (0…1) */
  meter(): [number, number] {
    if (!this.playing || this.analysers.length < 2) return [0, 0]
    const buf = new Float32Array(1024)
    return this.analysers.map((a) => {
      a.getFloatTimeDomainData(buf)
      let m = 0
      for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]))
      return m
    }) as [number, number]
  }

  /** Tek bir dosyayı önizle (tarayıcı listesinden) */
  private preview: AudioBufferSourceNode | null = null
  async audition(file: string | null): Promise<void> {
    try {
      this.preview?.stop()
    } catch {
      /* zaten durmuş */
    }
    this.preview = null
    if (!file) return
    const ctx = this.audio()
    await ctx.resume()
    const buf = await this.load(file)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.connect(ctx.destination)
    src.start()
    this.preview = src
  }

  private stopSources() {
    for (const s of this.graph?.sources ?? []) {
      try {
        s.stop()
      } catch {
        /* başlamamış */
      }
      s.disconnect()
    }
    this.graph?.master.disconnect()
    this.graph = null
    this.out?.disconnect()
    this.out = null
  }

  dispose(): void {
    this.stopSources()
    void this.audition(null)
    void this.ctx?.close()
    this.ctx = null
  }

  /** Miksi çevrimdışı işler: 48 kHz stereo; istenirse yüksekliği hedef LUFS'a çeker */
  async render(s: MixSession, opts: { lufs?: number; tail?: number } = {}): Promise<{ wav: Uint8Array; seconds: number; lufs?: number; missing: string[] }> {
    const len = sessionLength(s)
    if (len <= 0) throw new Error('empty')
    const { map, missing } = await this.buffersFor(s)
    const seconds = len + (opts.tail ?? Math.min(3, s.master.reverbSeconds))
    const off = new OfflineAudioContext(2, Math.ceil(seconds * EXPORT_RATE), EXPORT_RATE)
    const g = buildGraph(off, s, off.destination)
    for (const c of s.clips) {
      const b = map.get(c.file)
      if (b) schedule(off, g, c, b, 0, 0)
    }
    const out = await off.startRendering()
    let a: Audio = { sampleRate: out.sampleRate, channels: [out.getChannelData(0).slice(), out.getChannelData(1).slice()] }
    let lufs: number | undefined
    if (opts.lufs !== undefined) {
      const n = normalizeLoudness(a, opts.lufs, -1)
      a = n.audio
      lufs = n.after
    }
    return { wav: writeWav(a), seconds, lufs, missing }
  }
}
