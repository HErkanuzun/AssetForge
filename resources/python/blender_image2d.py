# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — 2D görsel işleme (Blender'ın numpy'si ile, sahne gerekmez)
#   flipbook: kare dizisi / sprite sheet / tek sprite'tan prosedürel hareket → atlas (satır satır, sol üstten)
#   ui:       arka planı ayıkla, kırp, kenar boşluğu, ikon boyutları, otomatik 9-slice kenarları
#   tiles:    tileset'i tam karo ızgarasına oturt
# Kullanım: blender -b --factory-startup -P blender_image2d.py -- <komut> --in a.png [--in b.png …] --out-dir DIR --name N --stats s.json [seçenekler]

import argparse
import json
import math
import os
import sys

import bpy
import numpy as np


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("cmd", choices=["flipbook", "ui", "tiles"])
ap.add_argument("--in", dest="inp", action="append", required=True)
ap.add_argument("--out-dir", required=True)
ap.add_argument("--name", required=True)
ap.add_argument("--stats", required=True)
# flipbook
ap.add_argument("--mode", default="auto")  # auto | frames | sheet | procedural
ap.add_argument("--rows", type=int, default=0)  # sheet: kaynak ızgarası
ap.add_argument("--cols", type=int, default=0)
ap.add_argument("--frames", type=int, default=16)
ap.add_argument("--motion", default="grow_fade")  # grow_fade | rise_fade | flicker | pulse | spin | dissolve | none
ap.add_argument("--size", type=int, default=256)  # kare boyutu (flipbook) / tileset karo boyutu
ap.add_argument("--blend", default="additive")  # additive | translucent
ap.add_argument("--seed", type=int, default=7)
# ui
ap.add_argument("--use", default="ui")  # ui | icon | sprite
ap.add_argument("--sizes", default="")  # "512,256,128"
ap.add_argument("--pad", type=int, default=-1)
ap.add_argument("--key", default="auto")  # auto | off  (düz arka planı saydamlaştır)
ap.add_argument("--nine", default="auto")  # auto | off | "l,t,r,b" (piksel)
ap.add_argument("--pixel", type=int, default=0)
# tiles
ap.add_argument("--grid", default="")  # "8x8"
args = ap.parse_args(argv)
os.makedirs(args.out_dir, exist_ok=True)


# ---------------------------------------------------------------- okuma / yazma


def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)[::-1].astype(np.float64)  # üstten alta


def save(a, path):
    h, w = a.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set(np.clip(a[::-1], 0, 1).astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)
    return path


