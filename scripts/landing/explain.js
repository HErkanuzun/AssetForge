// SPDX-License-Identifier: AGPL-3.0-only
// Stüdyoların açıklayıcı "videoları": her stüdyonun üretim akışı 4–5 bölümlük, altyazılı, döngüde oynayan bir canlandırma.
// Video dosyası yok: her kare tuvalde çizilir. Bölüm başlıkları ve altyazılar sayfadaki listeden (data-tr / data-en) okunur.

const C = {
  bg: '#0b0d15',
  panel: '#141725',
  panel2: '#1b1f31',
  line: 'rgba(255,255,255,0.10)',
  text: '#eceef5',
  muted: '#a3a9bb',
  dim: '#6f7689',
  acc: '#ff6a2b',
  acc2: '#ffb36b',
  gold: '#ffc07a',
  cyan: '#5fe3ff',
  ok: '#34d399',
  bad: '#ff5d6c',
  wood: '#8a5330',
  iron: '#2b2e35'
}
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
const MONO = "ui-monospace, 'Cascadia Code', Consolas, monospace"
export const STEP_SECONDS = 4.2

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t)
const ease = (t) => {
  t = clamp01(t)
  return t * t * (3 - 2 * t)
}
/** Bölüm içi alt aralık: p ∈ [a, b] → 0..1 (yumuşak) */
const seg = (p, a, b) => ease((p - a) / (b - a))
const lerp = (a, b, t) => a + (b - a) * t
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

function rr(g, x, y, w, h, r) {
  g.beginPath()
  if (g.roundRect) g.roundRect(x, y, w, h, r)
  else g.rect(x, y, w, h)
}
function box(g, x, y, w, h, { r = 10, fill = C.panel, stroke = C.line, glow = 0 } = {}) {
  g.save()
  if (glow) {
    g.shadowColor = 'rgba(255,106,43,0.55)'
    g.shadowBlur = glow
  }
  rr(g, x, y, w, h, r)
  g.fillStyle = fill
  g.fill()
  g.shadowBlur = 0
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = 1
    g.stroke()
  }
  g.restore()
}
function txt(g, s, x, y, { size = 14, color = C.text, weight = 500, align = 'left', mono = false, base = 'middle', alpha = 1 } = {}) {
  g.save()
  g.globalAlpha *= alpha
  g.font = `${weight} ${size}px ${mono ? MONO : FONT}`
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = base
  g.fillText(s, x, y)
  g.restore()
}
function tick(g, x, y, s, color = C.ok, k = 1) {
  g.save()
  g.strokeStyle = color
  g.lineWidth = Math.max(2, s / 6)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  const pts = [
    [x - s * 0.35, y],
    [x - s * 0.08, y + s * 0.28],
    [x + s * 0.4, y - s * 0.3]
  ]
  const n = k * 2
  g.moveTo(...pts[0])
  if (n > 0) g.lineTo(lerp(pts[0][0], pts[1][0], Math.min(1, n)), lerp(pts[0][1], pts[1][1], Math.min(1, n)))
  if (n > 1) g.lineTo(lerp(pts[1][0], pts[2][0], n - 1), lerp(pts[1][1], pts[2][1], n - 1))
  g.stroke()
  g.restore()
}
function ring(g, x, y, r, k, label) {
  g.save()
  g.lineWidth = r * 0.22
  g.strokeStyle = 'rgba(255,255,255,0.08)'
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.stroke()
  const gr = g.createLinearGradient(x - r, y, x + r, y)
  gr.addColorStop(0, C.acc)
  gr.addColorStop(1, C.gold)
  g.strokeStyle = gr
  g.lineCap = 'round'
  g.beginPath()
  g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
  g.stroke()
  g.restore()
  txt(g, label, x, y, { size: r * 0.62, weight: 700, align: 'center', mono: true })
}
const T = (pair, lang) => (Array.isArray(pair) ? (lang === 'tr' ? pair[0] : pair[1]) : pair)

// --- Basit 3B: dönen sandık (tel → dolu) -------------------------------------------------------------------------------
function chestGeo(seg = 8) {
  const V = []
  const E = []
  const F = []
  const w = 0.7
  const h = 0.42
  const d = 0.45
  const base = (x, y, z) => V.push([x, y, z]) - 1
  const b = [
    [-w, 0, -d],
    [w, 0, -d],
    [w, 0, d],
    [-w, 0, d],
    [-w, h, -d],
    [w, h, -d],
    [w, h, d],
    [-w, h, d]
  ].map((p) => base(...p))
  const quads = [
    [b[0], b[1], b[2], b[3], 0.5],
    [b[3], b[2], b[6], b[7], 1],
    [b[1], b[5], b[6], b[2], 0.8],
    [b[0], b[3], b[7], b[4], 0.7],
    [b[0], b[4], b[5], b[1], 0.6]
  ]
  // kavisli kapak: yarım silindir
  const ringL = []
  const ringR = []
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI
    const z = Math.cos(a) * d
    const y = h + Math.sin(a) * d * 0.75
    ringL.push(base(-w, y, z))
    ringR.push(base(w, y, z))
  }
  for (let i = 0; i < seg; i++) quads.push([ringL[i], ringR[i], ringR[i + 1], ringL[i + 1], 0.85 + Math.sin((i / seg) * Math.PI) * 0.15])
  for (const q of quads) {
    F.push(q)
    for (let k = 0; k < 4; k++) E.push([q[k], q[(k + 1) % 4]])
  }
  for (let i = 0; i < seg; i++) {
    F.push([ringL[0], ringL[i], ringL[i + 1], ringL[i + 1], 0.75])
    F.push([ringR[0], ringR[i + 1], ringR[i], ringR[i], 0.8])
  }
  return { V, E, F }
}
const CHEST = chestGeo(8)
function project(V, yaw, cx, cy, s) {
  const c = Math.cos(yaw)
  const sn = Math.sin(yaw)
  return V.map(([x, y, z]) => {
    const X = x * c - z * sn
    const Z = x * sn + z * c
    const Y = y - 0.3
    const pitchY = Y * 0.94 + Z * 0.32
    const pitchZ = Z * 0.94 - Y * 0.32
    const k = 3 / (3 + pitchZ)
    return [cx + X * s * k, cy - pitchY * s * k, pitchZ]
  })
}
function drawChest(g, cx, cy, s, yaw, { wire = 1, fill = 1, edges = 1, color = [138, 83, 48] } = {}) {
  const P = project(CHEST.V, yaw, cx, cy, s)
  if (fill > 0) {
    const faces = CHEST.F.map((f) => ({ f, z: (P[f[0]][2] + P[f[1]][2] + P[f[2]][2] + P[f[3]][2]) / 4 })).sort((a, b) => b.z - a.z)
    for (const { f } of faces) {
      const [a, b, c2, d] = f
      // arka yüzleri atla
      const cross = (P[b][0] - P[a][0]) * (P[c2][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c2][0] - P[a][0])
      if (cross > 0 && a !== b) continue
      const k = f[4] * (0.75 + 0.25 * Math.cos(yaw * 0.5))
      g.fillStyle = `rgba(${Math.round(color[0] * k)},${Math.round(color[1] * k)},${Math.round(color[2] * k)},${fill})`
      g.beginPath()
      g.moveTo(...P[a].slice(0, 2))
      g.lineTo(...P[b].slice(0, 2))
      g.lineTo(...P[c2].slice(0, 2))
      g.lineTo(...P[d].slice(0, 2))
      g.closePath()
      g.fill()
    }
  }
  if (wire > 0) {
    g.save()
    g.strokeStyle = `rgba(255,179,107,${0.85 * wire})`
    g.lineWidth = 1.2
    g.beginPath()
    const n = Math.floor(CHEST.E.length * edges)
    for (let i = 0; i < n; i++) {
      const [a, b] = CHEST.E[i]
      g.moveTo(P[a][0], P[a][1])
      g.lineTo(P[b][0], P[b][1])
    }
    g.stroke()
    g.restore()
  }
}

