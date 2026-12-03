// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi sesleri: davullar ve synth'ler örnek dosyası olmadan Web Audio ile sentezlenir.
// Aynı kod hem canlı çalmada (AudioContext) hem WAV'a yazmada (OfflineAudioContext) kullanılır.
import { writeWav } from '../../../../shared/audioDsp'
import { degreeToMidi, midiToFreq, patternSeconds, stepDur, stepTime } from '../../../../shared/loops'
import type { DrumLane, DrumVoice, LoopPattern, SynthLane, SynthPreset } from '../../../../shared/types'

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBufs.get(ctx)
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = b.getChannelData(0)
    let seed = 1234567
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      d[i] = (seed / 0x7fffffff) * 2 - 1
    }
    noiseBufs.set(ctx, b)
  }
  return b
}

/** Kısa vuruş zarfı: hızlı yükselir, üstel söner */
function hit(p: AudioParam, t: number, peak: number, attack: number, decay: number) {
  p.setValueAtTime(0.0001, t)
  p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
  p.exponentialRampToValueAtTime(0.0001, t + attack + decay)
}

function noiseSrc(ctx: BaseAudioContext, t: number, dur: number): AudioBufferSourceNode {
  const s = ctx.createBufferSource()
  s.buffer = noise(ctx)
  s.loop = true
  // Her vuruş gürültünün başka bir yerinden başlasın
  s.start(t, (t * 7.31) % 0.9)
  s.stop(t + dur + 0.05)
  return s
}

