# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — sahneli menü: her menü ekranının çekimi açık seviyede bir CineCameraActor olur (etiket AF.MenuShot.<widget>,
# AF/MenuScene klasörü). Var olan kamera güncellenir, ekranı silinmiş olanınki kaldırılır. Seviye kaydedilmez (geri alınabilir).
# AssetForge bu dosyanın başına MS değişkenini ekler (src/main/integrations/ueMenuScene.ts): cams, set, out.

import json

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

text = json.dumps(result)
try:
    with open(MS["out"], "w", encoding="utf-8") as f:  # noqa: F821
        f.write(text)
except OSError:
    pass
print("FORGE_RESULT " + text)
