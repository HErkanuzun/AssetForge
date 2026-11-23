# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — oynanabilir deneme haritası (dikey dilim): zemin, duvarlar, kapı geçidi, ışık ve gökyüzü, oyuncu başlangıcı,
# gezinme ağı (NavMesh) ve AssetForge'un kurduğu oynanış Blueprint'leri (toplanabilir eşya, kırılabilir obje, kapı, hasar alanı,
# düşman) tek seviyede. World Settings → GameMode = BP_AF_GameMode (UMG kurulduysa: HUD, ana menü, duraklatma).
# Projeye import edilmiş statik mesh'ler sergi sırasına dizilir; sandık / fıçı adlısı kırılabilir objenin, para / iksir
# adlısı toplanabilir eşyanın görünümü olur. Yerleştirilen her aktör "AF_Slice" etiketli ve "AF_Slice" klasöründe:
# yeniden kurulumda yalnız onlar silinip baştan dizilir, haritaya sizin eklediğiniz aktörlere dokunulmaz.
# Açık seviyede kaydedilmemiş değişiklik varsa hiçbir şey yapmaz (çalışmanız kaybolmasın).
# AssetForge bu dosyanın başına SL değişkenini ekler (src/shared/slice.ts → sliceManifest):
#   SL = {"map": "/Game/X/Maps/L_AF_Slice", "content": "/Game/X", "gameplay": "/Game/X/Gameplay", "ui": "/Game/X/UI",
#         "game_mode": "BP_AF_GameMode", "skip": ["/Game/X/Gameplay", ...], "props": 12, "default_map": false, "lang": "tr"}

import json
import os
import re

import unreal

eal = unreal.EditorAssetLibrary
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
ues = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem)

MAP = SL["map"].rstrip("/")  # noqa: F821 — SL üstte eklenir
TAG = "AF_Slice"
EN = SL.get("lang") == "en"  # noqa: F821


def T(tr, en):
    """Sonuç iletileri arayüz dilinde"""
    return en if EN else tr


result = {"map": MAP, "status": "", "actors": {}, "props": [], "game_mode": "", "errors": [], "notes": [], "previous": ""}

CUBE = "/Engine/BasicShapes/Cube"
SPHERE = "/Engine/BasicShapes/Sphere"
CYLINDER = "/Engine/BasicShapes/Cylinder"
GRID = "/Engine/EngineMaterials/WorldGridMaterial"

# Zemin 40 × 24 m; x < 0 başlangıç bölgesi, x = 0 kapılı duvar, x > 0 düşman bölgesi
FLOOR_X, FLOOR_Y = 2000.0, 1200.0
WALL_H = 300.0
GAP = 200.0


def vec(x, y, z):
    return unreal.Vector(float(x), float(y), float(z))


def tag(a, label):
    a.set_actor_label("AF_" + label)
    a.tags = list(a.tags) + [TAG]
    a.set_folder_path(TAG)
    return a


def spawn(cls, label, loc, yaw=0.0):
    a = eas.spawn_actor_from_class(cls, loc, unreal.Rotator(0.0, 0.0, yaw))
    if a is None:
        raise RuntimeError(T("%s eklenemedi", "Could not add %s") % label)
    return tag(a, label)


def block(label, mesh, loc, scale, material=GRID, collision=True):
    """Statik mesh aktörü (zemin, duvar, işaret)"""
    a = spawn(unreal.StaticMeshActor, label, loc)
    c = a.static_mesh_component
    c.set_static_mesh(unreal.load_asset(mesh))
    if material:
        c.set_material(0, unreal.load_asset(material))
    a.set_actor_scale3d(scale)
    if not collision:
        c.set_collision_profile_name("NoCollision")
    return a


def bounds_of(mesh):
    """(kenar uzunluğu en büyük boyut, taban z kayması) — mesh'i yere oturtup hedef boya ölçeklemek için"""
    b = mesh.get_bounds()
    ext = b.box_extent
    size = max(ext.x, ext.y, ext.z) * 2.0
    return size if size > 0.1 else 100.0, b.origin.z - ext.z


def set_mesh(actor, comp_name, mesh, target, scale=None):
    """Blueprint örneğindeki adlı statik mesh bileşenine görünüm verir (örnek üzerinde; Blueprint değişmez)"""
    for c in actor.get_components_by_class(unreal.StaticMeshComponent):
        if c.get_name() == comp_name:
            c.set_static_mesh(mesh)
            size, bottom = bounds_of(mesh)
            s = scale or unreal.Vector(1.0, 1.0, 1.0) * (target / size)
            c.set_relative_scale3d(s)
            c.set_relative_location(vec(0, 0, -bottom * s.z), False, False)
            return True
    return False


