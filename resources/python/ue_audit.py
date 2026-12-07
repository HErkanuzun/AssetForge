# SPDX-License-Identifier: AGPL-3.0-only
# Unreal denetimi: AssetForge asset'lerinin açık projedeki karşılıklarını bulur (hiçbir şeyi değiştirmez, asset yüklemez;
# yalnız Asset Registry okunur).
#   - AssetForge.* etiketleri açıksa ("Unreal'da aranabilir yap"): bütün /Game taranır, AssetForge.Id etiketinden bulunur;
#     taşınmış asset'ler ve projede artık olmayan kimlikler (kalıntılar) de çıkar. Başka bir AssetForge projesinin
#     asset'leri (AssetForge.Project farklı) sayılmaz.
#   - Etiketsiz (ve etiketi olmayan eski aktarımlar): AssetForge kök klasöründe dosya adındaki "<Kimlik>_<Ad>" parçasından.
import re

import unreal

TAG_ID = "AssetForge.Id"
TAG_PROJECT = "AssetForge.Project"


def forge_audit(cfg):
    ar = unreal.AssetRegistryHelpers.get_asset_registry()
    get_tag = unreal.AssetRegistryHelpers.get_tag_value
    ids = set(a["id"] for a in cfg["assets"])
    # uzun ad önce: "P01_Kutu_Kapak", "P01_Kutu"dan önce denenir
    names = sorted(((a["id"], a["base"]) for a in cfg["assets"]), key=lambda x: -len(x[1]))
    names = [(i, re.compile(r"(^|_)" + re.escape(b) + r"(_|$)")) for i, b in names]
    root = cfg["root"] + "/"
    found, orphans = {}, {}
    ads = ar.get_assets(unreal.ARFilter(package_paths=["/Game"] if cfg["tags"] else [cfg["root"]], recursive_paths=True, include_only_on_disk_assets=True))
    for d in ads:
        if str(d.asset_class_path.asset_name) == "ObjectRedirector":
            continue
        pkg = str(d.package_name)
        aid = get_tag(d, TAG_ID) if cfg["tags"] else None
        if aid:
            proj = get_tag(d, TAG_PROJECT) or ""
            if proj and proj != cfg["project"]:
                continue
            (found if aid in ids else orphans).setdefault(aid, []).append(pkg)
            continue
        if not pkg.startswith(root):
            continue
        n = str(d.asset_name)
        for i, rx in names:
            if rx.search(n):
                found.setdefault(i, []).append(pkg)
                break
    return {"found": found, "orphans": orphans, "scanned": len(ads)}


def forge_show(paths):
    """Content Browser'ı verilen paketlere götürür; var olanların sayısı"""
    have = [p for p in paths if unreal.EditorAssetLibrary.does_asset_exist(p)]
    if have:
        unreal.EditorAssetLibrary.sync_browser_to_objects(have[:200])
    return len(have)
