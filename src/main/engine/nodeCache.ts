// SPDX-License-Identifier: AGPL-3.0-only
// Düğüm önbelleği: aynı düğüm aynı ayarlar, aynı girdiler (dosyaların boyutu ve tarihiyle), aynı asset ve
// Proje Kitabı ile tekrar çalışırsa önceki sonucu kullanır. Yarıda kalan bir toplu üretim yeniden başlatıldığında
// Meshy kredisi, ElevenLabs karakteri ve GPU süresi tekrar harcanmaz.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ensureDir } from '../util'
import type { ExecResult } from './executors'

/** Önbelleğe alınabilen (pahalı ve yan etkisiz) düğümler. Unreal Export, HTTP ve Ajan Görevi her seferinde çalışır. */
export const CACHEABLE = new Set([
  'vfx.flipbook',
  'kit.modular',
  'image.ui',
  'image.icon_render',
  'prompt.generate',
  'image.meshy',
  'image.comfyui',
  'comfy.workflow',
  'image.openai',
  'audio.speech',
  'gradio.app',
  'model.meshy.text3d',
  'model.meshy.image3d',
  'model.meshy.retexture',
  'model.meshy.remesh',
  'model.meshy.rig',
  'blender.process',
  'texture.pbr',
  'rig.assembly',
  'qa.review',
  'audio.elevenlabs',
  'audio.engine',
  'audio.music',
  'audio.process',
  'audio.voice_eleven',
  'anim.kimodo'
])

/** Önbellek anahtarının sürümü: tüm düğümlerin çıktısını değiştiren bir güncellemede artırılır */
const VERSION = 1

/**
 * Tek düğümün sürümü: yalnızca o düğümün çıktısını değiştiren bir düzeltmede artırılır, böylece eski (hatalı) sonuç
 * önbellekten gelmez ama öncesindeki pahalı adımlar (Meshy) yeniden ücretlendirilmez.
 * blender.process / image.icon_render / rig.assembly 2: glTF kemik küresi mesh sayılıp rigli karakteri küçültüyordu.
 */
const NODE_VERSION: Record<string, number> = { 'blender.process': 2, 'image.icon_render': 2, 'rig.assembly': 2 }

const looksLikePath = (s: string) => /^(?:[A-Za-z]:[\\/]|\/|\\\\)/.test(s) && s.length < 1024

/** Değeri anahtara çevirir; var olan dosya yolları boyut ve değişim zamanıyla birlikte girer */
export function fingerprint(v: unknown): unknown {
  if (typeof v === 'string') {
    if (!looksLikePath(v)) return v
    try {
      const st = fs.statSync(v)
      return st.isFile() ? `${v}@${st.size}:${Math.round(st.mtimeMs)}` : v
    } catch {
      return v
    }
  }
  if (Array.isArray(v)) return v.map(fingerprint)
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v as object)
        .sort()
        .map((k) => [k, fingerprint((v as Record<string, unknown>)[k])])
    )
  return v
}

// Sürümü 1 olan düğümün anahtarı değişmez (önceki önbellek geçerli kalır)
const nodeVersion = (type: unknown): Record<string, number> => {
  const nv = typeof type === 'string' ? NODE_VERSION[type] : undefined
  return nv && nv > 1 ? { nv } : {}
}

export function cacheKey(parts: Record<string, unknown>): string {
  return createHash('sha256')
    .update(JSON.stringify(fingerprint({ v: VERSION, ...nodeVersion(parts.type), ...parts })))
    .digest('hex')
    .slice(0, 40)
}

const cacheDir = (projectDir: string) => path.join(projectDir, '.forge-cache', 'nodes')

/** Çıktıdaki tüm dosyalar hâlâ duruyor mu */
function filesExist(v: unknown): boolean {
  if (typeof v === 'string') return !looksLikePath(v) || !/\.[a-z0-9]{2,5}$/i.test(v) || fs.existsSync(v)
  if (Array.isArray(v)) return v.every(filesExist)
  if (v && typeof v === 'object') return Object.values(v).every(filesExist)
  return true
}

export interface CacheEntry {
  at: number
  jobId: string
  type: string
  result: ExecResult
  cost?: { usd: number; credits: number; chars: number }
}

export function readCache(projectDir: string, key: string): CacheEntry | null {
  const f = path.join(cacheDir(projectDir), `${key}.json`)
  try {
    const e = JSON.parse(fs.readFileSync(f, 'utf8')) as CacheEntry
    if (!filesExist(e.result.outputs)) return null
    return e
  } catch {
    return null
  }
}

export function writeCache(projectDir: string, key: string, e: CacheEntry): void {
  try {
    fs.writeFileSync(path.join(ensureDir(cacheDir(projectDir)), `${key}.json`), JSON.stringify(e))
  } catch {
    // önbellek yazılamaması üretimi durdurmaz
  }
}

export function clearCache(projectDir: string): number {
  const d = cacheDir(projectDir)
  if (!fs.existsSync(d)) return 0
  const n = fs.readdirSync(d).length
  fs.rmSync(d, { recursive: true, force: true })
  return n
}
