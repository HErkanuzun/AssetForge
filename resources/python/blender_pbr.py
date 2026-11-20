# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — tek renk (albedo) dokusundan PBR harita seti üretir. Blender'ın numpy'si ile çalışır.
# Kullanım: blender -b --factory-startup -P blender_pbr.py -- --in albedo.png --out-dir DIR --name T_Base --stats s.json
#   [--seamless 2] [--normal-strength 4] [--roughness 0.7] [--metallic 0] [--size 0]
# Çıktı: <name>_BaseColor, _Normal (DirectX / Unreal yönü), _Roughness, _AO, _Height, _ORM (R=AO, G=Roughness, B=Metallic)

import argparse
import json
import os
import sys

import bpy
import numpy as np


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--in", dest="inp", required=True)
ap.add_argument("--out-dir", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--stats", required=True)
ap.add_argument("--seamless", type=int, default=2)  # 0 = dokunma, 1 = her zaman, 2 = dikiş belirginse
ap.add_argument("--normal-strength", type=float, default=4.0)
ap.add_argument("--roughness", type=float, default=0.7)
ap.add_argument("--metallic", type=float, default=0.0)
ap.add_argument("--size", type=int, default=0)  # 0 = kaynağın boyutu; >0 = kare boyut (ör. 2048)
args = ap.parse_args(argv)

src = bpy.data.images.load(args.inp)
w, h = src.size
if args.size > 0 and (w, h) != (args.size, args.size):
    src.scale(args.size, args.size)
    w, h = src.size
px = np.empty(w * h * 4, dtype=np.float32)
src.pixels.foreach_get(px)
img = px.reshape(h, w, 4)[:, :, :3].astype(np.float64)


def seam_score(a):
    """Kenar sürekliliği: sarılan kenardaki fark / komşu pikseller arası ortalama fark (≈1 = dikişsiz)"""
    inner = (np.abs(np.diff(a, axis=1)).mean() + np.abs(np.diff(a, axis=0)).mean()) / 2 + 1e-6
    edge = (np.abs(a[:, 0] - a[:, -1]).mean() + np.abs(a[0] - a[-1]).mean()) / 2
    return float(edge / inner)


def blur(a, sigma):
    """Sarmalı (döşenebilir) Gauss bulanıklığı, FFT ile"""
    if sigma <= 0:
        return a
    fy = np.fft.fftfreq(a.shape[0])[:, None]
    fx = np.fft.fftfreq(a.shape[1])[None, :]
    k = np.exp(-2 * (np.pi**2) * (sigma**2) * (fx**2 + fy**2))
    if a.ndim == 3:
        return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[:, :, c]) * k)) for c in range(a.shape[2])], axis=2)
    return np.real(np.fft.ifft2(np.fft.fft2(a) * k))


seam_before = seam_score(img)
if args.seamless == 1 or (args.seamless == 2 and seam_before > 2.0):
    # Önce yatay, sonra dikey: yarım kaydırılmış kopya kenarlarda süreklidir. Kenar bandında kopya,
    # ortada orijinal kullanılır; kopyanın kendi dikişi ortada kaldığı için görünmez.
    def band(n):
        t = np.clip((1 - np.abs(np.linspace(-1, 1, n))) / 0.5, 0, 1)
        return t * t * (3 - 2 * t)

    wx = band(w)[None, :, None]
    img = img * wx + np.roll(img, w // 2, axis=1) * (1 - wx)
    wy = band(h)[:, None, None]
    img = img * wy + np.roll(img, h // 2, axis=0) * (1 - wy)
seam_after = seam_score(img)
seamless_applied = seam_after != seam_before

lum = img @ np.array([0.2126, 0.7152, 0.0722])
scale = max(w, h) / 1024.0
# Yükseklik: aydınlatma eğimini (düşük frekans) at, ayrıntıyı tut
hp = lum - blur(lum, 48 * scale)
height = blur(hp, 1.2 * scale)
lo, hi = np.percentile(height, [1, 99])
height = np.clip((height - lo) / max(hi - lo, 1e-6), 0, 1)

# Normal: merkezi farklar (sarmalı). Blender'da satır 0 alttadır; Unreal (DirectX) yeşili aşağı bakar.
s = args.normal_strength
dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5
dy_down = (np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)) * 0.5
n = np.stack([-dx * s, -dy_down * s, np.ones_like(height)], axis=2)
n /= np.linalg.norm(n, axis=2, keepdims=True)
normal = n * 0.5 + 0.5

# Pürüzlülük: çukurlar daha pürüzlü, parlak çıkıntılar biraz daha düz
detail = (hp - hp.mean()) / (hp.std() + 1e-6)
rough = np.clip(args.roughness - detail * 0.08, 0.04, 1.0)

# Ortam kapanması: çevresinden alçak kalan bölgeler kararır
cavity = blur(height, 6 * scale) - height
ao = np.clip(1.0 - np.clip(cavity, 0, None) * 2.5, 0.0, 1.0)
ao = 0.35 + 0.65 * ao

metal = np.full_like(height, np.clip(args.metallic, 0, 1))

os.makedirs(args.out_dir, exist_ok=True)


def save(arr, suffix, color=False):
    if arr.ndim == 2:
        arr = np.repeat(arr[:, :, None], 3, axis=2)
    rgba = np.concatenate([np.clip(arr, 0, 1), np.ones((h, w, 1))], axis=2).astype(np.float32)
    name = "%s_%s" % (args.name, suffix)
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    im.pixels.foreach_set(rgba.ravel())
    path = os.path.join(args.out_dir, name + ".png")
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    return path


files = {
    "BaseColor": save(img, "BaseColor", color=True),
    "Normal": save(normal, "Normal"),
    "Roughness": save(rough, "Roughness"),
    "AO": save(ao, "AO"),
    "Height": save(height, "Height"),
    "ORM": save(np.stack([ao, rough, metal], axis=2), "ORM"),
}
if args.metallic > 0:
    files["Metallic"] = save(metal, "Metallic")
log("PBR seti: %s (%dx%d)" % (", ".join(files), w, h))
log("dikiş: %.2f → %.2f (1 ≈ dikişsiz)" % (seam_before, seam_after))
with open(args.stats, "w", encoding="utf-8") as f:
    json.dump({"files": files, "size": [w, h], "seamBefore": round(seam_before, 3), "seamAfter": round(seam_after, 3), "seamless": seamless_applied}, f)
