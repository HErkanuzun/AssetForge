# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — satış paketi: seçili asset'lerin Unreal paketlerini ve forge kökü içindeki bağımlılıklarını bulur,
# disk dosyalarını listeler. YALNIZCA OKUR: açık projede hiçbir şey değişmez; kopyalamayı AssetForge yapar.
# (Unreal'ın Migrate işlevi aynı /Game köküne taşırken kaynak paketleri geçici olarak yeniden adlandırıyor ve asset
# registry'de "silindi" olarak işaretliyor; bu yüzden kullanılmaz.)
# AssetForge bu dosyanın başına PK değişkenini ekler:
#   PK = {"forge_root": "/Game/AssetForge/Proje", "bases": ["W001_Kilic"], "folders": ["/Game/AssetForge/Proje/Data"]}
# Bağımlılıklar: forge kökü içindekiler pakete girer, /Engine ve /Script atlanır, diğerleri "external" raporlanır.

import json
import os

import unreal

reg = unreal.AssetRegistryHelpers.get_asset_registry()
ROOT = PK["forge_root"].rstrip("/")  # noqa: F821 — PK üstte eklenir
bases = [b for b in PK.get("bases", []) if b]  # noqa: F821
CONTENT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_content_dir()).replace(chr(92), "/").rstrip("/")
result = {"packages": [], "files": [], "errors": [], "missing": [], "external": [], "dirty": [], "content_dir": CONTENT, "engine": unreal.SystemLibrary.get_engine_version()}
DEP = unreal.AssetRegistryDependencyOptions(
    include_soft_package_references=True,
    include_hard_package_references=True,
    include_searchable_names=False,
    include_soft_management_references=False,
    include_hard_management_references=False,
)


def inside(pkg):
    return pkg == ROOT or pkg.startswith(ROOT + "/")


def matches(ad, base):
    """Asset adı ya da klasörü taban adı içerir: SM_<base>, T_<base>_..., /<base>/ klasörü"""
    name = str(ad.asset_name)
    path = str(ad.package_path) + "/"
    return ("/" + base + "/") in path or name.endswith("_" + base) or ("_" + base + "_") in name


def close_deps(seeds):
    """Forge kökü içindeki bağımlılıkları kapanışa ekler; dışarıdakileri ayrı döndürür"""
    todo, seen, ext = list(seeds), set(seeds), set()
    while todo:
        for d in reg.get_dependencies(unreal.Name(todo.pop()), DEP) or []:
            d = str(d)
            if d.startswith(("/Script/", "/Engine/")) or d in seen:
                continue
            if inside(d):
                seen.add(d)
                todo.append(d)
            else:
                ext.add(d)
    return seen, ext


def disk_files(pkg):
    """/Game/X/Y → Content/X/Y.uasset (+ .uexp / .ubulk / .uptnl yan dosyaları)"""
    if not pkg.startswith("/Game/"):
        return []
    stem = CONTENT + "/" + pkg[len("/Game/") :]
    return [stem + ext for ext in (".uasset", ".umap", ".uexp", ".ubulk", ".uptnl") if os.path.isfile(stem + ext)]


try:
    ads = reg.get_assets(unreal.ARFilter(package_paths=[ROOT], recursive_paths=True, include_only_on_disk_assets=True))
    pkgs = set()
    for base in bases:
        hit = {str(ad.package_name) for ad in ads if matches(ad, base)}
        if not hit:
            result["missing"].append(base)
        pkgs |= hit
    for folder in PK.get("folders", []):  # noqa: F821
        flt = unreal.ARFilter(package_paths=[folder], recursive_paths=True, include_only_on_disk_assets=True)
        pkgs |= {str(ad.package_name) for ad in reg.get_assets(flt)}
    pkgs, ext = close_deps(pkgs)
    result["packages"] = sorted(pkgs)
    result["external"] = sorted(ext)
    dirty = {str(p.get_name()) for p in (unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages() or [])}
    result["dirty"] = sorted(p for p in pkgs if p in dirty)
    for p in result["packages"]:
        found = disk_files(p)
        if not found:
            result["errors"].append("Diskte dosyası yok (kaydedilmemiş olabilir): " + p)
        result["files"] += [{"package": p, "file": f, "rel": f[len(CONTENT) + 1 :]} for f in found]
except Exception as e:  # noqa: BLE001
    result["errors"].append(str(e))

print("FORGE_RESULT " + json.dumps(result))