def gameplay(name, label, loc, yaw=0.0):
    path = "%s/%s" % (SL["gameplay"].rstrip("/"), name)  # noqa: F821
    if not eal.does_asset_exist(path):
        return None
    bp = unreal.load_asset(path)
    cls = unreal.BlueprintEditorLibrary.generated_class(bp) if bp else None
    if not cls:
        result["errors"].append(T("%s sınıfı yüklenemedi", "Could not load the %s class") % name)
        return None
    a = spawn(cls, label, loc, yaw)
    result["actors"][name] = result["actors"].get(name, 0) + 1
    return a


def find_props():
    """İçerik kökündeki statik mesh'ler (AssetForge'un kendi klasörleri hariç)"""
    skip = [s.rstrip("/") + "/" for s in SL.get("skip", [])]  # noqa: F821
    out = []
    root = SL["content"].rstrip("/")  # noqa: F821
    if not eal.does_directory_exist(root):
        return out
    for p in eal.list_assets(root, recursive=True, include_folder=False):
        p = p.split(".")[0]
        if any(p.startswith(s) for s in skip):
            continue
        d = eal.find_asset_data(p)
        if d and str(d.asset_class_path.asset_name) == "StaticMesh":
            out.append(p)
    return sorted(out)


def write_default_map():
    """Project Settings → Maps & Modes: paketli oyun ve editör bu haritayla açılır (bellekte ve Config/DefaultEngine.ini)"""
    soft = "%s.%s" % (MAP, MAP.split("/")[-1])
    maps = unreal.get_default_object(unreal.GameMapsSettings)
    for prop in ("game_default_map", "editor_startup_map"):
        try:
            maps.set_editor_property(prop, unreal.SoftObjectPath(soft))
        except Exception as e:  # noqa: BLE001
            result["errors"].append("%s: %s" % (prop, e))
    ini = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_config_dir()), "DefaultEngine.ini")
    text = open(ini, encoding="utf-8-sig").read() if os.path.exists(ini) else ""
    section = "[/Script/EngineSettings.GameMapsSettings]"
    lines = {"GameDefaultMap": soft, "EditorStartupMap": soft}
    if section not in text:
        text = text.rstrip("\r\n") + "\r\n\r\n" + section + "\r\n" + "".join("%s=%s\r\n" % kv for kv in lines.items())
    else:
        head, rest = text.split(section, 1)
        nxt = re.search(r"^\[", rest, re.M)
        body, tail = (rest[: nxt.start()], rest[nxt.start():]) if nxt else (rest, "")
        for k, v in lines.items():
            if re.search(r"^%s=.*$" % k, body, re.M):
                body = re.sub(r"^%s=.*$" % k, "%s=%s" % (k, v), body, flags=re.M)
            else:
                body = body.rstrip("\r\n") + "\r\n%s=%s\r\n" % (k, v)
        if tail and not body.endswith("\n\n") and not body.endswith("\r\n\r\n"):
            body += "\r\n"
        text = head + section + body + tail
    with open(ini, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    result["notes"].append(T("Açılış haritası: %s (Project Settings → Maps & Modes)", "Start map: %s (Project Settings → Maps & Modes)") % soft)


def build():
    world = ues.get_editor_world()
    current = world.get_path_name().split(".")[0] if world else ""
    result["previous"] = current
    if les.is_in_play_in_editor():
        raise RuntimeError(T("Oyun (PIE) çalışıyor: önce durdurun", "The game (PIE) is running: stop it first"))
    dirty = [p.get_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_map_packages()]
    if current != MAP and dirty:
        raise RuntimeError(T("Açık seviyede kaydedilmemiş değişiklik var (%s): önce kaydedin", "The open level has unsaved changes (%s): save it first") % ", ".join(dirty))

    if eal.does_asset_exist(MAP):
        if current != MAP and not les.load_level(MAP):
            raise RuntimeError(T("%s açılamadı", "Could not open %s") % MAP)
        gone = 0
        for a in eas.get_all_level_actors():
            if TAG in [str(t) for t in a.tags]:
                eas.destroy_actor(a)
                gone += 1
        result["status"] = "updated"
        if gone:
            result["notes"].append(T("%d eski AF_Slice aktörü kaldırıldı", "Removed %d old AF_Slice actors") % gone)
    else:
        if not les.new_level(MAP):
            raise RuntimeError(T("%s oluşturulamadı", "Could not create %s") % MAP)
        result["status"] = "created"

    # Zemin ve duvarlar
    block("Floor", CUBE, vec(0, 0, -50), vec(FLOOR_X / 50, FLOOR_Y / 50, 1))
    for i, (x, y, sx, sy) in enumerate(
        [(0, FLOOR_Y, FLOOR_X / 50, 0.5), (0, -FLOOR_Y, FLOOR_X / 50, 0.5), (FLOOR_X, 0, 0.5, FLOOR_Y / 50), (-FLOOR_X, 0, 0.5, FLOOR_Y / 50)]
    ):
        block("Wall%d" % (i + 1), CUBE, vec(x, y, WALL_H / 2), vec(sx, sy, WALL_H / 100))
    # Ortadaki duvar: kapı için 2 × GAP genişliğinde geçit (iki parça: y = GAP … FLOOR_Y ve simetriği)
    seg = FLOOR_Y - GAP
    for i, sign in enumerate((1, -1)):
        block("Gate%d" % (i + 1), CUBE, vec(0, sign * (GAP + FLOOR_Y) / 2, WALL_H / 2), vec(0.5, seg / 100, WALL_H / 100))

    # Işık ve gökyüzü (seviyede varsa eklenmez)
    have = {type(a) for a in eas.get_all_level_actors()}
    if unreal.DirectionalLight not in have:
        sun = spawn(unreal.DirectionalLight, "Sun", vec(0, 0, 1000))
        sun.set_actor_rotation(unreal.Rotator(0.0, -50.0, -30.0), False)
        lc = sun.get_component_by_class(unreal.DirectionalLightComponent)
        lc.set_mobility(unreal.ComponentMobility.MOVABLE)
        lc.set_editor_property("atmosphere_sun_light", True)
        lc.set_intensity(8.0)
    if unreal.SkyAtmosphere not in have:
        spawn(unreal.SkyAtmosphere, "Sky", vec(0, 0, 0))
    if unreal.SkyLight not in have:
        sky = spawn(unreal.SkyLight, "SkyLight", vec(0, 0, 500))
        sc = sky.get_component_by_class(unreal.SkyLightComponent)
        sc.set_mobility(unreal.ComponentMobility.MOVABLE)
        sc.set_editor_property("real_time_capture", True)
    if unreal.ExponentialHeightFog not in have:
        spawn(unreal.ExponentialHeightFog, "Fog", vec(0, 0, 0))

    # Oyuncu başlangıcı ve gezinme ağı (düşman devriyesi için)
    spawn(unreal.PlayerStart, "PlayerStart", vec(-FLOOR_X + 300, 0, 100))
    nav = spawn(unreal.NavMeshBoundsVolume, "NavBounds", vec(0, 0, 100))
    nav.set_actor_scale3d(vec(FLOOR_X / 100, FLOOR_Y / 100, 4))

    # İçe aktarılan asset'ler: rol adlarına göre görünüm, kalanı sergi sırasında
    props = find_props()
    crate = next((p for p in props if re.search(r"crate|box|barrel|chest|sand[iı]k|f[iı][cç][iı]|kasa", p.split("/")[-1], re.I)), None)
    loot = next((p for p in props if p != crate and re.search(r"coin|gem|potion|key|loot|alt[iı]n|iksir|anahtar|m[uü]cevher", p.split("/")[-1], re.I)), None)
    shown = [p for p in props if p not in (crate, loot)][: int(SL.get("props", 12))]  # noqa: F821

    # Toplanabilir eşyalar
    loot_mesh = unreal.load_asset(loot or SPHERE)
    for i, y in enumerate((-300, 0, 300)):
        a = gameplay("BP_AF_Pickup", "Pickup%d" % (i + 1), vec(-1200, y, 70))
        if a:
            set_mesh(a, "Mesh", loot_mesh, 45.0)
    # Kırılabilir objeler
    crate_mesh = unreal.load_asset(crate or CUBE)
    for i, y in enumerate((-500, 500)):
        a = gameplay("BP_AF_Breakable", "Breakable%d" % (i + 1), vec(-600, y, 0))
        if a:
            set_mesh(a, "Mesh", crate_mesh, 90.0)
    # Kapı: geçidi kapatan kanat
    door = gameplay("BP_AF_Door", "Door", vec(0, 0, 0))
    if door:
        set_mesh(door, "Door", unreal.load_asset(CUBE), 0, vec(0.2, GAP * 2 / 100 * 0.98, WALL_H / 100 * 0.9))
    # Hasar alanı ve yerdeki işareti
    zone = gameplay("BP_AF_DamageZone", "DamageZone", vec(900, -400, 100))
    if zone:
        block("DamageZoneMark", CUBE, vec(900, -400, 1), vec(4, 4, 0.02), collision=False)
    # Düşman: kapının ardındaki bölgede devriye; görünüm için üstüne silindir (çarpışmasız)
    enemy = gameplay("BP_AF_EnemyBase", "Enemy", vec(1300, 500, 100), 180.0)
    if enemy:
        body = block("EnemyBody", CYLINDER, vec(1300, 500, 100), vec(0.7, 0.7, 1.8), collision=False)
        # hareketli düşmana yalnız hareketli (Movable) bileşen bağlanabilir
        body.static_mesh_component.set_mobility(unreal.ComponentMobility.MOVABLE)
        body.attach_to_actor(enemy, "", unreal.AttachmentRule.KEEP_WORLD, unreal.AttachmentRule.KEEP_WORLD, unreal.AttachmentRule.KEEP_WORLD, False)
    missing = [n for n in ("BP_AF_Pickup", "BP_AF_Breakable", "BP_AF_Door", "BP_AF_DamageZone", "BP_AF_EnemyBase") if n not in result["actors"]]
    if missing:
        result["notes"].append(
            T(
                "Oynanış şablonu yok, yerleştirilmedi: %s (Oyun verisi → Oynanış şablonları → Unreal’da kur)",
                "Gameplay template missing, not placed: %s (Game data → Gameplay templates → Build in Unreal)",
            )
            % ", ".join(missing)
        )

    # Sergi sırası: güney, sonra kuzey duvarı boyunca, yere oturtulmuş (en büyük boyu 3 m'yi aşan küçültülür)
    # ortadaki duvarın (x = 0) önü boş kalır
    slots = [x for x in range(int(-FLOOR_X + 300), int(FLOOR_X - 200), 420) if abs(x) > 250]
    for i, p in enumerate(shown):
        mesh = unreal.load_asset(p)
        if not mesh:
            continue
        size, bottom = bounds_of(mesh)
        s = min(1.0, 300.0 / size)
        x = slots[i % len(slots)]
        y = (-1 if (i // len(slots)) % 2 == 0 else 1) * (FLOOR_Y - 250)
        a = spawn(unreal.StaticMeshActor, "Prop_%s" % p.split("/")[-1], vec(x, y, -bottom * s))
        a.static_mesh_component.set_static_mesh(mesh)
        a.set_actor_scale3d(vec(s, s, s))
        result["props"].append(p)
    if crate:
        result["notes"].append(T("Kırılabilir obje görünümü: %s", "Breakable object look: %s") % crate)
    if loot:
        result["notes"].append(T("Toplanabilir eşya görünümü: %s", "Pickup look: %s") % loot)

    # GameMode: UMG kurulduysa BP_AF_GameMode (HUD + menüler)
    gm_path = "%s/%s" % (SL["ui"].rstrip("/"), SL.get("game_mode") or "BP_AF_GameMode")  # noqa: F821
    ws = ues.get_editor_world().get_world_settings()
    if eal.does_asset_exist(gm_path):
        gm = unreal.BlueprintEditorLibrary.generated_class(unreal.load_asset(gm_path))
        ws.set_editor_property("default_game_mode", gm)
        result["game_mode"] = gm.get_path_name()
    else:
        result["notes"].append(
            T(
                "BP_AF_GameMode yok: projenin varsayılan GameMode'u kullanılır (Tasarım → Arayüz → Unreal’da kur ile HUD ve menüler gelir)",
                "No BP_AF_GameMode: the project's default GameMode is used (Design → UI → Build in Unreal adds the HUD and menus)",
            )
        )

    if SL.get("default_map"):  # noqa: F821
        write_default_map()
    if not les.save_current_level():
        result["errors"].append(T("Seviye kaydedilemedi", "Could not save the level"))


try:
    build()
except Exception as e:  # noqa: BLE001
    result["errors"].append(str(e))

print("FORGE_RESULT " + json.dumps(result))