// --- Küçük piksel sprite (kalkan) ---------------------------------------------------------------------------------------------
const SHIELD = [
  '....11111111....',
  '...1222222221...',
  '..122333333221..',
  '..123344443321..',
  '..123344443321..',
  '..123344443321..',
  '..122333333221..',
  '..122233332221..',
  '...1222332221...',
  '...1122222211...',
  '....11222211....',
  '.....112211.....',
  '......1111......'
]
const SHIELD_PAL = { 1: '#2b1a12', 2: '#b0473b', 3: '#e8d6b0', 4: '#f0b941' }
// yürüyen minik figür: kare başına bacak açısı
function stick(g, x, y, s, phase, { color = C.text, alpha = 1, lean = 0, amp = 1 } = {}) {
  g.save()
  g.globalAlpha *= alpha
  g.strokeStyle = color
  g.lineWidth = Math.max(2, s * 0.09)
  g.lineCap = 'round'
  const leg = Math.sin(phase) * 0.6 * amp
  const arm = -Math.sin(phase) * 0.7 * amp
  const hipY = y - s * 0.9
  const neckY = y - s * 1.6
  const hx = x + lean * s * 0.2
  g.beginPath()
  g.moveTo(x, hipY)
  g.lineTo(hx, neckY)
  for (const k of [1, -1]) {
    g.moveTo(x, hipY)
    g.lineTo(x + Math.sin(leg * k) * s * 0.5, hipY + Math.cos(leg * k) * s * 0.9)
    g.moveTo(hx, neckY + s * 0.12)
    g.lineTo(hx + Math.sin(arm * k) * s * 0.45, neckY + s * 0.12 + Math.cos(arm * k) * s * 0.55)
  }
  g.stroke()
  g.beginPath()
  g.arc(hx, neckY - s * 0.22, s * 0.2, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  g.restore()
}

// --- Yumuşak parçacık sprite'ı (renk başına bir kez çizilir) -------------------------------------------------------------------
const glowCache = new Map()
function glow(rgb) {
  let c = glowCache.get(rgb)
  if (c) return c
  c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, `rgba(${rgb},1)`)
  gr.addColorStop(0.4, `rgba(${rgb},0.55)`)
  gr.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  glowCache.set(rgb, c)
  return c
}
/** Ateş parçacığının yaşa göre rengi */
const fireRgb = (k) => (k < 0.25 ? '255,236,180' : k < 0.55 ? '255,140,50' : k < 0.8 ? '200,70,40' : '90,70,70')

// --- Değer gürültüsü (doku sahneleri) ---------------------------------------------------------------------------------------
function vnoise(x, y) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const h = (a, b) => hash(a * 57 + b * 131)
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v)
}
const texCache = new Map()
/** Döşenebilir taş/tuğla benzeri doku haritaları (renk, yükseklik, normal, pürüzlülük) — bir kez hesaplanır */
function texMaps(n = 64) {
  if (texCache.has(n)) return texCache.get(n)
  const H = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // döşenebilir: koordinatlar çevrede sarılır
      let v = 0
      let a = 0.5
      let f = 4
      for (let o = 0; o < 4; o++) {
        const fx = (x / n) * f
        const fy = (y / n) * f
        const w = (xx, yy) => vnoise(((xx % f) + f) % f, ((yy % f) + f) % f)
        const x0 = Math.floor(fx)
        const y0 = Math.floor(fy)
        const tx = fx - x0
        const ty = fy - y0
        const u = tx * tx * (3 - 2 * tx)
        const vv = ty * ty * (3 - 2 * ty)
        v += a * lerp(lerp(w(x0, y0), w(x0 + 1, y0), u), lerp(w(x0, y0 + 1), w(x0 + 1, y0 + 1), u), vv)
        a *= 0.5
        f *= 2
      }
      // tuğla harcı
      const row = Math.floor((y / n) * 4)
      const bx = ((x / n) * 2 + (row % 2) * 0.5) % 1
      const by = ((y / n) * 4) % 1
      const mortar = Math.min(bx, 1 - bx) < 0.05 || Math.min(by, 1 - by) < 0.08 ? 0.35 : 1
      H[y * n + x] = v * mortar
    }
  const mk = (fn) => {
    const c = document.createElement('canvas')
    c.width = c.height = n
    const g = c.getContext('2d')
    const im = g.createImageData(n, n)
    for (let i = 0; i < n * n; i++) {
      const [r, gg, b] = fn(i % n, Math.floor(i / n), H[i])
      im.data.set([r, gg, b, 255], i * 4)
    }
    g.putImageData(im, 0, 0)
    return c
  }
  const at = (x, y) => H[((y + n) % n) * n + ((x + n) % n)]
  const maps = {
    height: mk((x, y, h) => [h * 255, h * 255, h * 255]),
    color: mk((x, y, h) => (h < 0.36 ? [120, 112, 100] : [150 + h * 70, 72 + h * 40, 52 + h * 22])),
    normal: mk((x, y) => {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 3
      const dy = (at(x, y - 1) - at(x, y + 1)) * 3
      const l = Math.hypot(dx, dy, 1)
      return [(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128]
    }),
    rough: mk((x, y, h) => {
      const v = h < 0.36 ? 230 : 120 + (1 - h) * 90
      return [v, v, v]
    })
  }
  texCache.set(n, maps)
  return maps
}

