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
args = ap.parse_args(argv)

ANGLES = {"three_quarter": (35, 24), "front": (0, 6), "side": (90, 6), "top": (20, 72)}

bpy.ops.wm.read_factory_settings(use_empty=True)
ext = os.path.splitext(args.inp)[1].lower()
if ext in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=args.inp)
elif ext == ".fbx":
    bpy.ops.import_scene.fbx(filepath=args.inp)
elif ext == ".obj":
    bpy.ops.wm.obj_import(filepath=args.inp)
else:
    raise SystemExit(f"Desteklenmeyen model biçimi: {ext}")

scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == "MESH"]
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
    r.filepath = args.out
    try:
        bpy.ops.render.render(write_still=True)
        used = eng
        break
    except RuntimeError as e:
        log(f"{eng} çalışmadı: {e}")
if not used or not os.path.exists(args.out):
    raise SystemExit("İkon render edilemedi")
log(f"İkon: {args.size} px, {args.angle}, {used}")
with open(args.stats, "w", encoding="utf-8") as f:
    json.dump({"file": args.out, "engine": used, "radius": radius}, f)
