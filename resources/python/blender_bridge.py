# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — Blender köprüsü. Arayüzlü Blender'da çalışır (kullanıcının kendi ayarları ve eklentileriyle).
# İlk açılış:     blender -P blender_bridge.py -- --in model.fbx --blend W.blend --glb W.glb [--fbx W.fbx] --marker m.json
#   Sahnedeki nesneler silinir, model içe aktarılır, W.blend olarak kaydedilir.
# Sonraki açılış: blender W.blend -P blender_bridge.py -- --blend W.blend --glb W.glb [--fbx W.fbx] --marker m.json
# Her kaydetmede (Ctrl+S) sahne GLB'ye (istenirse Unreal ayarlarıyla FBX'e de) aktarılır, sonra marker JSON yazılır.
# AssetForge marker dosyasını izler ve düzenlenmiş modeli projeye geri alır.
# Test: -b --factory-startup ile --save-and-quit verilirse içe aktarır, bir kez kaydeder ve çıkar.

import argparse
import json
import os
import sys
import time

import bpy
from bpy.app.handlers import persistent


def drop_gltf_bone_shapes():
    """glTF içe aktarıcısı kemiklerin görünüşü için bir küre (Icosphere, "glTF_not_exported" koleksiyonu) ekler. Modelin
    parçası değildir: kalırsa mesh sayılır, ölçek hesabını bozar (1,78 m karakter 1,14 m çıkıyordu) ve export'a girer."""
    shapes = set()
    for a in bpy.data.objects:
        if a.type == "ARMATURE" and a.pose:
            for pb in a.pose.bones:
                if pb.custom_shape:
                    shapes.add(pb.custom_shape)
                    pb.custom_shape = None
    for c in bpy.data.collections:
        if c.name.startswith("glTF_not_exported"):
            shapes.update(c.objects)
    for o in shapes:
        bpy.data.objects.remove(o, do_unlink=True)
    for c in [c for c in bpy.data.collections if c.name.startswith("glTF_not_exported") and not c.objects]:
        bpy.data.collections.remove(c)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--in", dest="inp", default="")
ap.add_argument("--blend", required=True)
ap.add_argument("--glb", required=True)
ap.add_argument("--fbx", default="")
ap.add_argument("--marker", required=True)
ap.add_argument("--lang", default="en")
ap.add_argument("--save-and-quit", action="store_true")
args = ap.parse_args(argv)

TR = args.lang == "tr"


def t(tr, en):
    return tr if TR else en


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


def same(a, b):
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def import_model(path):
    ext = os.path.splitext(path)[1].lower()
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
        drop_gltf_bone_shapes()
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise SystemExit("unsupported format: " + ext)
    log("imported: " + os.path.basename(path))


def write_atomic(path, fn, ext):
    """Önce geçici dosyaya yazar, sonra yerine taşır: AssetForge yarım dosya okumaz."""
    tmp = os.path.join(os.path.dirname(path), ".forge-tmp" + ext)
    if os.path.exists(tmp):
        os.remove(tmp)
    fn(tmp)
    os.replace(tmp, path)


def export_all():
    # Düzenleme kipindeki değişiklikler mesh verisine işlensin
    for o in bpy.data.objects:
        if o.mode == "EDIT":
            o.update_from_editmode()
    os.makedirs(os.path.dirname(os.path.abspath(args.glb)), exist_ok=True)
    write_atomic(
        args.glb,
        lambda p: bpy.ops.export_scene.gltf(filepath=p, export_format="GLB", use_selection=False, export_apply=True),
        ".glb",
    )
    if args.fbx:
        write_atomic(
            args.fbx,
            lambda p: bpy.ops.export_scene.fbx(
                filepath=p,
                use_selection=False,
                object_types={"MESH", "ARMATURE", "EMPTY"},
                use_mesh_modifiers=True,
                path_mode="COPY",
                embed_textures=True,
                add_leaf_bones=False,
                mesh_smooth_type="FACE",
                apply_scale_options="FBX_SCALE_UNITS",
            ),
            ".fbx",
        )
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    info = {
        "at": int(time.time() * 1000),
        "blend": bpy.data.filepath,
        "glb": os.path.abspath(args.glb),
        "fbx": os.path.abspath(args.fbx) if args.fbx else "",
        "objects": len(meshes),
    }
    tmp = args.marker + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(info, f)
    os.replace(tmp, args.marker)
    log("exported: " + os.path.basename(args.glb) + (" + " + os.path.basename(args.fbx) if args.fbx else ""))


def status(msg, clear_after=0):
    if bpy.app.background:
        return
    try:
        for w in bpy.context.window_manager.windows:
            w.workspace.status_text_set(msg)
    except Exception:
        return
    if clear_after:

        def clear():
            try:
                for w in bpy.context.window_manager.windows:
                    w.workspace.status_text_set(None)
            except Exception:
                pass
            return None

        bpy.app.timers.register(clear, first_interval=clear_after)


busy = [False]


@persistent
def forge_bridge_on_save(*_args):
    # Aynı oturumda başka bir .blend açıldıysa ona dokunma
    if busy[0] or not bpy.data.filepath or not same(bpy.data.filepath, args.blend):
        return
    busy[0] = True
    try:
        export_all()
        status(t("AssetForge'a gönderildi · ", "Sent to AssetForge · ") + time.strftime("%H:%M:%S"), 5)
    except Exception as e:  # dışa aktarma hatası kaydetmeyi bozmasın
        log("export failed: %s" % e)
        status(t("AssetForge'a gönderilemedi: ", "Could not send to AssetForge: ") + str(e), 12)
    finally:
        busy[0] = False


def register():
    hs = bpy.app.handlers.save_post
    for h in list(hs):
        if getattr(h, "__name__", "") == "forge_bridge_on_save":
            hs.remove(h)
    hs.append(forge_bridge_on_save)


def welcome():
    """Arayüz hazır olunca: görünümü modele sığdır, kısa bir bilgi göster."""
    try:
        wm = bpy.context.window_manager
        for w in wm.windows:
            for area in w.screen.areas:
                if area.type != "VIEW_3D":
                    continue
                region = next((r for r in area.regions if r.type == "WINDOW"), None)
                if region:
                    with bpy.context.temp_override(window=w, area=area, region=region):
                        bpy.ops.view3d.view_all()

        def draw(self, _ctx):
            self.layout.label(text=t("Modeli düzenleyin, Ctrl+S ile kaydedin.", "Edit the model, then save with Ctrl+S."))
            self.layout.label(text=t("Her kayıtta AssetForge'a otomatik döner.", "Every save sends it back to AssetForge."))

        wm.popup_menu(draw, title="AssetForge", icon="INFO")
    except Exception as e:
        log("welcome: %s" % e)
    return None


if args.inp:
    import_model(args.inp)
    os.makedirs(os.path.dirname(os.path.abspath(args.blend)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=args.blend, check_existing=False)
    log("saved: " + os.path.basename(args.blend))

# İlk kaydetme yukarıda yapıldı: dinleyici ondan sonra eklenir, böylece açılış tek başına geri gönderim sayılmaz
register()

if args.save_and_quit:
    bpy.ops.wm.save_mainfile()
elif not bpy.app.background:
    bpy.app.timers.register(welcome, first_interval=0.8)
    status(t("AssetForge köprüsü: Ctrl+S kaydeder ve modeli geri gönderir", "AssetForge bridge: Ctrl+S saves and sends the model back"), 10)
