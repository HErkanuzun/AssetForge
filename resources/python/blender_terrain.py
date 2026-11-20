# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — arazi üretici (Blender, numpy): biyoma göre fraktal yükseklik haritası (domain warp, ridged,
# termal erozyon), Nanite'a hazır arazi mesh'i (FBX), Unreal Landscape için 16 bit PNG yükseklik haritası,
# katman maskesi (R çimen, G kaya, B kum / kıyı, A kar), makro renk ve ayrıntı normal haritası, kabartma önizlemesi.
# blender -b --factory-startup -P blender_terrain.py -- --out-dir D --name W001_Col --biome desert --stats s.json

import argparse
import json
import math
import os
import struct
import sys
import zlib

import bpy
import numpy as np


def log(msg):
    print("[FORGE] " + msg, flush=True)


argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out-dir", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--stats", required=True)
ap.add_argument("--biome", default="grassland")
ap.add_argument("--size", type=float, default=2000.0)  # kenar (m)
ap.add_argument("--height", type=float, default=0.0)  # 0 = biyom varsayılanı (m)
ap.add_argument("--res", type=int, default=1009)  # yükseklik haritası (Unreal önerilen: 505, 1009, 2017, 4033)
ap.add_argument("--mesh-res", type=int, default=512)  # mesh ızgarası (kare sayısı)
ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--erosion", type=int, default=-1)  # -1 = biyom varsayılanı
ap.add_argument("--sea", type=float, default=-1.0)  # deniz seviyesi (0-1, yükseklik oranı); -1 = biyom
args = ap.parse_args(argv)

# Biyom ön ayarları: yükseklik (m), şekil, deniz seviyesi (oran, None = yok), kar çizgisi (oran), erozyon,
# renkler (sRGB 0-1): çimen / kaya / kum / kar
P = {
    "grassland": dict(h=70, shape="hills", oct=5, period=0.45, rough=0.45, sea=None, snow=None, ero=10, col=[(0.30, 0.42, 0.16), (0.42, 0.40, 0.36), (0.62, 0.56, 0.40), (0.92, 0.94, 0.96)]),
    "forest": dict(h=180, shape="hills", oct=6, period=0.35, rough=0.5, sea=None, snow=None, ero=20, col=[(0.20, 0.30, 0.12), (0.36, 0.34, 0.30), (0.45, 0.38, 0.26), (0.92, 0.94, 0.96)]),
    "jungle": dict(h=240, shape="hills", oct=6, period=0.28, rough=0.55, sea=0.08, snow=None, ero=25, col=[(0.16, 0.30, 0.10), (0.34, 0.33, 0.28), (0.50, 0.42, 0.30), (0.92, 0.94, 0.96)]),
    "snow": dict(h=450, shape="mountain", oct=7, period=0.4, rough=0.5, sea=None, snow=0.2, ero=30, col=[(0.40, 0.42, 0.36), (0.40, 0.40, 0.42), (0.55, 0.52, 0.48), (0.93, 0.95, 0.98)]),
    "swamp": dict(h=18, shape="flat", oct=5, period=0.3, rough=0.5, sea=0.42, snow=None, ero=5, col=[(0.22, 0.27, 0.13), (0.30, 0.29, 0.24), (0.27, 0.24, 0.17), (0.92, 0.94, 0.96)]),
    "mountain": dict(h=650, shape="mountain", oct=8, period=0.5, rough=0.5, sea=None, snow=0.68, ero=40, col=[(0.30, 0.36, 0.18), (0.40, 0.38, 0.36), (0.55, 0.50, 0.42), (0.94, 0.95, 0.98)]),
    "coast": dict(h=120, shape="coast", oct=6, period=0.4, rough=0.5, sea=0.3, snow=None, ero=15, col=[(0.32, 0.44, 0.18), (0.45, 0.43, 0.40), (0.84, 0.76, 0.56), (0.92, 0.94, 0.96)]),
    "desert": dict(h=110, shape="dunes", oct=5, period=0.5, rough=0.45, sea=None, snow=None, ero=8, col=[(0.78, 0.62, 0.40), (0.62, 0.46, 0.32), (0.86, 0.72, 0.50), (0.92, 0.94, 0.96)]),
    "volcanic": dict(h=600, shape="volcano", oct=7, period=0.35, rough=0.55, sea=None, snow=None, ero=25, col=[(0.34, 0.31, 0.28), (0.24, 0.22, 0.21), (0.42, 0.36, 0.30), (0.80, 0.78, 0.76)]),
    "cave": dict(h=250, shape="mesa", oct=6, period=0.3, rough=0.55, sea=None, snow=None, ero=20, col=[(0.30, 0.30, 0.26), (0.32, 0.30, 0.28), (0.40, 0.36, 0.30), (0.92, 0.94, 0.96)]),
    "urban": dict(h=20, shape="flat", oct=4, period=0.5, rough=0.4, sea=None, snow=None, ero=0, col=[(0.34, 0.40, 0.24), (0.42, 0.42, 0.42), (0.50, 0.46, 0.40), (0.92, 0.94, 0.96)]),
    "ruins": dict(h=110, shape="terrace", oct=5, period=0.4, rough=0.5, sea=None, snow=None, ero=12, col=[(0.36, 0.40, 0.20), (0.48, 0.45, 0.40), (0.60, 0.54, 0.40), (0.92, 0.94, 0.96)]),
    "scifi": dict(h=320, shape="mesa", oct=6, period=0.45, rough=0.45, sea=None, snow=None, ero=10, col=[(0.42, 0.34, 0.30), (0.50, 0.40, 0.36), (0.66, 0.52, 0.42), (0.90, 0.92, 0.96)]),
}
B = P.get(args.biome, P["grassland"])
N = max(65, args.res)
SIZE = max(50.0, args.size)
H = args.height if args.height > 0 else B["h"]
SEA = args.sea if args.sea >= 0 else B["sea"]
ERO = args.erosion if args.erosion >= 0 else B["ero"]
rng = np.random.default_rng(args.seed)


