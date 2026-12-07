// SPDX-License-Identifier: AGPL-3.0-only
// Unreal denetimi: AssetForge projesindeki her asset'in açık Unreal projesindeki durumu. Yerinde mi, beklenen klasörünün
// dışına mı taşınmış, üretildiği hâlde Unreal'da yok mu; "Unreal'da aranabilir" açıksa Unreal'da olup projede artık
// olmayan (silinmiş asset'lerden kalan) dosyalar da. Unreal tarafı resources/python/ue_audit.py; burada plan ve sınıflama.
import { assetBaseName } from './templates'
import { uePaths } from './ueLayout'
import { searchOn } from './ueSearch'
import type { Project } from './types'

/** Unreal'a gönderilen plan: her asset'in adı (dosya adlarında geçen) ve beklenen klasörü */
export interface UeAuditPlan {
  root: string
  project: string
  /** AssetForge.* Asset Registry etiketleri açık: kimlikle bütün projede aranır (taşınanlar ve kalıntılar da bulunur) */
  tags: boolean
  assets: { id: string; base: string; folder: string }[]
}

/** Unreal'ın döndürdüğü: kimliğe göre bulunan paketler; etiketle bulunup projede olmayanlar */
export interface UeAuditRaw {
  found: Record<string, string[]>
  orphans: Record<string, string[]>
  scanned: number
}

export type UeAuditState = 'ok' | 'moved' | 'missing' | 'pending'

export interface UeAuditRow {
  id: string
  state: UeAuditState
  /** beklenen klasör */
  folder: string
  /** Unreal'daki paketler */
  paths: string[]
  /** beklenen klasörün dışında kalanlar */
  outside: string[]
}

export interface UeAuditReport {
  tags: boolean
  scanned: number
  rows: UeAuditRow[]
  orphans: { id: string; paths: string[] }[]
  counts: Record<UeAuditState, number>
}

/** Üretildi durumundaki asset Unreal'da olmalı; ötekiler henüz gönderilmemiş olabilir */
export const PRODUCED = 'Üretildi'

const trim = (s: string): string => s.replace(/\/+$/, '')

export function auditPlan(project: Pick<Project, 'bible' | 'assets'>): UeAuditPlan {
  const b = project.bible
  const byId = new Map(project.assets.map((a) => [a.id, a]))
  return {
    root: trim(b.technical.ueContentRoot || '/Game/AssetForge'),
    project: b.projectName,
    tags: searchOn(b),
    assets: project.assets.map((a) => ({ id: a.id, base: assetBaseName(a), folder: uePaths(b, a, a.parentId ? (byId.get(a.parentId) ?? null) : null).flat }))
  }
}

const inside = (pkg: string, folder: string): boolean => pkg.startsWith(folder + '/')

export function auditReport(project: Pick<Project, 'assets'>, plan: UeAuditPlan, raw: UeAuditRaw): UeAuditReport {
  const status = new Map(project.assets.map((a) => [a.id, a.status]))
  const counts: Record<UeAuditState, number> = { ok: 0, moved: 0, missing: 0, pending: 0 }
  const rows = plan.assets.map(({ id, folder }): UeAuditRow => {
    const paths = [...new Set(raw.found[id] ?? [])].sort()
    // AssetForge'un ortak klasörü (_Forge: master materyal vb.) asset'in kendi klasörü sayılmaz ama taşınmış da değildir
    const outside = paths.filter((p) => !inside(p, folder) && !p.includes('/_Forge/'))
    const state: UeAuditState = paths.length ? (outside.length ? 'moved' : 'ok') : status.get(id) === PRODUCED ? 'missing' : 'pending'
    counts[state]++
    return { id, state, folder, paths, outside }
  })
  const orphans = Object.entries(raw.orphans)
    .map(([id, paths]) => ({ id, paths: [...new Set(paths)].sort() }))
    .sort((a, b) => a.id.localeCompare(b.id))
  return { tags: plan.tags, scanned: raw.scanned, rows, orphans, counts }
}
