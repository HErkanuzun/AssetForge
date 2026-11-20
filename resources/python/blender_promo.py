# SPDX-License-Identifier: AGPL-3.0-only
# AssetForge — mağaza görselleri: anahtar görsel + başlık (ya da logo PNG) → Steam / itch.io kapsülleri.
#   Odak noktası otomatik (kenar enerjisi + doygunluk, merkeze ağırlık) ya da elle; geniş kapsüllerde konu üçte bire,
#   logo karşı tarafa; dikeylerde logo alta. Logo yoksa başlık Blender metniyle (Workbench, saydam) çizilir;
#   dış çizgi ve gölge numpy ile. Çıktılar 8 bit PNG (renk dönüşümü yok).
# Kullanım: blender -b --factory-startup -P blender_promo.py -- --key-art a.png --spec spec.json --out-dir DIR
#            --title "Oyun" [--subtitle ..] [--logo logo.png] [--font f.ttf] [--accent #ffb347] [--focus auto|x,y] --stats s.json

import argparse
import json
import os
import struct
import sys
import zlib

import bpy
import numpy as np


def log(msg):
    print("[FORGE] " + str(msg), flush=True)


argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--key-art", required=True)
ap.add_argument("--spec", required=True)
ap.add_argument("--out-dir", required=True)
ap.add_argument("--title", default="")
ap.add_argument("--subtitle", default="")
ap.add_argument("--logo", default="")
ap.add_argument("--font", default="")
ap.add_argument("--accent", default="#ffc46b")
ap.add_argument("--focus", default="auto")
ap.add_argument("--stats", required=True)
args = ap.parse_args(argv)
os.makedirs(args.out_dir, exist_ok=True)
warnings = []


# ---------------------------------------------------------------------------
# Görsel yardımcıları (dizi: üstten alta satır, float 0-1)


