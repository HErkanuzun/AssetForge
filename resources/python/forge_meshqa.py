# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — mesh kalite ölçümü ve dışbükey çarpışma parçaları (Blender içinde çalışır).
#
# mesh_quality(meshes, tex_res) → UV kaplama/çakışma, texel yoğunluğu, açık ve manifold olmayan kenarlar
# make_ucx(scene, obj, name, max_hulls) → UCX_<name>_NN objeleri (Unreal'ın FBX çarpışma adlandırması)

import bmesh
import bpy
import numpy as np

UV_GRID = 256


def _triangles(meshes):
    """Dünya koordinatında üçgenler ve (varsa) UV'leri: (N,3,3), (N,3,2) | None"""
    world, uvs = [], []
    has_uv = True
    for o in meshes:
        me = o.data
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        if not n:
            continue
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        mw = np.array(o.matrix_world, dtype=np.float64)
        co = co @ mw[:3, :3].T + mw[:3, 3]
        tv = np.empty(n * 3, dtype=np.int64)
        me.loop_triangles.foreach_get("vertices", tv)
        world.append(co[tv.reshape(-1, 3)])
        if me.uv_layers.active is None:
            has_uv = False
            continue
        uv = np.empty(len(me.loops) * 2, dtype=np.float64)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        tl = np.empty(n * 3, dtype=np.int64)
        me.loop_triangles.foreach_get("loops", tl)
        uvs.append(uv[tl.reshape(-1, 3)])
    if not world:
        return np.zeros((0, 3, 3)), None
    return np.concatenate(world), (np.concatenate(uvs) if has_uv and uvs else None)