// --- Sahne parçaları: (g, w, h, p, t, o, lang) — p bölümün ilerlemesi (0..1), t saniye ---------------------------------------
const S = {
  /** Yazılan istem + çıkan etiketler */
  prompt(g, w, h, p, t, o, lang) {
    const bw = w * 0.78
    const bx = (w - bw) / 2
    const by = h * 0.3
    txt(g, T(o.label, lang), bx, by - h * 0.07, { size: h * 0.045, color: C.muted, weight: 600 })
    box(g, bx, by, bw, h * 0.16, { r: 12, fill: C.panel2, stroke: 'rgba(255,140,80,0.45)', glow: 18 * seg(p, 0, 0.2) })
    const s = T(o.text, lang)
    const n = Math.floor(s.length * seg(p, 0.05, 0.55))
    const shown = s.slice(0, n)
    g.save()
    g.font = `500 ${h * 0.05}px ${FONT}`
    const tw = g.measureText(shown).width
    g.restore()
    txt(g, shown, bx + 16, by + h * 0.08, { size: h * 0.05 })
    if (Math.floor(t * 2) % 2 === 0 || p < 0.55) {
      g.fillStyle = C.acc2
      g.fillRect(bx + 18 + tw, by + h * 0.05, 2, h * 0.06)
    }
    const chips = o.chips || []
    let x = bx
    chips.forEach((c, i) => {
      const k = seg(p, 0.55 + i * 0.08, 0.68 + i * 0.08)
      if (k <= 0) return
      const label = T(c, lang)
      g.save()
      g.font = `600 ${h * 0.038}px ${FONT}`
      const cw = g.measureText(label).width + 22
      g.restore()
      g.save()
      g.globalAlpha = k
      g.translate(0, (1 - k) * 8)
      box(g, x, by + h * 0.22, cw, h * 0.075, { r: 8, fill: 'rgba(255,106,43,0.14)', stroke: 'rgba(255,140,80,0.5)' })
      txt(g, label, x + 11, by + h * 0.22 + h * 0.0375, { size: h * 0.038, color: C.gold, weight: 600 })
      g.restore()
      x += cw + 8
    })
  },

  /** Gürültüden netleşen görsel (yayılım), sonra puan rozeti */
  image(g, w, h, p, t, o, lang) {
    const size = h * 0.72
    const x = (w - size) / 2
    const y = h * 0.12
    box(g, x - 6, y - 6, size + 12, size + 12, { r: 14, fill: '#f2efe9', stroke: null })
    const img = o.img?.complete && o.img.naturalWidth ? o.img : null
    const k = seg(p, 0.08, 0.75)
    const res = Math.max(4, Math.round(lerp(5, 160, k * k)))
    const off = S._off || (S._off = document.createElement('canvas'))
    off.width = off.height = res
    const og = off.getContext('2d')
    if (img) og.drawImage(img, 0, 0, res, res)
    else drawChest(og, res / 2, res * 0.62, res * 0.55, 0.7, { wire: 0, fill: 1 })
    g.save()
    g.imageSmoothingEnabled = k > 0.85
    g.drawImage(off, x, y, size, size)
    // gürültü katmanı
    const cells = 18
    const cs = size / cells
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < cells; j++) {
        const a = (1 - k) * (0.5 + 0.5 * hash(i * 31 + j * 17 + Math.floor(t * 8)))
        if (a < 0.02) continue
        const v = Math.floor(hash(i * 13 + j * 7 + Math.floor(t * 10)) * 255)
        g.fillStyle = `rgba(${v},${v},${v},${a})`
        g.fillRect(x + i * cs, y + j * cs, cs + 0.5, cs + 0.5)
      }
    g.restore()
    const b = seg(p, 0.78, 0.9)
    if (b > 0) {
      g.save()
      g.globalAlpha = b
      box(g, x + size - 96, y + size - 40, 104, 34, { r: 9, fill: 'rgba(10,12,18,0.88)', stroke: 'rgba(52,211,153,0.6)' })
      tick(g, x + size - 78, y + size - 23, 14, C.ok, b)
      txt(g, o.score || '7.5/10', x + size - 62, y + size - 23, { size: 14, weight: 700, mono: true })
      g.restore()
    }
    txt(g, T(o.tag || ['Konsept görsel', 'Concept image'], lang), x, y + size + h * 0.06, { size: h * 0.04, color: C.muted, weight: 600 })
  },

  /** Dönen tel kafes → dolu model → PBR haritaları */
  mesh(g, w, h, p, t, o, lang) {
    const yaw = t * 0.7
    drawChest(g, w * 0.5, h * 0.52, h * 0.42, yaw, { edges: seg(p, 0, 0.45), wire: 1 - seg(p, 0.6, 0.9) * 0.7, fill: seg(p, 0.4, 0.75) })
    const maps = [
      [['Renk', 'Color'], '#8a5330'],
      [['Normal', 'Normal'], '#8080ff'],
      [['Metal', 'Metal'], '#3a3d44'],
      [['Pürüzlülük', 'Roughness'], '#9a9a9a']
    ]
    const tw = w * 0.17
    const x0 = (w - (tw * 4 + 24)) / 2
    maps.forEach(([n, c], i) => {
      const k = seg(p, 0.62 + i * 0.07, 0.74 + i * 0.07)
      if (k <= 0) return
      g.save()
      g.globalAlpha = k
      const x = x0 + i * (tw + 8)
      const y = h * 0.8
      box(g, x, y, tw, h * 0.12, { r: 8, fill: C.panel2 })
      g.fillStyle = c
      rr(g, x + 6, y + 6, h * 0.08, h * 0.08, 5)
      g.fill()
      txt(g, T(n, lang), x + h * 0.1 + 6, y + h * 0.06, { size: h * 0.035, color: C.muted, weight: 600 })
      g.restore()
    })
    txt(g, `${Math.round(lerp(0, 30000, seg(p, 0, 0.5))).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US')} ${lang === 'tr' ? 'üçgen' : 'triangles'}`, w * 0.06, h * 0.1, {
      size: h * 0.04,
      color: C.gold,
      mono: true,
      weight: 700
    })
  },

  /** Ölçek, pivot ve LOD zinciri */
  lod(g, w, h, p, t, o, lang) {
    const counts = ['30.000', '15.000', '7.500', '3.600']
    const yaw = 0.6 + Math.sin(t * 0.6) * 0.25
    for (let i = 0; i < 4; i++) {
      const k = seg(p, i * 0.16, i * 0.16 + 0.2)
      if (k <= 0) continue
      const cx = w * (0.16 + i * 0.225)
      const s = h * 0.24 * (1 - i * 0.12)
      g.save()
      g.globalAlpha = k
      drawChest(g, cx, h * 0.5, s, yaw, { wire: 0.25 + i * 0.25, fill: 1 - i * 0.18, edges: 1 })
      txt(g, `LOD${i}`, cx, h * 0.72, { size: h * 0.045, weight: 700, align: 'center' })
      txt(g, counts[i], cx, h * 0.79, { size: h * 0.038, color: C.gold, align: 'center', mono: true })
      g.restore()
    }
    // pivot ve ölçek cetveli
    const k = seg(p, 0.7, 0.85)
    if (k > 0) {
      g.save()
      g.globalAlpha = k
      g.strokeStyle = C.cyan
      g.lineWidth = 2
      const y = h * 0.88
      g.beginPath()
      g.moveTo(w * 0.1, y)
      g.lineTo(w * 0.9, y)
      g.moveTo(w * 0.1, y - 6)
      g.lineTo(w * 0.1, y + 6)
      g.moveTo(w * 0.9, y - 6)
      g.lineTo(w * 0.9, y + 6)
      g.stroke()
      txt(g, lang === 'tr' ? 'pivot tabanda · gerçek ölçü · adlandırıldı' : 'pivot at base · real scale · named', w * 0.5, y + h * 0.05, {
        size: h * 0.036,
        color: C.cyan,
        align: 'center',
        weight: 600
      })
      g.restore()
    }
  },

  /** Kalite kontrol listesi ve puan halkası */
  check(g, w, h, p, t, o, lang) {
    const items = o.items || []
    const score = o.score ?? 8
    const k = seg(p, 0.05, 0.75)
    ring(g, w * 0.24, h * 0.46, h * 0.2, (score / 10) * k, (score * k).toFixed(1))
    items.forEach((it, i) => {
      const a = seg(p, 0.1 + i * 0.12, 0.22 + i * 0.12)
      const y = h * 0.22 + i * h * 0.13
      g.save()
      g.globalAlpha = 0.35 + a * 0.65
      box(g, w * 0.46, y - h * 0.05, w * 0.46, h * 0.1, { r: 8, fill: C.panel2 })
      txt(g, T(it, lang), w * 0.46 + h * 0.1, y, { size: h * 0.04, weight: 600 })
      tick(g, w * 0.46 + h * 0.05, y, h * 0.045, C.ok, a)
      g.restore()
    })
    const b = seg(p, 0.82, 0.92)
    if (b > 0) {
      g.save()
      g.globalAlpha = b
      box(g, w * 0.24 - 46, h * 0.76, 92, h * 0.09, { r: 999, fill: 'rgba(52,211,153,0.16)', stroke: 'rgba(52,211,153,0.6)' })
      txt(g, lang === 'tr' ? 'GEÇTİ' : 'PASSED', w * 0.24, h * 0.805, { size: h * 0.04, weight: 800, color: C.ok, align: 'center' })
      if (o.note) txt(g, T(o.note, lang), w * 0.46, h * 0.22 + items.length * h * 0.13, { size: h * 0.034, color: C.gold, weight: 600 })
      g.restore()
    }
  },

  /** Unreal içerik tarayıcısı: satırlar teker teker */
  ue(g, w, h, p, t, o, lang) {
    const rows = o.rows || []
    const x = w * 0.12
    const bw = w * 0.76
    const bh = h * (0.2 + rows.length * 0.085 + 0.06)
    const top = (h - bh) / 2
    g.save()
    g.translate(0, top - h * 0.1)
    box(g, x, h * 0.1, bw, bh, { r: 12, fill: '#11131c' })
    box(g, x, h * 0.1, bw, h * 0.1, { r: 12, fill: '#1a1d29', stroke: null })
    txt(g, o.head || 'Content Browser', x + 16, h * 0.15, { size: h * 0.04, weight: 700, color: C.muted, mono: true })
    rows.forEach(([depth, name, kind], i) => {
      const k = seg(p, 0.08 + i * 0.1, 0.18 + i * 0.1)
      if (k <= 0) return
      const y = h * 0.27 + i * h * 0.085
      g.save()
      g.globalAlpha = k
      g.translate((1 - k) * 12, 0)
      const ix = x + 18 + depth * 18
      g.fillStyle = kind === 'dir' ? C.gold : kind === 'tex' ? C.cyan : kind === 'snd' ? '#a78bfa' : C.acc2
      rr(g, ix, y - h * 0.022, h * 0.044, h * 0.044, 3)
      g.fill()
      txt(g, T(name, lang), ix + h * 0.06, y, { size: h * 0.038, mono: true, color: kind === 'dir' ? C.text : '#d6dae6' })
      g.restore()
    })
    const b = seg(p, 0.85, 0.95)
    if (b > 0) {
      g.save()
      g.globalAlpha = b
      txt(g, T(o.done || ['Unreal Engine 5’e aktarıldı', 'Imported into Unreal Engine 5'], lang), x + bw - 16, h * 0.15, { size: h * 0.038, weight: 700, color: C.ok, align: 'right' })
      g.restore()
    }
    g.restore()
  },

  /** Katmanlardan oluşan dalga: gürültü, ton, zarf → birleşik */
  wave(g, w, h, p, t, o, lang) {
    const lanes = [
      [['Gürültü patlaması', 'Noise burst'], C.muted, (x) => (hash(Math.floor(x * 900)) * 2 - 1) * Math.exp(-x * 9)],
      [['Metalik tını', 'Metallic ring'], C.cyan, (x) => (Math.sin(x * 140) * 0.6 + Math.sin(x * 233) * 0.4) * Math.exp(-x * 3.2)],
      [['Zarf', 'Envelope'], C.gold, (x) => Math.exp(-x * 4) * (x < 0.02 ? x / 0.02 : 1)]
    ]
    const lh = h * 0.17
    lanes.forEach(([name, col, fn], i) => {
      const k = seg(p, i * 0.14, i * 0.14 + 0.25)
      const y = h * 0.15 + i * (lh + h * 0.04)
      box(g, w * 0.06, y, w * 0.88, lh, { r: 8, fill: C.panel2 })
      txt(g, T(name, lang), w * 0.08, y + 14, { size: h * 0.034, color: C.muted, weight: 600 })
      g.save()
      g.strokeStyle = col
      g.lineWidth = 1.5
      g.beginPath()
      const n = Math.floor(260 * k)
      for (let j = 0; j <= n; j++) {
        const xx = j / 260
        const px = w * 0.08 + xx * w * 0.84
        const py = y + lh * 0.58 - fn(xx) * lh * 0.36
        if (j) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.stroke()
      g.restore()
    })
    const k = seg(p, 0.55, 0.9)
    const y = h * 0.15 + 3 * (lh + h * 0.04)
    box(g, w * 0.06, y, w * 0.88, lh * 1.05, { r: 8, fill: 'rgba(255,106,43,0.08)', stroke: 'rgba(255,140,80,0.4)' })
    txt(g, lang === 'tr' ? 'Sonuç' : 'Result', w * 0.08, y + 14, { size: h * 0.034, color: C.acc2, weight: 700 })
    g.save()
    g.strokeStyle = C.acc
    g.lineWidth = 1.6
    g.beginPath()
    const n = Math.floor(260 * k)
    for (let j = 0; j <= n; j++) {
      const xx = j / 260
      const v = (lanes[0][2](xx) * 0.5 + lanes[1][2](xx)) * lanes[2][2](xx)
      const px = w * 0.08 + xx * w * 0.84
      const py = y + lh * 0.6 - v * lh * 0.45
      if (j) g.lineTo(px, py)
      else g.moveTo(px, py)
    }
    g.stroke()
    g.restore()
  },

  /** Aynı tariften altı varyasyon */
  variants(g, w, h, p, t, o, lang) {
    const count = o.n || 6
    const cols = count === 4 ? 2 : 3
    for (let i = 0; i < count; i++) {
      const k = seg(p, i * 0.08, i * 0.08 + 0.2)
      if (k <= 0) continue
      const cx = i % cols
      const cy = Math.floor(i / cols)
      const bw = (w * 0.84 - (cols - 1) * w * 0.03) / cols
      const bh = h * 0.3
      const x = w * 0.08 + cx * (bw + w * 0.03)
      const y = h * 0.14 + cy * (bh + h * 0.06)
      const on = Math.floor(t * 2.5) % count === i && p > 0.55
      g.save()
      g.globalAlpha = k
      box(g, x, y, bw, bh, { r: 10, fill: on ? 'rgba(255,106,43,0.14)' : C.panel2, stroke: on ? 'rgba(255,140,80,0.7)' : C.line })
      g.strokeStyle = on ? C.acc2 : C.cyan
      g.lineWidth = 1.4
      g.beginPath()
      const f1 = 120 + i * 17
      const dec = 3 + hash(i) * 3
      for (let j = 0; j <= 120; j++) {
        const xx = j / 120
        const v = (Math.sin(xx * f1) * 0.6 + (hash(j + i * 300) * 2 - 1) * 0.4 * Math.exp(-xx * 10)) * Math.exp(-xx * dec)
        const px = x + 10 + xx * (bw - 20)
        const py = y + bh * 0.55 - v * bh * 0.35
        if (j) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.stroke()
      txt(g, `v${i + 1}`, x + 10, y + 14, { size: h * 0.034, color: C.muted, mono: true })
      g.restore()
    }
  },

  /** Ses seviyesi ölçümü: hedef çizgisi, kırpılan tepeler */
  meter(g, w, h, p, t, o, lang) {
    const k = seg(p, 0.05, 0.7)
    const x = w * 0.08
    const ww = w * 0.62
    const y = h * 0.5
    g.save()
    for (let i = 0; i < 90; i++) {
      const xx = i / 90
      let a = Math.abs(Math.sin(i * 0.7) * 0.6 + Math.sin(i * 0.23) * 0.4) * (0.4 + 0.6 * hash(i))
      const lim = lerp(1.1, 0.8, k)
      const clipped = a > lim
      a = Math.min(a, lim)
      g.fillStyle = clipped && k < 0.5 ? C.bad : C.acc2
      const bh = a * h * 0.32
      g.fillRect(x + xx * ww, y - bh, ww / 90 - 1, bh * 2)
    }
    g.restore()
    // LUFS göstergesi
    const mx = w * 0.78
    box(g, mx, h * 0.14, w * 0.12, h * 0.72, { r: 10, fill: C.panel2 })
    const target = o.lufs ?? -18
    const lv = lerp(0.2, 0.62, k)
    const gr = g.createLinearGradient(0, h * 0.86, 0, h * 0.14)
    gr.addColorStop(0, C.ok)
    gr.addColorStop(0.7, C.gold)
    gr.addColorStop(1, C.bad)
    g.fillStyle = gr
    rr(g, mx + 8, h * 0.86 - 8 - lv * h * 0.66, w * 0.12 - 16, lv * h * 0.66, 6)
    g.fill()
    g.strokeStyle = C.text
    g.setLineDash([4, 4])
    g.beginPath()
    g.moveTo(mx - 10, h * 0.86 - 8 - 0.62 * h * 0.66)
    g.lineTo(mx + w * 0.12 + 4, h * 0.86 - 8 - 0.62 * h * 0.66)
    g.stroke()
    g.setLineDash([])
    txt(
      g,
      `${lerp(-30, target, k)
        .toFixed(1)
        .replace('.', lang === 'tr' ? ',' : '.')} LUFS`,
      mx + w * 0.06,
      h * 0.09,
      { size: h * 0.04, align: 'center', mono: true, color: C.gold, weight: 700 }
    )
    const b = seg(p, 0.75, 0.88)
    if (b > 0) txt(g, lang === 'tr' ? '✓ kırpılma yok · sessizlik kırpıldı' : '✓ no clipping · silence trimmed', x, h * 0.9, { size: h * 0.04, color: C.ok, weight: 600, alpha: b })
  },

  /** Adım sıralayıcı ızgarası + oynatma kafası */
  grid16(g, w, h, p, t, o, lang) {
    const rows = o.rows || ['Kick', 'Snare', 'Hat', 'Bass']
    const pat = o.pattern || ['x...x...x...x...', '....x.......x...', '..x...x...x...x.', 'x..x..x...x..x..']
    const x0 = w * 0.18
    const cw = (w * 0.76) / 16
    const ch = h * 0.13
    const head = p > 0.5 ? Math.floor((t * 6) % 16) : -1
    rows.forEach((r, i) => {
      const y = h * 0.2 + i * (ch + h * 0.035)
      txt(g, r, w * 0.04, y + ch / 2, { size: h * 0.04, color: C.muted, weight: 600 })
      for (let j = 0; j < 16; j++) {
        const on = pat[i][j] === 'x' && seg(p, ((i * 16 + j) / 64) * 0.45, ((i * 16 + j) / 64) * 0.45 + 0.05) > 0.5
        const hit = on && j === head
        g.fillStyle = hit ? '#fff' : on ? (j % 4 === 0 ? C.acc : C.acc2) : j % 4 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.05)'
        rr(g, x0 + j * cw + 2, y, cw - 4, ch, 5)
        g.fill()
      }
    })
    if (head >= 0) {
      g.fillStyle = 'rgba(255,192,122,0.18)'
      g.fillRect(x0 + head * cw, h * 0.17, cw, rows.length * (ch + h * 0.035) + h * 0.02)
    }
  },

  /** Vuruş gücü ve swing */
  groove(g, w, h, p, t, o, lang) {
    const n = 16
    const x0 = w * 0.08
    const cw = (w * 0.84) / n
    const sw = seg(p, 0.35, 0.7) * cw * 0.33
    for (let j = 0; j < n; j++) {
      const vel = j % 4 === 0 ? 1 : j % 2 === 0 ? 0.65 : 0.35 + hash(j) * 0.3
      const k = seg(p, 0, 0.35)
      const vh = h * 0.5 * lerp(0.6, vel, k)
      const x = x0 + j * cw + (j % 2 === 1 ? sw : 0)
      g.fillStyle = j % 4 === 0 ? C.acc : C.acc2
      rr(g, x + 3, h * 0.72 - vh, cw - 6, vh, 4)
      g.fill()
    }
    txt(g, lang === 'tr' ? 'vuruş gücü' : 'velocity', x0, h * 0.14, { size: h * 0.04, color: C.muted, weight: 600 })
    txt(g, `swing ${Math.round(seg(p, 0.35, 0.7) * 58)}%`, w * 0.92, h * 0.14, { size: h * 0.04, color: C.gold, mono: true, align: 'right', weight: 700 })
  },

  /** Akor blokları ve üstünde ezgi */
  chords(g, w, h, p, t, o, lang) {
    const names = o.names || ['Am', 'F', 'C', 'G']
    const bw = w * 0.2
    const x0 = w * 0.1
    names.forEach((n, i) => {
      const k = seg(p, i * 0.1, i * 0.1 + 0.2)
      if (k <= 0) return
      g.save()
      g.globalAlpha = k
      box(g, x0 + i * (bw + 6), h * 0.62, bw, h * 0.2, { r: 10, fill: 'rgba(95,227,255,0.1)', stroke: 'rgba(95,227,255,0.45)' })
      txt(g, n, x0 + i * (bw + 6) + bw / 2, h * 0.72, { size: h * 0.06, weight: 800, align: 'center', color: C.cyan })
      g.restore()
    })
    const notes = [76, 74, 72, 69, 72, 74, 72, 69, 67, 69, 76, 79, 76, 74, 72, 74, 71, 67]
    const k = seg(p, 0.45, 0.95)
    for (let i = 0; i < Math.floor(notes.length * k); i++) {
      const x = x0 + (i / notes.length) * (bw * 4 + 18) + 6
      const y = h * 0.52 - (notes[i] - 64) * h * 0.022
      g.fillStyle = C.gold
      rr(g, x, y, (bw * 4) / notes.length - 3, h * 0.035, 4)
      g.fill()
    }
    txt(g, lang === 'tr' ? 'ezgi' : 'melody', x0, h * 0.13, { size: h * 0.04, color: C.muted, weight: 600 })
  },

  /** Katman şeritleri (DAW) ve oynatma kafası */
  tracks(g, w, h, p, t, o, lang) {
    const names = o.names || []
    const cols = [C.cyan, '#a78bfa', C.acc, C.gold, C.ok]
    const x0 = w * 0.25
    const lw = w * 0.69
    const lh = Math.min(h * 0.14, (h * 0.7) / names.length - 6)
    names.forEach((n, i) => {
      const k = seg(p, i * 0.15, i * 0.15 + 0.2)
      const y = h * 0.15 + i * (lh + 8)
      g.save()
      g.globalAlpha = 0.25 + 0.75 * k
      txt(g, T(n, lang), w * 0.05, y + lh / 2, { size: h * 0.038, weight: 600, color: k > 0.5 ? C.text : C.dim })
      box(g, x0, y, lw, lh, { r: 6, fill: C.panel2 })
      const blocks = 4
      for (let b = 0; b < blocks; b++) {
        const bk = clamp01(k * blocks - b)
        if (bk <= 0) continue
        const bx = x0 + b * (lw / blocks) + 3
        const bw = (lw / blocks - 6) * bk
        g.fillStyle = cols[i % cols.length]
        g.globalAlpha = (0.25 + 0.75 * k) * 0.3
        rr(g, bx, y + 3, bw, lh - 6, 4)
        g.fill()
        // içindeki notalar
        g.globalAlpha = (0.25 + 0.75 * k) * 0.9
        const notes = 8
        for (let n = 0; n < notes; n++) {
          const nx = bx + (n / notes) * (lw / blocks - 6)
          if (nx > bx + bw - 3) break
          const ny = y + 5 + hash(i * 97 + n * 13 + (b % 2) * 7) * (lh - 14)
          g.fillRect(nx + 1, ny, (lw / blocks - 6) / notes - 3, 4)
        }
      }
      g.restore()
    })
    if (p > 0.6) {
      const px = x0 + ((t * 0.25) % 1) * lw
      g.fillStyle = '#fff'
      g.fillRect(px, h * 0.13, 2, names.length * (lh + 8))
    }
  },

  /** Piksel ızgarası piksel piksel dolar, sonra kontur */
  pixgrid(g, w, h, p, t, o, lang) {
    const rows = SHIELD
    const n = 16
    const cs = Math.floor((h * 0.72) / n)
    const x0 = Math.round((w - cs * n) / 2)
    const y0 = Math.round(h * 0.13)
    g.strokeStyle = 'rgba(255,255,255,0.06)'
    for (let i = 0; i <= n; i++) {
      g.beginPath()
      g.moveTo(x0 + i * cs, y0)
      g.lineTo(x0 + i * cs, y0 + cs * n)
      g.moveTo(x0, y0 + i * cs)
      g.lineTo(x0 + cs * n, y0 + i * cs)
      g.stroke()
    }
    const order = []
    rows.forEach((r, y) => [...r].forEach((c, x) => c !== '.' && order.push([x, y + 1, c])))
    const k = seg(p, 0.05, 0.8)
    const m = Math.floor(order.length * k)
    for (let i = 0; i < m; i++) {
      const [x, y, c] = order[i]
      if (c === '1' && p < 0.8) continue
      g.fillStyle = SHIELD_PAL[c]
      g.fillRect(x0 + x * cs, y0 + y * cs, cs, cs)
    }
    if (m < order.length && m > 0) {
      const [x, y] = order[m]
      g.strokeStyle = C.acc
      g.lineWidth = 2
      g.strokeRect(x0 + x * cs, y0 + y * cs, cs, cs)
    }
    txt(g, '16 × 16', x0, y0 - 12, { size: h * 0.038, color: C.gold, mono: true, weight: 700 })
    if (p > 0.8) txt(g, lang === 'tr' ? '+ otomatik kontur' : '+ automatic outline', x0 + cs * n, y0 - 12, { size: h * 0.036, color: C.muted, align: 'right', weight: 600 })
  },

  /** Palet renkleri ve ton rampası */
  palette(g, w, h, p, t, o, lang) {
    const cols = o.colors || ['#2b1a12', '#5a2d22', '#b0473b', '#e07b5a', '#e8d6b0', '#f0b941', '#3b5d8a', '#7fb2d8']
    const sw = w * 0.09
    const x0 = (w - cols.length * (sw + 8)) / 2
    cols.forEach((c, i) => {
      const k = seg(p, i * 0.06, i * 0.06 + 0.15)
      if (k <= 0) return
      g.save()
      g.globalAlpha = k
      g.translate(0, (1 - k) * 14)
      g.fillStyle = c
      rr(g, x0 + i * (sw + 8), h * 0.3, sw, sw, 10)
      g.fill()
      txt(g, c.toUpperCase(), x0 + i * (sw + 8) + sw / 2, h * 0.3 + sw + 14, { size: h * 0.03, color: C.dim, mono: true, align: 'center' })
      g.restore()
    })
    const k = seg(p, 0.55, 0.85)
    if (k > 0) {
      const y = h * 0.66
      const gr = g.createLinearGradient(x0, 0, x0 + (cols.length * (sw + 8) - 8) * k, 0)
      gr.addColorStop(0, '#2b1a12')
      gr.addColorStop(0.5, '#b0473b')
      gr.addColorStop(1, '#f0b941')
      g.fillStyle = gr
      rr(g, x0, y, (cols.length * (sw + 8) - 8) * k, h * 0.08, 8)
      g.fill()
      txt(g, lang === 'tr' ? 'gölgeden ışığa ton rampası' : 'shadow-to-light hue ramp', x0, y + h * 0.13, { size: h * 0.036, color: C.muted, weight: 600 })
    }
  },

  /** Animasyon kareleri: şerit, sırayla oynar */
  frames(g, w, h, p, t, o, lang) {
    const n = 6
    const fw = w * 0.13
    const x0 = (w - n * (fw + 8)) / 2
    const cur = Math.floor(t * 8) % n
    for (let i = 0; i < n; i++) {
      const k = seg(p, i * 0.07, i * 0.07 + 0.2)
      if (k <= 0) continue
      const x = x0 + i * (fw + 8)
      g.save()
      g.globalAlpha = k
      box(g, x, h * 0.28, fw, fw * 1.25, { r: 8, fill: i === cur && p > 0.5 ? 'rgba(255,106,43,0.16)' : C.panel2, stroke: i === cur && p > 0.5 ? 'rgba(255,140,80,0.7)' : C.line })
      stick(g, x + fw / 2, h * 0.28 + fw * 1.1, fw * 0.36, (i / n) * Math.PI * 2, { color: C.gold })
      txt(g, `${i + 1}`, x + 8, h * 0.28 + 12, { size: h * 0.03, color: C.dim, mono: true })
      g.restore()
    }
    const k = seg(p, 0.6, 0.8)
    if (k > 0) {
      stick(g, w * 0.5, h * 0.92, h * 0.1, (cur / n) * Math.PI * 2, { color: C.acc2, alpha: k })
      txt(g, T(o.label || ['yürü · 6 kare · 100 ms', 'walk · 6 frames · 100 ms'], lang), w * 0.5, h * 0.2, { size: h * 0.04, align: 'center', color: C.gold, mono: true, weight: 700, alpha: k })
    }
  },

  /** Yükseklik haritası: oktavlar eklendikçe ayrıntı */
  height(g, w, h, p, t, o, lang) {
    const maps = texMaps(64)
    const size = h * 0.66
    const x = (w - size) / 2
    const y = h * 0.14
    const k = seg(p, 0.05, 0.75)
    const res = Math.max(4, Math.round(lerp(4, 64, k)))
    const off = S._hoff || (S._hoff = document.createElement('canvas'))
    off.width = off.height = res
    off.getContext('2d').drawImage(maps.height, 0, 0, res, res)
    g.save()
    g.imageSmoothingEnabled = true
    g.drawImage(off, x, y, size, size)
    g.restore()
    box(g, x, y, size, size, { r: 4, fill: 'rgba(0,0,0,0)', stroke: C.line })
    txt(g, `${lang === 'tr' ? 'oktav' : 'octaves'} ${Math.min(4, 1 + Math.floor(k * 4))}/4`, x, y + size + h * 0.06, { size: h * 0.04, color: C.gold, mono: true, weight: 700 })
  },

  /** Renk, normal, pürüzlülük haritaları yan yana */
  maps(g, w, h, p, t, o, lang) {
    const maps = texMaps(64)
    const list = [
      ['color', ['Renk', 'Color']],
      ['normal', ['Normal', 'Normal']],
      ['rough', ['ORM', 'ORM']],
      ['height', ['Yükseklik', 'Height']]
    ]
    const tw = w * 0.2
    const x0 = (w - (tw * 4 + 30)) / 2
    list.forEach(([key, name], i) => {
      const k = seg(p, i * 0.15, i * 0.15 + 0.25)
      if (k <= 0) return
      const x = x0 + i * (tw + 10)
      g.save()
      g.globalAlpha = k
      g.translate(0, (1 - k) * 16)
      g.drawImage(maps[key], x, h * 0.28, tw, tw)
      box(g, x, h * 0.28, tw, tw, { r: 4, fill: 'rgba(0,0,0,0)', stroke: C.line })
      txt(g, T(name, lang), x + tw / 2, h * 0.28 + tw + 18, { size: h * 0.038, color: C.muted, align: 'center', weight: 600 })
      g.restore()
    })
  },

  /** 2×2 döşeme: dikiş çizgileri sönüp kaybolur */
  tile(g, w, h, p, t, o, lang) {
    const maps = texMaps(64)
    const size = h * 0.34
    const x0 = (w - size * 2) / 2
    const y0 = h * 0.12
    for (let i = 0; i < 4; i++) {
      const k = seg(p, i * 0.08, i * 0.08 + 0.2)
      if (k <= 0) continue
      g.save()
      g.globalAlpha = k
      g.drawImage(maps.color, x0 + (i % 2) * size, y0 + Math.floor(i / 2) * size, size, size)
      g.restore()
    }
    const k = 1 - seg(p, 0.45, 0.8)
    if (k > 0) {
      g.strokeStyle = `rgba(95,227,255,${0.9 * k})`
      g.setLineDash([6, 5])
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x0 + size, y0)
      g.lineTo(x0 + size, y0 + size * 2)
      g.moveTo(x0, y0 + size)
      g.lineTo(x0 + size * 2, y0 + size)
      g.stroke()
      g.setLineDash([])
    }
    const b = seg(p, 0.75, 0.88)
    if (b > 0)
      txt(g, lang === 'tr' ? '✓ dikiş yok: kenarlar birbirine oturuyor' : '✓ no seams: the edges meet', w / 2, y0 + size * 2 + h * 0.08, {
        size: h * 0.04,
        color: C.ok,
        align: 'center',
        weight: 600,
        alpha: b
      })
  },

  /** Parçacık simülasyonu (ateş) */
  particles(g, w, h, p, t, o, lang) {
    const n = Math.floor(lerp(10, 140, seg(p, 0, 0.5)))
    const cx = w * 0.5
    const by = h * 0.8
    g.save()
    g.globalCompositeOperation = 'lighter'
    const ga = g.globalAlpha
    for (let i = 0; i < n; i++) {
      const life = 1.6
      const age = (t + hash(i) * life) % life
      const k = age / life
      const x = cx + (hash(i * 3) - 0.5) * w * 0.12 + Math.sin(age * 3 + i) * w * 0.02 * k
      const y = by - k * h * 0.6
      const r = lerp(h * 0.07, h * 0.03, k) * (k < 0.15 ? 0.5 + k * 3.3 : 1)
      g.globalAlpha = ga * (1 - k) * 0.55
      g.drawImage(glow(fireRgb(k)), x - r, y - r, r * 2, r * 2)
    }
    g.restore()
    const b = seg(p, 0.5, 0.7)
    if (b > 0) {
      const items = [
        ['yerçekimi −', 'gravity −'],
        ['renk eğrisi', 'color curve'],
        ['boy eğrisi', 'size curve'],
        ['sönüm', 'fade']
      ]
      items.forEach((it, i) => txt(g, T(it, lang), w * 0.06, h * 0.2 + i * h * 0.08, { size: h * 0.036, color: C.muted, weight: 600, alpha: seg(p, 0.5 + i * 0.06, 0.62 + i * 0.06) }))
    }
  },

  /** Flipbook atlası: kareler yakalanır */
  atlas(g, w, h, p, t, o, lang) {
    const n = 4
    const cs = h * 0.17
    const x0 = (w - cs * n) / 2
    const y0 = h * 0.12
    for (let i = 0; i < n * n; i++) {
      const k = seg(p, i * 0.04, i * 0.04 + 0.08)
      const x = x0 + (i % n) * cs
      const y = y0 + Math.floor(i / n) * cs
      g.fillStyle = '#07080d'
      g.fillRect(x, y, cs - 2, cs - 2)
      if (k <= 0) continue
      g.save()
      const ga = g.globalAlpha
      g.globalCompositeOperation = 'lighter'
      for (let j = 0; j < 14; j++) {
        const age = ((i / (n * n)) * 1.6 + hash(j) * 1.6) % 1.6
        const kk = age / 1.6
        const px = x + cs / 2 + (hash(j * 3) - 0.5) * cs * 0.3
        const py = y + cs * 0.85 - kk * cs * 0.7
        const r = lerp(cs * 0.14, cs * 0.06, kk)
        g.globalAlpha = ga * k * (1 - kk) * 0.6
        g.drawImage(glow(fireRgb(kk)), px - r, py - r, r * 2, r * 2)
      }
      g.restore()
    }
    txt(g, lang === 'tr' ? 'atlas 4×4 · dikişsiz döngü' : 'atlas 4×4 · seamless loop', w / 2, y0 + cs * n + h * 0.06, { size: h * 0.04, color: C.gold, mono: true, align: 'center', weight: 700 })
  },

  /** Anahtar pozlar ve ara kareler */
  pose(g, w, h, p, t, o, lang) {
    const keys = [0.2, 0.5, 0.8]
    const s = h * 0.18
    keys.forEach((kx, i) => {
      const k = seg(p, i * 0.12, i * 0.12 + 0.2)
      if (k <= 0) return
      stick(g, w * kx, h * 0.72, s, i * 1.6, { color: C.gold, alpha: k })
      txt(g, `${lang === 'tr' ? 'anahtar' : 'key'} ${i + 1}`, w * kx, h * 0.84, { size: h * 0.036, color: C.gold, align: 'center', mono: true, alpha: k })
    })
    const k = seg(p, 0.45, 0.85)
    for (let j = 1; j < 10; j++) {
      if (j === 4 || j === 7 || j / 10 > k) continue
      const x = lerp(0.2, 0.8, j / 10)
      stick(g, w * x, h * 0.72, s, (j / 10) * 3.2, { color: C.cyan, alpha: 0.35 })
    }
    if (k > 0.3)
      txt(g, lang === 'tr' ? 'poz eşleşmeli geçişler · ayak kayması denetlenir' : 'pose-matched transitions · foot sliding checked', w / 2, h * 0.14, {
        size: h * 0.04,
        color: C.muted,
        align: 'center',
        weight: 600
      })
  },

  /** Blend Space: bekle → yürü → koş */
  blend(g, w, h, p, t, o, lang) {
    const v = 0.5 + 0.5 * Math.sin(t * 0.9 - Math.PI / 2)
    const x0 = w * 0.12
    const bw = w * 0.76
    box(g, x0, h * 0.78, bw, h * 0.05, { r: 999, fill: C.panel2 })
    g.fillStyle = C.acc
    rr(g, x0, h * 0.78, bw * v, h * 0.05, 999)
    g.fill()
    g.beginPath()
    g.arc(x0 + bw * v, h * 0.805, h * 0.035, 0, Math.PI * 2)
    g.fillStyle = '#fff'
    g.fill()
    ;[
      ['Bekle', 'Idle'],
      ['Yürü', 'Walk'],
      ['Koş', 'Run']
    ].forEach((n, i) => txt(g, T(n, lang), x0 + (bw * i) / 2, h * 0.9, { size: h * 0.038, color: C.muted, align: i === 0 ? 'left' : i === 2 ? 'right' : 'center', weight: 600 }))
    const speed = v * 9
    const ph = (S._ph = (S._ph || 0) + 0.016 * (1 + speed))
    stick(g, w * 0.5, h * 0.66, h * 0.2, ph, { color: C.gold, lean: v, amp: 0.08 + v * 0.92 })
  },

  /** 9-slice: köşeler sabit, kenarlar esner */
  nine(g, w, h, p, t, o, lang) {
    const k = 0.5 + 0.5 * Math.sin(t * 1.4)
    const pw = lerp(w * 0.3, w * 0.72, k)
    const ph = lerp(h * 0.3, h * 0.55, 1 - k)
    const x = (w - pw) / 2
    const y = (h - ph) / 2 - h * 0.04
    const c = h * 0.07
    box(g, x, y, pw, ph, { r: 14, fill: '#3a2616', stroke: '#c79a4a' })
    g.strokeStyle = 'rgba(95,227,255,0.7)'
    g.setLineDash([5, 4])
    g.beginPath()
    for (const xx of [x + c, x + pw - c]) {
      g.moveTo(xx, y - 8)
      g.lineTo(xx, y + ph + 8)
    }
    for (const yy of [y + c, y + ph - c]) {
      g.moveTo(x - 8, yy)
      g.lineTo(x + pw + 8, yy)
    }
    g.stroke()
    g.setLineDash([])
    g.fillStyle = 'rgba(255,192,122,0.85)'
    for (const [xx, yy] of [
      [x, y],
      [x + pw - c, y],
      [x, y + ph - c],
      [x + pw - c, y + ph - c]
    ])
      g.fillRect(xx + 3, yy + 3, c - 6, c - 6)
    txt(g, lang === 'tr' ? 'köşeler sabit · kenarlar esner' : 'corners fixed · edges stretch', w / 2, h * 0.9, { size: h * 0.04, color: C.muted, align: 'center', weight: 600 })
  },

  /** Düğme durumları */
  states(g, w, h, p, t, o, lang) {
    const st = [
      [['Normal', 'Normal'], '#5e3a1a', '#fbe7c0', 0],
      [['Üzerinde', 'Hover'], '#8a5a2b', '#fff', 0.15],
      [['Basılı', 'Pressed'], '#4a2d14', '#e8d2a8', -0.05],
      [['Kapalı', 'Disabled'], '#3a3633', '#8a8580', 0]
    ]
    const bw = w * 0.38
    const bh = h * 0.14
    st.forEach(([name, bg, fg, lift], i) => {
      const k = seg(p, i * 0.12, i * 0.12 + 0.2)
      if (k <= 0) return
      const x = w * 0.1 + (i % 2) * (bw + w * 0.04)
      const y = h * 0.22 + Math.floor(i / 2) * (bh + h * 0.17) - lift * 30
      g.save()
      g.globalAlpha = k
      box(g, x, y, bw, bh, { r: 10, fill: bg, stroke: '#c79a4a', glow: i === 1 ? 16 : 0 })
      txt(g, lang === 'tr' ? 'Oyna' : 'Play', x + bw / 2, y + bh / 2, { size: h * 0.05, color: fg, align: 'center', weight: 700 })
      txt(g, T(name, lang), x + bw / 2, y + bh + h * 0.05, { size: h * 0.036, color: C.muted, align: 'center', weight: 600 })
      g.restore()
    })
  },

  /** Arayüz sesleri: on iki olay, hepsi aynı tınıdan */
  sounds(g, w, h, p, t, o, lang) {
    const ev = [
      ['üzerine gel', 'hover'],
      ['odak', 'focus move'],
      ['tıkla', 'click'],
      ['onay', 'confirm'],
      ['geri', 'back'],
      ['hata', 'error'],
      ['aç (anahtar)', 'toggle on'],
      ['kapat (anahtar)', 'toggle off'],
      ['kaydırıcı', 'slider'],
      ['sekme', 'tab'],
      ['panel aç', 'panel open'],
      ['panel kapat', 'panel close']
    ]
    const cw = w * 0.205
    const ch = h * 0.17
    const cur = Math.floor(t * 3) % 12
    ev.forEach((e, i) => {
      const k = seg(p, i * 0.04, i * 0.04 + 0.12)
      if (k <= 0) return
      const x = w * 0.06 + (i % 4) * (cw + w * 0.025)
      const y = h * 0.14 + Math.floor(i / 4) * (ch + h * 0.06)
      const on = i === cur && p > 0.5
      g.save()
      g.globalAlpha = k
      box(g, x, y, cw, ch, { r: 8, fill: on ? 'rgba(255,106,43,0.18)' : C.panel2, stroke: on ? 'rgba(255,140,80,0.7)' : C.line })
      g.strokeStyle = on ? C.acc2 : 'rgba(167,139,250,0.85)'
      g.lineWidth = 1.3
      g.beginPath()
      for (let j = 0; j <= 40; j++) {
        const xx = j / 40
        const v = Math.sin(xx * (40 + i * 9)) * Math.exp(-xx * (3 + (i % 3)))
        const px = x + 8 + xx * (cw - 16)
        const py = y + ch * 0.38 - v * ch * 0.22
        if (j) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.stroke()
      txt(g, T(e, lang), x + cw / 2, y + ch * 0.78, { size: h * 0.032, color: on ? C.text : C.muted, align: 'center', weight: 600 })
      g.restore()
    })
  }
}

