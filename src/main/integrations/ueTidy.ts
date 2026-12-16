// SPDX-License-Identifier: AGPL-3.0-only
// Klasik düzenden düzenli düzene taşıma (src/shared/ueLayout.ts): AssetForge'un Unreal'a aktardığı asset'ler, her
// AssetForge asset'inin kendi klasörüne taşınır. Önce önizleme (apply=false: hiçbir şey değişmez), kullanıcı onaylarsa
// taşıma. Unreal'ın kendi yeniden adlandırması kullanılır (başvurular güncellenir), ardından yönlendiriciler düzeltilir
// ve boşalan klasörler silinir. Yalnızca adı AssetForge asset'inin adını taşıyan ve klasik klasöründe duran asset'ler
// taşınır; kullanıcının kendi asset'lerine ve AssetForge'un ortak klasörüne (_Forge) dokunulmaz.
import { assetBaseName } from '../../shared/templates'
import { uePaths } from '../../shared/ueLayout'
import type { Project } from '../../shared/types'
import { L } from '../../shared/i18n'
import { runInUe } from './ue'

export interface UeTidyMove {
  id: string
  from: string
  to: string
}
export interface UeTidyResult {
  applied: boolean
  moves: UeTidyMove[]
  /** hedefte aynı adda asset olduğu için taşınmayanlar */
  clashes: UeTidyMove[]
  moved: number
  errors: string[]
}

/** Her AssetForge asset'i için klasik ve düzenli klasörler */
export function tidyMap(project: Project) {
  const t = project.bible.technical
  const classic = { technical: { ...t, ueLayout: 'classic' as const } }
  const organized = { technical: { ...t, ueLayout: 'organized' as const } }
  return project.assets.map((a) => {
    const parent = a.parentId ? (project.assets.find((x) => x.id === a.parentId) ?? null) : null
    const c = uePaths(classic, a)
    const n = uePaths(organized, a, parent)
    return { id: a.id, base: assetBaseName(a), cf: c.flat, co: c.own, nf: n.flat, no: n.own }
  })
}

export function tidyScript(root: string, map: ReturnType<typeof tidyMap>, apply: boolean): string {
  const cfg = Buffer.from(JSON.stringify({ root, map, apply }), 'utf8').toString('base64')
  return `import base64, json, re, unreal
C = json.loads(base64.b64decode("${cfg}").decode("utf-8"))
EAL = unreal.EditorAssetLibrary
ar = unreal.AssetRegistryHelpers.get_asset_registry()
ads = ar.get_assets(unreal.ARFilter(package_paths=[C["root"]], recursive_paths=True, include_only_on_disk_assets=True))
rows = [(str(d.package_name), str(d.package_path), str(d.asset_name), str(d.asset_class_path.asset_name)) for d in ads]
taken = set(r[0] for r in rows)
inside = lambda f, d: f == d or f.startswith(d + "/")
moves, clashes = [], []
for m in C["map"]:
    rx = re.compile(r"(^|_)" + re.escape(m["base"]) + r"(_|$)")
    for pkg, folder, name, cls in rows:
        if cls == "ObjectRedirector" or not rx.search(name):
            continue
        if inside(folder, m["nf"]) or inside(folder, m["no"]) or not inside(folder, m["cf"]) or "/_Forge" in folder:
            continue
        dst_folder = m["no"] + folder[len(m["co"]):] if inside(folder, m["co"]) else m["nf"] + folder[len(m["cf"]):]
        if dst_folder == folder:
            continue
        mv = {"id": m["id"], "from": pkg, "to": dst_folder + "/" + name}
        (clashes if mv["to"] in taken else moves).append(mv)
        taken.add(mv["to"])
out = {"moves": moves, "clashes": clashes, "moved": 0, "errors": []}
if C["apply"] and moves:
    old_folders = set()
    for mv in moves:
        try:
            if EAL.rename_asset(mv["from"], mv["to"]):
                out["moved"] += 1
                old_folders.add(mv["from"].rsplit("/", 1)[0])
            else:
                out["errors"].append("taşınamadı: %s" % mv["from"])
        except Exception as e:  # noqa: BLE001
            out["errors"].append("taşınamadı: %s (%s)" % (mv["from"], e))
    # Yönlendiriciler: başvuranlar yeni yola bağlanır, yönlendirici silinir (Unreal'daki "Fix Up Redirectors")
    reds = []
    for f in old_folders:
        flt = unreal.ARFilter(package_paths=[f], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/CoreUObject", "ObjectRedirector")])
        for d in ar.get_assets(flt):
            try:
                unreal.load_package(str(d.package_name))
                o = unreal.find_object(None, "%s.%s" % (d.package_name, d.asset_name))
                if isinstance(o, unreal.ObjectRedirector):
                    reds.append(o)
            except Exception as e:  # noqa: BLE001
                out["errors"].append("yönlendirici: %s (%s)" % (d.package_name, e))
    if reds:
        try:
            unreal.AssetToolsHelpers.get_asset_tools().fixup_referencers(reds, False)
        except Exception as e:  # noqa: BLE001
            out["errors"].append("yönlendiriciler düzeltilemedi (Unreal'da klasöre sağ tık → Fix Up Redirectors): %s" % e)
    out["redirectors"] = len(reds)
    EAL.save_directory(C["root"], only_if_is_dirty=True, recursive=True)
    # Boşalan klasörler (en derinden başlayarak)
    for f in sorted(old_folders, key=len, reverse=True):
        while f.startswith(C["root"] + "/") and EAL.does_directory_exist(f) and not EAL.does_directory_have_assets(f, recursive=True):
            EAL.delete_directory(f)
            f = f.rsplit("/", 1)[0]
print("OUT " + json.dumps(out))
`
}

export async function tidyUe(project: Project, apply: boolean): Promise<UeTidyResult> {
  const root = (project.bible.technical.ueContentRoot || '/Game/AssetForge').replace(/\/+$/, '')
  const r = await runInUe(tidyScript(root, tidyMap(project), apply), 15 * 60_000)
  const line = r.output.split('\n').find((l) => l.startsWith('OUT '))
  if (!r.success || !line)
    throw new Error(
      L(`Unreal'da çalıştırılamadı: ${r.result || r.output.slice(-300)}`, `Could not run in Unreal: ${r.result || r.output.slice(-300)}`, `无法在 Unreal 中运行：${r.result || r.output.slice(-300)}`)
    )
  const out = JSON.parse(line.slice(4)) as Omit<UeTidyResult, 'applied'>
  return { applied: apply, ...out }
}