def load_image(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    if w == 0 or h == 0:
        raise RuntimeError("görsel okunamadı: " + path)
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    a = px.reshape(h, w, 4)[::-1].copy()
    if img.is_float:
        # Float görseller doğrusal; sRGB'ye kaba dönüşüm (PNG / JPG zaten bayt)
        a[..., :3] = np.clip(a[..., :3], 0, 1) ** (1 / 2.2)
    bpy.data.images.remove(img)
    return a


def write_png(path, arr):
    arr = np.clip(np.asarray(arr) * 255 + 0.5, 0, 255).astype(np.uint8)
    hgt, wid = arr.shape[:2]
    ch = arr.shape[2]
    rows = np.concatenate([np.zeros((hgt, 1), np.uint8), arr.reshape(hgt, wid * ch)], 1)

    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", wid, hgt, 8, {3: 2, 4: 6}[ch], 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(rows.tobytes(), 6)))
        f.write(chunk(b"IEND", b""))


def resize(a, w, h):
    """Küçültmede 2×2 kutu ortalaması (mip), sonra çift doğrusal örnekleme"""
    w, h = max(1, int(w)), max(1, int(h))
    while a.shape[1] >= 2 * w and a.shape[0] >= 2 * h:
        hh, ww = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
        a = a[:hh, :ww].reshape(hh // 2, 2, ww // 2, 2, -1).mean(axis=(1, 3))
    hh, ww = a.shape[:2]
    ys = np.clip((np.arange(h) + 0.5) * hh / h - 0.5, 0, hh - 1)
    xs = np.clip((np.arange(w) + 0.5) * ww / w - 0.5, 0, ww - 1)
    y0 = np.floor(ys).astype(int)
    x0 = np.floor(xs).astype(int)
    y1 = np.minimum(y0 + 1, hh - 1)
    x1 = np.minimum(x0 + 1, ww - 1)
    fy = (ys - y0)[:, None, None]
    fx = (xs - x0)[None, :, None]
    top = a[y0][:, x0] * (1 - fx) + a[y0][:, x1] * fx
    bot = a[y1][:, x0] * (1 - fx) + a[y1][:, x1] * fx
    return top * (1 - fy) + bot * fy


def box_blur(a, r, axis):
    if r < 1:
        return a
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / (2 * r + 1)


def blur(a, r):
    """Üç geçişli kutu bulanıklığı ≈ Gauss"""
    r = max(0, int(r / 1.7))
    for _ in range(3):
        a = box_blur(box_blur(a, r, 0), r, 1)
    return a


def shift(a, dy, dx):
    out = np.zeros_like(a)
    h, w = a.shape[:2]
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = a[ys, xs]
    return out


def dilate(m, r):
    """Sekizgene yakın genişletme: kare (0.7r) + elmas (r)"""
    out = m.copy()
    k = int(round(r * 0.7))
    for _ in range(k):
        out = np.maximum.reduce([out, shift(out, 0, 1), shift(out, 0, -1)])
    for _ in range(k):
        out = np.maximum.reduce([out, shift(out, 1, 0), shift(out, -1, 0)])
    for _ in range(max(0, int(r) - k)):
        out = np.maximum.reduce([out, shift(out, 0, 1), shift(out, 0, -1), shift(out, 1, 0), shift(out, -1, 0)])
    return out


def over(dst, src):
    """Düz (premultiplied olmayan) alfa birleştirme; ikisi de RGBA"""
    sa = src[..., 3:4]
    da = dst[..., 3:4]
    oa = sa + da * (1 - sa)
    rgb = (src[..., :3] * sa + dst[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
    return np.concatenate([rgb, oa], 2)


def hex_rgb(s):
    s = s.strip().lstrip("#")
    try:
        return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
    except ValueError:
        return np.array([1.0, 0.77, 0.42], np.float32)


# ---------------------------------------------------------------------------
# Odak noktası


def auto_focus(img):
    """Belirginlik tepe noktası (ağırlık merkezi değil: iki odak arasında boşluğa düşer).
    Satır aykırılığı: yatay katmanları (gökyüzü, ufuk, dağ sıraları) dikine kesen nesne öne çıkar;
    merkez-çevre farkı (DoG): yerel kontrast. Hafif merkez önceliği."""
    h, w = img.shape[:2]
    k = max(1, int(max(w, h) / 256))
    s = img[: h // k * k, : w // k * k, :3].reshape(h // k, k, w // k, k, 3).mean(axis=(1, 3))
    row = np.linalg.norm(s - s.mean(1, keepdims=True), axis=2)
    dog = np.linalg.norm(blur(s, 2) - blur(s, 24), axis=2)
    e = row / max(row.max(), 1e-6) + dog / max(dog.max(), 1e-6)
    hh, ww = e.shape
    yy, xx = np.mgrid[0:hh, 0:ww]
    prior = np.exp(-(((xx / ww - 0.5) ** 2) + ((yy / hh - 0.5) ** 2)) / (2 * 0.4**2))
    m = blur(e, ww * 0.08) * prior
    if m.max() <= 1e-6:
        return 0.5, 0.5
    y, x = np.unravel_index(int(np.argmax(m)), m.shape)
    return float(x / ww), float(y / hh)


# ---------------------------------------------------------------------------
# Başlık → saydam logo (Blender metni, Workbench)


def render_title(title, subtitle, font_path, accent):
    scn = bpy.context.scene
    for ob in list(scn.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    font = None
    if font_path and os.path.exists(font_path):
        try:
            font = bpy.data.fonts.load(font_path)
        except RuntimeError as e:
            warnings.append("yazı tipi yüklenemedi: %s" % e)

    def text(body, size, y, align_y, bold):
        cu = bpy.data.curves.new("T", "FONT")
        cu.body = body
        cu.size = size
        cu.align_x = "CENTER"
        cu.align_y = align_y
        cu.space_line = 0.88
        cu.space_character = 1.04
        if font:
            cu.font = font
        try:
            cu.offset = bold  # kalınlaştırma
        except (AttributeError, TypeError):
            pass
        ob = bpy.data.objects.new("T", cu)
        ob.location = (0, y, 0)
        ob.color = (1, 1, 1, 1)
        scn.collection.objects.link(ob)
        return ob

    def bounds(obs):
        dg = bpy.context.evaluated_depsgraph_get()
        pts = []
        for ob in obs:
            ev = ob.evaluated_get(dg)
            me = ev.to_mesh()
            pts += [ob.matrix_world @ v.co for v in me.vertices]
            ev.to_mesh_clear()
        if not pts:
            return None
        xs = [p.x for p in pts]
        ys = [p.y for p in pts]
        return min(xs), max(xs), min(ys), max(ys)

    # Uzun başlık iki satıra (ortadaki boşluktan)
    body = title.strip()
    if len(body) > 16 and " " in body and "\n" not in body:
        mid = len(body) / 2
        cut = min((i for i, c in enumerate(body) if c == " "), key=lambda i: abs(i - mid))
        body = body[:cut] + "\n" + body[cut + 1:]
    obs = [text(body, 1.0, 0, "CENTER", 0.025)]
    bpy.context.view_layer.update()
    b = bounds(obs)
    if b is None:
        raise RuntimeError("başlık çizilemedi (yazı tipi karakterleri desteklemiyor olabilir)")
    if subtitle.strip():
        obs.append(text(subtitle.strip(), 0.36, b[2] - 0.22, "TOP", 0.0))
        bpy.context.view_layer.update()
        b = bounds(obs)
    x0, x1, y0, y1 = b
    bw, bh = x1 - x0, y1 - y0
    pad = 0.16 * max(bw, bh * 2)
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(bw, bh) + 2 * pad
    cam.location = ((x0 + x1) / 2, (y0 + y1) / 2, 10)
    scn.collection.objects.link(cam)
    scn.camera = cam
    r = scn.render
    W = 2400
    if bw >= bh:
        r.resolution_x, r.resolution_y = W, max(8, int(W * (bh + 2 * pad) / (bw + 2 * pad)))
    else:
        r.resolution_x, r.resolution_y = max(8, int(W * (bw + 2 * pad) / (bh + 2 * pad))), W
    r.resolution_percentage = 100
    r.engine = "BLENDER_WORKBENCH"
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    scn.display.shading.light = "FLAT"
    scn.display.shading.color_type = "OBJECT"
    try:
        scn.display.render_aa = "16"
    except TypeError:
        pass
    scn.view_settings.view_transform = "Standard"
    tmp = os.path.join(args.out_dir, "_title_mask.png")
    r.filepath = tmp
    bpy.ops.render.render(write_still=True)
    mask = load_image(tmp)[..., 3]
    os.remove(tmp)
    return style_logo(mask, accent)


def style_logo(mask, accent):
    """Alfa maskesinden logo: dikey degrade dolgu, koyu dış çizgi, yumuşak gölge"""
    h, w = mask.shape
    size = max(h, w)
    t = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    top = np.array([1.0, 0.98, 0.94], np.float32)
    bottom = 0.55 * accent + 0.45 * top
    fill = np.concatenate([np.broadcast_to(top * (1 - t) + bottom * t, (h, w, 3)), mask[..., None]], 2)
    edge = np.clip(dilate(mask, size * 0.0065), 0, 1)
    outline = np.concatenate([np.broadcast_to(np.array([0.05, 0.04, 0.06], np.float32), (h, w, 3)), edge[..., None]], 2)
    sh = np.clip(shift(blur(edge, size * 0.012), int(size * 0.008), int(size * 0.004)) * 0.7, 0, 1)
    shadow = np.concatenate([np.zeros((h, w, 3), np.float32), sh[..., None]], 2)
    out = np.zeros((h, w, 4), np.float32)
    for layer in (shadow, outline, fill):
        out = over(out, layer)
    return trim(out)


def trim(rgba, pad_frac=0.02):
    a = rgba[..., 3]
    ys, xs = np.nonzero(a > 0.01)
    if not len(xs):
        return rgba
    p = int(max(rgba.shape[:2]) * pad_frac)
    y0, y1 = max(0, ys.min() - p), min(a.shape[0], ys.max() + p + 1)
    x0, x1 = max(0, xs.min() - p), min(a.shape[1], xs.max() + p + 1)
    return rgba[y0:y1, x0:x1]


def logo_from_png(path):
    rgba = load_image(path)
    a = rgba[..., 3]
    h, w = a.shape
    size = max(h, w)
    sh = np.clip(shift(blur(a, size * 0.01), int(size * 0.008), int(size * 0.004)) * 0.6, 0, 1)
    out = np.concatenate([np.zeros((h, w, 3), np.float32), sh[..., None]], 2)
    return trim(over(out, rgba))


# ---------------------------------------------------------------------------
# Kapsül kompozisyonu

LAYOUT = {
    # konu hedef konumu (crop içinde), logo kutusu (en / boy oranı), logo merkezi
    "wide": {"subject": (0.33, 0.5), "box": (0.5, 0.56), "logo": (0.68, 0.5), "scrim": 0.42},
    "banner": {"subject": (0.3, 0.5), "box": (0.42, 0.62), "logo": (0.69, 0.5), "scrim": 0.42},
    "small": {"subject": (0.5, 0.5), "box": (0.86, 0.72), "logo": (0.5, 0.5), "scrim": 0.55},
    "tall": {"subject": (0.5, 0.36), "box": (0.84, 0.26), "logo": (0.5, 0.8), "scrim": 0.5},
    "square": {"subject": (0.5, 0.4), "box": (0.78, 0.36), "logo": (0.5, 0.76), "scrim": 0.48},
}


def crop_for(img, tw, th, focus, want):
    """Kapla-sığdır kırpma: konuyu crop içinde istenen yere koymaya çalışır; gerçek konum döner"""
    h, w = img.shape[:2]
    scale = max(tw / w, th / h)
    cw, ch = tw / scale, th / scale
    fx, fy = focus[0] * w, focus[1] * h
    x0 = min(max(fx - want[0] * cw, 0), w - cw)
    y0 = min(max(fy - want[1] * ch, 0), h - ch)
    crop = img[int(y0): int(round(y0 + ch)), int(x0): int(round(x0 + cw))]
    if scale > 1.02:
        warnings.append("anahtar görsel %dx%d, %dx%d için büyütüldü (daha büyük görsel önerilir)" % (w, h, tw, th))
    return resize(crop[..., :3], tw, th), ((fx - x0) / cw, (fy - y0) / ch)


def scrim(rgb, cx, cy, bw, bh, strength):
    h, w = rgb.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = np.maximum(0, np.abs(xx - cx) - bw / 2)
    dy = np.maximum(0, np.abs(yy - cy) - bh / 2)
    sigma = 0.16 * max(w, h)
    m = np.exp(-(dx**2 + dy**2) / (2 * sigma**2))
    r2 = ((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 2
    return rgb * (1 - strength * m)[..., None] * (1 - 0.18 * r2)[..., None]


def place_logo(rgb, logo, cx, cy, max_w, max_h):
    lh, lw = logo.shape[:2]
    s = min(max_w / lw, max_h / lh)
    nw, nh = max(1, int(lw * s)), max(1, int(lh * s))
    L = resize(logo, nw, nh)
    h, w = rgb.shape[:2]
    x0 = int(round(min(max(cx - nw / 2, 0), w - nw)))
    y0 = int(round(min(max(cy - nh / 2, 0), h - nh)))
    region = np.concatenate([rgb[y0: y0 + nh, x0: x0 + nw], np.ones((nh, nw, 1), np.float32)], 2)
    rgb = rgb.copy()
    rgb[y0: y0 + nh, x0: x0 + nw] = over(region, L)[..., :3]
    return rgb, (x0, y0, nw, nh)


def compose(img, logo, t, focus):
    tw, th, kind = t["w"], t["h"], t["logo"]
    lay = LAYOUT.get(t.get("layout", "wide"), LAYOUT["wide"])
    if kind == "only":
        lh, lw = logo.shape[:2]
        s = min(tw / lw, th / lh, 1.0 if max(lw, lh) <= max(tw, th) else 99)
        return resize(logo, int(lw * s), int(lh * s)), None
    rgb, subj = crop_for(img, tw, th, focus, lay["subject"] if kind == "yes" else (0.5, 0.5))
    if t.get("layout") == "background":
        g = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        rgb = blur(0.55 * rgb + 0.45 * g[..., None], max(tw, th) * 0.006) * 0.55
        return rgb, None
    if kind != "yes":
        return rgb, None
    lx, ly = lay["logo"]
    if t.get("layout", "wide") in ("wide", "banner"):
        # Konu ortada kaldıysa logo ortaya, değilse boş tarafa
        if abs(subj[0] - 0.5) < 0.1:
            lx = 0.5
        elif subj[0] > 0.5:
            lx = 1 - lx
    bw, bh = lay["box"][0] * tw, lay["box"][1] * th
    rgb = scrim(rgb, lx * tw, ly * th, bw * 0.8, bh * 0.8, lay["scrim"])
    rgb, box = place_logo(rgb, logo, lx * tw, ly * th, bw, bh)
    return rgb, box


# ---------------------------------------------------------------------------

spec = json.load(open(args.spec, encoding="utf-8"))
key = load_image(args.key_art)
H, W = key.shape[:2]
log("anahtar görsel %dx%d" % (W, H))
if args.focus != "auto":
    try:
        focus = tuple(min(1, max(0, float(v))) for v in args.focus.split(","))[:2]
    except ValueError:
        focus = auto_focus(key)
else:
    focus = auto_focus(key)
log("odak %.2f, %.2f" % focus)
accent = hex_rgb(args.accent)
need_logo = any(t["logo"] in ("yes", "only") for t in spec)
logo = None
if need_logo:
    if args.logo:
        logo = logo_from_png(args.logo)
    elif args.title.strip():
        logo = render_title(args.title, args.subtitle, args.font, accent)
    else:
        warnings.append("başlık ya da logo yok: logolu kapsüller logosuz üretildi")
out = []
for t in spec:
    if t["logo"] in ("yes", "only") and logo is None:
        if t["logo"] == "only":
            continue
        t = dict(t, logo="no")
    rgb, box = compose(key, logo, t, focus)
    path = os.path.join(args.out_dir, t["file"])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    write_png(path, rgb)
    out.append({"id": t["id"], "file": path, "w": int(rgb.shape[1]), "h": int(rgb.shape[0]), "logo_box": box})
    log("%s %dx%d" % (t["file"], rgb.shape[1], rgb.shape[0]))

json.dump({"files": out, "focus": list(focus), "key_art": [W, H], "logo": None if logo is None else [int(logo.shape[1]), int(logo.shape[0])], "warnings": sorted(set(warnings))}, open(args.stats, "w", encoding="utf-8"))
log("bitti: %d görsel" % len(out))
