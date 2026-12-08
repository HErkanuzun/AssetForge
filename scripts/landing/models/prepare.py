# SPDX-License-Identifier: AGPL-3.0-only
# Sitenin kalite skalası için vitrin modellerini hazırlar (elle, bir kez çalıştırılır; çıktı depoya girer).
# Kaynak: AssetForge'un ürettiği GLB (ör. Meshy → output/<asset>/<iş>/gen/<ad>.glb).
# Çıktı: tek GLB, üç ağ (real / mid / low) ve ortak bir PBR malzeme; dokular 1024 px JPEG.
#   real = kaynak (en çok --real üçgen), normal haritası için kaynağın normalleri korunur
#   mid  = --mid üçgene indirgenir, açıya göre yumuşatılır (normal haritasız orta kalite)
#   low  = voksel remesh + --low üçgene indirgeme (site yüz renklerini orta ağın dokusundan örnekler: low poly görünüm)
# Model tabanı y = 0'a, ortası eksene oturur ve en uzun kenarı 1 birim olur.
#
#   blender -b --factory-startup -P scripts/landing/models/prepare.py -- <kaynak.glb> <çıktı.glb> [--real 40000] [--mid 3000] [--low 500] [--tex 1024]
import math
import sys

import bpy
import mathutils

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
opt = {'real': 40000, 'mid': 3000, 'low': 500, 'tex': 1024, 'yaw': 0.0}
i = 2
while i < len(argv):
    k = argv[i].lstrip('-')
    opt[k] = float(argv[i + 1]) if k == 'yaw' else int(argv[i + 1])
    i += 2

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects:
    o.select_set(o in meshes)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
# ebeveynlerden kurtar ve dönüşümleri uygula
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ortala, tabanı sıfıra indir, en uzun kenarı 1 yap (Blender Z yukarı)
vs = [v.co for v in obj.data.vertices]
lo = mathutils.Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
hi = mathutils.Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
size = max(hi - lo)
shift = mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
M = mathutils.Matrix.Rotation(math.radians(opt['yaw']), 4, 'Z') @ mathutils.Matrix.Scale(1 / size, 4) @ mathutils.Matrix.Translation(-shift)
obj.data.transform(M)
obj.data.update()


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def level(name, target, keep_normals, planar=False):
    o = obj.copy()
    o.data = obj.data.copy()
    o.data.name = name
    o.name = name
    bpy.context.scene.collection.objects.link(o)
    for x in bpy.context.scene.objects:
        x.select_set(x == o)
    bpy.context.view_layer.objects.active = o
    n = tris(o)
    if target and n > target:
        keep_normals = False
        if planar:
            # low poly: önce voksel remesh (kapalı, delik yok; ince parçalar dolar), sonra indir. UV kalmaz:
            # site yüz renklerini en yakın ayrıntılı köşeden okur.
            m = o.modifiers.new('remesh', 'REMESH')
            m.mode = 'VOXEL'
            m.voxel_size = 1 / 70
            bpy.ops.object.modifier_apply(modifier=m.name)
            m = o.modifiers.new('tri', 'TRIANGULATE')
            bpy.ops.object.modifier_apply(modifier=m.name)
            n = tris(o)
        if n > target:
            m = o.modifiers.new('dec', 'DECIMATE')
            m.decimate_type = 'COLLAPSE'
            m.ratio = target / n
            m.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=m.name)
    if not keep_normals:
        if o.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    print(f'[prepare] {name}: {n} → {tris(o)} üçgen')
    return o


real = level('real', opt['real'], True)
mid = level('mid', opt['mid'], False)
low = level('low', opt['low'], False, planar=True)
bpy.data.objects.remove(obj)

for img in bpy.data.images:
    if img.size[0] > opt['tex'] or img.size[1] > opt['tex']:
        img.scale(opt['tex'], opt['tex'])

for x in bpy.context.scene.objects:
    x.select_set(x in (real, mid, low))
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_tangents=False,
    export_materials='EXPORT',
    export_image_format='JPEG',
    export_jpeg_quality=88,
    export_image_quality=88,
    export_yup=True,
    export_draco_mesh_compression_enable=False,
    export_animations=False,
)
print('[prepare] yazıldı:', out)
