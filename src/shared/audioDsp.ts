// SPDX-License-Identifier: AGPL-3.0-only
// Yerel ses işleme: çok kanallı WAV okuma/yazma, ITU-R BS.1770 yüksekliği (LUFS), BPM tahmini,
// sessizlik kırpma, fade, ölçü sınırında kusursuz döngü ve yükseklik normalizasyonu.
// Servis gerektirmez; "Ses İşleme" düğümü ve kalite kontrol kullanır.

export interface Audio {
  sampleRate: number
  /** Kanal başına örnekler, -1..1 */
  channels: Float32Array[]
}

export function frames(a: Audio): number {
  return a.channels[0]?.length ?? 0
}

export function seconds(a: Audio): number {
  return frames(a) / a.sampleRate
}

/** RIFF/WAVE (16/24/32 bit PCM, 32 bit float) → kanallar ayrı. Desteklenmeyen biçimde null. */
export function readWav(buf: Uint8Array): Audio | null {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const tag = (o: number) => String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3])
  if (buf.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null
  let fmt: { format: number; channels: number; rate: number; bits: number } | null = null
  let off = 12
  while (off + 8 <= buf.length) {
    const id = tag(off)
    const size = dv.getUint32(off + 4, true)
    const body = off + 8
    if (id === 'fmt ') {
      let format = dv.getUint16(body, true)
      if (format === 0xfffe && size >= 26) format = dv.getUint16(body + 24, true)
      fmt = { format, channels: dv.getUint16(body + 2, true), rate: dv.getUint32(body + 4, true), bits: dv.getUint16(body + 14, true) }
    } else if (id === 'data' && fmt) {
      const { format, channels, rate, bits } = fmt
      const bytes = bits / 8
      const end = Math.min(buf.length, body + size)
      const n = Math.floor((end - body) / (bytes * channels))
      const read =
        format === 3 && bits === 32
          ? (o: number) => dv.getFloat32(o, true)
          : format === 1 && bits === 16
            ? (o: number) => dv.getInt16(o, true) / 32768
            : format === 1 && bits === 24
              ? (o: number) => ((buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16)) << 8) / 2147483648
              : format === 1 && bits === 32
                ? (o: number) => dv.getInt32(o, true) / 2147483648
                : null
      if (!read || !channels) return null
      const out = Array.from({ length: channels }, () => new Float32Array(n))
      for (let f = 0; f < n; f++) for (let c = 0; c < channels; c++) out[c][f] = read(body + (f * channels + c) * bytes)
      return { sampleRate: rate, channels: out }
    }
    off = body + size + (size % 2)
  }
  return null
}

/** 16 bit PCM WAV */
export function writeWav(a: Audio): Uint8Array {
  const ch = a.channels.length
  const n = frames(a)
  const size = n * ch * 2
  const out = new Uint8Array(44 + size)
  const dv = new DataView(out.buffer)
  const str = (o: number, t: string) => [...t].forEach((c, i) => (out[o + i] = c.charCodeAt(0)))
  str(0, 'RIFF')
  dv.setUint32(4, 36 + size, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true)
  dv.setUint16(22, ch, true)
  dv.setUint32(24, a.sampleRate, true)
  dv.setUint32(28, a.sampleRate * ch * 2, true)
  dv.setUint16(32, ch * 2, true)
  dv.setUint16(34, 16, true)
  str(36, 'data')
  dv.setUint32(40, size, true)
  for (let f = 0; f < n; f++)
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, a.channels[c][f]))
      dv.setInt16(44 + (f * ch + c) * 2, Math.round(v < 0 ? v * 32768 : v * 32767), true)
    }
  return out
}

export function mono(a: Audio): Float32Array {
  const n = frames(a)
  const out = new Float32Array(n)
  for (const c of a.channels) for (let i = 0; i < n; i++) out[i] += c[i] / a.channels.length
  return out
}

export function peakDb(a: Audio): number {
  let p = 0
  for (const c of a.channels) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i]))
  return p > 0 ? 20 * Math.log10(p) : -Infinity
}

function biquad(x: Float32Array, b: number[], a: number[]): Float32Array {
  const y = new Float32Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = v
    y[i] = v
  }
  return y
}

/** BS.1770 K ağırlığı (yüksek raf + yüksek geçiren), her örnekleme hızı için (libebur128 katsayı türetimi) */
function kWeight(x: Float32Array, fs: number): Float32Array {
  let K = Math.tan((Math.PI * 1681.974450955533) / fs)
  let Q = 0.7071752369554196
  const Vh = Math.pow(10, 3.999843853973347 / 20)
  const Vb = Math.pow(Vh, 0.4996667741545416)
  let a0 = 1 + K / Q + K * K
  const shelfB = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0]
  const shelfA = [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]
  K = Math.tan((Math.PI * 38.13547087613982) / fs)
  Q = 0.5003270373253953
  a0 = 1 + K / Q + K * K
  const hpB = [1, -2, 1]
  const hpA = [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]
  return biquad(biquad(x, shelfB, shelfA), hpB, hpA)
}

