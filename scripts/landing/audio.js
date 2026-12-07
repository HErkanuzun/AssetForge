// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin sesi: hepsi tarayıcıda sentezlenir, ses dosyası yok. Uyarlanabilir oyun müziği (bölüme göre katman eklenir),
// arayüz sesleri ve stüdyo demolarının efektleri. Tarayıcılar sesi ancak bir tıklamadan sonra açar: motor ilk istekte kurulur.

const BPM = 92
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12)
// La minör: Am – F – C – G (her akor bir ölçü)
const PROG = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62]
]
const ROOT = [45, 41, 48, 43]
// Öncü ezgi: la minör pentatonik, iki ölçülük motif (16'lık adım → nota; -1 = sus)
const LEAD = [
  [76, -1, -1, 74, -1, 72, -1, -1, 69, -1, 72, -1, 74, -1, -1, -1],
  [72, -1, -1, 69, -1, 67, -1, -1, 69, -1, -1, -1, -1, -1, -1, -1],
  [76, -1, 79, -1, 76, -1, 74, -1, 72, -1, 74, -1, 76, -1, -1, -1],
  [74, -1, -1, 72, -1, 71, -1, -1, 67, -1, -1, -1, 71, -1, 74, -1]
]
/** Katmanlar: 0 pad, 1 arpej, 2 davul + bas, 3 öncü ezgi */
const LAYER_GAIN = [0.32, 0.2, 0.55, 0.16]

export class Sound {
  constructor() {
    this.ctx = null
    this.on = false
    this.level = 1
    this.playing = false
    this.beat = null
  }