function filt(ctx: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode {
  const n = ctx.createBiquadFilter()
  n.type = type
  n.frequency.value = f
  n.Q.value = q
  return n
}

/** Tek davul vuruşu */
export function playDrum(ctx: BaseAudioContext, out: AudioNode, voice: DrumVoice, t: number, vel: number, tune = 0, decay = 1): void {
  const k = 2 ** (tune / 12)
  const v = Math.max(0.05, Math.min(1, vel))
  const g = ctx.createGain()
  g.gain.value = 0
  g.connect(out)
  switch (voice) {
    case 'kick': {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(165 * k, t)
      o.frequency.exponentialRampToValueAtTime(48 * k, t + 0.09)
      o.frequency.exponentialRampToValueAtTime(40 * k, t + 0.4 * decay)
      hit(g.gain, t, 0.95 * v, 0.003, 0.45 * decay)
      o.connect(g)
      o.start(t)
      o.stop(t + 0.5 * decay + 0.05)
      // Tık: tokmağın vuruşu
      const c = ctx.createGain()
      hit(c.gain, t, 0.25 * v, 0.001, 0.012)
      noiseSrc(ctx, t, 0.03)
        .connect(filt(ctx, 'highpass', 2500))
        .connect(c)
      c.connect(out)
      break
    }
    case 'snare': {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.setValueAtTime(220 * k, t)
      o.frequency.exponentialRampToValueAtTime(160 * k, t + 0.08)
      const body = ctx.createGain()
      hit(body.gain, t, 0.45 * v, 0.002, 0.1 * decay)
      o.connect(body).connect(out)
      o.start(t)
      o.stop(t + 0.2 * decay)
      hit(g.gain, t, 0.5 * v, 0.002, 0.2 * decay)
      noiseSrc(ctx, t, 0.3 * decay)
        .connect(filt(ctx, 'highpass', 1400 * k))
        .connect(filt(ctx, 'peaking', 4000, 1))
        .connect(g)
      break
    }
    case 'clap': {
      // Üç kısa patlama, sonra kuyruk
      const p = g.gain
      p.setValueAtTime(0.0001, t)
      for (const [i, dt] of [0, 0.011, 0.023].entries()) {
        p.setValueAtTime(0.0001, t + dt)
        p.exponentialRampToValueAtTime((i === 2 ? 0.7 : 0.5) * v, t + dt + 0.002)
        p.exponentialRampToValueAtTime(0.02, t + dt + 0.01)
      }
      p.exponentialRampToValueAtTime(0.0001, t + 0.03 + 0.22 * decay)
      noiseSrc(ctx, t, 0.3 * decay)
        .connect(filt(ctx, 'bandpass', 1300 * k, 1.3))
        .connect(g)
      break
    }
    case 'hat':
    case 'openhat': {
      const d = (voice === 'hat' ? 0.05 : 0.33) * decay
      hit(g.gain, t, (voice === 'hat' ? 0.32 : 0.28) * v, 0.001, d)
      noiseSrc(ctx, t, d + 0.02)
        .connect(filt(ctx, 'highpass', 7200 * k, 0.9))
        .connect(filt(ctx, 'peaking', 10500, 1.5))
        .connect(g)
      break
    }
    case 'tom': {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(150 * k, t)
      o.frequency.exponentialRampToValueAtTime(92 * k, t + 0.25 * decay)
      hit(g.gain, t, 0.75 * v, 0.003, 0.32 * decay)
      o.connect(g)
      o.start(t)
      o.stop(t + 0.4 * decay)
      break
    }
    case 'rim': {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = 1750 * k
      hit(g.gain, t, 0.4 * v, 0.001, 0.035 * decay)
      o.connect(filt(ctx, 'bandpass', 2200 * k, 2)).connect(g)
      o.start(t)
      o.stop(t + 0.08)
      break
    }
    case 'shaker': {
      const p = g.gain
      p.setValueAtTime(0.0001, t)
      p.linearRampToValueAtTime(0.22 * v, t + 0.012)
      p.exponentialRampToValueAtTime(0.0001, t + 0.012 + 0.09 * decay)
      noiseSrc(ctx, t, 0.15)
        .connect(filt(ctx, 'bandpass', 6200 * k, 2.2))
        .connect(g)
      break
    }
  }
}

/** Tek synth notası; dur saniye (nota uzunluğu) */
export function playNote(ctx: BaseAudioContext, out: AudioNode, preset: SynthPreset, freq: number, t: number, dur: number, vel: number, cutoff = 0.6): void {
  const v = Math.max(0.05, Math.min(1, vel))
  const amp = ctx.createGain()
  amp.gain.value = 0
  const lp = filt(ctx, 'lowpass', 2000)
  lp.connect(amp).connect(out)
  const oscs: OscillatorNode[] = []
  const add = (type: OscillatorType, mult: number, detune: number, level: number) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = freq * mult
    o.detune.value = detune
    const og = ctx.createGain()
    og.gain.value = level
    o.connect(og).connect(lp)
    oscs.push(o)
    return o
  }
  const a = amp.gain
  let end = t + dur
  switch (preset) {
    case 'bass': {
      add('sawtooth', 1, 0, 0.55)
      add('square', 0.5, 0, 0.45)
      lp.Q.value = 5
      const top = 220 + 1800 * cutoff
      lp.frequency.setValueAtTime(top, t)
      lp.frequency.exponentialRampToValueAtTime(110 + 300 * cutoff, t + 0.18)
      a.setValueAtTime(0.0001, t)
      a.exponentialRampToValueAtTime(0.42 * v, t + 0.006)
      a.setValueAtTime(0.42 * v, end)
      a.exponentialRampToValueAtTime(0.0001, end + 0.07)
      end += 0.08
      break
    }
    case 'pluck': {
      add('sawtooth', 1, -8, 0.4)
      add('sawtooth', 1, 8, 0.4)
      lp.Q.value = 3
      lp.frequency.setValueAtTime(800 + 6000 * cutoff, t)
      lp.frequency.exponentialRampToValueAtTime(300 + 500 * cutoff, t + 0.3)
      hit(a, t, 0.28 * v, 0.003, Math.min(0.6, dur + 0.25))
      end = t + Math.min(0.65, dur + 0.3)
      break
    }
    case 'keys': {
      add('triangle', 1, 0, 0.7)
      add('sine', 2, 3, 0.18)
      add('sine', 3.01, 0, 0.05)
      lp.frequency.value = 1500 + 4000 * cutoff
      a.setValueAtTime(0.0001, t)
      a.exponentialRampToValueAtTime(0.32 * v, t + 0.004)
      a.exponentialRampToValueAtTime(0.12 * v, t + 0.5)
      a.setValueAtTime(0.12 * v, Math.max(t + 0.5, end))
      a.exponentialRampToValueAtTime(0.0001, Math.max(t + 0.5, end) + 0.25)
      end = Math.max(t + 0.5, end) + 0.26
      break
    }
    case 'pad': {
      add('sawtooth', 1, -12, 0.3)
      add('sawtooth', 1, 12, 0.3)
      add('sawtooth', 0.5, 0, 0.2)
      add('triangle', 2, 5, 0.15)
      lp.frequency.setValueAtTime(400 + 1200 * cutoff, t)
      lp.frequency.linearRampToValueAtTime(700 + 2600 * cutoff, t + Math.min(1.2, dur))
      a.setValueAtTime(0.0001, t)
      a.linearRampToValueAtTime(0.2 * v, t + Math.min(0.35, dur * 0.6))
      a.setValueAtTime(0.2 * v, end)
      a.linearRampToValueAtTime(0.0001, end + 0.6)
      end += 0.62
      break
    }
    case 'lead': {
      const o1 = add('square', 1, 0, 0.35)
      const o2 = add('sawtooth', 1, 7, 0.3)
      lp.Q.value = 2
      lp.frequency.value = 1200 + 5000 * cutoff
      // Vibrato biraz gecikmeli başlar
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 5.5
      const depth = ctx.createGain()
      depth.gain.setValueAtTime(0, t)
      depth.gain.linearRampToValueAtTime(9, t + 0.3)
      lfo.connect(depth)
      depth.connect(o1.detune)
      depth.connect(o2.detune)
      lfo.start(t)
      lfo.stop(end + 0.15)
      a.setValueAtTime(0.0001, t)
      a.exponentialRampToValueAtTime(0.22 * v, t + 0.012)
      a.setValueAtTime(0.22 * v, end)
      a.exponentialRampToValueAtTime(0.0001, end + 0.1)
      end += 0.12
      break
    }
  }
  for (const o of oscs) {
    o.start(t)
    o.stop(end + 0.02)
  }
}

