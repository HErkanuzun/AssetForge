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
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(L(`PNG değil: ${file}`, `Not a PNG: ${file}`))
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
      if (body[12] !== 0) throw new Error(L('Taramalı (interlaced) PNG desteklenmiyor', 'Interlaced PNGs are not supported'))
    } else if (type === 'IDAT') idat.push(body)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const channels = CHANNELS[ctype]
  if (!channels || (bits !== 8 && bits !== 16)) throw new Error(L(`Desteklenmeyen PNG biçimi (tür ${ctype}, ${bits} bit)`, `Unsupported PNG format (type ${ctype}, ${bits}-bit)`))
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
