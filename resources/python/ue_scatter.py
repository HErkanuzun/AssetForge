# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — bölge dağıtımı: açık seviyeye arazi mesh'ini (yoksa) ve her katman için örneklenmiş statik mesh
# (HISM) bileşenleri olan bir aktör koyar. Noktalar araziye ışınla oturtulur, eğim yeniden denetlenir.
# Tek geri alma adımı (Ctrl+Z); seviyeyi kaydetmez.
# AssetForge bu dosyanın başına SC değişkenini ekler:
#   SC = {"region": "r1", "label": "AF_Dagitim_Col", "terrain": "/Game/.../SM_X" | "", "rebuild": true,
#         "layers": [{"mesh": "/Game/.../SM_Rock", "slope_max": 55, "align": true, "points": [[x, y, z, yaw, s], ...]}]}

import json
import math

import unreal

result = {"actor": "", "terrain": "", "layers": [], "materials": [], "errors": [], "notes": []}
TAG = "AFScatter:" + SC["region"]  # noqa: F821 — SC üstte eklenir
TTAG = "AFTerrain:" + SC["region"]  # noqa: F821
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
TRACE = getattr(unreal.TraceTypeQuery, "ECC_VISIBILITY", None) or unreal.TraceTypeQuery.TRACE_TYPE_QUERY1


def tagged(tag):
    return [a for a in actors.get_all_level_actors() if tag in [str(t) for t in a.tags]]


def add_hism(actor, name):
    sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    root = sds.k2_gather_subobject_data_for_instance(actor)[0]
    params = unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.HierarchicalInstancedStaticMeshComponent, blueprint_context=None)
    handle, fail = sds.add_new_subobject(params)
    if not fail.is_empty():
        raise RuntimeError(str(fail))
    sds.rename_subobject(handle, unreal.Text(name))
    data = unreal.SubobjectDataBlueprintFunctionLibrary.get_data(handle)
    return unreal.SubobjectDataBlueprintFunctionLibrary.get_object(data)


def trace(x, y, z):
    """Araziye yukarıdan ışın: (konum, normal) ya da None"""
    start = unreal.Vector(x, y, z + 100000)
    end = unreal.Vector(x, y, z - 100000)
    hit = unreal.SystemLibrary.line_trace_single(world, start, end, TRACE, True, [], unreal.DrawDebugTrace.NONE, True)
    if hit is None:
        return None
    t = hit.to_tuple()
    if not t[0]:  # blocking_hit
        return None
    return t[4], t[7]  # location, impact_normal


def ensure_ism_usage(mesh):
    """Örneklenmiş mesh'in materyallerinde "Used with Instanced Static Meshes" açık ve kayıtlı olmalı; değilse paketli
    oyunda bu mesh'ler varsayılan materyalle görünür. Bayrak açılır; editör bileşeni çizerken materyali sonradan da
    kirletebildiği için paket yolları sonuca yazılır, AssetForge kısa süre sonra kaydedilmemiş kalanları kaydeder."""
    for i in range(max(1, len(mesh.get_editor_property("static_materials") or []))):
        mat = mesh.get_material(i)
        if mat is None:
            continue
        base = mat.get_base_material()
        if base is not None and base.get_path_name().startswith("/Game/"):
            try:
                unreal.MaterialEditingLibrary.set_material_usage(base, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)
            except Exception as e:  # noqa: BLE001
                result["notes"].append("! %s: örneklenmiş mesh kullanımı açılamadı (%s)" % (base.get_name(), e))
        for m in (base, mat):
            pkg = m.get_path_name().split(".")[0] if m is not None else ""
            if pkg.startswith("/Game/") and pkg not in result["materials"]:
                result["materials"].append(pkg)


def rot_for(normal, yaw, align):
    if not align or normal is None:
        return unreal.Rotator(0, 0, yaw)
    # Normal yönünde dik: pitch / roll eğimden, yaw rastgele
    pitch = math.degrees(math.atan2(normal.x, normal.z))
    roll = -math.degrees(math.atan2(normal.y, normal.z))
    return unreal.Rotator(roll, pitch, yaw)


with unreal.ScopedEditorTransaction("AssetForge dağıtım"):
    try:
        if SC.get("rebuild", True):  # noqa: F821
            for a in tagged(TAG):
                actors.destroy_actor(a)
        terrain_path = SC.get("terrain") or ""  # noqa: F821
        if terrain_path and not tagged(TTAG):
            mesh = unreal.EditorAssetLibrary.load_asset(terrain_path)
            if mesh:
                t = actors.spawn_actor_from_object(mesh, unreal.Vector(0, 0, 0))
                t.set_actor_label(SC["label"] + "_Arazi")  # noqa: F821
                t.tags = list(t.tags) + [unreal.Name(TTAG)]
                result["terrain"] = t.get_actor_label()
                result["notes"].append("arazi seviyeye kondu (orijin)")
            else:
                result["errors"].append("arazi mesh'i bulunamadı: " + terrain_path)
        holder = actors.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0))
        holder.set_actor_label(SC["label"])  # noqa: F821
        holder.tags = [unreal.Name(TAG)]
        result["actor"] = holder.get_actor_label()
        for i, layer in enumerate(SC["layers"]):  # noqa: F821
            mesh = unreal.EditorAssetLibrary.load_asset(layer["mesh"])
            info = {"mesh": layer["mesh"], "placed": 0, "rejected": 0, "missing": mesh is None}
            result["layers"].append(info)
            if mesh is None:
                continue
            comp = add_hism(holder, "L%d_%s" % (i, mesh.get_name()))
            comp.set_static_mesh(mesh)
            comp.set_editor_property("mobility", unreal.ComponentMobility.STATIC)
            cos_max = math.cos(math.radians(layer.get("slope_max", 90)))
            xforms = []
            for x, y, z, yaw, s in layer["points"]:
                hit = trace(x, y, z)
                if hit:
                    loc, n = hit
                    if n.z < cos_max:
                        info["rejected"] += 1
                        continue
                    loc = unreal.Vector(loc.x, loc.y, loc.z - layer.get("sink_cm", 0) * s)
                else:
                    n = None
                    loc = unreal.Vector(x, y, z)
                xforms.append(unreal.Transform(loc, rot_for(n, yaw, layer.get("align", False)), unreal.Vector(s, s, s)))
            if xforms:
                comp.add_instances(xforms, False, True)
            info["placed"] = len(xforms)
            ensure_ism_usage(mesh)
    except Exception as e:  # noqa: BLE001
        result["errors"].append(str(e))

print("FORGE_RESULT " + json.dumps(result))