# ---------------------------------------------------------------------------
# Gürültü (vektörel gradient gürültü, fBm, ridged, domain warp)


def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


def perlin(n, period):
    """n×n gradient gürültü, kafes aralığı `period` piksel; yaklaşık -1..1"""
    g = int(math.ceil(n / period)) + 2
    ang = rng.uniform(0, 2 * math.pi, (g, g))
    gx, gy = np.cos(ang), np.sin(ang)
    c = np.arange(n) / period
    i0 = np.floor(c).astype(int)
    f = c - i0
    fy, fx = f[:, None], f[None, :]
    y0, x0 = i0[:, None], i0[None, :]

    def corner(dy, dx):
        return gx[y0 + dy, x0 + dx] * (fx - dx) + gy[y0 + dy, x0 + dx] * (fy - dy)

    u, v = fade(fx), fade(fy)
    top = corner(0, 0) + u * (corner(0, 1) - corner(0, 0))
    bot = corner(1, 0) + u * (corner(1, 1) - corner(1, 0))
    return (top + v * (bot - top)) * 1.41421356


def fbm(n, period, octaves, rough=0.5, ridged=False):
    out = np.zeros((n, n))
    amp, total, w = 1.0, 0.0, np.ones((n, n))
    for _ in range(octaves):
        if period < 2:
            break
        x = perlin(n, period)
        if ridged:
            x = (1 - np.abs(x)) ** 2
            x *= w
            w = np.clip(x * 1.5, 0, 1)  # ridged multifractal: tepelerde ayrıntı artar
        out += amp * x
        total += amp
        amp *= rough
        period /= 2.0
    return out / max(total, 1e-6)


def sample(a, ys, xs):
    """Çift doğrusal örnekleme (scipy yok)"""
    n = a.shape[0]
    ys = np.clip(ys, 0, n - 1.001)
    xs = np.clip(xs, 0, n - 1.001)
    y0, x0 = ys.astype(int), xs.astype(int)
    fy, fx = ys - y0, xs - x0
    a00, a01, a10, a11 = a[y0, x0], a[y0, x0 + 1], a[y0 + 1, x0], a[y0 + 1, x0 + 1]
    return (a00 * (1 - fx) + a01 * fx) * (1 - fy) + (a10 * (1 - fx) + a11 * fx) * fy


def warp(a, strength):
    n = a.shape[0]
    wx = fbm(n, n * 0.5, 4) * strength * n
    wy = fbm(n, n * 0.5, 4) * strength * n
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    return sample(a, yy + wy, xx + wx)


def norm01(a):
    lo, hi = float(a.min()), float(a.max())
    return (a - lo) / max(hi - lo, 1e-9)


