# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — 3D modelden eşya ikonu: her ikonda aynı kamera açısı ve üç noktalı ışık, saydam arka plan.
# Kullanım: blender -b --factory-startup -P blender_icon.py -- --in model.glb --out icon.png --stats s.json
#   [--size 1024] [--angle three_quarter|front|side|top] [--engine auto|eevee|cycles]

import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--in", dest="inp", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--stats", required=True)
ap.add_argument("--size", type=int, default=1024)
ap.add_argument("--angle", default="three_quarter")
ap.add_argument("--engine", default="auto")
ap.add_argument("--turntable", type=int, default=0)  # >0: kare sayısı, 360° dönen MP4 (30 fps)
args = ap.parse_args(argv)

ANGLES = {"three_quarter": (35, 24), "front": (0, 6), "side": (90, 6), "top": (20, 72)}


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


bpy.ops.wm.read_factory_settings(use_empty=True)
ext = os.path.splitext(args.inp)[1].lower()
if ext in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=args.inp)
    drop_gltf_bone_shapes()
elif ext == ".fbx":
    bpy.ops.import_scene.fbx(filepath=args.inp)
elif ext == ".obj":
    bpy.ops.wm.obj_import(filepath=args.inp)
else:
    raise SystemExit(f"Desteklenmeyen model biçimi: {ext}")

scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == "MESH"]
# Unreal çarpışma kutuları (UCX_ / UBX_ / USP_ / UCP_) görünmez ve çerçeveye katılmaz
for o in meshes:
    if o.name.upper().startswith(("UCX_", "UBX_", "USP_", "UCP_")):
        o.hide_render = True
meshes = [o for o in meshes if not o.hide_render]
if not meshes:
    raise SystemExit("Modelde mesh yok")
dg = bpy.context.evaluated_depsgraph_get()
pts = []
for o in meshes:
    ev = o.evaluated_get(dg)
    pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2
radius = max((hi - lo).length / 2, 1e-4)

# Kamera: 85 mm (az bozulma), nesneyi çerçeveye sığdırır
az, el = ANGLES.get(args.angle, ANGLES["three_quarter"])
az, el = math.radians(az), math.radians(el)
d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
cam_data = bpy.data.cameras.new("IconCam")
cam_data.lens = 85
cam_data.sensor_width = 36
fov = 2 * math.atan(18 / 85)
dist = radius / math.sin(fov / 2) * 1.06
cam_data.clip_start = dist * 0.01
cam_data.clip_end = dist * 10
cam = bpy.data.objects.new("IconCam", cam_data)
scene.collection.objects.link(cam)
cam.location = center + d * dist
cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam


def sun(name, direction, strength, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, "SUN")
    ld.energy = strength
    ld.color = color
    ld.angle = math.radians(8)
    ob = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(ob)
    ob.rotation_euler = (-Vector(direction).normalized()).to_track_quat("-Z", "Y").to_euler()


# Üç noktalı ışık (kameraya göre): ana ışık sol üst önden, dolgu sağdan, kontur arkadan
right = d.cross(Vector((0, 0, 1))).normalized()
sun("Key", d * 0.6 - right * 0.7 + Vector((0, 0, 0.9)), 3.2, (1.0, 0.97, 0.92))
sun("Fill", d * 0.8 + right * 0.9 + Vector((0, 0, 0.1)), 1.0, (0.85, 0.9, 1.0))
sun("Rim", -d + Vector((0, 0, 0.7)), 2.6)

world = bpy.data.worlds.new("IconWorld")
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.32, 0.33, 0.36, 1)
    bg.inputs[1].default_value = 0.6
scene.world = world

r = scene.render
r.resolution_x = r.resolution_y = max(64, args.size)
r.resolution_percentage = 100
r.film_transparent = True
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
try:
    scene.view_settings.view_transform = "Standard"
except TypeError:
    pass

TT = max(0, args.turntable)
if TT:
    # Dönen tabla: kamera ve ışıklar modelin merkezindeki boş nesneye bağlanıp 360° döner (ışık kameraya göre sabit)
    pivot = bpy.data.objects.new("TurntablePivot", None)
    scene.collection.objects.link(pivot)
    pivot.location = center
    bpy.context.view_layer.update()  # pivot.matrix_world güncel olmalı
    for o in [cam] + [x for x in scene.objects if x.type == "LIGHT"]:
        o.parent = pivot
        o.matrix_parent_inverse = pivot.matrix_world.inverted()
    scene.frame_start, scene.frame_end = 1, TT
    r.fps = 30
    pivot.rotation_euler = (0, 0, 0)
    pivot.keyframe_insert("rotation_euler", index=2, frame=1)
    # TT+1. kare 360°: 1..TT kareleri kesintisiz döngü olur
    pivot.rotation_euler = (0, 0, math.radians(360))
    pivot.keyframe_insert("rotation_euler", index=2, frame=TT + 1)
    try:
        for fc in pivot.animation_data.action.fcurves:
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"
    except AttributeError:
        # Blender 5: katmanlı eylemler
        for layer in pivot.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for fc in bag.fcurves:
                        for k in fc.keyframe_points:
                            k.interpolation = "LINEAR"
    r.resolution_x = r.resolution_y = max(64, args.size) // 2 * 2
SEQ = TT and args.out.lower().endswith(".png")  # .png: saydam kare dizisi (ad_0001.png …)
if TT and not SEQ:
    r.film_transparent = False
    try:
        r.image_settings.media_type = "VIDEO"
    except (AttributeError, TypeError):
        pass
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    try:
        r.ffmpeg.constant_rate_factor = "HIGH"
    except TypeError:
        pass

engines = {"eevee": ["BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"], "cycles": ["CYCLES"]}
order = engines.get(args.engine, engines["eevee"] + engines["cycles"])
used = None
for eng in order:
    try:
        r.engine = eng
    except TypeError:
        continue
    if eng == "CYCLES":
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    else:
        try:
            scene.eevee.taa_render_samples = 32
        except AttributeError:
            pass
    r.filepath = os.path.splitext(args.out)[0] + "_" if TT else args.out
    try:
        if SEQ:
            bpy.ops.render.render(animation=True)
            first = r.filepath + "%04d.png" % scene.frame_start
            if not os.path.exists(first):
                raise RuntimeError("kare dizisi yazılmadı")
            if os.path.exists(args.out):
                os.remove(args.out)
            import shutil

            shutil.copyfile(first, args.out)
        elif TT:
            bpy.ops.render.render(animation=True)
            # Blender film adına kare aralığı ekleyebilir: üretileni bulup istenen ada taşı
            stem = os.path.basename(r.filepath)
            folder = os.path.dirname(args.out) or "."
            made = sorted((f for f in os.listdir(folder) if f.startswith(stem) and f.lower().endswith((".mp4", ".mkv", ".avi"))), key=lambda f: os.path.getmtime(os.path.join(folder, f)))
            if not made:
                raise RuntimeError("film dosyası yazılmadı")
            if os.path.exists(args.out):
                os.remove(args.out)
            os.replace(os.path.join(folder, made[-1]), args.out)
        else:
            bpy.ops.render.render(write_still=True)
        used = eng
        break
    except RuntimeError as e:
        log(f"{eng} çalışmadı: {e}")
if not used or not os.path.exists(args.out):
    raise SystemExit("İkon render edilemedi")
log(f"{'Dönen tabla: %d kare' % TT if TT else 'İkon'}: {args.size} px, {args.angle}, {used}")
with open(args.stats, "w", encoding="utf-8") as f:
    json.dump({"file": args.out, "engine": used, "radius": radius, "frames": TT}, f)
