# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — oyuncu verisi bileşeni BP_AF_PlayerStats (ActorComponent). ue_gameplay.py ve ue_umg.py'nin başına eklenir.
# Yalnızca değişken taşır: her çubuk değeri Ad + MaxAd (float, 100), her sayaç Ad (int, 0); ayrıca Dead (bool, iç durum).
# BP_AF_HUD oyun başlarken (ve oyuncu yeniden doğunca) bileşeni oyuncunun piyonuna ekler; hasar alanı ve düşman Health'i
# düşürür, toplanan eşya Score'u artırır, HUD widget'ları çubukları / metinleri bu değerlerden günceller.
# Var olan bileşene dokunulmaz, yalnızca eksik değişkenler eklenir (sizin eklediğiniz değişkenler ve mantık kalır).

import unreal

STATS_BASE = [("Health", "bar"), ("Score", "count")]


def stats_class_path(path):
    name = path.rsplit("/", 1)[1]
    return "%s.%s_C" % (path, name)


def ensure_player_stats(path, extra=(), notes=None):
    """path: /Game/.../BP_AF_PlayerStats; extra: [(ad, "bar" | "count")]. Döner: {"path", "status", "added"}"""
    eal = unreal.EditorAssetLibrary
    bel = unreal.BlueprintEditorLibrary
    want = []
    seen = set()
    for name, kind in list(STATS_BASE) + [tuple(x) for x in extra]:
        if name.lower() in seen:
            continue
        seen.add(name.lower())
        if kind == "bar":
            want += [(name, "real", 100.0, True), ("Max" + name, "real", 100.0, True)]
        else:
            want.append((name, "int", 0, True))
    want.append(("Dead", "bool", False, False))
    status = "exists"
    if eal.does_asset_exist(path):
        bp = unreal.load_asset(path)
    else:
        folder, name = path.rsplit("/", 1)
        f = unreal.BlueprintFactory()
        f.set_editor_property("parent_class", unreal.ActorComponent)
        bp = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, unreal.Blueprint, f)
        if not bp:
            raise RuntimeError("BP_AF_PlayerStats oluşturulamadı: " + path)
        status = "created"
    cdo = unreal.get_default_object(bel.generated_class(bp))

    def has(v):
        try:
            cdo.get_editor_property(v)
            return True
        except Exception:  # noqa: BLE001
            return False

    added = []
    for vname, vtype, default, editable in want:
        if has(vname):
            continue
        if not bel.add_member_variable(bp, vname, bel.get_basic_type_by_name(vtype)):
            if notes is not None:
                notes.append("BP_AF_PlayerStats.%s eklenemedi" % vname)
            continue
        bel.set_blueprint_variable_instance_editable(bp, vname, editable)
        added.append((vname, default))
    if added:
        bel.compile_blueprint(bp)
        cdo = unreal.get_default_object(bel.generated_class(bp))
        for vname, default in added:
            try:
                cdo.set_editor_property(vname, default)
            except Exception as e:  # noqa: BLE001
                if notes is not None:
                    notes.append("BP_AF_PlayerStats.%s varsayılanı: %s" % (vname, e))
        bel.compile_blueprint(bp)
        eal.save_loaded_asset(bp, False)
    if status == "exists" and added:
        status = "updated"
    return {"path": path, "status": status, "added": [a[0] for a in added], "compile": str(bp.get_editor_property("status"))}
