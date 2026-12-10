# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — sahneli menü: her menü ekranının çekimi açık seviyede bir CineCameraActor olur (etiket AF.MenuShot.<widget>,
# AF/MenuScene klasörü). Var olan kamera güncellenir, ekranı silinmiş olanınki kaldırılır. Seviye kaydedilmez (geri alınabilir).
# Odaktaki model (MS["centerpiece"]): asset'in Unreal klasöründeki mesh, setteki yerine boyu sığdırılarak konur
# (etiket AF.MenuCenterpiece); model seçilmemişse eskisi kaldırılır.
# AssetForge bu dosyanın başına MS değişkenini ekler (src/main/integrations/ueMenuScene.ts): cams, set, centerpiece, out.

import json
import math

import unreal

eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
result = {"cameras": 0, "created": 0, "updated": 0, "removed": 0, "level": world.get_name() if world else "", "errors": []}

existing = {}
for a in eas.get_all_level_actors():
    for t in a.tags:
        if str(t).startswith("AF.MenuShot."):
            existing[str(t)] = a

keep = set()
with unreal.ScopedEditorTransaction("AssetForge: menu cameras"):
    for c in MS["cams"]:  # noqa: F821 — MS üstte eklenir
        try:
            loc = unreal.Vector(*[float(v) for v in c["loc"]])
            rot = unreal.Rotator(roll=0.0, pitch=float(c["rot"]["pitch"]), yaw=float(c["rot"]["yaw"]))
            a = existing.get(c["tag"])
            if a:
                a.set_actor_location_and_rotation(loc, rot, False, False)
                result["updated"] += 1
            else:
                a = eas.spawn_actor_from_class(unreal.CineCameraActor, loc, rot)
                if not a:
                    raise RuntimeError("kamera eklenemedi")
                result["created"] += 1
            a.set_editor_property("tags", [unreal.Name(c["tag"]), unreal.Name("AF.MenuShot")])
            a.set_actor_label(c["label"])
            a.set_folder_path("AF/MenuScene")
            cc = a.get_cine_camera_component()
            cc.set_editor_property("current_focal_length", float(c["focal"]))
            cc.set_editor_property("current_aperture", float(c["aperture"]))
            fs = cc.get_editor_property("focus_settings")
            fs.set_editor_property("focus_method", unreal.CameraFocusMethod.MANUAL)
            fs.set_editor_property("manual_focus_distance", float(c["focus"]))
            cc.set_editor_property("focus_settings", fs)
            keep.add(c["tag"])
            result["cameras"] += 1
        except Exception as e:  # noqa: BLE001
            result["errors"].append("%s: %s" % (c.get("label"), e))
    for tag, a in existing.items():
        if tag not in keep:
            eas.destroy_actor(a)
            result["removed"] += 1

    # ---- odaktaki model
    CP = MS.get("centerpiece")  # noqa: F821
    TAG_CP = "AF.MenuCenterpiece"
    old_cp = [a for a in eas.get_all_level_actors() if TAG_CP in [str(t) for t in a.tags]]
    result["centerpiece"] = None
    for a in old_cp:
        eas.destroy_actor(a)
    if CP:
        try:
            ar = unreal.AssetRegistryHelpers.get_asset_registry()
            mesh = None
            for folder in CP["folders"]:
                for cls in ("StaticMesh", "SkeletalMesh"):
                    found = ar.get_assets(unreal.ARFilter(package_paths=[folder], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/Engine", cls)]))
                    if found:
                        mesh = found[0].get_asset()
                        break
                if mesh:
                    break
            if not mesh:
                # özel içerik yolu: içerik kökünün altında adıyla
                for cls in ("StaticMesh", "SkeletalMesh"):
                    for d in ar.get_assets(unreal.ARFilter(package_paths=[CP["root"]], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/Engine", cls)])):
                        if str(d.asset_name) in CP["names"]:
                            mesh = d.get_asset()
                            break
                    if mesh:
                        break
            if mesh:
                if isinstance(mesh, unreal.StaticMesh):
                    box = mesh.get_bounding_box()
                    mn, mx = box.min, box.max
                else:
                    bb = mesh.get_bounds()
                    mn, mx = bb.origin - bb.box_extent, bb.origin + bb.box_extent
                size = max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) / 100.0
                target = min(CP["max"], max(CP["min"], size)) if size > 0 else CP["max"]
                k = target / size if size > 0 else 1.0
                rot = unreal.Rotator(roll=0.0, pitch=0.0, yaw=float(CP["yaw"]))
                # tabanın ortası yerine otursun: pivotun tabana göre kayması ölçek ve dönüşle düzeltilir
                # yaw dönüşü (Unreal'da yaw +X'i +Y'ye döndürür)
                ox, oy = (mn.x + mx.x) / 2 * k, (mn.y + mx.y) / 2 * k
                cy, sy = math.cos(math.radians(float(CP["yaw"]))), math.sin(math.radians(float(CP["yaw"])))
                bx, by, bz = [float(v) for v in CP["loc"]]
                loc = unreal.Vector(bx - (ox * cy - oy * sy), by - (ox * sy + oy * cy), bz - mn.z * k)
                a = eas.spawn_actor_from_object(mesh, loc, rot)
                if not a:
                    raise RuntimeError("model eklenemedi")
                a.set_actor_scale3d(unreal.Vector(k, k, k))
                a.set_editor_property("tags", [unreal.Name(TAG_CP)])
                a.set_actor_label("AF_MenuCenterpiece")
                a.set_folder_path("AF/MenuScene")
                result["centerpiece"] = {"asset": mesh.get_path_name().split(".")[0], "status": "updated" if old_cp else "created"}
        except Exception as e:  # noqa: BLE001
            result["errors"].append("centerpiece: %s" % e)

text = json.dumps(result)
try:
    with open(MS["out"], "w", encoding="utf-8") as f:  # noqa: F821
        f.write(text)
except OSError:
    pass
print("FORGE_RESULT " + text)
