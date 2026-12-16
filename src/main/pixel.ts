// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi dosyaları: belgeler pixel/<id>.json, silinenler pixel/.trash/, dışa aktarılanlar sprites/<ad>/
import fs from 'node:fs'
import path from 'node:path'
import type { PixelDoc } from '../shared/types'
import { normalizePixelDoc } from '../shared/pixel'
import { safeFileName } from '../shared/mix'
import { L } from '../shared/i18n'

const folder = (dir: string) => path.join(dir, 'pixel')
const ID = /^[\w-]{1,80}$/

function atomicWrite(file: string, data: string | Uint8Array): void {
  const tmp = `${file}.forge-tmp`
  fs.writeFileSync(tmp, data)
  try {
    fs.renameSync(tmp, file)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EPERM' && (e as NodeJS.ErrnoException).code !== 'EACCES') throw e
    fs.copyFileSync(tmp, file)
    fs.rmSync(tmp, { force: true })
  }
}

export function listPixel(dir: string): PixelDoc[] {
  const f = folder(dir)
  if (!fs.existsSync(f)) return []
  const out: PixelDoc[] = []
  for (const name of fs
    .readdirSync(f)
    .filter((n) => n.endsWith('.json'))
    .slice(0, 400)) {
    try {
      const doc = normalizePixelDoc(JSON.parse(fs.readFileSync(path.join(f, name), 'utf8')))
      if (`${doc.id}.json` === name) out.push(doc)
    } catch {
      /* bozuk dosya atlanır */
    }
  }
  return out.sort((a, b) => b.at - a.at)
}

export function savePixel(dir: string, raw: unknown): PixelDoc {
  const doc = { ...normalizePixelDoc(raw), at: Date.now() }
  const f = folder(dir)
  fs.mkdirSync(f, { recursive: true })
  atomicWrite(path.join(f, `${doc.id}.json`), JSON.stringify(doc))
  return doc
}

/** Silmez: pixel/.trash/ altına taşır (elle geri alınabilir) */
export function removePixel(dir: string, id: string): void {
  if (!ID.test(String(id))) throw new Error(L('Geçersiz kimlik', 'Invalid id', '无效的 ID'))
  const src = path.join(folder(dir), `${id}.json`)
  if (!fs.existsSync(src)) return
  const trash = path.join(folder(dir), '.trash')
  fs.mkdirSync(trash, { recursive: true })
  fs.renameSync(src, path.join(trash, `${id}-${Date.now()}.json`))
}

export interface PixelExportFile {
  /** sheet.png, sheet.json, anim.gif ya da f00.png … f63.png */
  part: string
  bytes: Uint8Array
}

const PART = /^(sheet\.png|sheet\.json|anim\.gif|f\d{2}\.png)$/
const MAGIC: Record<string, number[]> = { png: [0x89, 0x50, 0x4e, 0x47], gif: [0x47, 0x49, 0x46, 0x38] }

export function exportPixel(dir: string, name: string, files: PixelExportFile[]): { folder: string; files: string[] } {
  if (!Array.isArray(files) || !files.length || files.length > 70) throw new Error(L('Geçersiz dışa aktarma', 'Invalid export', '无效的导出'))
  const seen = new Set<string>()
  for (const f of files) {
    if (!f || !PART.test(String(f.part)) || seen.has(f.part) || !(f.bytes instanceof Uint8Array) || f.bytes.byteLength > 256 * 1024 * 1024)
      throw new Error(L('Geçersiz dosya', 'Invalid file', '无效的文件'))
    seen.add(f.part)
    const ext = f.part.split('.').pop()!
    if (ext === 'json') JSON.parse(Buffer.from(f.bytes).toString('utf8'))
    else if (MAGIC[ext].some((b, i) => f.bytes[i] !== b)) throw new Error(L('Dosya biçimi tutmuyor', 'File format does not match', '文件格式不匹配'))
  }
  const base = safeFileName(String(name ?? '').trim(), 'Sprite').replace(/\s+/g, '_')
  const out = path.join(dir, 'sprites', base)
  fs.mkdirSync(out, { recursive: true })
  const written: string[] = []
  for (const f of files) {
    const dest = path.join(out, `${base}_${f.part}`)
    atomicWrite(dest, f.bytes)
    written.push(dest)
  }
  return { folder: out, files: written }
}

const IMG = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'])

/** Kullanıcının seçtiği ya da projede üretilmiş bir görseli okur (içe aktarma için) */
export function readImage(file: string): Uint8Array {
  const f = String(file ?? '')
  if (!path.isAbsolute(f) || !IMG.has(path.extname(f).toLowerCase())) throw new Error(L('Görsel dosyası değil', 'Not an image file', '不是图像文件'))
  const st = fs.statSync(f)
  if (!st.isFile() || st.size > 32 * 1024 * 1024) throw new Error(L('Görsel çok büyük', 'Image too large', '图像太大'))
  return new Uint8Array(fs.readFileSync(f))
}
