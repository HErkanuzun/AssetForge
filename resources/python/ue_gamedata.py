# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — oyun verisini Unreal'a kurar: her tablo için PrimaryDataAsset tabanlı bir veri sınıfı (Blueprint),
# her satır için bir Data Asset; diyalog metinleri ayrıca yerelleştirilebilir bir StringTable'a yazılır.
# Mesh / ikon / ses sütunları AssetForge'un içe aktardığı asset'lere ad üzerinden bağlanır.
# AssetForge bu dosyanın başına GD değişkenini ekler:
#   GD = {"root": "/Game/AssetForge/Data", "forge_root": "/Game/AssetForge",
#         "tables": [{"key": "items", "class": "BP_AF_ItemData", "folder": "Items", "prefix": "DA_Item_",
#                     "columns": [{"name": "DisplayName", "type": "text"}, ...], "rows": [{"id": "x", "values": {...}}]}],
#         "strings": {"name": "ST_AF_Dialogue", "entries": {"key": "text"}}}
# Sütun türleri: bool, int, float, string, name, text, string[], int[], static_mesh, skeletal_mesh, icon, sound

import json

import unreal

atools = unreal.AssetToolsHelpers.get_asset_tools()
eal = unreal.EditorAssetLibrary
bel = unreal.BlueprintEditorLibrary
reg = unreal.AssetRegistryHelpers.get_asset_registry()
ROOT = GD["root"].rstrip("/")  # noqa: F821 — GD üstte eklenir
FORGE = GD.get("forge_root", "/Game/AssetForge").rstrip("/")  # noqa: F821
result = {"tables": [], "errors": [], "notes": []}

REF_CLASS = {"static_mesh": unreal.StaticMesh, "skeletal_mesh": unreal.SkeletalMesh, "icon": unreal.Texture2D, "sound": unreal.SoundBase}


def pin_type(t):
    arr = t.endswith("[]")
    base = t[:-2] if arr else t
    if base in REF_CLASS:
        pt = bel.get_object_reference_type(REF_CLASS[base].static_class())
    else:
        pt = bel.get_basic_type_by_name({"float": "real"}.get(base, base))
    return bel.get_array_type(pt) if arr else pt


def load_or_create(path, name, cls, factory):
    full = "%s/%s" % (path, name)
    if eal.does_asset_exist(full):
        return eal.load_asset(full), False
    a = atools.create_asset(name, path, cls, factory)
    if a is None:
        raise RuntimeError("oluşturulamadı: " + full)
    return a, True


# İçe aktarılmış asset'ler: ad → nesne yolu (yalnızca AssetForge kökü altında)
_index = None


def index():
    global _index
    if _index is None:
        _index = {}
        flt = unreal.ARFilter(package_paths=[FORGE], recursive_paths=True)
        for ad in reg.get_assets(flt):
            _index.setdefault(str(ad.asset_name), str(ad.package_name) + "." + str(ad.asset_name))
    return _index


def resolve(kind, base):
    """statik: SM_<base> (kit: ilk parça), iskeletli: SK_<base>, ikon: T_<base>_Icon (en büyük) ya da T_<base>, ses: MS_ / S_<base>"""
    if not base:
        return None
    names = index()
    if kind == "static_mesh":
        cands = ["SM_" + base] + sorted(n for n in names if n.startswith("SM_" + base + "_"))
    elif kind == "skeletal_mesh":
        cands = ["SK_" + base]
    elif kind == "icon":
        icons = sorted((n for n in names if n.startswith("T_%s_Icon" % base)), key=lambda n: int(n.rsplit("_", 1)[-1]) if n.rsplit("_", 1)[-1].isdigit() else 0, reverse=True)
        cands = icons + ["T_" + base, "T_%s_BaseColor" % base]
    else:
        cands = ["MS_" + base, "S_" + base, "S_%s_1" % base]
    for c in cands:
        if c in names:
            obj = unreal.load_asset(names[c])
            if obj and isinstance(obj, REF_CLASS[kind]):
                return obj
    return None


