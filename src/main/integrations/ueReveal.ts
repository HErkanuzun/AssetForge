// SPDX-License-Identifier: AGPL-3.0-only
// "Unreal'da bul": bir AssetForge asset'inin Unreal'daki karşılıklarını (SM_, SK_, T_, MI_, ses, Blueprint…) AssetForge
// kök klasöründe adından bulur ve açık editörün Content Browser'ını onlara götürür. Klasik ve düzenli düzende çalışır.
import { assetBaseName } from '../../shared/templates'
import { uePaths } from '../../shared/ueLayout'
import type { Project } from '../../shared/types'
import { L } from '../../shared/i18n'
import { runInUe } from './ue'

export interface UeRevealResult {
  /** bulunan asset sayısı */
  found: number
  /** düzene göre beklenen klasör */
  folder: string
  /** Content Browser'da seçilenlerden ilk birkaçı */
  paths: string[]
}

/** Ana asset önce: Blueprint, iskeletli / statik mesh, MetaSound, sonra geri kalanı */
const ORDER = ['BP_', 'SK_', 'SM_', 'MS_', 'NS_', 'MI_', 'T_', 'S_']

export function revealScript(root: string, base: string, folder: string): string {
  const cfg = Buffer.from(JSON.stringify({ root, base, folder, order: ORDER }), 'utf8').toString('base64')
  return `import base64, json, re, unreal
C = json.loads(base64.b64decode("${cfg}").decode("utf-8"))
rx = re.compile(r"(^|_)" + re.escape(C["base"]) + r"(_|$)")
ar = unreal.AssetRegistryHelpers.get_asset_registry()
ads = ar.get_assets(unreal.ARFilter(package_paths=[C["root"]], recursive_paths=True, include_only_on_disk_assets=True))
def rank(d):
    n = str(d.asset_name)
    for i, p in enumerate(C["order"]):
        if n.startswith(p):
            return i
    return len(C["order"])
hits = sorted([d for d in ads if rx.search(str(d.asset_name)) and str(d.asset_class_path.asset_name) != "ObjectRedirector"], key=lambda d: (rank(d), str(d.package_name)))
paths = [str(d.package_name) for d in hits]
if paths:
    unreal.EditorAssetLibrary.sync_browser_to_objects(paths[:200])
print("OUT " + json.dumps({"found": len(paths), "paths": paths[:8]}))
`
}

export async function revealInUe(project: Project, assetId: string): Promise<UeRevealResult> {
  const a = project.assets.find((x) => x.id === assetId)
  if (!a) throw new Error(L('Asset bulunamadı', 'Asset not found', '未找到资产'))
  const parent = a.parentId ? project.assets.find((x) => x.id === a.parentId) : null
  const root = (project.bible.technical.ueContentRoot || '/Game/AssetForge').replace(/\/+$/, '')
  const folder = uePaths(project.bible, a, parent).flat
  const r = await runInUe(revealScript(root, assetBaseName(a), folder), 60_000)
  const line = r.output.split('\n').find((l) => l.startsWith('OUT '))
  if (!r.success || !line)
    throw new Error(
      L(`Unreal'da aranamadı: ${r.result || r.output.slice(-300)}`, `Could not search in Unreal: ${r.result || r.output.slice(-300)}`, `无法在 Unreal 中搜索：${r.result || r.output.slice(-300)}`)
    )
  const out = JSON.parse(line.slice(4)) as { found: number; paths: string[] }
  return { found: out.found, folder, paths: out.paths }
}
