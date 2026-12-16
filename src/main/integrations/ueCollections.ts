// SPDX-License-Identifier: AGPL-3.0-only
// "Koleksiyonları güncelle": projenin Unreal'a daha önce aktarılmış asset'lerini (koleksiyonlardan önceki sürümlerle
// aktarılanlar dahil) AssetForge → proje → tür koleksiyonlarına ekler. Asset'ler AssetForge kök klasöründe adlarından
// (Unreal'da bul ile aynı kural) ve düzenli düzende kendi klasörlerinden bulunur. Hiçbir asset taşınmaz ya da silinmez;
// koleksiyondan da bir şey çıkarılmaz.
import fs from 'node:fs'
import { assetBaseName } from '../../shared/templates'
import { ueCollectionPlan, type UeCollectionPlan } from '../../shared/ueCollections'
import { layoutOf, uePaths } from '../../shared/ueLayout'
import type { Project } from '../../shared/types'
import { L } from '../../shared/i18n'
import { resourcePath } from '../util'
import { runInUe } from './ue'

export interface UeCollectionsResult {
  /** koleksiyonlarına eklenen Unreal asset'i sayısı (zaten içinde olanlar sayılmaz) */
  added: number
  /** Unreal'da en az bir karşılığı bulunan AssetForge asset'i */
  matched: number
  /** koleksiyon adı → içindeki asset sayısı (bu projenin tür koleksiyonları) */
  collections: Record<string, number>
}

interface Entry {
  base: string
  /** düzenli düzende asset'in kendi klasörü: içindeki her şey (ve Textures alt klasörü) bu asset'indir */
  own: string | null
  plan: UeCollectionPlan
}

export function collectionEntries(project: Project): Entry[] {
  const organized = layoutOf(project.bible) === 'organized'
  const out: Entry[] = []
  for (const a of project.assets) {
    const plan = ueCollectionPlan(project.bible, a)
    if (!plan) continue
    const parent = a.parentId ? project.assets.find((x) => x.id === a.parentId) : undefined
    out.push({ base: assetBaseName(a), own: organized ? uePaths(project.bible, a, parent).own : null, plan })
  }
  return out
}

export function collectionsScript(root: string, entries: Entry[], helper: string): string {
  const cfg = Buffer.from(JSON.stringify({ root, entries }), 'utf8').toString('base64')
  return `import base64, json, re, unreal
${helper}
C = json.loads(base64.b64decode("${cfg}").decode("utf-8"))
ar = unreal.AssetRegistryHelpers.get_asset_registry()
ads = [d for d in ar.get_assets(unreal.ARFilter(package_paths=[C["root"]], recursive_paths=True, include_only_on_disk_assets=True)) if str(d.asset_class_path.asset_name) != "ObjectRedirector"]
by_coll = {}
plans = {}
matched = 0
for e in C["entries"]:
    rx = re.compile(r"(^|_)" + re.escape(e["base"]) + r"(_|$)")
    own = e.get("own")
    hits = []
    for d in ads:
        pp = str(d.package_path)
        if rx.search(str(d.asset_name)) or (own and (pp == own or pp == own + "/Textures")):
            hits.append(str(d.package_name))
    if hits:
        matched += 1
        leaf = e["plan"]["chain"][-1]["name"]
        plans[leaf] = e["plan"]
        by_coll.setdefault(leaf, []).extend(hits)
added = 0
for leaf, paths in by_coll.items():
    added += forge_collect(plans[leaf], paths)
sub = unreal.get_editor_subsystem(unreal.CollectionManagerSubsystem)
counts = {}
for leaf in by_coll:
    ref = unreal.Collection()
    ref.set_editor_property("name", leaf)
    ref.set_editor_property("share_type", unreal.CollectionShareType.LOCAL)
    counts[leaf] = len(sub.get_assets_in_collection(ref) or [])
print("OUT " + json.dumps({"added": added, "matched": matched, "collections": counts}))
`
}

export async function syncUeCollections(project: Project): Promise<UeCollectionsResult> {
  const root = (project.bible.technical.ueContentRoot || '/Game/AssetForge').replace(/\/+$/, '')
  const entries = collectionEntries(project)
  if (!entries.length) return { added: 0, matched: 0, collections: {} }
  const helper = fs.readFileSync(resourcePath('python', 'ue_collections.py'), 'utf8')
  const r = await runInUe(collectionsScript(root, entries, helper), 180_000)
  const line = r.output.split('\n').find((l) => l.startsWith('OUT '))
  if (!r.success || !line)
    throw new Error(
      L(`Koleksiyonlar güncellenemedi: ${r.result || r.output.slice(-300)}`, `Could not update collections: ${r.result || r.output.slice(-300)}`, `无法更新集合：${r.result || r.output.slice(-300)}`)
    )
  return JSON.parse(line.slice(4)) as UeCollectionsResult
}