def resize(a, w, h, nearest=False):
    """Alan ortalamalı küçültme / çift doğrusal büyütme (numpy)"""
    sh, sw = a.shape[:2]
    if (sw, sh) == (w, h):
        return a.copy()
    if nearest:
        ys = np.minimum((np.arange(h) + 0.5) * sh / h, sh - 1).astype(int)
        xs = np.minimum((np.arange(w) + 0.5) * sw / w, sw - 1).astype(int)
        return a[ys][:, xs]
    if sw >= w and sh >= h:
        # alan ortalaması: önce tam katlara indir, kalan çift doğrusal
        fy, fx = max(1, sh // h), max(1, sw // w)
        if fy > 1 or fx > 1:
            ch, cw = (sh // fy) * fy, (sw // fx) * fx
            a = a[:ch, :cw].reshape(ch // fy, fy, cw // fx, fx, -1).mean(axis=(1, 3))
            sh, sw = a.shape[:2]
    ys = np.clip((np.arange(h) + 0.5) * sh / h - 0.5, 0, sh - 1)
    xs = np.clip((np.arange(w) + 0.5) * sw / w - 0.5, 0, sw - 1)
    y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
    y1, x1 = np.minimum(y0 + 1, sh - 1), np.minimum(x0 + 1, sw - 1)
    wy, wx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
    top = a[y0][:, x0] * (1 - wx) + a[y0][:, x1] * wx
    bot = a[y1][:, x0] * (1 - wx) + a[y1][:, x1] * wx
    return top * (1 - wy) + bot * wy


def sample(a, sx, sy):
    """Çift doğrusal örnekleme; dışarısı saydam siyah"""
    h, w = a.shape[:2]
    x0, y0 = np.floor(sx).astype(int), np.floor(sy).astype(int)
    fx, fy = (sx - x0)[..., None], (sy - y0)[..., None]
    out = np.zeros(sx.shape + (4,))
    for dy, wy in ((0, 1 - fy), (1, fy)):
        for dx, wx in ((0, 1 - fx), (1, fx)):
            xi, yi = x0 + dx, y0 + dy
            ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
            v = np.zeros(sx.shape + (4,))
            v[ok] = a[yi[ok], xi[ok]]
            out += v * wx * wy
    return out


def has_alpha(a):
    return float(a[..., 3].min()) < 0.98


def corner_color(a):
    k = max(2, min(a.shape[:2]) // 32)
    c = np.concatenate([a[:k, :k].reshape(-1, 4), a[:k, -k:].reshape(-1, 4), a[-k:, :k].reshape(-1, 4), a[-k:, -k:].reshape(-1, 4)])
    return c[:, :3].mean(axis=0), float(c[:, :3].std(axis=0).max())


def key_background(a):
    """Düz renkli arka planı (köşelerden) yumuşak eşikle saydamlaştırır"""
    bg, spread = corner_color(a)
    if spread > 0.06:
        return a, False
    d = np.sqrt(((a[..., :3] - bg) ** 2).sum(axis=2))
    alpha = np.clip((d - 0.06) / 0.12, 0, 1)
    out = a.copy()
    out[..., 3] = np.minimum(a[..., 3], alpha)
    # kenar renklerinden arka plan payını çıkar (hale kalmasın)
    m = (alpha > 0.01) & (alpha < 1)
    al = np.maximum(alpha[m][:, None], 1e-3)
    out[..., :3][m] = np.clip((a[..., :3][m] - bg * (1 - al)) / al, 0, 1)
    return out, True


def luma_alpha(a, blend):
    """Siyah zeminli efekt: parlaklıktan alfa. Saydam karışım için rengi alfaya böler."""
    out = a.copy()
    if has_alpha(a):
        return out
    lum = a[..., :3].max(axis=2)
    alpha = np.clip(lum * 1.15, 0, 1)
    out[..., 3] = alpha
    if blend == "translucent":
        out[..., :3] = np.clip(a[..., :3] / np.maximum(alpha[..., None], 1e-3), 0, 1)
    return out


def bbox(a, thr=0.03):
    ys, xs = np.where(a[..., 3] > thr)
    if not len(xs):
        return 0, 0, a.shape[1], a.shape[0]
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def fit_square(a, size, margin, nearest=False):
    """İçeriği kare tuvale ortalar (en uzun kenar = size - 2*margin)"""
    x0, y0, x1, y1 = bbox(a)
    a = a[y0:y1, x0:x1]
    h, w = a.shape[:2]
    inner = max(1, size - 2 * margin)
    s = inner / max(w, h)
    nw, nh = max(1, round(w * s)), max(1, round(h * s))
    r = resize(a, nw, nh, nearest)
    out = np.zeros((size, size, 4))
    oy, ox = (size - nh) // 2, (size - nw) // 2
    out[oy:oy + nh, ox:ox + nw] = r
    return out


# ---------------------------------------------------------------- flipbook


def value_noise(h, w, cells, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((cells + 1, cells + 1))
    ys, xs = np.linspace(0, cells, h, endpoint=False), np.linspace(0, cells, w, endpoint=False)
    y0, x0 = ys.astype(int), xs.astype(int)
    fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx
    b = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx
    return a * (1 - fy) + b * fy


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / max(1e-6, e1 - e0)))
    return t * t * (3 - 2 * t)


def procedural(src, n, motion, size, seed):
    """Tek sprite'tan N kare: kare merkezinde ters dönüşümle örnekleme"""
    base = fit_square(src, size, size // 10)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float64) + 0.5
    cx = cy = size / 2
    noise = value_noise(size, size, 6, seed)
    frames = []
    loop = motion in ("flicker", "pulse", "spin")
    for i in range(n):
        t = i / n if loop else (i / max(1, n - 1))
        sx = sy = 1.0
        ang = 0.0
        dx = dy = 0.0
        alpha = 1.0
        bright = 1.0
        warp = 0.0
        if motion == "grow_fade":
            s = 0.45 + 0.55 * (1 - (1 - t) ** 2)
            sx = sy = s
            ang = 0.35 * t
            alpha = 1 - smooth(0.35, 1.0, t)
            warp = 0.03 * t
        elif motion == "rise_fade":
            sx = sy = 0.8 + 0.25 * t
            dy = -0.22 * size * t
            alpha = 1 - smooth(0.4, 1.0, t)
            warp = 0.02
        elif motion == "flicker":
            p = 2 * math.pi * t
            sy = 1 + 0.08 * math.sin(p) + 0.04 * math.sin(3 * p + 1.3)
            sx = 1 - 0.05 * math.sin(p + 0.7)
            bright = 0.88 + 0.12 * math.sin(2 * p + 0.4)
            warp = 0.035
        elif motion == "pulse":
            p = 2 * math.pi * t
            sx = sy = 1 + 0.08 * math.sin(p)
            bright = 0.85 + 0.15 * math.sin(p)
        elif motion == "spin":
            ang = 2 * math.pi * t
        elif motion == "dissolve":
            alpha = 1.0
        # ters dönüşüm: çıktı pikseli → kaynak
        ox, oy = xx - cx - dx, yy - cy - dy
        if warp:
            ph = 2 * math.pi * t
            ox = ox + warp * size * np.sin(noise * 6.28 + ph)
            oy = oy + warp * size * np.cos(noise * 6.28 + ph * 1.3)
        ca, sa = math.cos(-ang), math.sin(-ang)
        rx, ry = (ox * ca - oy * sa) / sx, (ox * sa + oy * ca) / sy
        f = sample(base, rx + cx - 0.5, ry + cy - 0.5)
        f[..., :3] *= bright
        f[..., 3] *= alpha
        if motion == "dissolve":
            thr = t * 1.1
            m = np.clip((noise - thr) / 0.08, 0, 1)
            f[..., 3] *= m
        frames.append(np.clip(f, 0, 1))
    return frames


def grid_for(n):
    cols = 2 ** math.ceil(math.log2(max(1, math.sqrt(n))))
    rows = math.ceil(n / cols)
    return rows, cols


def pack(frames, size):
    rows, cols = grid_for(len(frames))
    atlas = np.zeros((rows * size, cols * size, 4))
    for i, f in enumerate(frames):
        r, c = divmod(i, cols)
        atlas[r * size:(r + 1) * size, c * size:(c + 1) * size] = f
    return atlas, rows, cols


def premultiply_black(a):
    """Toplamalı karışım: renk = renk × alfa (siyah zemin), alfa yine saklı"""
    out = a.copy()
    out[..., :3] *= a[..., 3:4]
    return out


def cmd_flipbook():
    srcs = [load(p) for p in args.inp]
    mode = args.mode
    if mode == "auto":
        mode = "frames" if len(srcs) > 1 else ("sheet" if args.rows > 1 and args.cols > 1 else "procedural")
    size = max(16, args.size)
    if mode == "frames":
        frames = [fit_square(luma_alpha(s, args.blend), size, size // 16) for s in srcs]
    elif mode == "sheet":
        s = luma_alpha(srcs[0], args.blend)
        h, w = s.shape[:2]
        fh, fw = h // args.rows, w // args.cols
        frames = [fit_square(s[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw], size, size // 16) for r in range(args.rows) for c in range(args.cols)]
        frames = [f for f in frames if f[..., 3].max() > 0.05] or frames
    else:
        n = 1 if args.motion == "none" else max(2, min(64, args.frames))
        s = luma_alpha(srcs[0], args.blend)
        frames = [fit_square(s, size, size // 10)] if n == 1 else procedural(s, n, args.motion, size, args.seed)
    atlas, rows, cols = pack(frames, size)
    if args.blend == "additive":
        atlas = premultiply_black(atlas)
    out = save(atlas, os.path.join(args.out_dir, args.name + ".png"))
    log(f"Flipbook: {len(frames)} kare, {cols}x{rows} atlas ({mode}{', ' + args.motion if mode == 'procedural' else ''})")
    return {"file": out, "rows": rows, "cols": cols, "frames": len(frames), "mode": mode, "width": atlas.shape[1], "height": atlas.shape[0]}


# ---------------------------------------------------------------- ui / ikon / sprite


def nine_slice(a):
    """Gerilebilir orta bant: ortadaki satır/sütuna yeterince benzeyen en geniş aralık → kenar payları (piksel)"""
    h, w = a.shape[:2]

    def band(prof):  # prof: [n, k] — her konum için çizgi profili
        n = prof.shape[0]
        mid = prof[n // 2]
        d = np.abs(prof - mid).mean(axis=1)
        tol = max(0.02, float(np.median(d)) * 0.5)
        lo = hi = n // 2
        while lo > 0 and d[lo - 1] <= tol:
            lo -= 1
        while hi < n - 1 and d[hi + 1] <= tol:
            hi += 1
        return lo, hi

    feat = np.concatenate([a[..., :3] * a[..., 3:4], a[..., 3:4]], axis=2)
    l, r = band(feat.transpose(1, 0, 2).reshape(w, -1))
    t, b = band(feat.reshape(h, -1))
    margins = [l, t, w - 1 - r, h - 1 - b]
    # Gerilebilir alan çok darsa ya da kenarlar yoksa 9-slice anlamsız
    if (r - l) < w * 0.15 or (b - t) < h * 0.15 or max(margins) < 3:
        return None
    return margins


def cmd_ui():
    a = load(args.inp[0])
    keyed = False
    if args.key != "off" and not has_alpha(a):
        a, keyed = key_background(a)
    x0, y0, x1, y1 = bbox(a)
    pad = args.pad if args.pad >= 0 else (0 if args.use == "ui" else 4)
    a = a[y0:y1, x0:x1]
    if pad:
        a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)))
    nearest = bool(args.pixel)
    sizes = [int(s) for s in args.sizes.split(",") if s.strip().isdigit()]
    files = []
    stats = {"keyed": keyed, "width": a.shape[1], "height": a.shape[0]}
    if args.use == "icon":
        sizes = sizes or [512, 256, 128]
        for s in sizes:
            files.append(save(fit_square(a, s, max(2, s // 16), nearest), os.path.join(args.out_dir, f"{args.name}_{s}.png")))
        stats["sizes"] = sizes
    else:
        if sizes:  # en uzun kenar bu boyuta
            s = sizes[0]
            k = s / max(a.shape[:2])
            a = resize(a, max(1, round(a.shape[1] * k)), max(1, round(a.shape[0] * k)), nearest)
            stats["width"], stats["height"] = a.shape[1], a.shape[0]
        files.append(save(a, os.path.join(args.out_dir, args.name + ".png")))
        if args.use == "ui" and args.nine != "off":
            if args.nine == "auto":
                m = nine_slice(a)
            else:
                m = [int(v) for v in args.nine.split(",")][:4]
            if m:
                stats["nine"] = m
                log(f"9-slice kenarları (piksel): sol {m[0]}, üst {m[1]}, sağ {m[2]}, alt {m[3]}")
    log(f"{args.use}: {len(files)} dosya{' · arka plan saydamlaştırıldı' if keyed else ''}")
    stats["files"] = files
    return stats


def cmd_tiles():
    a = load(args.inp[0])
    tile = max(8, args.size)
    if args.grid and "x" in args.grid:
        cols, rows = [max(1, int(v)) for v in args.grid.lower().split("x")[:2]]
    else:
        cols, rows = max(1, round(a.shape[1] / tile)), max(1, round(a.shape[0] / tile))
    a = resize(a, cols * tile, rows * tile, bool(args.pixel))
    out = save(a, os.path.join(args.out_dir, args.name + ".png"))
    log(f"Tileset: {cols}x{rows} karo, {tile} px")
    return {"files": [out], "tile": tile, "cols": cols, "rows": rows, "width": a.shape[1], "height": a.shape[0]}


try:
    res = {"flipbook": cmd_flipbook, "ui": cmd_ui, "tiles": cmd_tiles}[args.cmd]()
    with open(args.stats, "w", encoding="utf-8") as f:
        json.dump(res, f)
except Exception as e:  # noqa: BLE001
    log(f"HATA: {e}")
    raise