def _uv_raster(uvt):
    """UV üçgenlerini 0-1 karesinde ızgaraya çizer; hücre başına kaç üçgen düştüğünü döndürür."""
    grid = np.zeros((UV_GRID, UV_GRID), dtype=np.int32)
    # Çok büyük meshlerde örnekle (ölçüm oranı korunur)
    if len(uvt) > 80000:
        uvt = uvt[np.random.default_rng(0).choice(len(uvt), 80000, replace=False)]
    # Döşenen / UDIM UV: her üçgeni kendi karesine kaydır (köşesi tam 1.0 olan üçgen bölünmesin)
    shift = np.floor(uvt.min(axis=1) + 1e-6)
    p = (uvt - shift[:, None, :]) * UV_GRID
    for t in p:
        x0, y0 = np.floor(t.min(axis=0)).astype(int)
        x1, y1 = np.ceil(t.max(axis=0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0)
        x1, y1 = min(x1, UV_GRID), min(y1, UV_GRID)
        if x1 <= x0 or y1 <= y0:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        a, b, c = t
        d1 = (xs - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (ys - b[1])
        d2 = (xs - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (ys - c[1])
        d3 = (xs - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (ys - a[1])
        neg = (d1 < 0) | (d2 < 0) | (d3 < 0)
        pos = (d1 > 0) | (d2 > 0) | (d3 > 0)
        inside = ~(neg & pos)
        grid[y0:y1, x0:x1] += inside
    return grid


def mesh_quality(meshes, tex_res=2048):
    tris, uvt = _triangles(meshes)
    out = {"uvCoverage": 0.0, "uvOverlap": 0.0, "texelDensity": 0, "surfaceArea": 0.0, "boundaryEdges": 0, "nonManifoldEdges": 0}
    if len(tris):
        area = 0.5 * np.linalg.norm(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]), axis=1)
        out["surfaceArea"] = round(float(area.sum()), 4)
        if uvt is not None and area.sum() > 1e-9:
            e1 = uvt[:, 1] - uvt[:, 0]
            e2 = uvt[:, 2] - uvt[:, 0]
            uv_area = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
            # Texel yoğunluğu (px/m): kullanılan UV alanının yüzey alanına oranı
            out["texelDensity"] = int(round(tex_res * np.sqrt(uv_area.sum() / area.sum())))
            grid = _uv_raster(uvt)
            used = int((grid > 0).sum())
            out["uvCoverage"] = round(used / float(UV_GRID * UV_GRID), 3)
            out["uvOverlap"] = round(int((grid > 1).sum()) / float(used), 3) if used else 0.0
    for o in meshes:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        # glTF içe aktarımı UV/normal dikişlerinde köşeleri ayırır: sayımdan önce birleştir (yalnız kopyada)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        for e in bm.edges:
            if e.is_boundary:
                out["boundaryEdges"] += 1
            elif not e.is_manifold:
                out["nonManifoldEdges"] += 1
        bm.free()
    return out


def _inflate(points, eps):
    """Düzlemsel / çizgisel kümeyi en ince ekseni boyunca biraz kalınlaştırır (dışbükey zarf çıkabilsin)."""
    c = points.mean(0)
    _, _, vt = np.linalg.svd(points - c, full_matrices=False)
    thin = vt[-1]
    return np.concatenate([points + thin * eps, points - thin * eps])


def _hull(points, eps):
    """(hacim, bmesh) — gerekirse kümeyi kalınlaştırır; nokta yoksa (0, None)"""
    if len(points) == 0:
        return 0.0, None
    if len(points) < 4:
        points = np.concatenate([points, points[0] + eps * np.eye(3)])
    for _attempt in range(2):
        bm = bmesh.new()
        for p in points:
            bm.verts.new(p)
        ok = True
        try:
            res = bmesh.ops.convex_hull(bm, input=bm.verts)
            drop = list({v for v in res.get("geom_interior", []) + res.get("geom_unused", []) if isinstance(v, bmesh.types.BMVert)})
            if drop:
                bmesh.ops.delete(bm, geom=drop, context="VERTS")
        except Exception:  # noqa: BLE001 — düzlemsel nokta kümesi
            ok = False
        vol = abs(bm.calc_volume()) if ok and len(bm.faces) >= 4 else 0.0
        if vol > eps**3:
            return vol, bm
        bm.free()
        points = _inflate(points, eps)
    return 0.0, None


def _kmeans(pts, k, iters=25):
    rng = np.random.default_rng(1)
    # k-means++ başlangıcı
    centers = [pts[rng.integers(len(pts))]]
    for _ in range(1, k):
        d = np.min(((pts[:, None, :] - np.array(centers)[None]) ** 2).sum(-1), axis=1)
        s = d.sum()
        centers.append(pts[rng.choice(len(pts), p=d / s)] if s > 0 else pts[rng.integers(len(pts))])
    c = np.array(centers)
    lab = np.zeros(len(pts), dtype=int)
    for _ in range(iters):
        lab = np.argmin(((pts[:, None, :] - c[None]) ** 2).sum(-1), axis=1)
        nc = np.array([pts[lab == i].mean(0) if np.any(lab == i) else c[i] for i in range(k)])
        if np.allclose(nc, c):
            break
        c = nc
    return lab


def _simplify(bm, eps, max_verts=32):
    """Çok köşeli parçayı kısalt: Unreal dışbükey parça başına az köşe ister. En uç noktalar korunur."""
    if len(bm.verts) <= max_verts:
        return bm
    pts = np.array([v.co[:] for v in bm.verts])
    dirs = np.random.default_rng(2).normal(size=(max_verts * 4, 3))
    idx = []
    for i in np.argmax(pts @ dirs.T, axis=0).tolist():
        if i not in idx:
            idx.append(i)
    bm.free()
    _, nb = _hull(pts[idx[:max_verts]], eps)
    return nb


def _loose_parts(obj):
    """Dünya koordinatında, dikişleri birleştirilmiş gevşek parçaların köşe kümeleri"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.verts.ensure_lookup_table()
    seen = set()
    parts = []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, group = [v], []
        seen.add(v.index)
        while stack:
            cur = stack.pop()
            group.append(cur.co[:])
            for e in cur.link_edges:
                o = e.other_vert(cur)
                if o.index not in seen:
                    seen.add(o.index)
                    stack.append(o)
        parts.append(np.array(group))
    bm.free()
    return parts


def _group_parts(parts, k):
    """Fazla gevşek parçayı merkezlerine göre k gruba toplar"""
    cent = np.array([p.mean(0) for p in parts])
    lab = _kmeans(cent, k)
    return [np.concatenate([parts[i] for i in range(len(parts)) if lab[i] == g]) for g in range(k) if np.any(lab == g)]


def make_ucx(scene, obj, name, max_hulls=6):
    """Dışbükey çarpışma parçaları. Ayrı parçalı modelde (masa, sandalye) her parça kendi zarfını alır;
    tek parçalı modelde köşeler k-means ile kümelenir ve toplam zarf hacmini belirgin azaltmayan
    ek parçalar eklenmez (kutu gibi şekiller tek parçayla kalır)."""
    max_hulls = max(1, max_hulls)
    mn = np.array(obj.bound_box).min(0)
    mx = np.array(obj.bound_box).max(0)
    eps = max(0.002, float(np.max((mx - mn) * np.array(obj.scale))) * 0.01)
    parts = [p for p in _loose_parts(obj) if len(p)]
    if not parts:
        return []
    groups = None
    if 1 < len(parts) <= max_hulls:
        groups = parts
    elif len(parts) > max_hulls:
        # Küçük kırıntılar ana parçalara katılır
        groups = _group_parts(parts, max_hulls)
    if groups is None:
        pts = parts[0]
        if len(pts) > 6000:
            pts = pts[np.random.default_rng(0).choice(len(pts), 6000, replace=False)]
        tries = []
        for k in range(1, max(1, min(max_hulls, len(pts) // 8)) + 1):
            lab = np.zeros(len(pts), dtype=int) if k == 1 else _kmeans(pts, k)
            gs = [pts[lab == i] for i in range(k) if np.any(lab == i)]
            vol = 0.0
            for g in gs:
                v, bm = _hull(g, eps)
                vol += v
                if bm:
                    bm.free()
            tries.append((vol, gs))
        vmin = min(t[0] for t in tries)
        groups = next(gs for v, gs in tries if v <= vmin * 1.35)
    out = []
    for g in groups:
        _, bm = _hull(g, eps)
        if bm is None:
            continue
        bm = _simplify(bm, eps)
        if bm is None:
            continue
        nm = "UCX_%s_%02d" % (name, len(out))
        mesh = bpy.data.meshes.new(nm)
        bm.to_mesh(mesh)
        bm.free()
        ob = bpy.data.objects.new(nm, mesh)
        scene.collection.objects.link(ob)
        ob.hide_render = True
        ob.display_type = "WIRE"
        out.append(nm)
    return out
