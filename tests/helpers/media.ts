// SPDX-License-Identifier: AGPL-3.0-only
// Canlı testler için gerçek PNG (RGBA, zlib) ve WAV (16 bit PCM) dosyaları; bağımlılıksız.
import fs from 'node:fs'
import zlib from 'node:zlib'

type Rgba = [number, number, number, number]

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

/** px(x, y) → [r, g, b, a] (0-255); sol üst köşe 0,0 */
export function pngBuffer(w: number, h: number, px: (x: number, y: number) => Rgba): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = px(x, y)
      raw.set(
        [r, g, b, a].map((v) => Math.max(0, Math.min(255, Math.round(v)))),
        row + 1 + x * 4
      )
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8) // 8 bit, RGBA
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

export function writePng(file: string, w: number, h: number, px: (x: number, y: number) => Rgba): string {
  fs.writeFileSync(file, pngBuffer(w, h, px))
  return file
}

/** Kenarları farklı renkte düğme (9-slice denemesi) */
export const buttonPx =
  (w: number, h: number, edge: number): ((x: number, y: number) => Rgba) =>
  (x, y) =>
    x < edge || y < edge || x >= w - edge || y >= h - edge ? [230, 180, 60, 255] : [40, 40, 60, 230]

/** rows × cols kareli atlas: her karede büyüyen yumuşak bir daire (VFX flipbook) */
export const atlasPx =
  (size: number, rows: number, cols: number): ((x: number, y: number) => Rgba) =>
  (x, y) => {
    const cw = size / cols
    const ch = size / rows
    const f = Math.floor(y / ch) * cols + Math.floor(x / cw)
    const dx = (x % cw) / cw - 0.5
    const dy = (y % ch) / ch - 0.5
    const r = 0.12 + (0.33 * f) / (rows * cols)
    const a = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / r)
    return [255, 160 + 90 * a, 60, 255 * a]
  }

/** Mono ya da stereo 16 bit WAV: freq Hz sinüs, yumuşak giriş / çıkış */
export function wavBuffer(seconds: number, freq: number, o: { sampleRate?: number; stereo?: boolean; amp?: number } = {}): Buffer {
  const sr = o.sampleRate ?? 48000
  const ch = o.stereo ? 2 : 1
  const n = Math.round(seconds * sr)
  const amp = (o.amp ?? 0.3) * 32767
  const fade = Math.min(n / 4, sr * 0.01)
  const data = Buffer.alloc(n * ch * 2)
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - 1 - i) / fade)
    const v = Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * amp * env)
    for (let c = 0; c < ch; c++) data.writeInt16LE(v, (i * ch + c) * 2)
  }
  const head = Buffer.alloc(44)
  head.write('RIFF', 0, 'ascii')
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVEfmt ', 8, 'ascii')
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(ch, 22)
  head.writeUInt32LE(sr, 24)
  head.writeUInt32LE(sr * ch * 2, 28)
  head.writeUInt16LE(ch * 2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36, 'ascii')
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}

export function writeWav(file: string, ...args: Parameters<typeof wavBuffer>): string {
  fs.writeFileSync(file, wavBuffer(...args))
  return file
}

/** 16 bit gri PNG (yükseklik haritası): h(x, y) → 0-1 */
export function writeGrayPng16(file: string, size: number, h: (x: number, y: number) => number): string {
  const raw = Buffer.alloc((size * 2 + 1) * size)
  for (let y = 0; y < size; y++) {
    const row = y * (size * 2 + 1)
    for (let x = 0; x < size; x++) raw.writeUInt16BE(Math.max(0, Math.min(65535, Math.round(h(x, y) * 65535))), row + 1 + x * 2)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr.set([16, 0, 0, 0, 0], 8) // 16 bit, gri
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
  return file
}