/** Bütünleşik yükseklik (LUFS), 400 ms bloklar, mutlak (-70) ve göreli (-10 LU) kapılar. Çok kısa seste blok tüm sestir. */
export function loudness(a: Audio): number {
  const fs = a.sampleRate
  const weighted = a.channels.slice(0, 2).map((c) => kWeight(c, fs))
  const n = frames(a)
  const block = Math.min(n, Math.round(0.4 * fs))
  const step = Math.max(1, Math.round(0.1 * fs))
  if (block <= 0) return -Infinity
  const z: number[] = []
  for (let s = 0; s + block <= n; s += step) {
    let sum = 0
    for (const w of weighted) {
      let e = 0
      for (let i = s; i < s + block; i++) e += w[i] * w[i]
      sum += e / block
    }
    z.push(sum)
  }
  const lk = (v: number) => -0.691 + 10 * Math.log10(v)
  const abs = z.filter((v) => v > 0 && lk(v) > -70)
  if (!abs.length) return -Infinity
  const rel = lk(abs.reduce((s, v) => s + v, 0) / abs.length) - 10
  const gated = abs.filter((v) => lk(v) > rel)
  return lk(gated.reduce((s, v) => s + v, 0) / gated.length)
}

export function gain(a: Audio, db: number): Audio {
  const g = Math.pow(10, db / 20)
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => c.map((v) => v * g)) }
}

/** Hedef yüksekliğe getirir; tepe tavanı aşılacaksa kazancı tavana göre sınırlar. */
export function normalizeLoudness(a: Audio, targetLufs: number, ceilingDb = -1): { audio: Audio; before: number; after: number; limited: boolean } {
  const before = loudness(a)
  if (!Number.isFinite(before)) return { audio: a, before, after: before, limited: false }
  let db = targetLufs - before
  const pk = peakDb(a)
  let limited = false
  if (pk + db > ceilingDb) {
    db = ceilingDb - pk
    limited = true
  }
  const audio = gain(a, db)
  return { audio, before, after: before + db, limited }
}

/** Baştaki ve sondaki sessizliği atar (eşik dBFS), kenarlarda keepMs bırakır */
export function trimSilence(a: Audio, thresholdDb = -50, keepMs = 15): Audio {
  const th = Math.pow(10, thresholdDb / 20)
  const n = frames(a)
  const loud = (i: number) => a.channels.some((c) => Math.abs(c[i]) > th)
  let s = 0
  while (s < n && !loud(s)) s++
  let e = n - 1
  while (e > s && !loud(e)) e--
  if (s >= n) return a
  const keep = Math.round((keepMs / 1000) * a.sampleRate)
  s = Math.max(0, s - keep)
  e = Math.min(n - 1, e + keep)
  return { sampleRate: a.sampleRate, channels: a.channels.map((c) => c.slice(s, e + 1)) }
}

export function fade(a: Audio, inMs: number, outMs: number): Audio {
  const n = frames(a)
  const fi = Math.min(n, Math.round((inMs / 1000) * a.sampleRate))
  const fo = Math.min(n, Math.round((outMs / 1000) * a.sampleRate))
  const channels = a.channels.map((c) => {
    const o = c.slice()
    for (let i = 0; i < fi; i++) o[i] *= i / fi
    for (let i = 0; i < fo; i++) o[n - 1 - i] *= i / fo
    return o
  })
  return { sampleRate: a.sampleRate, channels }
}

