// SPDX-License-Identifier: AGPL-3.0-only
// Beceri ve ajan çıktılarının deterministik doğrulayıcıları. Model metnine güvenilmez: kimlikler projede var mı,
// değerler aralıkta mı, dosyalar çıktı klasörünün içinde mi, türleri ve boyutları uygun mu. Yapay zekâ değerlendirmesi
// bu teknik denetimlerin yerine geçmez.
import fs from 'node:fs'
import path from 'node:path'
import type { AssetKind, Pipeline } from '../../shared/types'
import { TEXTURE_RES, type AssetIntake, type PipelinePlan, type SkillValidation } from '../../shared/skillContracts'

const KINDS = {
  model: 1,
  character: 1,
  creature: 1,
  vehicle: 1,
  weapon: 1,
  texture: 1,
  image: 1,
  sfx: 1,
  music: 1,
  vfx: 1,
  animation: 1,
  icon: 1,
  ui: 1,
  sprite: 1,
  tileset: 1
} satisfies Record<AssetKind, 1>
export const ASSET_KINDS = Object.keys(KINDS) as AssetKind[]

/** Ağ (mesh) üreten türler: üçgen bütçesi gerekir */
export const MESH_KINDS: ReadonlySet<string> = new Set(['model', 'character', 'creature', 'vehicle', 'weapon'])

export const MAX_TRIS = 2_000_000

const result = (errors: string[], warnings: string[] = []): SkillValidation => ({ ok: errors.length === 0, errors, warnings })
const blank = (s: unknown) => typeof s !== 'string' || !s.trim()

export function validateIntake(o: AssetIntake): SkillValidation {
  const errors: string[] = []
  const warnings: string[] = []
  if (blank(o.summary)) errors.push('summary is empty')
  else if (o.summary.length > 1500) errors.push('summary is too long')
  if (!(ASSET_KINDS as string[]).includes(o.kind)) errors.push(`kind "${o.kind}" is not a known asset kind`)
  if (!Number.isInteger(o.triBudget) || o.triBudget < 0 || o.triBudget > MAX_TRIS) errors.push(`triBudget ${o.triBudget} is out of range (0–${MAX_TRIS})`)
  else if (MESH_KINDS.has(o.kind) && o.triBudget < 50) errors.push(`triBudget ${o.triBudget} is too low for a ${o.kind}`)
  else if (!MESH_KINDS.has(o.kind) && o.triBudget > 0) warnings.push(`triBudget ${o.triBudget} given for a ${o.kind}, which has no mesh`)
  if (!(TEXTURE_RES as readonly string[]).includes(o.textureRes)) errors.push(`textureRes "${o.textureRes}" is not one of ${TEXTURE_RES.join(', ')}`)
  if (blank(o.platform)) errors.push('platform is empty')
  if (blank(o.style)) errors.push('style is empty')
  if (o.missing.length > 12) errors.push(`too many missing items (${o.missing.length} > 12)`)
  o.missing.forEach((m, i) => {
    if (blank(m.field) || blank(m.why) || blank(m.suggestion)) errors.push(`missing[${i}] needs a field, a reason and a suggestion`)
  })
  if (o.risks.length > 8) errors.push(`too many risks (${o.risks.length} > 8)`)
  if (o.risks.some(blank)) errors.push('a risk is empty')
  if (!o.ready && o.missing.length === 0) errors.push('marked not ready but nothing is listed as missing')
  return result(errors, warnings)
}

