// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı çıktısı: PNG haritaları textures/<ad>/<ad>_<Harita>.png olarak yazar (aynı ad yeniden yazılır)
import fs from 'node:fs'
import path from 'node:path'
import { safeFileName } from '../shared/mix'
import { TEX_MAPS, type TexMap } from '../shared/texture'
import { L } from '../shared/i18n'

export interface TexFile {
  map: TexMap
  png: Uint8Array
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function saveTexture(dir: string, name: string, files: TexFile[]): { folder: string; files: string[] } {
  if (!Array.isArray(files) || !files.length || files.length > TEX_MAPS.length) throw new Error(L('Geçersiz doku verisi', 'Invalid texture data', '无效的纹理数据'))
  const seen = new Set<string>()
  for (const f of files) {
    if (!f || !TEX_MAPS.includes(f.map) || seen.has(f.map)) throw new Error(L('Geçersiz harita', 'Invalid map', '无效的贴图'))
    seen.add(f.map)
    if (!(f.png instanceof Uint8Array) || f.png.byteLength < 64 || f.png.byteLength > 128 * 1024 * 1024 || PNG.some((b, i) => f.png[i] !== b))
      throw new Error(L('PNG değil', 'Not a PNG file', '不是 PNG 文件'))
  }
  const base = safeFileName(String(name ?? '').trim(), 'Texture').replace(/\s+/g, '_')
  const folder = path.join(dir, 'textures', base)
  fs.mkdirSync(folder, { recursive: true })
  const out: string[] = []
  for (const f of files) {
    const dest = path.join(folder, `${base}_${f.map}.png`)
    const tmp = `${dest}.forge-tmp`
    fs.writeFileSync(tmp, f.png)
    fs.renameSync(tmp, dest)
    out.push(dest)
  }
  return { folder, files: out }
}
