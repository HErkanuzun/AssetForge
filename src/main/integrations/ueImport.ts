// SPDX-License-Identifier: AGPL-3.0-only
// Unreal içe aktarma betiği (resources/python/ue_import.py) tek yerden kurulur: manifest base64 ile başa yazılır, koleksiyon
// planı varsa ue_collections.py yardımcısı içe aktarma betiğinden önce eklenir. Unreal Export düğümü, Müzik Odası,
// Arayüz Stüdyosu ve VFX Lab aynı manifest alanlarını (mobil hedef, koleksiyonlar) böylece paylaşır.
import fs from 'node:fs'
import { resourcePath } from '../util'
import { mobileManifest } from '../../shared/platform'
import { ueCollectionPlan, type UeCollectionPlan } from '../../shared/ueCollections'
import type { AssetSpec, Project } from '../../shared/types'

export interface ImportManifest {
  items: Record<string, unknown>[]
  master_material?: string
  forge_root?: string
  meta?: Record<string, string>
  mobile?: ReturnType<typeof mobileManifest>
  collections?: UeCollectionPlan | null
}

/** Projenin içe aktarmaya kattığı ortak alanlar: içerik kökü, ana materyal, mobil hedef ve (tür verilirse) koleksiyonlar */
export function projectManifest(project: Pick<Project, 'bible'>, items: Record<string, unknown>[], kind?: AssetSpec['kind']): ImportManifest & { forge_root: string } {
  const t = project.bible.technical
  return {
    master_material: t.masterMaterial,
    forge_root: (t.ueContentRoot || '/Game/AssetForge').replace(/\/$/, ''),
    items,
    mobile: mobileManifest(project.bible),
    collections: kind ? ueCollectionPlan(project.bible, { kind }) : null
  }
}

export function importScript(manifest: ImportManifest): string {
  const b64 = Buffer.from(JSON.stringify(manifest), 'utf8').toString('base64')
  return (
    `import base64, json\nMANIFEST = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` +
    (manifest.collections ? fs.readFileSync(resourcePath('python', 'ue_collections.py'), 'utf8') + '\n' : '') +
    fs.readFileSync(resourcePath('python', 'ue_import.py'), 'utf8')
  )
}
