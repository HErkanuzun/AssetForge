// SPDX-License-Identifier: AGPL-3.0-only
// Beceri kaydı: yalnızca uygulamayla gelen resources/skills/ klasöründen ve yalnızca izinli listedeki becerileri yükler.
// İndirme, proje klasöründen ya da başka bir yerden yükleme yok. Her şey şüphede reddedilir: tanınmayan klasör,
// bozuk şema, klasör adıyla uyuşmayan ya da yinelenen kimlik, kök dışına çıkan dosya yolu, sembolik bağ, aşırı büyük dosya.
import fs from 'node:fs'
import path from 'node:path'
import { SkillFixtureSchema, SkillManifestSchema, type SkillFixture, type SkillInfo, type SkillManifest } from '../../shared/skillContracts'
import { L } from '../../shared/i18n'
import { resourcePath } from '../util'

/** Uygulamanın tanıdığı beceriler. Yeni bir beceri bu listeye ve testlerine eklenmeden yüklenmez. */
export const SKILL_ALLOWLIST: readonly string[] = ['asset-intake', 'pipeline-selection']

const MAX_MANIFEST = 64 * 1024
const MAX_PROMPT = 32 * 1024
const MAX_FIXTURE = 64 * 1024

export interface LoadedSkill {
  manifest: SkillManifest
  dir: string
  /** Talimat metni (HTML yorumları çıkarılmış) */
  prompt: string
  fixtures: { name: string; data: SkillFixture }[]
}

export interface SkillLoad {
  skills: LoadedSkill[]
  errors: string[]
}

const issues = (e: { issues: { path: PropertyKey[]; message: string }[] }) => e.issues.map((i) => `${i.path.map(String).join('.') || '(root)'}: ${i.message}`).join('; ')

/** Kök klasörün içinde kalan, sembolik bağ olmayan, boyut sınırını aşmayan düz dosya; değilse hata metni */
function safeFile(root: string, rel: string, max: number): { file: string } | { error: string } {
  if (path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) return { error: `path leaves the skill folder: ${rel}` }
  const file = path.join(root, rel)
  let st: fs.Stats
  try {
    st = fs.lstatSync(file)
  } catch {
    return { error: `missing file: ${rel}` }
  }
  if (st.isSymbolicLink()) return { error: `symbolic link refused: ${rel}` }
  if (!st.isFile()) return { error: `not a file: ${rel}` }
  if (st.size > max) return { error: `file too large (${st.size} > ${max} bytes): ${rel}` }
  const real = fs.realpathSync.native(file)
  const realRoot = fs.realpathSync.native(root)
  if (!(real === realRoot || real.toLowerCase().startsWith((realRoot + path.sep).toLowerCase()))) return { error: `path leaves the skill folder: ${rel}` }
  return { file: real }
}

function readJson(file: string): { data: unknown } | { error: string } {
  try {
    return { data: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) }
  } catch (e) {
    return { error: `invalid JSON: ${(e as Error).message}` }
  }
}

/** Becerileri yükler; sorunlu olanlar atlanır ve nedenleri errors'a yazılır (çalışma asla kısmi bir beceriyle başlamaz) */
export function loadSkills(root: string, allow: readonly string[] = SKILL_ALLOWLIST): SkillLoad {
  const skills: LoadedSkill[] = []
  const errors: string[] = []
  let entries: fs.Dirent[]
  try {
    if (fs.lstatSync(root).isSymbolicLink()) return { skills, errors: [`skills root is a symbolic link: ${root}`] }
    entries = fs.readdirSync(root, { withFileTypes: true })
  } catch {
    return { skills, errors: [`skills folder not found: ${root}`] }
  }
  const seen = new Set<string>()
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const where = `skills/${e.name}`
    if (e.isSymbolicLink()) {
      errors.push(`${where}: symbolic link refused`)
      continue
    }
    if (!e.isDirectory()) continue
    if (!allow.includes(e.name)) {
      errors.push(`${where}: not on the allowlist`)
      continue
    }
    const dir = path.join(root, e.name)
    const mf = safeFile(dir, 'skill.json', MAX_MANIFEST)
    if ('error' in mf) {
      errors.push(`${where}: ${mf.error}`)
      continue
    }
    const raw = readJson(mf.file)
    if ('error' in raw) {
      errors.push(`${where}/skill.json: ${raw.error}`)
      continue
    }
    const parsed = SkillManifestSchema.safeParse(raw.data)
    if (!parsed.success) {
      errors.push(`${where}/skill.json: ${issues(parsed.error)}`)
      continue
    }
    const m = parsed.data
    if (m.id !== e.name) {
      errors.push(`${where}/skill.json: id "${m.id}" does not match the folder name`)
      continue
    }
    if (seen.has(m.id.toLowerCase())) {
      errors.push(`${where}: duplicate id "${m.id}"`)
      continue
    }
    const pf = safeFile(dir, m.prompt, MAX_PROMPT)
    if ('error' in pf) {
      errors.push(`${where}: ${pf.error}`)
      continue
    }
    const prompt = fs
      .readFileSync(pf.file, 'utf8')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim()
    if (!prompt) {
      errors.push(`${where}/${m.prompt}: empty prompt`)
      continue
    }
    const fixtures: LoadedSkill['fixtures'] = []
    let bad = false
    for (const name of m.fixtures) {
      const ff = safeFile(dir, path.join('fixtures', name), MAX_FIXTURE)
      const fr = 'error' in ff ? ff : readJson(ff.file)
      const fx = 'error' in fr ? null : SkillFixtureSchema.safeParse(fr.data)
      if ('error' in fr || !fx?.success) {
        errors.push(`${where}/fixtures/${name}: ${'error' in fr ? fr.error : issues(fx!.error!)}`)
        bad = true
        break
      }
      fixtures.push({ name, data: fx.data })
    }
    if (bad) continue
    seen.add(m.id.toLowerCase())
    skills.push({ manifest: m, dir, prompt, fixtures })
  }
  return { skills, errors }
}

let cache: SkillLoad | null = null

/** Uygulamanın becerileri (bir kez yüklenir) */
export function appSkills(): SkillLoad {
  cache ??= loadSkills(resourcePath('skills'))
  return cache
}

export function findSkill(id: string): LoadedSkill | undefined {
  return appSkills().skills.find((s) => s.manifest.id === id)
}

export function skillInfo(s: LoadedSkill): SkillInfo {
  const m = s.manifest
  return {
    id: m.id,
    version: m.version,
    title: L(m.title.tr, m.title.en, m.title['zh-CN']),
    summary: L(m.summary.tr, m.summary.en, m.summary['zh-CN']),
    risk: m.risk,
    capabilities: [...m.capabilities],
    output: m.output
  }
}
