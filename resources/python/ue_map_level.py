# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — Harita Masası: haritanın kurulacağı seviye. LV["action"]:
#   status  açık seviyeyi anlatır, hiçbir şeyi değiştirmez
#   own     haritanın kendi seviyesini açar; yoksa World Partition seviyesi olarak oluşturur (ışık ve gökyüzüyle).
#           Açık seviyede kaydedilmemiş değişiklik varsa dokunmaz: motor seviyeyi sormadan kapatır, değişiklik kaybolur.
#   here    açık seviyeye kurulacak: yalnız AssetForge'un yüklenmemiş aktörlerini yükler
#   save    açık seviyenin (aktör dosyalarıyla) kaydedilmemiş paketlerini kaydeder
#   remove  haritayı (AF.Map=<id>) açık seviyeden kaldırır
# AssetForge bu dosyanın başına LV değişkenini ekler: {action, map, own, sizeCm, heightCm}

import json

import unreal

P = LV  # noqa: F821 — LV üstte eklenir
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
ues = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)
EAL = unreal.EditorAssetLibrary
SAVING = unreal.EditorLoadingAndSavingUtils
PREFIX = "AF.Map="


def map_of(actor):
    for t in actor.tags:
        if str(t).startswith(PREFIX):
            return str(t)[len(PREFIX) :]
    return ""


def level_path():
    w = ues.get_editor_world()
    return w.get_path_name().split(".")[0] if w else ""


def dirty_maps():
    return [p for p in SAVING.get_dirty_map_packages() if p]


def state():
    """Açık seviye. maps: içindeki haritalar, overlap: bu haritanın kurulacağı yerde (sıfır noktasında) duranlar"""
    half = float(P.get("sizeCm") or 0) / 2
    acts = eas.get_all_level_actors()
    maps, overlap = set(), set()
    for a in acts:
        m = map_of(a)
        if not m:
            continue
        maps.add(m)
        p = a.get_actor_location()
        if abs(p.x) <= half and abs(p.y) <= half:
            overlap.add(m)
    path = level_path()
    return {
        "level": path,
        "name": path.rsplit("/", 1)[-1],
        "actors": len(acts),
        "unsaved": len(dirty_maps()) > 0,
        "playing": bool(les.is_in_play_in_editor()),
        "maps": sorted(maps),
        "overlap": sorted(overlap),
        "ownExists": bool(P.get("own")) and bool(EAL.does_asset_exist(P["own"])),
    }


def load_ours():
    """World Partition: yüklenmemiş bölgelerdeki AssetForge aktörleri de bulunsun, yoksa harita ikinci kez kurulur"""
    lib = getattr(unreal, "WorldPartitionBlueprintLibrary", None)
    try:
        descs = lib.get_actor_descs() or []
        ids = [d.guid for d in descs if str(d.label).startswith("AF_") or "Landscape" in str(d.name)]
        if ids:
            lib.load_actors(ids)
    except Exception:  # noqa: BLE001 — World Partition olmayan seviye
        pass


def light():
    """Yeni seviye karanlık açılmasın. Etiketlenmez: sonraki gönderimler ışık ayarına dokunmaz"""

    def spawn(cls, label, z):
        a = eas.spawn_actor_from_class(cls, unreal.Vector(0, 0, z))
        a.set_actor_label(label)
        a.set_folder_path(unreal.Name("Lighting"))
        return a

    sun = spawn(unreal.DirectionalLight, "Sun", 50000)
    sun.set_actor_rotation(unreal.Rotator(0.0, -40.0, 40.0), False)
    c = sun.get_component_by_class(unreal.DirectionalLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    c.set_editor_property("atmosphere_sun_light", True)
    c.set_intensity(8.0)
    spawn(unreal.SkyAtmosphere, "SkyAtmosphere", 0)
    c = spawn(unreal.SkyLight, "SkyLight", 60000).get_component_by_class(unreal.SkyLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    c.set_editor_property("real_time_capture", True)
    spawn(unreal.ExponentialHeightFog, "HeightFog", 0)
    # Bakış: haritanın köşesine yukarıdan (varsayılan bakış arazinin altında kalır)
    half = float(P["sizeCm"]) / 2
    up = float(P.get("heightCm") or 0) + half * 0.45
    ues.set_level_viewport_camera_info(unreal.Vector(-half * 0.9, -half * 0.9, up), unreal.Rotator(0.0, -25.0, 45.0))


def own():
    path = P["own"]
    if level_path() == path:
        load_ours()
        return "open"
    if dirty_maps():
        return "unsaved"
    if EAL.does_asset_exist(path):
        if not les.load_level(path):
            raise RuntimeError("load_level " + path)
        load_ours()
        return "loaded"
    if not les.new_level(path, True):
        raise RuntimeError("new_level " + path)
    light()
    return "created"


def save():
    path = level_path()
    rel = path.split("/", 2)
    ext = ["/%s/__External%s__/%s/" % (rel[1], k, rel[2]) for k in ("Actors", "Objects")] if len(rel) > 2 else []
    todo = [p for p in dirty_maps() if p.get_name() == path or any(p.get_name().startswith(x) for x in ext)]
    return bool(SAVING.save_packages(todo, True)) if todo else True


def remove():
    load_ours()
    gone = 0
    lands = []
    for a in eas.get_all_level_actors():
        if map_of(a) != P["map"]:
            continue
        if isinstance(a, unreal.LandscapeProxy):
            lands.append(a)
        elif eas.destroy_actor(a):
            gone += 1
    for a in lands:
        # Akış parçalarıyla birlikte: 5.9 motorun kendisi, 5.8 AssetForge Editor Helper
        native = getattr(unreal, "LandscapeEditorSubsystem", None)
        native = unreal.get_editor_subsystem(native) if native else None
        if native is not None and hasattr(native, "delete_landscape"):
            native.delete_landscape(a)
        elif hasattr(unreal, "AFLandscapeLibrary") and hasattr(unreal.AFLandscapeLibrary, "delete_landscape"):
            unreal.AFLandscapeLibrary.delete_landscape(a)
        else:
            eas.destroy_actor(a)
        gone += 1
    return gone


act = P["action"]
extra = {}
if act != "status" and les.is_in_play_in_editor():
    extra["result"] = "playing"
elif act == "own":
    extra["result"] = own()
elif act == "here":
    load_ours()
elif act == "save":
    extra["saved"] = save()
elif act == "remove":
    extra["removed"] = remove()
print("FORGE_RESULT " + json.dumps(dict(state(), **extra)))