const dbGain = (db: number) => 10 ** (db / 20)

interface LaneOut {
  gain: GainNode
  pan: StereoPannerNode
}

/** Kanal başına kazanç + pan; değişiklikler yerinde uygulanır */
class Lanes {
  private map = new Map<string, LaneOut>()
  constructor(
    private ctx: BaseAudioContext,
    private dest: AudioNode
  ) {}
  get(id: string, gainDb: number, pan: number, mute: boolean): LaneOut {
    let l = this.map.get(id)
    if (!l) {
      const gain = this.ctx.createGain()
      const p = this.ctx.createStereoPanner()
      gain.connect(p).connect(this.dest)
      l = { gain, pan: p }
      this.map.set(id, l)
    }
    l.gain.gain.value = mute ? 0 : dbGain(gainDb)
    l.pan.pan.value = pan
    return l
  }
}

/** Bir adımdaki tüm sesler (t: adımın gerçek zamanı, swing dahil) */
function scheduleStep(ctx: BaseAudioContext, lanes: Lanes, p: LoopPattern, step: number, t: number): void {
  for (const d of p.drums) {
    const out = lanes.get(d.id, d.gain, d.pan, d.mute)
    const v = d.steps[step]
    if (v > 0 && !d.mute) playDrum(ctx, out.gain, d.voice, t, v, d.tune, d.decay)
  }
  const sd = stepDur(p.bpm)
  for (const s of p.synths) {
    const out = lanes.get(s.id, s.gain, s.pan, s.mute)
    if (s.mute) continue
    for (const n of s.notes) if (n.step === step) playNote(ctx, out.gain, s.preset, midiToFreq(degreeToMidi(n.deg, p.root, p.scale, s.octave)), t, n.len * sd * 0.96, n.vel, s.cutoff)
  }
}

/** Canlı çalma: kısa aralıklarla biraz ilerisi zamanlanır; desen değişiklikleri sonraki adımlarda duyulur */
export class LoopPlayer {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private lanes: Lanes | null = null
  private timer = 0
  private next = 0
  private gridTime = 0
  private queue: { step: number; t: number }[] = []
  private pattern: LoopPattern | null = null
  playing = false

  private audio(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' })
    return this.ctx
  }