/** Tempo tahmini (BPM): enerji başlangıç zarfının özilintisi, 120 civarına hafif öncelik. Ritimsiz seste 0. */
export function estimateBpm(a: Audio, min = 60, max = 200): { bpm: number; confidence: number } {
  const x = mono(a)
  const hop = Math.max(1, Math.round(a.sampleRate / 200)) // ~5 ms
  const win = hop * 4
  const env: number[] = []
  let prev = 0
  for (let s = 0; s + win <= x.length; s += hop) {
    let e = 0
    for (let i = s; i < s + win; i++) e += x[i] * x[i]
    const v = Math.log(1 + 1000 * Math.sqrt(e / win))
    env.push(Math.max(0, v - prev))
    prev = v
  }
  if (env.length < 50) return { bpm: 0, confidence: 0 }
  const mean = env.reduce((s, v) => s + v, 0) / env.length
  const e = env.map((v) => v - mean)
  const fps = a.sampleRate / hop
  const ac = (lag: number) => {
    let s = 0
    for (let i = 0; i + lag < e.length; i++) s += e[i] * e[i + lag]
    return s / (e.length - lag)
  }
  const zero = ac(0) || 1
  const lo = Math.floor((60 * fps) / max)
  const hi = Math.ceil((60 * fps) / min)
  let best = 0
  let bestScore = -Infinity
  const scores = new Map<number, number>()
  for (let lag = lo; lag <= hi; lag++) {
    const bpm = (60 * fps) / lag
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 1.0, 2))
    const raw = ac(lag)
    scores.set(lag, raw)
    const sc = raw * w
    if (sc > bestScore) {
      bestScore = sc
      best = lag
    }
  }
  if (!best) return { bpm: 0, confidence: 0 }
  // Parabolik iyileştirme
  const y0 = scores.get(best - 1) ?? scores.get(best)!
  const y1 = scores.get(best)!
  const y2 = scores.get(best + 1) ?? y1
  const den = y0 - 2 * y1 + y2
  const off = den !== 0 ? (0.5 * (y0 - y2)) / den : 0
  const bpm = (60 * fps) / (best + Math.max(-0.5, Math.min(0.5, off)))
  return { bpm: Math.round(bpm * 10) / 10, confidence: Math.max(0, Math.min(1, y1 / zero)) }
}

/**
 * Kusursuz döngü: [0, L) kesilir, L'den sonraki crossfadeMs başa karıştırılır. Böylece son örnekten
 * ilk örneğe geçiş, orijinalde ardışık iki örnek kadar süreklidir. BPM verilirse L tam ölçü sayısına yuvarlanır.
 */
export function makeLoop(a: Audio, opts: { bpm?: number; beatsPerBar?: number; bars?: number; targetSeconds?: number; crossfadeMs?: number } = {}): { audio: Audio; bars: number; seconds: number } {
  const fs = a.sampleRate
  const n = frames(a)
  const xf = Math.round(((opts.crossfadeMs ?? 40) / 1000) * fs)
  const avail = n - xf
  if (avail <= fs * 0.2) return { audio: a, bars: 0, seconds: n / fs }
  let L = avail
  let bars = 0
  if (opts.bpm && opts.bpm > 0) {
    const bar = Math.round((60 / opts.bpm) * (opts.beatsPerBar ?? 4) * fs)
    const maxBars = Math.floor(avail / bar)
    if (maxBars >= 1) {
      const want = opts.bars && opts.bars > 0 ? opts.bars : opts.targetSeconds ? Math.round((opts.targetSeconds * fs) / bar) : maxBars
      // 2'nin kuvveti ölçü sayısı müzikte daha doğal döner (4, 8, 16 …)
      let b = Math.max(1, Math.min(maxBars, want))
      if (!opts.bars) {
        const pow = Math.pow(2, Math.floor(Math.log2(b)))
        if (pow >= Math.max(1, b * 0.6)) b = pow
      }
      bars = b
      L = b * bar
    }
  } else if (opts.targetSeconds && opts.targetSeconds > 0) {
    L = Math.min(avail, Math.round(opts.targetSeconds * fs))
  }
  const channels = a.channels.map((c) => {
    const o = c.slice(0, L)
    for (let i = 0; i < xf && L + i < n; i++) {
      const t = i / xf
      // Eşit güç geçişi
      o[i] = c[i] * Math.sin((t * Math.PI) / 2) + c[L + i] * Math.cos((t * Math.PI) / 2)
    }
    return o
  })
  return { audio: { sampleRate: fs, channels }, bars, seconds: L / fs }
}

/** Döngü dikişi: son ve ilk örnek arasındaki sıçramanın tipik örnekler arası farka oranı (≈1 kusursuz) */
export function loopSeam(a: Audio): number {
  let jump = 0
  let typical = 0
  for (const c of a.channels) {
    const n = c.length
    if (n < 4) return 0
    jump += Math.abs(c[0] - c[n - 1])
    let d = 0
    for (let i = 1; i < n; i++) d += Math.abs(c[i] - c[i - 1])
    typical += d / (n - 1)
  }
  return typical > 0 ? jump / typical : 0
}

/** Amaç → oyun içi yükseklik hedefi (LUFS). Oyun karışımında müzik ve ambiyans efektlerin altında durur. */
export const LOUDNESS_TARGETS: Record<string, number> = { music: -18, sfx: -16, voice: -18, ambience: -24, ui: -18 }

export function purposeOf(kind: string, role = ''): 'music' | 'sfx' | 'voice' | 'ambience' | 'ui' {
  const r = role.toLowerCase()
  if (kind === 'music') return 'music'
  if (/voice|dialog|line|replik|konuşma|ses_satiri/.test(r)) return 'voice'
  if (/ambien|ambiyans|atmos|rain|wind|yağmur|rüzgar/.test(r)) return 'ambience'
  if (/^ui|button|menu|click|tık/.test(r)) return 'ui'
  return 'sfx'
}