  /** Ses bağlamı ve ana zincir (ilk çağrıda) */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    const ctx = new AC()
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 4
    this.master = ctx.createGain()
    this.master.gain.value = 0.9
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.master.connect(comp)
    comp.connect(this.analyser)
    this.analyser.connect(ctx.destination)
    this.music = ctx.createGain()
    this.music.gain.value = 0
    this.music.connect(this.master)
    this.fx = ctx.createGain()
    this.fx.gain.value = 0.7
    this.fx.connect(this.master)
    // Arpej ve öncü için yankı
    this.delay = ctx.createDelay(1.5)
    this.delay.delayTime.value = (60 / BPM) * 0.75
    const fb = ctx.createGain()
    fb.gain.value = 0.33
    const wet = ctx.createGain()
    wet.gain.value = 0.28
    this.delay.connect(fb)
    fb.connect(this.delay)
    this.delay.connect(wet)
    wet.connect(this.music)
    this.layers = LAYER_GAIN.map(() => {
      const g = ctx.createGain()
      g.gain.value = 0
      g.connect(this.music)
      return g
    })
    this.padFilter = ctx.createBiquadFilter()
    this.padFilter.type = 'lowpass'
    this.padFilter.frequency.value = 900
    this.padFilter.Q.value = 0.7
    this.padFilter.connect(this.layers[0])
    const lfo = ctx.createOscillator()
    const lfoAmt = ctx.createGain()
    lfo.frequency.value = 0.07
    lfoAmt.gain.value = 420
    lfo.connect(lfoAmt)
    lfoAmt.connect(this.padFilter.frequency)
    lfo.start()
    const len = ctx.sampleRate * 1.2
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    return ctx
  }

  // --- Yapı taşları ----------------------------------------------------------------------------------------------
  tone(out, { type = 'sine', f = 440, f2, t = this.ctx.currentTime, dur = 0.2, a = 0.005, vol = 0.3, detune = 0, slide = dur }) {
    const ctx = this.ctx
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + slide)
    o.detune.value = detune
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g)
    g.connect(out)
    o.start(t)
    o.stop(t + dur + 0.05)
    return g
  }

  hiss(out, { t = this.ctx.currentTime, dur = 0.2, vol = 0.3, type = 'bandpass', f = 2000, f2, q = 1 }) {
    const ctx = this.ctx
    const s = ctx.createBufferSource()
    s.buffer = this.noise
    const flt = ctx.createBiquadFilter()
    flt.type = type
    flt.frequency.setValueAtTime(f, t)
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur)
    flt.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(flt)
    flt.connect(g)
    g.connect(out)
    s.start(t, Math.random() * 0.5)
    s.stop(t + dur + 0.05)
  }

  kick(out, t, vol = 0.9) {
    this.tone(out, { f: 130, f2: 42, t, dur: 0.42, vol, slide: 0.12 })
  }
  snare(out, t, vol = 0.35) {
    this.hiss(out, { t, dur: 0.18, vol, f: 1900, q: 0.8 })
    this.tone(out, { type: 'triangle', f: 200, f2: 150, t, dur: 0.1, vol: vol * 0.6 })
  }
  hat(out, t, vol = 0.12) {
    this.hiss(out, { t, dur: 0.05, vol, type: 'highpass', f: 7500 })
  }

  // --- Müzik -----------------------------------------------------------------------------------------------------
  /** Bölüme göre yoğunluk: 0 sakin, 1 keşif, 2 hareket, 3 doruk */
  setLevel(n) {
    this.level = Math.max(0, Math.min(3, n | 0))
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.layers.forEach((g, i) => {
      g.gain.cancelScheduledValues(t)
      g.gain.setTargetAtTime(i <= this.level ? LAYER_GAIN[i] : 0, t, 0.9)
    })
  }

  startMusic() {
    if (!this.ensure() || this.playing) return
    this.playing = true
    const t = this.ctx.currentTime
    this.music.gain.cancelScheduledValues(t)
    this.music.gain.setTargetAtTime(0.6, t, 0.8)
    this.setLevel(this.level)
    if (!this.timer) {
      this.step = 0
      this.next = t + 0.08
      this.timer = setInterval(() => this.tick(), 25)
    }
  }

  stopMusic() {
    if (!this.ctx || !this.playing) return
    this.playing = false
    const t = this.ctx.currentTime
    this.music.gain.cancelScheduledValues(t)
    this.music.gain.setTargetAtTime(0, t, 0.35)
    clearTimeout(this.stopTimer)
    this.stopTimer = setTimeout(() => {
      if (!this.playing && !this.beat?.playing) {
        clearInterval(this.timer)
        this.timer = null
      }
    }, 1600)
  }

  tick() {
    const s16 = 60 / BPM / 4
    while (this.next < this.ctx.currentTime + 0.12) {
      if (this.playing) this.scheduleMusic(this.step, this.next, s16)
      if (this.beat?.playing) this.scheduleBeat(this.step % 16, this.next, s16)
      this.next += s16
      this.step = (this.step + 1) % 64
    }
  }

  scheduleMusic(step, t, s16) {
    const bar = Math.floor(step / 16)
    const i = step % 16
    const chord = PROG[bar]
    const [pad, arp, drum, lead] = this.layers
    if (i === 0) {
      for (const n of chord)
        for (const det of [-7, 7]) {
          const g = this.tone(this.padFilter, { type: 'sawtooth', f: midi(n), t, dur: s16 * 16 + 0.6, a: 0.6, vol: 0.05, detune: det })
          void g
        }
      void pad
    }
    if (i % 2 === 0) {
      const seq = [0, 1, 2, 1, 0, 2, 1, 2]
      const k = seq[(i / 2) % 8]
      const n = chord[k] + (i >= 8 ? 12 : 0)
      const g = this.tone(arp, { type: 'triangle', f: midi(n + 12), t, dur: 0.32, vol: 0.32 })
      g.connect(this.delay)
    }
    if (i % 4 === 0) this.kick(drum, t, i % 8 === 0 ? 0.85 : 0.5)
    if (i === 4 || i === 12) this.snare(drum, t, 0.26)
    if (i % 2 === 1) this.hat(drum, t, 0.08)
    if (i % 2 === 0) this.tone(drum, { type: 'sawtooth', f: midi(ROOT[bar] + (i % 8 === 6 ? 7 : 0)), t, dur: s16 * 1.6, vol: 0.14, a: 0.01 })
    const ln = LEAD[bar][i]
    if (ln > 0) {
      const g = this.tone(lead, { type: 'square', f: midi(ln), t, dur: s16 * 3.2, a: 0.02, vol: 0.18 })
      g.connect(this.delay)
    }
  }

  // --- Ritim makinesi demosu ---------------------------------------------------------------------------------------
  /** pattern: { kick:[16], snare:[16], hat:[16], bass:[16] } (0/1); onStep(i) çalan adımı bildirir */
  startBeat(pattern, onStep) {
    if (!this.ensure()) return
    this.beat = { pattern, onStep, playing: true }
    if (!this.timer) {
      this.step = 0
      this.next = this.ctx.currentTime + 0.06
      this.timer = setInterval(() => this.tick(), 25)
    }
  }
  stopBeat() {
    if (this.beat) this.beat.playing = false
    this.beat = null
    if (!this.playing && this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }
  scheduleBeat(i, t, s16) {
    const p = this.beat.pattern
    if (p.kick[i]) this.kick(this.fx, t, 0.9)
    if (p.snare[i]) this.snare(this.fx, t, 0.42)
    if (p.hat[i]) this.hat(this.fx, t, 0.16)
    if (p.bass[i]) this.tone(this.fx, { type: 'sawtooth', f: midi([45, 45, 48, 43][Math.floor(i / 4)]), t, dur: s16 * 1.8, vol: 0.2 })
    const cb = this.beat.onStep
    const delay = Math.max(0, (t - this.ctx.currentTime) * 1000)
    setTimeout(() => cb?.(i), delay)
  }

  // --- Arayüz sesleri (ses açıkken) ----------------------------------------------------------------------------------
  ui(kind) {
    if (!this.on || !this.ensure()) return
    const t = this.ctx.currentTime
    if (kind === 'hover') this.tone(this.fx, { f: 1320, f2: 1760, t, dur: 0.06, vol: 0.05 })
    else if (kind === 'click') this.tone(this.fx, { type: 'square', f: 660, f2: 990, t, dur: 0.08, vol: 0.06 })
    else if (kind === 'whoosh') this.hiss(this.fx, { t, dur: 0.55, vol: 0.18, f: 300, f2: 4200, q: 1.2 })
    else if (kind === 'pop') this.tone(this.fx, { f: 520, f2: 1240, t, dur: 0.14, vol: 0.05, slide: 0.1 })
    else if (kind === 'chime') [72, 76, 79, 84].forEach((n, i) => this.tone(this.fx, { type: 'triangle', f: midi(n + 12), t: t + i * 0.07, dur: 0.5, vol: 0.12 }))
  }

  // --- Demo efektleri (düğmeye basınca, ses kapalı olsa da) -------------------------------------------------------------
  sfx(kind) {
    if (!this.ensure()) return
    const t = this.ctx.currentTime
    const o = this.fx
    switch (kind) {
      case 'laser':
        this.tone(o, { type: 'square', f: 1800, f2: 160, t, dur: 0.28, vol: 0.22, slide: 0.26 })
        this.tone(o, { type: 'sawtooth', f: 1200, f2: 90, t: t + 0.02, dur: 0.26, vol: 0.08 })
        break
      case 'boom':
        this.hiss(o, { t, dur: 1.1, vol: 0.9, type: 'lowpass', f: 1800, f2: 80 })
        this.tone(o, { f: 90, f2: 30, t, dur: 0.9, vol: 0.8, slide: 0.6 })
        break
      case 'coin':
        this.tone(o, { type: 'square', f: midi(83), t, dur: 0.09, vol: 0.18 })
        this.tone(o, { type: 'square', f: midi(88), t: t + 0.08, dur: 0.32, vol: 0.18 })
        break
      case 'jump':
        this.tone(o, { type: 'square', f: 220, f2: 760, t, dur: 0.22, vol: 0.16, slide: 0.18 })
        break
      case 'sword':
        this.hiss(o, { t, dur: 0.25, vol: 0.5, type: 'highpass', f: 2500, f2: 6000 })
        this.tone(o, { type: 'triangle', f: 1960, t: t + 0.05, dur: 0.6, vol: 0.06 })
        this.tone(o, { type: 'triangle', f: 2630, t: t + 0.05, dur: 0.5, vol: 0.04 })
        break
      case 'power':
        for (let i = 0; i < 8; i++) this.tone(o, { type: 'square', f: midi(60 + i * 3), t: t + i * 0.045, dur: 0.12, vol: 0.12 })
        break
      case 'magic':
        for (let i = 0; i < 10; i++) this.tone(o, { type: 'sine', f: midi(84 + ((i * 5) % 12)), t: t + i * 0.035, dur: 0.4, vol: 0.06 })
        this.hiss(o, { t, dur: 0.8, vol: 0.12, type: 'highpass', f: 5000 })
        break
      case 'clank':
        // örs: uyumsuz kısmi tonlar + kısa vuruş
        for (const [f, v, d] of [
          [1180, 0.05, 0.5],
          [1790, 0.035, 0.35],
          [2610, 0.022, 0.25],
          [3970, 0.012, 0.15]
        ])
          this.tone(o, { type: 'sine', f, t, dur: d, vol: v, a: 0.002 })
        this.hiss(o, { t, dur: 0.05, vol: 0.12, type: 'highpass', f: 3500 })
        break
      case 'fire':
        this.hiss(o, { t, dur: 1.4, vol: 0.35, type: 'lowpass', f: 900, f2: 400 })
        for (let i = 0; i < 6; i++) this.hiss(o, { t: t + Math.random() * 1.2, dur: 0.04, vol: 0.25, type: 'highpass', f: 3000 })
        break
    }
  }
}