// --- Stüdyo sahneleri (bölüm sayısı sayfadaki adım listesiyle aynı) --------------------------------------------------------
const UE = (rows, done, head) => ['ue', { rows, done, head }]
export const SCENES = {
  '3d': (assets) => [
    [
      'prompt',
      {
        label: ['Asset listesi', 'Asset list'],
        text: ['Meşe ve dövme demir hazine sandığı', 'Oak and wrought-iron treasure chest'],
        chips: [
          ['gerçekçi', 'realistic'],
          ['0,9 × 0,6 m', '0.9 × 0.6 m'],
          ['2K PBR', '2K PBR']
        ]
      }
    ],
    ['image', { img: assets.concept, score: '7.5/10' }],
    ['mesh', {}],
    ['lod', {}],
    [
      'check',
      {
        score: 6.5,
        items: [
          ['Ölçü 0,90 × 0,56 × 0,64 m', 'Size 0.90 × 0.56 × 0.64 m'],
          ['UV kaplama %76, çakışma yok', 'UV coverage 76%, no overlap'],
          ['Açık ya da bozuk kenar yok', 'No open or broken edges'],
          ['Çarpışma: 1 dışbükey gövde', 'Collision: 1 convex hull']
        ],
        note: ['30.000 üçgen > 8.000 bütçe → LOD önerildi', '30,000 tris > 8,000 budget → LODs suggested']
      }
    ]
  ],
  sfx: () => [
    [
      'prompt',
      {
        label: ['Efekt tarifi', 'Effect recipe'],
        text: ['Kısa, metalik kılıç çarpması', 'A short, metallic sword clash'],
        chips: [
          ['vuruş', 'impact'],
          ['0,4 sn', '0.4 s'],
          ['4 varyasyon', '4 variations']
        ]
      }
    ],
    ['wave', {}],
    ['variants', { n: 4 }],
    ['meter', { lufs: -16 }],
    UE(
      [
        [0, 'Audio/SFX', 'dir'],
        [1, 'SwordClash_01 … 04', 'snd'],
        [1, ['+ ses sınıfı ve zayıflama', '+ sound class and attenuation'], 'snd']
      ],
      ['Dört varyasyon aktarıldı', 'Four variations imported']
    )
  ],
  beat: () => [
    ['grid16', {}],
    ['groove', {}],
    [
      'tracks',
      {
        names: [
          ['Davul', 'Drums'],
          ['Bas', 'Bass'],
          ['Ezgi', 'Melody']
        ]
      }
    ],
    UE(
      [
        [0, 'audio/loops', 'dir'],
        [1, 'Beat_92bpm.wav', 'snd'],
        [1, ['→ Ses Stüdyosu’nda bir kanala', '→ onto a Sound Studio track'], 'snd']
      ],
      ['Döngü miksa hazır', 'Loop ready for the mix'],
      'AssetForge'
    )
  ],
  music: () => [
    [
      'prompt',
      {
        label: ['Sahne ve ruh hali', 'Scene and mood'],
        text: ['Gergin keşif, sonra savaş', 'Tense exploration, then combat'],
        chips: [
          ['92 BPM', '92 BPM'],
          ['la minör', 'A minor'],
          ['döngü', 'loop']
        ]
      }
    ],
    ['chords', {}],
    [
      'tracks',
      {
        names: [
          ['Yaylılar', 'Strings'],
          ['Piyano ve arp', 'Piano and harp'],
          ['Davullar', 'Drums'],
          ['Ezgi: korno', 'Tune: brass']
        ]
      }
    ],
    ['meter', { lufs: -18 }],
    UE(
      [
        [0, 'Audio/Music', 'dir'],
        [1, ['Keşif · Gerilim · Savaş döngüleri', 'Exploration · Tension · Battle loops'], 'snd'],
        [1, ['MetaSound seti: “State” 0 · 1 · 2', 'MetaSound set: “State” 0 · 1 · 2'], 'snd'],
        [1, 'SC_Music', 'snd']
      ],
      ['Oyun gerildikçe katman değişir', 'The layer changes as the game heats up']
    )
  ],
  pixel: () => [
    [
      'prompt',
      {
        label: ['Sprite tarifi', 'Sprite recipe'],
        text: ['Kırmızı-krem savaşçı kalkanı', 'A red and cream warrior shield'],
        chips: [
          ['16×16', '16×16'],
          ['8 renk', '8 colors'],
          ['kontur', 'outline']
        ]
      }
    ],
    ['palette', {}],
    ['pixgrid', {}],
    ['frames', {}],
    UE(
      [
        [0, 'sprites/shield', 'dir'],
        [1, 'shield_sheet.png', 'tex'],
        [1, ['shield_sheet.json (Aseprite düzeni)', 'shield_sheet.json (Aseprite layout)'], 'tex'],
        [1, 'shield_anim.gif', 'tex']
      ],
      ['Godot, Unity ve Phaser okur', 'Godot, Unity and Phaser read it'],
      'AssetForge'
    )
  ],
  texture: () => [
    [
      'prompt',
      {
        label: ['Malzeme', 'Material'],
        text: ['Eski kırmızı tuğla duvar', 'Old red brick wall'],
        chips: [
          ['dikişsiz', 'seamless'],
          ['2K', '2K'],
          ['PBR', 'PBR']
        ]
      }
    ],
    ['height', {}],
    ['maps', {}],
    ['tile', {}],
    UE(
      [
        [0, 'Materials/Brick', 'dir'],
        [1, 'T_Brick_BaseColor · _Normal · _ORM', 'tex'],
        [1, 'T_Brick_Height', 'tex'],
        [1, ['MI_Brick (malzeme örneği)', 'MI_Brick (material instance)'], 'mesh']
      ],
      ['Malzeme örneği kuruldu', 'Material instance set up']
    )
  ],
  vfx: () => [
    [
      'prompt',
      {
        label: ['Efekt', 'Effect'],
        text: ['Kamp ateşi, sıcak ve yumuşak', 'A campfire, warm and soft'],
        chips: [
          ['döngü', 'loop'],
          ['atlas 8×8', 'atlas 8×8'],
          ['mobil bütçe', 'mobile budget']
        ]
      }
    ],
    ['particles', {}],
    ['atlas', {}],
    UE(
      [
        [0, 'VFX', 'dir'],
        [1, 'T_Campfire_Flipbook', 'tex'],
        [1, ['MI_Campfire (ışık, additive)', 'MI_Campfire (light, additive)'], 'mesh'],
        [1, 'NS_Campfire (Niagara)', 'mesh']
      ],
      ['Niagara sistemi sahnede', 'Niagara system in the level']
    )
  ],
  anim: () => [
    [
      'prompt',
      {
        label: ['Hareket tarifi', 'Motion recipe'],
        text: ['Yavaşça yürü, sonra koşmaya başla', 'Walk slowly, then break into a run'],
        chips: [
          ['döngü', 'loop'],
          ['kök hareketi', 'root motion'],
          ['Manny', 'Manny']
        ]
      }
    ],
    ['pose', {}],
    ['frames', { label: ['döngü: sol ayaktan sol ayağa', 'loop: left foot to left foot'] }],
    ['blend', {}],
    UE(
      [
        [0, 'Animations/Hero', 'dir'],
        [1, 'Idle · Walk · Run', 'mesh'],
        [1, 'BS_Locomotion (Blend Space 1D)', 'mesh'],
        [1, ['ayak senkron işaretleri L/R', 'L/R foot sync markers'], 'mesh']
      ],
      ['Ölçülen hızlarla Blend Space', 'Blend Space with measured speeds']
    )
  ],
  ui: () => [
    [
      'prompt',
      {
        label: ['Tema', 'Theme'],
        text: ['Sıcak fantastik: deri, pirinç, parşömen', 'Warm fantasy: leather, brass, parchment'],
        chips: [
          ['9-slice', '9-slice'],
          ['12 ses', '12 sounds'],
          ['mobil', 'mobile']
        ]
      }
    ],
    ['nine', {}],
    ['states', {}],
    ['sounds', {}],
    UE(
      [
        [0, 'UI/Fantasy', 'dir'],
        [1, ['Arayüz dokuları + 9-slice fırçalar', 'UI textures + 9-slice brushes'], 'tex'],
        [1, 'WS_UI_Fantasy_Button · _CheckBox', 'mesh'],
        [1, ['SC_UI: 12 arayüz sesi', 'SC_UI: 12 UI sounds'], 'snd']
      ],
      ['Widget stilleri kuruldu', 'Widget styles set up']
    )
  ]
}