def smoothstep(e0, e1, x):
    """e0 > e1 de olur (ters geçiş)"""
    d = e1 - e0
    if abs(d) < 1e-9:
        return (x >= e1).astype(float)
    t = np.clip((x - e0) / d, 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------
# Biyoma göre şekil

yy, xx = (np.mgrid[0:N, 0:N].astype(float) / (N - 1)) * 2 - 1  # -1..1
r = np.sqrt(xx * xx + yy * yy)
base_period = N * B["period"]
shape = B["shape"]
if shape == "mountain":
    h = 0.75 * fbm(N, base_period, B["oct"], B["rough"], ridged=True) + 0.25 * fbm(N, base_period * 0.6, 5)
    h = warp(norm01(h), 0.06)
    h = norm01(h) ** 1.4
elif shape == "dunes":
    # Kum tepesi: rüzgâr yönünde yavaş yükselen, rüzgâraltında dik inen asimetrik profil (~250 m dalga boyu);
    # gürültüyle bükülen sırtlar ve değişken yükseklik
    ang = rng.uniform(0, math.pi)
    d = (xx * math.cos(ang) + yy * math.sin(ang) + 1) * 0.5 * (SIZE / 250.0)
    d = d + fbm(N, base_period * 0.6, 3) * 1.2
    t = d - np.floor(d)
    prof = np.where(t < 0.78, t / 0.78, (1 - t) / 0.22)
    prof = prof * prof * (3 - 2 * prof)
    amp = 0.4 + 0.6 * norm01(fbm(N, base_period * 0.8, 3))
    h = 0.45 * norm01(fbm(N, base_period, B["oct"], B["rough"])) + 0.55 * prof * amp
elif shape == "volcano":
    cone = np.clip(1 - r / 0.75, 0, 1) ** 1.6
    h = cone + 0.18 * fbm(N, base_period * 0.5, B["oct"], B["rough"], ridged=True)
    h = warp(norm01(h), 0.02)
    # Krater: düz taban, dik iç duvar (gürültüden sonra, kaybolmasın)
    rim = float(h[np.abs(r - 0.16) < 0.01].mean())
    h = np.where(r < 0.16, np.minimum(h, rim - 0.35 * smoothstep(0.16, 0.09, r)), h)
elif shape == "coast":
    ang = rng.uniform(0, 2 * math.pi)
    grad = (xx * math.cos(ang) + yy * math.sin(ang)) * 0.5 + 0.5  # bir kenarda deniz
    h = 0.55 * grad + 0.45 * fbm(N, base_period, B["oct"], B["rough"])
    h = warp(norm01(h), 0.04)
elif shape in ("mesa", "terrace"):
    h = norm01(warp(fbm(N, base_period, B["oct"], B["rough"]), 0.05))
    steps = 5 if shape == "mesa" else 8
    q = h * steps
    k = 0.85 if shape == "mesa" else 0.6
    h = (np.floor(q) + smoothstep(k, 1.0, q - np.floor(q))) / steps  # basamaklar: düz üst, dik yamaç
    h = 0.85 * h + 0.15 * norm01(fbm(N, base_period * 0.25, 4))
elif shape == "flat":
    h = 0.6 * fbm(N, base_period, B["oct"], B["rough"]) + 0.4 * fbm(N, base_period * 0.2, 3)
else:  # hills
    h = fbm(N, base_period, B["oct"], B["rough"])
    h = warp(norm01(h), 0.05)
h = norm01(h)

# Termal erozyon: eğim sınırını aşan malzeme komşuya kayar (kenarlar sarmaz)
cell = SIZE / (N - 1)
talus = math.tan(math.radians(38)) * cell / H  # normalize yükseklikte
for _ in range(ERO):
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nb = np.roll(h, (dy, dx), axis=(0, 1))
        d = h - nb
        m = np.where(d > talus, (d - talus) * 0.2, 0.0)
        if dy == 1:
            m[0, :] = 0
        elif dy == -1:
            m[-1, :] = 0
        elif dx == 1:
            m[:, 0] = 0
        else:
            m[:, -1] = 0
        h -= m
        h += np.roll(m, (-dy, -dx), axis=(0, 1))
h = norm01(h)

hm = h * H  # metre, 0 = en alçak
sea_m = SEA * H if SEA is not None else 0.0

# ---------------------------------------------------------------------------
# Katman maskesi ve renkler

gy_, gx_ = np.gradient(hm, cell)
slope = np.degrees(np.arctan(np.sqrt(gx_ * gx_ + gy_ * gy_)))
# Kum tepelerinin rüzgâraltı yüzü ~32° (yığılma açısı): çölde kaya ancak daha dik yamaçta
rock = smoothstep(42, 55, slope) if args.biome == "desert" else smoothstep(32, 45, slope)
snow = smoothstep(B["snow"] - 0.05, B["snow"] + 0.05, h) * (1 - 0.7 * rock) if B["snow"] is not None else np.zeros_like(h)
if args.biome == "desert":
    sand = np.full_like(h, 0.75) * (1 - rock)
elif SEA is not None:
    sand = smoothstep(sea_m + 4, sea_m + 0.5, hm) * (1 - rock)
else:
    sand = np.zeros_like(h)
grass = np.clip(1 - rock - snow - sand, 0, 1)
tot = grass + rock + sand + snow + 1e-6
w = np.stack([grass, rock, sand, snow], -1) / tot[..., None]

cols = np.array(B["col"])
var = 0.88 + 0.24 * norm01(fbm(N, N * 0.08, 4))  # renk çeşitliliği
macro = (w @ cols) * var[..., None]
if SEA is not None:
    wet = smoothstep(sea_m + 0.5, sea_m - 2, hm)[..., None]
    macro = macro * (1 - 0.45 * wet)
macro = np.clip(macro, 0, 1)

# Ayrıntı normal haritası: mesh ızgarasının taşıyamadığı ince kabartma (yüksek - düşük çözünürlük farkı)
M = max(16, min(args.mesh_res, N - 1))
idx = np.linspace(0, N - 1, M + 1)
low = sample(hm, idx[:, None] * np.ones((1, M + 1)), np.ones((M + 1, 1)) * idx[None, :])
up = np.linspace(0, M, N)
low_up = sample(low, up[:, None] * np.ones((1, N)), np.ones((N, 1)) * up[None, :])
dgy, dgx = np.gradient(hm - low_up, cell)
nx, ny = -dgx, dgy  # satır aşağı = -Y: dh/dY = -dh/drow
nz = np.ones_like(nx)
ln = np.sqrt(nx * nx + ny * ny + nz * nz)
normal = np.stack([nx / ln, -ny / ln, nz / ln], -1)  # DirectX (Unreal): yeşil kanal ters


# ---------------------------------------------------------------------------
# PNG yazıcı (16 bit gri, 8 bit RGB / RGBA): Blender görüntü yolu renk dönüşümü yapmasın diye elle


def write_png(path, arr, bits=8):
    arr = np.asarray(arr)
    hgt, wid = arr.shape[:2]
    ch = 1 if arr.ndim == 2 else arr.shape[2]
    ctype = {1: 0, 3: 2, 4: 6}[ch]
    if bits == 16:
        raw = np.clip(arr, 0, 65535).astype(">u2").reshape(hgt, wid * ch).view(np.uint8)
    else:
        raw = np.clip(arr, 0, 255).astype(np.uint8).reshape(hgt, wid * ch)
    rows = np.concatenate([np.zeros((hgt, 1), np.uint8), raw.reshape(hgt, -1)], 1)
    data = zlib.compress(rows.tobytes(), 6)

    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", wid, hgt, bits, ctype, 0, 0, 0)))
        f.write(chunk(b"IDAT", data))
        f.write(chunk(b"IEND", b""))


os.makedirs(args.out_dir, exist_ok=True)
nm = args.name
files = {
    "heightmap": os.path.join(args.out_dir, f"H_{nm}.png"),
    "splat": os.path.join(args.out_dir, f"T_{nm}_Splat.png"),
    "basecolor": os.path.join(args.out_dir, f"T_{nm}_BaseColor.png"),
    "normal": os.path.join(args.out_dir, f"T_{nm}_Normal.png"),
    "relief": os.path.join(args.out_dir, f"T_{nm}_Relief.png"),
    "mesh": os.path.join(args.out_dir, f"SM_{nm}.fbx"),
}
write_png(files["heightmap"], np.round(h * 65535), 16)
write_png(files["splat"], np.round(w * 255))
write_png(files["basecolor"], np.round(macro * 255))
write_png(files["normal"], np.round((normal * 0.5 + 0.5) * 255))

# Kabartma önizlemesi (gölgeli, ≤1024 px)
step = max(1, N // 1024)
az, alt = math.radians(315), math.radians(45)
shade = np.clip(math.cos(alt) * np.cos(np.arctan(np.hypot(gx_, gy_))) + math.sin(alt) * 0, 0, 1)
lx, ly, lz = math.cos(az) * math.cos(alt), math.sin(az) * math.cos(alt), math.sin(alt)
nn = np.sqrt(gx_ * gx_ + gy_ * gy_ + 1)
lam = np.clip((-gx_ * lx + gy_ * ly + lz) / nn, 0, 1)
relief = macro * (0.35 + 0.75 * lam[..., None])
if SEA is not None:
    water = (hm < sea_m)[..., None]
    relief = np.where(water, relief * 0.4 + np.array([0.08, 0.22, 0.34]) * 0.6, relief)
write_png(files["relief"], np.round(np.clip(relief[::step, ::step], 0, 1) * 255))

# ---------------------------------------------------------------------------
# Arazi mesh'i: (M+1)² köşe, merkez pivot, deniz seviyesi z = 0, UV görüntüyle aynı yönde

bpy.ops.wm.read_factory_settings(use_empty=True)
z = (low - sea_m).astype(np.float32)
lin = np.linspace(-SIZE / 2, SIZE / 2, M + 1, dtype=np.float32)
X = np.broadcast_to(lin[None, :], (M + 1, M + 1))
Y = np.broadcast_to(-lin[:, None], (M + 1, M + 1))  # satır 0 = +Y (görüntünün üstü)
co = np.stack([X, Y, z], -1).reshape(-1, 3)
ii, jj = np.mgrid[0:M, 0:M]
v00 = (ii * (M + 1) + jj).ravel()
quads = np.stack([v00 + (M + 1), v00 + (M + 1) + 1, v00 + 1, v00], -1)  # saat yönü tersi (yukarı bakan)
me = bpy.data.meshes.new(f"SM_{nm}")
me.vertices.add(len(co))
me.vertices.foreach_set("co", co.ravel())
me.loops.add(quads.size)
me.loops.foreach_set("vertex_index", quads.ravel().astype(np.int32))
me.polygons.add(len(quads))
me.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype=np.int32))
try:
    me.polygons.foreach_set("loop_total", np.full(len(quads), 4, dtype=np.int32))
