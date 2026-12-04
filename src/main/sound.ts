// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu (ana süreç): projedeki sesleri listeler, dışarıdan ses alır, miksi WAV olarak kaydeder.
// Bütün dosyalar proje klasöründe kalır (forge:// yalnızca oradan okur).
import fs from 'node:fs'
import path from 'node:path'
import type { Job } from '../shared/types'
import { SOUND_EXTS, baseName, jobSounds, safeFileName, type SoundFile } from '../shared/mix'
import { L } from '../shared/i18n'

const isSound = (f: string) => SOUND_EXTS.includes(path.extname(f).toLowerCase())
/** Tek bir dosyanın sınırı: 200 MB */
const MAX_BYTES = 200 * 1024 * 1024

function readJobs(dir: string): Job[] {
  const jd = path.join(dir, 'jobs')
  let files: string[] = []
  try {
    files = fs.readdirSync(jd).filter((f) => f.endsWith('.json'))
  } catch {
    return []
  }
  const out: Job[] = []
  for (const f of files) {
    try {
      out.push(JSON.parse(fs.readFileSync(path.join(jd, f), 'utf8')) as Job)
    } catch {
      /* bozuk iş kaydı: atla */
    }
  }
  return out
}

function walk(root: string, depth = 0, out: string[] = []): string[] {
  if (depth > 4) return out
  let entries: fs.Dirent[] = []
  try {
    entries = fs.readdirSync(root, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    const p = path.join(root, e.name)
    if (e.isDirectory()) walk(p, depth + 1, out)
    else if (e.isFile() && isSound(e.name)) out.push(p)
  }
  return out
}

const inside = (dir: string, f: string) => {
  const rel = path.relative(path.resolve(dir), path.resolve(f))
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

/** Projedeki bütün sesler: üretilenler (iş çıktıları), dışarıdan alınanlar ve miksler; en yenisi önce */
export function listSounds(dir: string): SoundFile[] {
  const seen = new Map<string, SoundFile>()
  const add = (s: SoundFile) => {
    const key = path.resolve(s.file).toLowerCase()
    if (!seen.has(key)) seen.set(key, s)
  }
  for (const j of readJobs(dir)) {
    for (const x of jobSounds(j)) {
      if (!inside(dir, x.file) || !fs.existsSync(x.file)) continue
      const label = x.label ? `${j.assetName} · ${x.label}` : j.assetName
      add({ file: x.file, name: label || baseName(x.file), group: 'generated', asset: j.assetName, purpose: x.purpose, at: j.finishedAt ?? j.createdAt })
    }
  }
  const audioDir = path.join(dir, 'audio')
  for (const f of walk(audioDir)) {
    let at = 0
    try {
      at = fs.statSync(f).mtimeMs
    } catch {
      continue
    }
    const top = path.relative(audioDir, f).split(path.sep)[0]
    const group = top === 'mixes' ? 'mix' : top === 'loops' ? 'loop' : top === 'sfx' ? 'sfx' : top === 'ambience' ? 'ambience' : top === 'music' ? 'music' : 'imported'
    add({ file: f, name: baseName(f), group, at })
  }
  return [...seen.values()].sort((a, b) => b.at - a.at)
}

function uniquePath(folder: string, name: string, ext: string): string {
  let p = path.join(folder, `${name}${ext}`)
  for (let i = 2; fs.existsSync(p); i++) p = path.join(folder, `${name} (${i})${ext}`)
  return p
}

/** Dışarıdaki ses dosyalarını projeye (audio/imported) kopyalar */
export function importSounds(dir: string, files: string[]): string[] {
  const folder = path.join(dir, 'audio', 'imported')
  fs.mkdirSync(folder, { recursive: true })
  const out: string[] = []
  for (const f of files.slice(0, 100)) {
    if (!isSound(f)) throw new Error(L(`Ses dosyası değil: ${path.basename(f)}`, `Not a sound file: ${path.basename(f)}`))
    const st = fs.statSync(f)
    if (!st.isFile()) continue
    if (st.size > MAX_BYTES) throw new Error(L(`Dosya çok büyük (en fazla 200 MB): ${path.basename(f)}`, `File too large (200 MB at most): ${path.basename(f)}`))
    if (inside(dir, f)) {
      out.push(f)
      continue
    }
    const ext = path.extname(f).toLowerCase()
    const dest = uniquePath(folder, safeFileName(path.basename(f, path.extname(f)), 'sound'), ext)
    fs.copyFileSync(f, dest)
    out.push(dest)
  }
  return out
}

/** Miks (audio/mixes), döngü (audio/loops), efekt (audio/sfx) ya da ortam sesi (audio/ambience) olarak WAV yazar */
export function saveMix(dir: string, name: string, wav: Uint8Array, kind: 'mixes' | 'loops' | 'sfx' | 'ambience' = 'mixes'): string {
  if (!(wav instanceof Uint8Array) || wav.byteLength < 44 || wav.byteLength > 1024 * 1024 * 1024) throw new Error(L('Geçersiz ses verisi', 'Invalid audio data'))
  const head = Buffer.from(wav.buffer, wav.byteOffset, 12).toString('latin1')
  if (head.slice(0, 4) !== 'RIFF' || head.slice(8, 12) !== 'WAVE') throw new Error(L('WAV değil', 'Not a WAV file'))
  const folder = path.join(dir, 'audio', kind === 'loops' || kind === 'sfx' || kind === 'ambience' ? kind : 'mixes')
  fs.mkdirSync(folder, { recursive: true })
  const dest = uniquePath(folder, safeFileName(name), '.wav')
  fs.writeFileSync(dest, wav)
  return dest
}