/**
 * Oynatıcı: el = .explain (içinde canvas, altyazı, bölüm çubuğu); steps = sayfadaki <li data-tr data-en> öğeleri.
 * start/stop görünürlüğe bağlanır; bölüme tıklamak oraya atlar; duraklat düğmesi.
 */
export function createExplainer(el, scenes, { lang = () => 'tr', reduced = false, onStep } = {}) {
  const canvas = el.querySelector('canvas')
  const g = canvas.getContext('2d')
  const cap = el.querySelector('.ex-t')
  const num = el.querySelector('.ex-n')
  const time = el.querySelector('.ex-time')
  const segs = [...el.querySelectorAll('.ex-seg')]
  const play = el.querySelector('.ex-play')
  const list = el.parentElement.querySelectorAll('.ex-steps li')
  const total = scenes.length * STEP_SECONDS
  let t = reduced ? STEP_SECONDS * 0.92 : 0
  let raf = 0
  let running = false
  let paused = reduced
  let last = 0
  let shown = -1
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  function caption(i) {
    const li = list[i]
    const head = li?.querySelector('b')
    const body = li?.querySelector('span')
    const L = lang()
    const pick = (n) => (n ? (L === 'tr' ? n.dataset.tr : n.dataset.en) || n.textContent : '')
    cap.innerHTML = ''
    const b = document.createElement('b')
    b.textContent = pick(head)
    const s = document.createElement('span')
    s.textContent = pick(body)
    cap.append(b, s)
    num.textContent = `${i + 1}/${scenes.length}`
    list.forEach((x, k) => x.classList.toggle('on', k === i))
    onStep?.(i)
  }
  function draw() {
    const d = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(1, Math.round(canvas.clientWidth * d))
    const h = Math.max(1, Math.round(canvas.clientHeight * d))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const i = Math.max(0, Math.min(scenes.length - 1, Math.floor(t / STEP_SECONDS)))
    const p = (t - i * STEP_SECONDS) / STEP_SECONDS
    if (i !== shown) {
      shown = i
      caption(i)
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, w, h)
    const bg = g.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, w * 0.7)
    bg.addColorStop(0, '#171a28')
    bg.addColorStop(1, '#0a0b12')
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    const [name, opt] = scenes[i]
    // bölüm geçişi: kısa kararma
    const fade = Math.min(seg(p, 0, 0.06), 1 - seg(p, 0.95, 1))
    g.save()
    g.globalAlpha = 0.15 + 0.85 * fade
    // tuval CSS pikseline göre çizilir (yazı boyutları h'ye bağlı)
    g.scale(d, d)
    S[name](g, w / d, h / d, p, performance.now() / 1000, opt, lang())
    g.restore()
    segs.forEach((s, k) => s.style.setProperty('--f', k < i ? 1 : k === i ? p : 0))
    time.textContent = `${fmt(t)} / ${fmt(total)}`
  }
  function frame(now) {
    // ilk karede rAF zaman damgası start()'taki performance.now()'dan önce olabilir: negatif adım yok
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    if (!paused) t = (t + dt) % total
    draw()
    if (running) raf = requestAnimationFrame(frame)
  }
  function setPaused(v) {
    paused = v
    play.setAttribute('aria-pressed', String(!v))
    play.classList.toggle('paused', v)
    if (!running && canvas.clientWidth) draw()
  }
  play?.addEventListener('click', () => setPaused(!paused))
  segs.forEach((s, k) =>
    s.addEventListener('click', () => {
      t = k * STEP_SECONDS + 0.01
      draw()
    })
  )
  list.forEach((li, k) =>
    li.addEventListener('click', () => {
      t = k * STEP_SECONDS + 0.01
      draw()
    })
  )
  setPaused(paused)
  return {
    start() {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    },
    redraw() {
      shown = -1
      draw()
    }
  }
}