except (AttributeError, TypeError, RuntimeError):
    pass  # Blender 4+: loop_total loop_start'tan hesaplanır
me.update(calc_edges=True)
uv_v = np.stack([X / SIZE + 0.5, Y / SIZE + 0.5], -1).reshape(-1, 2)
uv = me.uv_layers.new(name="UVMap")
uv.data.foreach_set("uv", uv_v[quads.ravel()].ravel())
try:
    me.shade_smooth()
except AttributeError:
    me.polygons.foreach_set("use_smooth", np.ones(len(quads), dtype=bool))
me.validate()
ob = bpy.data.objects.new(f"SM_{nm}", me)
bpy.context.scene.collection.objects.link(ob)
mat = bpy.data.materials.new(f"M_{nm}")
me.materials.append(mat)
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.fbx(filepath=files["mesh"], use_selection=True, add_leaf_bones=False, mesh_smooth_type="FACE", apply_scale_options="FBX_SCALE_UNITS")
tris = len(quads) * 2

# Unreal Landscape içe aktarma değerleri: 16 bit tam aralık Z ölçeği 100'de 512 m
z_scale = H * 100.0 / 512.0
xy_scale = SIZE * 100.0 / (N - 1)
stats = {
    "files": files,
    "biome": args.biome,
    "size_m": SIZE,
    "height_m": H,
    "res": N,
    "mesh_res": M,
    "tris": tris,
    "sea_level_m": sea_m if SEA is not None else None,
    "water": SEA is not None,
    "z_offset_m": -sea_m,
    "landscape": {"resolution": N, "scale_xy_cm": round(xy_scale, 3), "scale_z": round(z_scale, 3), "location_z_cm": round((H / 2 - sea_m) * 100, 1)},
    "coverage": {k: round(float(v), 3) for k, v in zip(("grass", "rock", "sand", "snow"), w.reshape(-1, 4).mean(0), strict=True)},
    "seed": args.seed,
}
log(f"Arazi: {SIZE:g} m, {H:g} m yükseklik, {args.biome}, harita {N}², mesh {M}² ({tris} üçgen)")
with open(args.stats, "w", encoding="utf-8") as f:
    json.dump(stats, f)