export function validatePlan(o: Pick<PipelinePlan, 'pipelineId' | 'reason' | 'alternatives' | 'confidence'>, pipelines: Pick<Pipeline, 'id'>[]): SkillValidation {
  const errors: string[] = []
  const ids = new Set(pipelines.map((p) => p.id))
  if (!ids.has(o.pipelineId)) errors.push(`pipeline "${o.pipelineId}" is not in this project`)
  if (blank(o.reason)) errors.push('reason is empty')
  if (o.alternatives.length > 3) errors.push(`too many alternatives (${o.alternatives.length} > 3)`)
  const seen = new Set<string>()
  for (const a of o.alternatives) {
    if (!ids.has(a.pipelineId)) errors.push(`alternative "${a.pipelineId}" is not in this project`)
    else if (a.pipelineId === o.pipelineId) errors.push(`alternative "${a.pipelineId}" is the chosen pipeline`)
    else if (seen.has(a.pipelineId)) errors.push(`alternative "${a.pipelineId}" is listed twice`)
    seen.add(a.pipelineId)
    if (blank(a.why)) errors.push(`alternative "${a.pipelineId}" has no reason`)
  }
  if (typeof o.confidence !== 'number' || !Number.isFinite(o.confidence) || o.confidence < 0 || o.confidence > 1) errors.push(`confidence ${o.confidence} is not between 0 and 1`)
  return result(errors)
}

export interface FileRules {
  /** İzin verilen uzantılar (noktasız, küçük harf) */
  exts: readonly string[]
  maxFiles: number
  maxBytes: number
}

/** Ajanın bırakabileceği dosyalar: model, görsel, ses ve küçük metin/veri dosyaları */
export const AGENT_FILE_RULES: FileRules = {
  exts: ['glb', 'gltf', 'fbx', 'obj', 'mtl', 'bin', 'blend', 'png', 'jpg', 'jpeg', 'webp', 'tga', 'exr', 'wav', 'ogg', 'mp3', 'flac', 'json', 'txt', 'md', 'py', 'csv'],
  maxFiles: 200,
  maxBytes: 1024 * 1024 * 1024
}

const inside = (real: string, root: string) => real === root || real.toLowerCase().startsWith((root + path.sep).toLowerCase())

/**
 * Çıktı dosyaları çıktı klasörünün içinde mi (sembolik bağla dışarı çıkmıyor mu), uzantı izinli mi, boyut ve sayı
 * sınırda mı. Kurala uymayan dosya sonuç olarak kullanılmaz.
 */
export function validateOutputFiles(dir: string, files: string[], rules: FileRules = AGENT_FILE_RULES): SkillValidation & { accepted: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const accepted: string[] = []
  let root: string
  try {
    root = fs.realpathSync.native(dir)
  } catch {
    return { ...result([`output folder not found: ${dir}`]), accepted }
  }
  if (files.length > rules.maxFiles) errors.push(`too many files (${files.length} > ${rules.maxFiles})`)
  for (const f of files.slice(0, rules.maxFiles)) {
    const name = path.relative(dir, f) || f
    let st: fs.Stats
    try {
      st = fs.lstatSync(f)
    } catch {
      warnings.push(`${name}: disappeared`)
      continue
    }
    if (st.isSymbolicLink()) {
      errors.push(`${name}: symbolic link refused`)
      continue
    }
    if (!st.isFile()) continue
    const real = fs.realpathSync.native(f)
    if (!inside(real, root)) {
      errors.push(`${name}: outside the output folder`)
      continue
    }
    const ext = path.extname(f).slice(1).toLowerCase()
    if (!rules.exts.includes(ext)) {
      warnings.push(`${name}: file type .${ext || '?'} is not used as a result`)
      continue
    }
    if (st.size > rules.maxBytes) {
      errors.push(`${name}: too large (${st.size} bytes)`)
      continue
    }
    accepted.push(f)
  }
  return { ...result(errors, warnings), accepted }
}

/**
 * Kalite kontrolünün geri bildirimini ajana güvenli biçimde taşır: kontrol karakterleri ve talimat çitleri ayıklanır,
 * satır başına ve toplamda boyut sınırlanır (geri bildirim dış kaynaklı metin taşıyabilir).
 */
export function sanitizeFeedback(lines: string[], maxItems = 8, maxChars = 600): string[] {
  return lines
    .map((l) =>
      String(l)
        .replace(/\p{Cc}/gu, ' ')
        .replace(/```+/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .slice(-maxItems)
    .map((l) => (l.length > maxChars ? l.slice(0, maxChars) + '…' : l))
}
