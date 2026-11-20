# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — ızgaraya oturan modüler yapı kiti (duvar, kapılı / pencereli duvar, zemin, sütun, merdiven).
# Parçalar kutulardan kurulur: pivot ızgara köşesinde (duvar X boyunca uzanır, zemin +X +Y), UV dünya
# koordinatından (yan yana dizilen modüllerde doku kesintisiz), her parçanın UCX çarpışması kendi kutuları.
# Kullanım: blender -b --factory-startup -P blender_kit.py -- --out-dir DIR --name SM_Base --stats s.json
#   [--module 4] [--height 3] [--thickness 0.2] [--pieces wall,wall_door,...] [--tile 2] [--bevel 0]

import argparse
import json
import os
import sys

import bmesh
import bpy


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out-dir", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--stats", required=True)
ap.add_argument("--module", type=float, default=4.0)
ap.add_argument("--height", type=float, default=3.0)
ap.add_argument("--thickness", type=float, default=0.2)
ap.add_argument("--pieces", default="wall,wall_half,wall_door,wall_window,floor,pillar,stairs")
ap.add_argument("--tile", type=float, default=2.0)  # bir doku tekrarı kaç metre
ap.add_argument("--bevel", type=float, default=0.0)
args = ap.parse_args(argv)
os.makedirs(args.out_dir, exist_ok=True)

M, H, T = max(0.5, args.module), max(1.0, args.height), max(0.02, args.thickness)
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("M_Kit")


def box(x0, x1, y0, y1, z0, z1):
    return (min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1))


def wall_boxes(width, openings=()):
    """Duvar: X [0, width], kalınlık Y'de ortalı. openings: (x0, x1, z0, z1) boşlukları (kapı / pencere)"""
    y0, y1 = -T / 2, T / 2
    if not openings:
        return [box(0, width, y0, y1, 0, H)]
    out = []
    x = 0.0
    for ox0, ox1, oz0, oz1 in sorted(openings):
        if ox0 > x:
            out.append(box(x, ox0, y0, y1, 0, H))
        if oz0 > 0:
            out.append(box(ox0, ox1, y0, y1, 0, oz0))
        if oz1 < H:
            out.append(box(ox0, ox1, y0, y1, oz1, H))
        x = ox1
    if x < width:
        out.append(box(x, width, y0, y1, 0, H))
    return out


def stairs_boxes(steps):
    rise, run, width = H / steps, M / steps, M / 2
    return [box(i * run, (i + 1) * run, 0, width, 0, (i + 1) * rise) for i in range(steps)]


def pieces():
    dw, dh = min(1.2, M * 0.4), min(2.2, H - 0.3)
    ww, sill, wtop = min(1.4, M * 0.4), min(0.9, H * 0.3), min(2.1, H - 0.3)
    steps = max(3, round(H / 0.2))
    return {
        "wall": (wall_boxes(M), None),
        "wall_half": (wall_boxes(M / 2), None),
        "wall_door": (wall_boxes(M, [((M - dw) / 2, (M + dw) / 2, 0, dh)]), None),
        "wall_window": (wall_boxes(M, [((M - ww) / 2, (M + ww) / 2, sill, wtop)]), None),
        "floor": ([box(0, M, 0, M, -0.2, 0)], None),
        "pillar": ([box(-0.2, 0.2, -0.2, 0.2, 0, H + 0.1)], None),
        # Merdiven: basamaklar görsel, çarpışma rampa (karakter takılmadan çıkar)
        "stairs": (stairs_boxes(steps), "ramp"),
    }


def add_box(bm, b):
    x0, x1, y0, y1, z0, z1 = b
    v = [bm.verts.new(p) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        bm.faces.new([v[i] for i in f])


def world_uv(bm):
    """Baskın eksene göre düz izdüşüm; 1 doku tekrarı = --tile metre"""
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for lp in f.loops:
            c = lp.vert.co
            u, v = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[ax]
            if (ax == 0 and n.x < 0) or (ax == 1 and n.y > 0):
                u = -u
            lp[uv].uv = (u / args.tile, v / args.tile)


def make_object(name, boxes):
    bm = bmesh.new()
    for b in boxes:
        add_box(bm, b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if args.bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=args.bevel, segments=1, affect="EDGES")
    world_uv(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def make_ucx(name, idx, verts):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in verts]
    bmesh.ops.convex_hull(bm, input=vs)
    me = bpy.data.meshes.new("UCX_%s_%02d" % (name, idx))
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def corners(b):
    x0, x1, y0, y1, z0, z1 = b
    return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]


wanted = [p.strip() for p in args.pieces.split(",") if p.strip()]
defs = pieces()
parts = []
for key in wanted:
    if key not in defs:
        log("bilinmeyen parça atlandı: " + key)
        continue
    boxes, coll = defs[key]
    name = "%s_%s" % (args.name, "".join(w.capitalize() for w in key.split("_")))
    ob = make_object(name, boxes)
    ucx = []
    if coll == "ramp":
        width = M / 2
        ucx.append(make_ucx(name, 0, [(0, 0, 0), (M, 0, 0), (M, width, 0), (0, width, 0), (M, 0, H), (M, width, H)]))
    else:
        for i, b in enumerate(boxes):
            ucx.append(make_ucx(name, i, corners(b)))
    bpy.ops.object.select_all(action="DESELECT")
    for o in [ob] + ucx:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob
    out = os.path.join(args.out_dir, name + ".fbx")
    bpy.ops.export_scene.fbx(filepath=out, use_selection=True, add_leaf_bones=False, mesh_smooth_type="FACE", apply_scale_options="FBX_SCALE_UNITS")
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    parts.append({"key": key, "name": name, "file": out, "tris": tris, "collision": len(ucx)})

log("Modüler kit: %d parça, %g m modül, %g m yükseklik" % (len(parts), M, H))
with open(args.stats, "w", encoding="utf-8") as f:
    json.dump({"parts": parts, "module": M, "height": H, "thickness": T}, f)
