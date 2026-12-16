// SPDX-License-Identifier: AGPL-3.0-only
// Küçük PNG okuyucu (gri / RGB / RGBA, 8 ve 16 bit, tüm satır süzgeçleri; paletsiz, taramasız):
// arazi yükseklik haritası ve katman maskesini okumak için
import fs from 'node:fs'
import zlib from 'node:zlib'
import { L } from '../../shared/i18n'

export interface PngData {
  width: number
  height: number
  bits: 8 | 16
  channels: number
  /** Kanal değerleri (16 bit: 0-65535) */
  data: Uint16Array | Uint8Array
}

const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 }

export function readPng(file: string): PngData {
  const b = fs.readFileSync(file)
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(L(`PNG değil: ${file}`, `Not a PNG: ${file}`, `不是 PNG：${file}`))
  let off = 8
  let width = 0
  let height = 0
  let bits = 8
  let ctype = 0
  const idat: Buffer[] = []
  while (off < b.length) {
    const len = b.readUInt32BE(off)
    const type = b.toString('latin1', off + 4, off + 8)
    const body = b.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      bits = body[8]
      ctype = body[9]
      if (body[12] !== 0) throw new Error(L('Taramalı (interlaced) PNG desteklenmiyor', 'Interlaced PNGs are not supported', '不支持隔行扫描的 PNG'))
    } else if (type === 'IDAT') idat.push(body)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const channels = CHANNELS[ctype]
  if (!channels || (bits !== 8 && bits !== 16))
    throw new Error(L(`Desteklenmeyen PNG biçimi (tür ${ctype}, ${bits} bit)`, `Unsupported PNG format (type ${ctype}, ${bits}-bit)`, `不支持的 PNG 格式（类型 ${ctype}，${bits} 位）`))
  const bpp = (channels * bits) / 8
  const stride = width * bpp
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const px = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]
    const src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const row = px.subarray(y * stride, (y + 1) * stride)
    const up = y > 0 ? px.subarray((y - 1) * stride, y * stride) : null
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0
      const c = up ? up[i] : 0
      const d = up && i >= bpp ? up[i - bpp] : 0
      let v = src[i]
      if (f === 1) v += a
      else if (f === 2) v += c
      else if (f === 3) v += (a + c) >> 1
      else if (f === 4) {
        const p = a + c - d
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - c)
        const pc = Math.abs(p - d)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? c : d
      }
      row[i] = v & 0xff
    }
  }
  if (bits === 8) return { width, height, bits: 8, channels, data: new Uint8Array(px.buffer, px.byteOffset, px.length) }
  const out = new Uint16Array(width * height * channels)
  for (let i = 0; i < out.length; i++) out[i] = px.readUInt16BE(i * 2)
  return { width, height, bits: 16, channels, data: out }
}

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'latin1')
  const tail = Buffer.alloc(4)
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), body])), 0)
  return Buffer.concat([head, body, tail])
}

/** PNG kodlayıcı: gri / RGB / RGBA, 8 ya da 16 bit (16 bit değerler 0-65535) */
export function encodePng(width: number, height: number, bits: 8 | 16, channels: 1 | 3 | 4, data: ArrayLike<number>, level = 4): Buffer {
  const ctype = channels === 1 ? 0 : channels === 3 ? 2 : 6
  const bpp = (channels * bits) / 8
  const stride = width * bpp
  if (data.length !== width * height * channels) throw new Error(L('PNG verisi boyutla uyuşmuyor', 'PNG data does not match its size', 'PNG 数据与其大小不符'))
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1)
    raw[o] = 0
    const row = y * width * channels
    if (bits === 8) for (let i = 0; i < width * channels; i++) raw[o + 1 + i] = data[row + i]
    else for (let i = 0; i < width * channels; i++) raw.writeUInt16BE(Math.max(0, Math.min(65535, data[row + i] | 0)), o + 1 + i * 2)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = bits
  ihdr[9] = ctype
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level })), chunk('IEND', Buffer.alloc(0))])
}

/** PNG'yi yarım kalmadan yazar (geçici dosya + yeniden adlandırma) */
export function writePng(file: string, width: number, height: number, bits: 8 | 16, channels: 1 | 3 | 4, data: ArrayLike<number>): void {
  const tmp = `${file}.forge-tmp`
  fs.writeFileSync(tmp, encodePng(width, height, bits, channels, data))
  fs.renameSync(tmp, file)
}