def ensure_class(t):
    bp, created = load_or_create(ROOT + "/Classes", t["class"], unreal.Blueprint, factory_for_data_class())
    added = []
    have = set(str(n) for n in bel.list_member_variable_names(bp, False))
    for col in t["columns"]:
        if col["name"] in have:
            continue
        if bel.add_member_variable(bp, col["name"], pin_type(col["type"])):
            added.append(col["name"])
        else:
            result["errors"].append("%s.%s alanı eklenemedi" % (t["class"], col["name"]))
        try:
            bel.set_blueprint_variable_instance_editable(bp, col["name"], True)
        except Exception:  # noqa: BLE001
            pass
    if added or created:
        bel.compile_blueprint(bp)
        eal.save_loaded_asset(bp, False)
    return bp, created, added


def factory_for_data_class():
    f = unreal.BlueprintFactory()
    f.set_editor_property("parent_class", unreal.PrimaryDataAsset)
    return f


def convert(col, v):
    t = col["type"]
    if t in REF_CLASS:
        return resolve(t, v), True
    if t == "text":
        return unreal.Text(str(v)), False
    if t == "int":
        return int(v or 0), False
    if t == "float":
        return float(v or 0), False
    if t == "bool":
        return bool(v), False
    if t == "name":
        return unreal.Name(str(v)), False
    if t == "int[]":
        return [int(x) for x in (v or [])], False
    if t == "string[]":
        return [str(x) for x in (v or [])], False
    return str(v if v is not None else ""), False


for t in GD["tables"]:  # noqa: F821
    info = {"key": t["key"], "class": "%s/Classes/%s" % (ROOT, t["class"]), "created": 0, "updated": 0, "missing_refs": []}
    try:
        bp, created, added = ensure_class(t)
        if created:
            result["notes"].append("veri sınıfı: %s (%d alan)" % (t["class"], len(added)))
        elif added:
            result["notes"].append("%s: yeni alanlar %s" % (t["class"], ", ".join(added)))
        gen = bel.generated_class(bp)
        folder = "%s/%s" % (ROOT, t["folder"])
        for row in t["rows"]:
            name = t["prefix"] + row["id"]
            try:
                fac = unreal.DataAssetFactory()
                try:
                    fac.set_editor_property("data_asset_class", gen)
                except Exception:  # noqa: BLE001
                    pass
                da, new = load_or_create(folder, name, gen, fac)
                for col in t["columns"]:
                    if col["name"] not in row["values"]:
                        continue
                    v, is_ref = convert(col, row["values"][col["name"]])
                    if is_ref and v is None:
                        if row["values"][col["name"]]:
                            info["missing_refs"].append("%s.%s" % (row["id"], col["name"]))
                        continue
                    da.set_editor_property(col["name"], v)
                eal.save_loaded_asset(da, False)
                info["created" if new else "updated"] += 1
            except Exception as e:  # noqa: BLE001
                result["errors"].append("%s/%s: %s" % (t["key"], row["id"], e))
    except Exception as e:  # noqa: BLE001
        result["errors"].append("%s: %s" % (t["key"], e))
    result["tables"].append(info)

st = GD.get("strings")  # noqa: F821
if st and st.get("entries"):
    try:
        table, _ = load_or_create(ROOT, st["name"], unreal.StringTable, unreal.StringTableFactory())
        tid = unreal.StringTableLibrary.get_table_id(table)
        cur = {k: unreal.StringTableLibrary.get_table_entry_source_string(tid, k) for k in unreal.StringTableLibrary.get_keys_from_string_table(tid)}
        cur.update(st["entries"])

        def q(s):
            return '"' + str(s).replace('"', '""') + '"'

        csv = "Key,SourceString\n" + "".join("%s,%s\n" % (q(k), q(v)) for k, v in cur.items())
        unreal.StringTableLibrary.import_table_from_csv_string(tid, csv)
        eal.save_loaded_asset(table, False)
        result["notes"].append("StringTable %s: %d satır" % (st["name"], len(cur)))
    except Exception as e:  # noqa: BLE001
        result["errors"].append("StringTable: %s" % e)

print("FORGE_RESULT " + json.dumps(result))