  private fresh(): void {
    const ctx = this.audio()
    if (this.master) {
      // Çalan notalar kısa sürede sussun
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.015)
      const old = this.master
      setTimeout(() => old.disconnect(), 200)
    }
    this.master = ctx.createGain()
    this.master.gain.value = 0.85
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -6
    comp.ratio.value = 8
    comp.attack.value = 0.002
    comp.release.value = 0.12
    this.master.connect(comp).connect(ctx.destination)
    this.lanes = new Lanes(ctx, this.master)
  }

  set(p: LoopPattern): void {
    this.pattern = p
  }

  async play(p: LoopPattern): Promise<void> {
    const ctx = this.audio()
    await ctx.resume()
    this.stop()
    this.fresh()
    this.pattern = p
    this.next = 0
    this.gridTime = ctx.currentTime + 0.06
    this.queue = []
    this.playing = true
    this.tick()
    this.timer = window.setInterval(() => this.tick(), 25)
  }

  private tick(): void {
    const ctx = this.ctx
    const p = this.pattern
    if (!ctx || !p || !this.lanes) return
    const sd = stepDur(p.bpm)
    while (this.gridTime < ctx.currentTime + 0.12) {
      const step = this.next % p.steps
      const t = this.gridTime + (step % 2 === 1 ? p.swing * sd : 0)
      scheduleStep(ctx, this.lanes, p, step, t)
      this.queue.push({ step, t })
      if (this.queue.length > 64) this.queue.shift()
      this.next++
      this.gridTime += sd
    }
  }

  /** Şu an duyulan adım (çalmıyorsa -1) */
  step(): number {
    if (!this.playing || !this.ctx) return -1
    const now = this.ctx.currentTime
    let s = -1
    for (const q of this.queue) if (q.t <= now) s = q.step
    return s
  }

  stop(): void {
    window.clearInterval(this.timer)
    this.timer = 0
    this.playing = false
    this.queue = []
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015)
      const old = this.master
      setTimeout(() => old.disconnect(), 200)
      this.master = null
    }
  }

  /** Hücreye tıklayınca sesi hemen duyur */
  async preview(fn: (ctx: BaseAudioContext, out: AudioNode, t: number) => void): Promise<void> {
    const ctx = this.audio()
    await ctx.resume()
    const g = ctx.createGain()
    g.gain.value = 0.8
    g.connect(ctx.destination)
    fn(ctx, g, ctx.currentTime + 0.01)
    setTimeout(() => g.disconnect(), 2500)
  }

  dispose(): void {
    this.stop()
    void this.ctx?.close()
    this.ctx = null
  }
}

export function previewDrum(player: LoopPlayer, d: DrumLane, vel = 0.85): void {
  void player.preview((ctx, out, t) => playDrum(ctx, out, d.voice, t, vel, d.tune, d.decay))
}

export function previewNote(player: LoopPlayer, p: LoopPattern, s: SynthLane, deg: number, len = 2): void {
  void player.preview((ctx, out, t) => playNote(ctx, out, s.preset, midiToFreq(degreeToMidi(deg, p.root, p.scale, s.octave)), t, len * stepDur(p.bpm), 0.8, s.cutoff))
}

/**
 * Deseni WAV'a yazar: `repeats` kez arka arkaya, 48 kHz stereo. Son tekrarın kuyruğu (yankı, uzun notalar) başa
 * katlanır, böylece dosya kesintisiz döngü olur. Tepe -1 dBFS'yi aşarsa seviye indirilir.
 */
export async function renderLoop(p: LoopPattern, repeats: number): Promise<{ wav: Uint8Array; seconds: number }> {
  const sr = 48000
  const one = patternSeconds(p)
  const len = Math.round(one * repeats * sr)
  const tail = Math.round(1.5 * sr)
  const ctx = new OfflineAudioContext(2, len + tail, sr)
  const master = ctx.createGain()
  master.gain.value = 0.85
  master.connect(ctx.destination)
  const lanes = new Lanes(ctx, master)
  for (let r = 0; r < repeats; r++) for (let i = 0; i < p.steps; i++) scheduleStep(ctx, lanes, p, i, r * one + stepTime(i, p.bpm, p.swing))
  const buf = await ctx.startRendering()
  const chans: Float32Array[] = []
  let peak = 0
  for (let c = 0; c < 2; c++) {
    const src = buf.getChannelData(c)
    const out = new Float32Array(len)
    out.set(src.subarray(0, len))
    for (let i = 0; i < tail && len + i < src.length; i++) out[i % len] += src[len + i]
    for (let i = 0; i < len; i++) if (Math.abs(out[i]) > peak) peak = Math.abs(out[i])
    chans.push(out)
  }
  const ceiling = 10 ** (-1 / 20)
  if (peak > ceiling) for (const ch of chans) for (let i = 0; i < ch.length; i++) ch[i] *= ceiling / peak
  return { wav: writeWav({ sampleRate: sr, channels: chans }), seconds: len / sr }
}
