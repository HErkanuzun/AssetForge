// SPDX-License-Identifier: AGPL-3.0-only
// Küçük ZIP yazıcı (deflate, UTF-8 adlar, zip64 yok): satış paketleri için. Dosyalar sırayla okunup diske akıtılır.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { L } from '../../shared/i18n'

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function dosTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  }
}

/** Klasördeki tüm dosyalar (göreli yol, / ayraçlı) */
export function listFiles(dir: string, prefix = ''): { file: string; name: string }[] {
  const out: { file: string; name: string }[] = []
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const full = path.join(dir, e.name)
    const name = prefix ? `${prefix}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...listFiles(full, name))
    else if (e.isFile()) out.push({ file: full, name })
  }
  return out
}

export function writeZip(outFile: string, entries: { file: string; name: string }[]): { files: number; bytes: number } {
  if (entries.length > 0xffff) throw new Error(L('ZIP: çok fazla dosya (65535 üstü)', 'ZIP: too many files (over 65535)', 'ZIP：文件过多（超过 65535 个）'))
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  const fd = fs.openSync(outFile, 'w')
  const central: Buffer[] = []
  let offset = 0
  const write = (b: Buffer) => {
    fs.writeSync(fd, b)
    offset += b.length
  }
  try {
    for (const e of entries) {
      const data = fs.readFileSync(e.file)
      const deflated = zlib.deflateRawSync(data, { level: 6 })
      const store = deflated.length >= data.length
      const body = store ? data : deflated
      const crc = crc32(data)
      const name = Buffer.from(e.name.replace(/\\/g, '/'), 'utf8')
      const { time, date } = dosTime(fs.statSync(e.file).mtime)
      if (offset + body.length + 30 + name.length > 0xffffffff) throw new Error(L('ZIP: 4 GB sınırı aşıldı', 'ZIP: 4 GB limit exceeded', 'ZIP：超出 4 GB 限制'))
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x0800, 6) // UTF-8 adlar
      local.writeUInt16LE(store ? 0 : 8, 8)
      local.writeUInt16LE(time, 10)
      local.writeUInt16LE(date, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(body.length, 18)
      local.writeUInt32LE(data.length, 22)
      local.writeUInt16LE(name.length, 26)
      local.writeUInt16LE(0, 28)
      const cd = Buffer.alloc(46)
      cd.writeUInt32LE(0x02014b50, 0)
      cd.writeUInt16LE(20, 4)
      cd.writeUInt16LE(20, 6)
      cd.writeUInt16LE(0x0800, 8)
      cd.writeUInt16LE(store ? 0 : 8, 10)
      cd.writeUInt16LE(time, 12)
      cd.writeUInt16LE(date, 14)
      cd.writeUInt32LE(crc, 16)
      cd.writeUInt32LE(body.length, 20)
      cd.writeUInt32LE(data.length, 24)
      cd.writeUInt16LE(name.length, 28)
      cd.writeUInt32LE(offset, 42)
      central.push(cd, name)
      write(local)
      write(name)
      write(body)
    }
    const cdStart = offset
    for (const b of central) write(b)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(entries.length, 8)
    end.writeUInt16LE(entries.length, 10)
    end.writeUInt32LE(offset - cdStart, 12)
    end.writeUInt32LE(cdStart, 16)
    write(end)
  } finally {
    fs.closeSync(fd)
  }
  return { files: entries.length, bytes: offset }
}
