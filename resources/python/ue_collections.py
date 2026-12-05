# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge koleksiyonları: içe aktarılan asset'ler Content Browser'ın Collections panelinde
#   AssetForge → <Proje> → <Proje>_Props / _Characters / _Audio_SFX …
# zincirine eklenir; klasörü bilmeden türüne göre bulunur. Koleksiyonlar yereldir (Saved/Collections, bu bilgisayar),
# projenin Content klasörüne ve kaynak denetimine dosya eklemez. Var olan koleksiyonun rengi değiştirilmez.
# ue_import.py ve "Koleksiyonları güncelle" betiği bu dosyayı başlarına ekler.
import unreal


def forge_collect(plan, paths):
    """plan = {"share": "local", "chain": [{"name": str, "color": [r, g, b] | None}, ...]}; paths = nesne yolları.
    Zinciri kurar (yoksa oluşturur, ebeveynine bağlar), yolları son koleksiyona ekler; eklenen sayısını döndürür."""
    sub = unreal.get_editor_subsystem(unreal.CollectionManagerSubsystem)
    st = unreal.CollectionShareType
    share = {"local": st.LOCAL, "private": st.PRIVATE, "shared": st.SHARED}.get(plan.get("share") or "local", st.LOCAL)
    src = unreal.CollectionContainerSource()
    parent = None
    ref = None
    for link in plan.get("chain") or []:
        name = str(link["name"])
        ref = unreal.Collection()
        ref.set_editor_property("name", name)
        ref.set_editor_property("share_type", share)
        if not sub.collection_exists(src, name, share):
            sub.create_collection(src, name, share)
            c = link.get("color")
            if c:
                sub.set_collection_color(ref, unreal.LinearColor(float(c[0]), float(c[1]), float(c[2]), 1.0))
            if parent is not None:
                sub.reparent_collection(ref, parent)
        parent = ref
    if ref is None:
        return 0
    have = set()
    for d in sub.get_assets_in_collection(ref) or []:
        have.add(str(d.package_name))
    added = 0
    for p in dict.fromkeys(paths):
        p = str(p)
        if not p or p.split(".")[0] in have:
            continue
        if "." not in p.rsplit("/", 1)[-1]:
            p = p + "." + p.rsplit("/", 1)[-1]
        if sub.add_asset_to_collection(ref, unreal.SoftObjectPath(p)):
            added += 1
            have.add(p.split(".")[0])
    return added
