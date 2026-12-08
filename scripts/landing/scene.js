// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin 3B sahnesi: bağımlılıksız küçük bir WebGL çizici ve prosedürel low-poly oyun asset'leri (sandık, varil, çam,
// kaya, kılıç, iksir, hazine sandığı, kristal, paslı pikap…) koddan üretilir. Kalite skalası vitrini ise AssetForge'un
// gerçekten ürettiği modelleri (assets/models/*.glb, aynı siteden) gösterir ve alt basamaklarını tarayıcıda kurar.
// Arka plandaki "örs adası": çekiç vurdukça kıvılcım saçılır ve yeni bir asset doğup adanın çevresinde döner.

import { edgeLines, lowPoly, parseGlb, sampler, voxelize } from './glb.js'

// --- Matematik (sütun öncelikli 4x4) ---------------------------------------------------------------------------------------
const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
export function mul(a, b) {
  const o = new Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  return o
}
const tr = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
const sc = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]
const rx = (a) => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]
}
const ry = (a) => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
}
const rz = (a) => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}
/** Konum, dönüş (x, y, z sırasıyla y·x·z) ve ölçekten model matrisi */
export function xf(t = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const S = typeof s === 'number' ? sc(s) : sc(s[0], s[1], s[2])
  return mul(tr(t[0], t[1], t[2]), mul(ry(r[1]), mul(rx(r[0]), mul(rz(r[2]), S))))
}
function persp(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2)
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
function lookAt(eye, target, up = [0, 1, 0]) {
  const z = norm(sub3(eye, target))
  const x = norm(cross(up, z))
  const y = cross(z, x)
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]
}
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]

// --- Gürültü ---------------------------------------------------------------------------------------------------------------
function hash3(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return h - Math.floor(h)
}
const smooth = (t) => t * t * (3 - 2 * t)
/** 3B değer gürültüsü (0..1) */
export function noise3(x, y, z) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  const u = smooth(x - xi)
  const v = smooth(y - yi)
  const w = smooth(z - zi)
  const L = (a, b, t) => a + (b - a) * t
  const h = (i, j, k) => hash3(xi + i, yi + j, zi + k)
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w)
}

// --- İlkel şekiller: her üçgen [a, b, c, iç nokta]; yön iç noktaya göre düzeltilir --------------------------------------------
function box(w, h, d) {
  const x = w / 2
  const y = h / 2
  const z = d / 2
  const v = (i) => [i & 1 ? x : -x, i & 2 ? y : -y, i & 4 ? z : -z]
  const faces = [
    [0, 1, 3, 2],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 3, 7, 5]
  ]
  const o = [0, 0, 0]
  const out = []
  for (const [a, b, c, e] of faces) out.push([v(a), v(b), v(c), o], [v(a), v(c), v(e), o])
  return out
}

function cyl(rt, rb, h, seg = 10) {
  const out = []
  const y0 = -h / 2
  const y1 = h / 2
  const ring = (r, y) => Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * Math.PI * 2) * r, y, Math.sin((i / seg) * Math.PI * 2) * r])
  const B = ring(rb, y0)
  const T = ring(rt, y1)
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg
    const ref = [0, 0, 0]
    if (rb > 0) out.push([B[i], B[j], T[j], ref])
    if (rt > 0) out.push([B[i], T[j], T[i], ref])
    if (rb > 0) out.push([[0, y0, 0], B[j], B[i], [0, 0, 0]])
    if (rt > 0) out.push([[0, y1, 0], T[i], T[j], [0, 0, 0]])
  }
  return out
}

/** Dönel yüzey: profil [[r, y], …] aşağıdan yukarı */
function lathe(profile, seg = 12) {
  const out = []
  const P = profile.map(([r, y]) => Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * Math.PI * 2) * r, y, Math.sin((i / seg) * Math.PI * 2) * r]))
  for (let k = 0; k < profile.length - 1; k++) {
    const ym = (profile[k][1] + profile[k + 1][1]) / 2
    const ref = [0, ym, 0]
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg
      if (profile[k][0] > 0) out.push([P[k][i], P[k][j], P[k + 1][j], ref])
      if (profile[k + 1][0] > 0) out.push([P[k][i], P[k + 1][j], P[k + 1][i], ref])
    }
  }
  const first = profile[0]
  const last = profile[profile.length - 1]
  for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg
    if (first[0] > 0) out.push([[0, first[1], 0], P[0][i], P[0][j], [0, first[1] + 1, 0]])
    if (last[0] > 0) out.push([[0, last[1], 0], P[P.length - 1][i], P[P.length - 1][j], [0, last[1] - 1, 0]])
  }
  return out
}

const ICO_V = (() => {
  const t = (1 + Math.sqrt(5)) / 2
  return [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1]
  ].map(norm)
})()
const ICO_F = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1]
]
/** İkosfer; amp > 0 ise yön gürültüsüyle kayalaşır (paylaşılan köşeler aynı yer değiştirir: delik olmaz) */
function ico(r, sub = 1, amp = 0, seed = 0, freq = 1.6) {
  const V = ICO_V.map((v) => v.slice())
  let F = ICO_F.map((f) => f.slice())
  for (let s = 0; s < sub; s++) {
    const cache = new Map()
    const mid = (a, b) => {
      const k = a < b ? a + '_' + b : b + '_' + a
      let i = cache.get(k)
      if (i === undefined) {
        i = V.length
        V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2]))
        cache.set(k, i)
      }
      return i
    }
    const nf = []
    for (const [a, b, c] of F) {
      const ab = mid(a, b)
      const bc = mid(b, c)
      const ca = mid(c, a)
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca])
    }
    F = nf
  }
  const P = V.map((v) => {
    const d = amp ? 1 + amp * (noise3(v[0] * freq + seed, v[1] * freq + seed * 1.7, v[2] * freq - seed) * 2 - 1) : 1
    return [v[0] * r * d, v[1] * r * d, v[2] * r * d]
  })
  return F.map(([a, b, c]) => [P[a], P[b], P[c], [0, 0, 0]])
}

/** Köşeleri konumlarına göre sarsar (paylaşılan köşeler aynı kalır) */
function jitter(tris, amp, seed = 0) {
  const j = (p) => {
    const k = [Math.round(p[0] * 1e4), Math.round(p[1] * 1e4), Math.round(p[2] * 1e4)]
    return [
      p[0] + (hash3(k[0] * 0.013 + seed, k[1] * 0.017, k[2] * 0.011) - 0.5) * amp,
      p[1] + (hash3(k[1] * 0.019, k[2] * 0.013 + seed, k[0] * 0.007) - 0.5) * amp,
      p[2] + (hash3(k[2] * 0.017, k[0] * 0.011, k[1] * 0.013 + seed) - 0.5) * amp
    ]
  }
  return tris.map(([a, b, c, ref]) => [j(a), j(b), j(c), ref])
}

// --- Geometri birleştirici --------------------------------------------------------------------------------------------------
const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]

export class Geo {
  constructor() {
    this.p = []
    this.c = []
    this.seed = 1
  }
  /** color: 0xRRGGBB ya da (merkez) => 0xRRGGBB; emit: 0..1 (kendinden ışıklı) */
  add(tris, color, M = I4(), { emit = 0, vary = 0.07 } = {}) {
    for (const [a0, b0, c0, ref] of tris) {
      let a = a0
      let b = b0
      let c = c0
      const n = cross(sub3(b, a), sub3(c, a))
      const cen = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
      if (dot(n, sub3(cen, ref)) < 0) [b, c] = [c, b]
      if (!(Math.hypot(n[0], n[1], n[2]) > 1e-9)) continue
      const wa = apply(M, a)
      const wb = apply(M, b)
      const wc = apply(M, c)
      const hex = typeof color === 'function' ? color(apply(M, cen)) : color
      const k = 1 + (hash3(this.seed++, 0.3, 0.7) - 0.5) * 2 * vary
      const [r, g, bl] = rgb(hex)
      const col = [Math.min(1, r * k), Math.min(1, g * k), Math.min(1, bl * k), emit]
      this.p.push(...wa, ...wb, ...wc)
      this.c.push(...col, ...col, ...col)
    }
    return this
  }
  get tris() {
    return this.p.length / 9
  }
  /** Çizilecek diziler: konum, yüz normali, renk (+ışık) ve tel çerçeve kenarları */
  build() {
    const pos = new Float32Array(this.p)
    const nrm = new Float32Array(this.p.length)
    const lines = new Float32Array(this.p.length * 2)
    for (let i = 0; i < pos.length; i += 9) {
      const a = [pos[i], pos[i + 1], pos[i + 2]]
      const b = [pos[i + 3], pos[i + 4], pos[i + 5]]
      const c = [pos[i + 6], pos[i + 7], pos[i + 8]]
      const n = norm(cross(sub3(b, a), sub3(c, a)))
      for (let k = 0; k < 3; k++) nrm.set(n, i + k * 3)
      const L = i * 2
      lines.set([...a, ...b, ...b, ...c, ...c, ...a], L)
    }
    let min = [Infinity, Infinity, Infinity]
    let max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i += 3)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], pos[i + k])
        max[k] = Math.max(max[k], pos[i + k])
      }
    return { pos, nrm, col: new Float32Array(this.c), lines, tris: this.tris, min, max }
  }
}

// --- Renkler ---------------------------------------------------------------------------------------------------------------
const C = {
  wood: 0xa8743f,
  woodDark: 0x6b4423,
  metal: 0x9aa3ad,
  metalDark: 0x474d57,
  gold: 0xf0b941,
  grass: 0x63b04f,
  grassDark: 0x4a8f3e,
  rock: 0x7f8794,
  rockDark: 0x5b616c,
  dirt: 0x7a5235,
  leaf: 0x3f9150,
  leafDark: 0x2c6b3c,
  rust: 0xb9592b,
  rust2: 0x8f4223,
  rubber: 0x24272c,
  glass: 0x2a3a4d,
  fire: 0xff8a3d,
  crystal: 0x5fe3ff,
  potion: 0xe5466a,
  cream: 0xeadfc8,
  red: 0xd2433b,
  pink: 0xff5fa2,
  leather: 0x5a3626
}

// --- Asset'ler (taban y = 0, yaklaşık 1 birim) -------------------------------------------------------------------------------
function crate(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(box(0.96, 0.96, 0.96), C.wood, m([0, 0.5, 0]))
  for (const x of [-0.47, 0.47]) for (const z of [-0.47, 0.47]) g.add(box(0.12, 1.02, 0.12), C.woodDark, m([x, 0.5, z]))
  // çıtalar dikmelerden ince ve iki yöndekiler farklı yükseklikte: yüzleri dikmelerle ya da birbiriyle çakışmaz
  for (const y of [0.03, 0.97])
    for (const s of [-0.47, 0.47]) {
      g.add(box(1.02, 0.1, 0.1), C.woodDark, m([0, y, s]))
      g.add(box(0.1, 0.11, 1.02), C.woodDark, m([s, y, 0]))
    }
  for (const s of [-0.5, 0.5]) {
    g.add(box(1.2, 0.1, 0.05), C.woodDark, m([0, 0.5, s], [0, 0, Math.PI / 4]))
    g.add(box(0.05, 0.1, 1.2), C.woodDark, m([s, 0.5, 0], [Math.PI / 4, 0, 0]))
  }
  return g
}

function barrel(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(
    lathe([
      [0.36, 0],
      [0.42, 0.18],
      [0.45, 0.4],
      [0.45, 0.6],
      [0.42, 0.82],
      [0.36, 1]
    ]),
    C.wood,
    m([0, 0, 0])
  )
  for (const [y, r] of [
    [0.1, 0.4],
    [0.9, 0.4],
    [0.32, 0.455],
    [0.68, 0.455]
  ])
    g.add(cyl(r, r, 0.06, 12), C.metalDark, m([0, y, 0]))
  g.add(cyl(0.33, 0.33, 0.02, 12), C.woodDark, m([0, 1.0, 0]))
  return g
}

function pine(g = new Geo(), M = I4(), seed = 0) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.08, 0.11, 0.5, 7), C.woodDark, m([0, 0.25, 0]))
  const tw = (seed % 3) * 0.3
  g.add(jitter(cyl(0, 0.55, 0.7, 8), 0.06, seed), C.leafDark, m([0, 0.75, 0], [0, tw, 0]))
  g.add(jitter(cyl(0, 0.45, 0.6, 8), 0.05, seed + 1), C.leaf, m([0, 1.1, 0], [0, tw + 0.4, 0]))
  g.add(jitter(cyl(0, 0.32, 0.5, 8), 0.04, seed + 2), 0x4fa35c, m([0, 1.42, 0], [0, tw + 0.8, 0]))
  return g
}

/** Kaya; sub = ayrıntı seviyesi (LOD: 3 en ayrıntılı) */
function rock(g = new Geo(), M = I4(), seed = 0, sub = 2) {
  g.add(ico(0.5, sub, 0.3, seed + 3.1, 1.4), (p) => (p[1] > 0.45 ? C.rock : C.rockDark), mul(M, xf([0, 0.3, 0], [0, 0, 0], [1, 0.72, 0.9])), { vary: 0.05 })
  return g
}

function sword(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(ico(0.055, 0), C.gold, m([0, 0.05, 0]), { emit: 0.1 })
  g.add(cyl(0.032, 0.032, 0.26, 6), C.leather, m([0, 0.2, 0]))
  g.add(box(0.44, 0.07, 0.09), C.gold, m([0, 0.35, 0]), { emit: 0.08 })
  g.add(box(0.13, 0.82, 0.03), 0xd5dde6, m([0, 0.8, 0]))
  g.add(box(0.03, 0.8, 0.035), 0xaeb8c4, m([0, 0.8, 0]))
  g.add(cyl(0, 0.092, 0.2, 4), 0xd5dde6, m([0, 1.31, 0], [0, Math.PI / 4, 0], [1, 1, 0.3]))
  return g
}

function potion(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(
    lathe(
      [
        [0.2, 0],
        [0.29, 0.07],
        [0.32, 0.24],
        [0.27, 0.42],
        [0.11, 0.52],
        [0.09, 0.68],
        [0.12, 0.72]
      ],
      12
    ),
    C.potion,
    m([0, 0, 0]),
    { emit: 0.35 }
  )
  g.add(cyl(0.075, 0.065, 0.12, 7), C.wood, m([0, 0.77, 0]))
  return g
}

function chest(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  // Aynı düzleme düşen yüzler kamera döndükçe titrer (z-fighting): kapak yanlardan 1 cm, kuşağın silindiri kutusundan
  // 5 mm içeride biter; alt yarıları gövdenin içinde kalır, yalnız kubbe görünür. tests/landing.test.ts her asset'i denetler.
  g.add(box(1, 0.55, 0.65), C.wood, m([0, 0.275, 0]))
  g.add(cyl(0.325, 0.325, 0.98, 10), C.woodDark, m([0, 0.55, 0], [0, 0, Math.PI / 2]))
  for (const x of [-0.36, 0.36]) {
    g.add(box(0.08, 0.57, 0.67), C.gold, m([x, 0.28, 0]), { emit: 0.06 })
    g.add(cyl(0.34, 0.34, 0.07, 10), C.gold, m([x, 0.55, 0], [0, 0, Math.PI / 2]), { emit: 0.06 })
  }
  g.add(box(0.15, 0.17, 0.05), C.gold, m([0, 0.52, 0.335]), { emit: 0.15 })
  return g
}

function crystal(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(ico(0.32, 0, 0.2, 2), C.rockDark, m([0, 0.08, 0], [0, 0, 0], [1, 0.45, 1]))
  const parts = [
    [0, 0, 0, 0.13, 0.55],
    [0.16, 0.06, 0.45, 0.09, 0.38],
    [-0.15, -0.1, -0.5, 0.08, 0.34],
    [0.02, 0.16, 0.3, 0.07, 0.3],
    [-0.08, -0.17, 0.0, 0.075, 0.28]
  ]
  for (const [k, [x, z, tilt, r, h]] of parts.entries()) {
    const T = mul(M, xf([x, 0.12 - k * 0.006, z], [tilt * 0.6, tilt * 2, -tilt]))
    g.add(cyl(r, r, h, 6), C.crystal, mul(T, xf([0, h / 2, 0])), { emit: 0.55 })
    g.add(cyl(0, r, r * 1.6, 6), 0x9af0ff, mul(T, xf([0, h + r * 0.8, 0])), { emit: 0.7 })
  }
  return g
}

function anvil(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(jitter(cyl(0.34, 0.38, 0.42, 10), 0.03, 7), C.woodDark, m([0, 0.21, 0]))
  g.add(cyl(0.3, 0.3, 0.02, 10), 0xc99a62, m([0, 0.42, 0]))
  g.add(box(0.52, 0.16, 0.36), C.metalDark, m([0, 0.5, 0]))
  g.add(box(0.28, 0.24, 0.22), C.metalDark, m([0, 0.7, 0]))
  g.add(box(0.9, 0.2, 0.36), 0x565d68, m([0, 0.92, 0]))
  g.add(cyl(0, 0.1, 0.36, 6), 0x565d68, m([0.62, 0.95, 0], [0, 0, -Math.PI / 2]))
  g.add(box(0.42, 0.06, 0.09), C.fire, m([0.02, 1.05, 0], [0, 0.2, 0]), { emit: 1 })
  return g
}

export function hammer(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.035, 0.035, 0.72, 6), C.wood, m([-0.36, 0, 0], [0, 0, Math.PI / 2]))
  g.add(box(0.15, 0.3, 0.15), C.metalDark, m([-0.74, -0.02, 0]))
  return g
}

function coin(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.28, 0.28, 0.06, 14), C.gold, m([0, 0.3, 0], [Math.PI / 2, 0, 0]), { emit: 0.2 })
  g.add(box(0.1, 0.24, 0.075), 0xffd76a, m([0, 0.3, 0]), { emit: 0.3 })
  return g
}

function gem(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.16, 0.28, 0.12, 8), C.pink, m([0, 0.42, 0]), { emit: 0.45 })
  g.add(cyl(0.28, 0, 0.32, 8), 0xd94289, m([0, 0.2, 0]), { emit: 0.4 })
  return g
}

function shield(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.42, 0.42, 0.07, 10), C.wood, m([0, 0.45, 0], [Math.PI / 2, 0, 0]))
  g.add(cyl(0.45, 0.45, 0.05, 10), C.metalDark, m([0, 0.45, -0.005], [Math.PI / 2, 0, 0]))
  g.add(ico(0.11, 1), C.gold, m([0, 0.45, 0.05], [0, 0, 0], [1, 1, 0.6]), { emit: 0.1 })
  for (const a of [0, Math.PI / 2]) g.add(box(0.08, 0.8, a ? 0.026 : 0.02), C.metal, m([0, 0.45, 0.04], [0, 0, a]))
  return g
}

function mushroom(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  g.add(cyl(0.07, 0.1, 0.3, 7), C.cream, m([0, 0.15, 0]))
  g.add(
    lathe(
      [
        [0.3, 0.28],
        [0.27, 0.38],
        [0.18, 0.46],
        [0.001, 0.5]
      ],
      9
    ),
    C.red,
    m([0, 0, 0])
  )
  for (const [x, y, z] of [
    [0.12, 0.44, 0.08],
    [-0.1, 0.45, 0.1],
    [0.02, 0.43, -0.15],
    [-0.16, 0.39, -0.06],
    [0.2, 0.36, -0.08]
  ])
    g.add(ico(0.035, 0), 0xffffff, m([x, y, z]), { emit: 0.2 })
  return g
}

function pickup(g = new Geo(), M = I4()) {
  const m = (t, r, s) => mul(M, xf(t, r, s))
  const rusty = (p) => (noise3(p[0] * 3.1, p[1] * 3.3, p[2] * 2.9) > 0.62 ? C.rust2 : C.rust)
  // kasa
  g.add(box(0.95, 0.08, 1), C.rust2, m([-0.5, 0.42, 0]))
  for (const z of [-0.46, 0.46]) g.add(box(0.95, 0.29, 0.08), rusty, m([-0.5, 0.605, z]))
  g.add(box(0.08, 0.31, 0.99), rusty, m([-0.95, 0.605, 0]))
  g.add(box(0.93, 0.2, 0.92), C.metalDark, m([-0.5, 0.3, 0]))
  // kabin ve kaput
  g.add(box(0.62, 0.56, 0.98), rusty, m([0.2, 0.68, 0]))
  g.add(box(0.54, 0.06, 0.9), C.rust2, m([0.18, 0.98, 0]))
  g.add(box(0.04, 0.3, 0.84), C.glass, m([0.51, 0.8, 0]), { vary: 0.02 })
  for (const z of [-0.495, 0.495]) g.add(box(0.4, 0.25, 0.02), C.glass, m([0.18, 0.82, z]), { vary: 0.02 })
  g.add(box(0.56, 0.36, 0.96), rusty, m([0.78, 0.55, 0]))
  g.add(box(0.04, 0.2, 0.7), C.metalDark, m([1.07, 0.52, 0]))
  for (const z of [-0.36, 0.36]) g.add(box(0.05, 0.1, 0.15), 0xffe9a8, m([1.08, 0.61, z]), { emit: 0.9 })
  for (const x of [1.1, -1.0]) g.add(box(0.1, 0.1, 1.04), C.metal, m([x, 0.36, 0]))
  // tekerler
  for (const x of [0.72, -0.58])
    for (const z of [-0.5, 0.5]) {
      g.add(cyl(0.23, 0.23, 0.17, 12), C.rubber, m([x, 0.23, z], [Math.PI / 2, 0, 0]))
      g.add(cyl(0.11, 0.11, 0.18, 8), C.metal, m([x, 0.23, z], [Math.PI / 2, 0, 0]))
    }
  // pas lekeleri ve yedek lastik
  g.add(box(0.2, 0.12, 0.02), 0x6e3b22, m([0.75, 0.55, 0.485]))
  g.add(box(0.16, 0.1, 0.02), 0x6e3b22, m([-0.3, 0.62, -0.505]))
  g.add(cyl(0.2, 0.2, 0.14, 12), C.rubber, m([-0.62, 0.6, 0]))
  return g
}

/** Örnek asset kataloğu: [ad, kurucu, ölçek] */
export const ASSETS = {
  crate: [crate, 1],
  barrel: [barrel, 1],
  pine: [pine, 0.8],
  rock: [rock, 1.2],
  sword: [sword, 0.85],
  potion: [potion, 1.3],
  chest: [chest, 1],
  crystal: [crystal, 1.3],
  pickup: [pickup, 0.55],
  anvil: [anvil, 1],
  coin: [coin, 1.4],
  gem: [gem, 1.4],
  shield: [shield, 1.1],
  mushroom: [mushroom, 1.6]
}
/** Bir asset'in geometrisi (tek başına, ortalanmış) */
export function buildAsset(name, opt = {}) {
  const [fn] = ASSETS[name]
  if (name === 'rock') return rock(new Geo(), I4(), opt.seed ?? 0, opt.lod ?? 2).build()
  return fn(new Geo()).build()
}

/** Ada: çimen üst, toprak kuşak, altta sarkan kaya; üstünde örs, ağaçlar, kayalar, sandıklar */
export function buildIsland() {
  const g = new Geo()
  g.add(jitter(cyl(2.6, 2.45, 0.22, 16), 0.06, 1), (p) => (noise3(p[0] * 1.3, 0, p[2] * 1.3) > 0.55 ? C.grassDark : C.grass), xf([0, -0.11, 0]), { vary: 0.06 })
  g.add(jitter(cyl(2.45, 2.0, 0.4, 16), 0.1, 2), C.dirt, xf([0, -0.42, 0]))
  g.add(jitter(cyl(2.0, 0.25, 2.3, 14), 0.28, 3), (p) => (p[1] > -1.5 ? C.rockDark : 0x494e58), xf([0, -1.77, 0]))
  anvil(g, xf([0, 0, 0], [0, 0.35, 0]))
  pine(g, xf([1.55, 0, -1.25], [0, 0.3, 0], 1.05), 1)
  pine(g, xf([-1.7, 0, -0.95], [0, 1.1, 0], 1.25), 2)
  pine(g, xf([-1.15, 0, 1.55], [0, 2, 0], 0.9), 3)
  pine(g, xf([0.15, 0, -1.95], [0, 0.7, 0], 0.8), 4)
  pine(g, xf([2.05, 0, 0.65], [0, 2.4, 0], 0.75), 5)
  rock(g, xf([-0.85, -0.05, -1.75], [0, 0.4, 0], 0.8), 1, 1)
  rock(g, xf([1.15, -0.05, 1.7], [0, 1.2, 0], 0.6), 2, 1)
  rock(g, xf([-2.05, -0.05, 0.55], [0, 2.2, 0], 0.55), 3, 1)
  crate(g, xf([1.05, 0, 0.75], [0, 0.5, 0], 0.5))
  crate(g, xf([1.12, 0.48, 0.72], [0, 0.9, 0], 0.32))
  barrel(g, xf([1.55, 0, 0.12], [0, 0.2, 0], 0.55))
  chest(g, xf([-0.95, 0, 0.45], [0, -0.5, 0], 0.55))
  crystal(g, xf([-0.3, 0, 1.75], [0, 0.4, 0], 0.9))
  mushroom(g, xf([-1.35, 0, -0.35], [0, 0, 0], 0.55))
  mushroom(g, xf([-1.55, 0, -0.15], [0, 1, 0], 0.4))
  mushroom(g, xf([0.75, 0, -1.4], [0, 2, 0], 0.45))
  return g.build()
}
/** Adanın çevresinde süzülen küçük kayalar */
export function buildFloaters() {
  const g = new Geo()
  g.add(jitter(ico(0.5, 1, 0.25, 4), 0.05, 4), C.rockDark, xf([0, 0, 0], [0, 0, 0], [1, 0.7, 1]))
  g.add(cyl(0.48, 0.45, 0.08, 9), C.grass, xf([0, 0.28, 0]))
  return g.build()
}

// --- WebGL ---------------------------------------------------------------------------------------------------------------
const VS = `attribute vec3 aP;attribute vec3 aN;attribute vec4 aC;uniform mat4 uVP;uniform mat4 uM;varying vec3 vN;varying vec4 vC;varying vec3 vW;varying float vH;
void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=mat3(uM)*aN;vC=aC;vH=aP.y;gl_Position=uVP*w;}`
const FS = `precision mediump float;varying vec3 vN;varying vec4 vC;varying vec3 vW;varying float vH;
uniform vec3 uEye;uniform vec3 uL;uniform vec3 uFog;uniform vec2 uFogR;uniform float uEmit;uniform float uAlpha;uniform vec3 uPL;uniform float uPLI;uniform float uClip;uniform float uSide;
void main(){if(uSide!=0.0&&(vH-uClip)*uSide>0.0)discard;vec3 n=normalize(vN);float d=max(dot(n,uL),0.0);
vec3 hemi=mix(vec3(0.13,0.11,0.17),vec3(0.38,0.46,0.66),n.y*0.5+0.5);
vec3 v=normalize(uEye-vW);float rim=pow(1.0-max(dot(n,v),0.0),3.0)*0.28;
vec3 base=vC.rgb;vec3 dl=uPL-vW;float pl=uPLI*max(dot(n,normalize(dl)),0.0)/(1.0+dot(dl,dl)*0.5);
vec3 col=base*(hemi+vec3(1.0,0.87,0.72)*d*1.05+vec3(1.0,0.5,0.18)*pl)+rim*vec3(1.0,0.6,0.35);
col=mix(col,base*1.5,clamp(vC.a+uEmit,0.0,1.0));
float f=smoothstep(uFogR.x,uFogR.y,distance(uEye,vW));col=mix(col,uFog,f);
if(uSide!=0.0)col+=vec3(1.0,0.55,0.2)*(1.0-smoothstep(0.0,0.018,abs(vH-uClip)))*1.6;
gl_FragColor=vec4(col*uAlpha,uAlpha);}`
const LVS = `attribute vec3 aP;uniform mat4 uVP;uniform mat4 uM;void main(){gl_Position=uVP*uM*vec4(aP,1.0);}`
const LFS = `precision mediump float;uniform vec4 uCol;void main(){gl_FragColor=uCol;}`
const PVS = `attribute vec3 aP;attribute vec4 aC;attribute float aS;uniform mat4 uVP;uniform float uScale;varying vec4 vC;
void main(){vec4 p=uVP*vec4(aP,1.0);gl_Position=p;gl_PointSize=aS*uScale/max(p.w,0.1);vC=aC;}`
const PFS = `precision mediump float;varying vec4 vC;void main(){vec2 c=gl_PointCoord-0.5;float a=smoothstep(0.5,0.0,length(c));gl_FragColor=vec4(vC.rgb,1.0)*vC.a*a;}`

// Dokulu PBR: AssetForge'un ürettiği modeller (renk, normal, metal/pürüzlülük haritaları). uMode 0 = tam (normal haritalı),
// 1 = orta (küçültülmüş doku, normal haritası yok). Teğet çerçevesi türevlerden kurulur: GLB'de teğet gerekmez.
const TVS = `attribute vec3 aP;attribute vec3 aN;attribute vec2 aT;uniform mat4 uVP;uniform mat4 uM;
varying vec3 vW;varying vec3 vN;varying vec2 vT;varying float vH;
void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=mat3(uM)*aN;vT=aT;vH=aP.y;gl_Position=uVP*w;}`
const TFS = (deriv) => `${deriv ? '#extension GL_OES_standard_derivatives : enable\n' : ''}#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vW;varying vec3 vN;varying vec2 vT;varying float vH;
uniform sampler2D uBase;uniform sampler2D uNorm;uniform sampler2D uMR;
uniform float uMode;uniform vec3 uEye;uniform float uClip;uniform float uSide;uniform float uAlpha;uniform float uExp;uniform float uNY;
const float PI=3.14159265;
vec3 aces(vec3 x){return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);}
vec3 env(vec3 r,float ro){
float y=r.y;vec3 c=mix(vec3(0.035,0.03,0.045),vec3(0.40,0.38,0.42),smoothstep(-0.25,0.9,y));
float sh=mix(48.0,2.5,ro);
c+=vec3(2.4,2.1,1.8)*pow(max(dot(r,normalize(vec3(-0.45,0.62,0.64))),0.0),sh)*(1.0-ro*0.55);
c+=vec3(0.5,0.7,1.2)*pow(max(dot(r,normalize(vec3(0.85,0.25,-0.45))),0.0),sh)*(1.0-ro*0.5);
c+=vec3(0.9,0.33,0.08)*smoothstep(0.1,-0.7,y)*0.45;return c;}
vec3 lit(vec3 N,vec3 V,vec3 L,vec3 lc,vec3 base,float ro,float me,vec3 F0){
vec3 H=normalize(L+V);float NL=max(dot(N,L),0.0);float NH=max(dot(N,H),0.0);float NV=max(dot(N,V),0.001);float VH=max(dot(V,H),0.0);
float a=ro*ro;float a2=a*a;float dd=NH*NH*(a2-1.0)+1.0;float D=a2/(PI*dd*dd);
float k=(ro+1.0)*(ro+1.0)/8.0;float G=NL/(NL*(1.0-k)+k)*NV/(NV*(1.0-k)+k);
vec3 F=F0+(1.0-F0)*pow(1.0-VH,5.0);
return ((1.0-F)*(1.0-me)*base/PI+D*G*F/(4.0*NL*NV+0.0001))*lc*NL;}
void main(){
if(uSide!=0.0&&(vH-uClip)*uSide>0.0)discard;
vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
vec3 V=normalize(uEye-vW);
vec3 base=pow(texture2D(uBase,vT).rgb,vec3(2.2));
vec3 mr=texture2D(uMR,vT).rgb;float ro=clamp(mr.g,0.08,1.0);float me=clamp(mr.b,0.0,1.0);
${
  deriv
    ? `if(uMode<0.5){vec3 tn=texture2D(uNorm,vT).xyz*2.0-1.0;tn.y*=uNY;
vec3 dp1=dFdx(vW);vec3 dp2=dFdy(vW);vec2 du1=dFdx(vT);vec2 du2=dFdy(vT);
vec3 d2p=cross(dp2,N);vec3 d1p=cross(N,dp1);vec3 T=d2p*du1.x+d1p*du2.x;vec3 B=d2p*du1.y+d1p*du2.y;
float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));N=normalize(mat3(T*inv,B*inv,N)*tn);}else{ro=mix(ro,0.72,0.5);}`
    : 'if(uMode>0.5)ro=mix(ro,0.72,0.5);'
}
vec3 F0=mix(vec3(0.04),base,me);
vec3 col=lit(N,V,normalize(vec3(-0.45,0.75,0.55)),vec3(3.1,2.8,2.4),base,ro,me,F0)
+lit(N,V,normalize(vec3(0.8,0.3,-0.55)),vec3(0.9,1.1,1.6),base,ro,me,F0)
+lit(N,V,normalize(vec3(0.3,-0.4,0.8)),vec3(0.9,0.38,0.12),base,ro,me,F0);
float NV=max(dot(N,V),0.001);vec3 Fr=F0+(max(vec3(1.0-ro),F0)-F0)*pow(1.0-NV,5.0);
vec3 irr=mix(vec3(0.06,0.05,0.07),vec3(0.30,0.29,0.32),N.y*0.5+0.5)+vec3(0.20,0.08,0.02)*max(-N.y,0.0);
col+=(1.0-Fr)*(1.0-me)*base*irr+Fr*env(reflect(-V,N),ro)*mix(0.9,0.3,ro);
col=pow(aces(col*uExp),vec3(1.0/2.2));
if(uSide!=0.0)col+=vec3(1.0,0.55,0.2)*(1.0-smoothstep(0.0,0.018,abs(vH-uClip)))*1.6;
gl_FragColor=vec4(col*uAlpha,uAlpha);}`
// Ekrana aktarım: düşük çözünürlüklü çizimi büyütür; uPal = 1 ise palete indirger, titreştirir (Bayer) ve kontur çizer
const BVS = `attribute vec3 aP;varying vec2 vUV;void main(){vUV=aP.xy*0.5+0.5;gl_Position=vec4(aP.xy,0.0,1.0);}`
const BFS = `precision mediump float;varying vec2 vUV;uniform sampler2D uTex;uniform vec2 uRes;uniform float uPal;uniform vec3 uP[24];
float b2(vec2 a){a=floor(a);return fract(dot(a,vec2(0.5,a.y*0.75)));}
float b4(vec2 a){return b2(0.5*a)*0.25+b2(a);}
void main(){vec4 c=texture2D(uTex,vUV);
if(uPal<0.5){gl_FragColor=c;return;}
vec2 px=1.0/uRes;
if(c.a<0.5){float n=texture2D(uTex,vUV+vec2(px.x,0.0)).a+texture2D(uTex,vUV-vec2(px.x,0.0)).a+texture2D(uTex,vUV+vec2(0.0,px.y)).a+texture2D(uTex,vUV-vec2(0.0,px.y)).a;
gl_FragColor=n>0.5?vec4(0.06,0.045,0.08,1.0):vec4(0.0);return;}
vec3 rgb=c.rgb/max(c.a,0.001)+(b4(floor(vUV*uRes))-0.5)*0.06;
vec3 best=uP[0];float bd=1e9;
for(int i=0;i<24;i++){vec3 d=rgb-uP[i];float e=dot(d*d,vec3(0.3,0.59,0.11));if(e<bd){bd=e;best=uP[i];}}
gl_FragColor=vec4(best,1.0);}`
// Temas gölgesi: kaidenin üstünde yumuşak koyu disk
const SVS = `attribute vec3 aP;uniform mat4 uVP;uniform mat4 uM;varying vec2 vQ;void main(){vQ=aP.xz;gl_Position=uVP*uM*vec4(aP,1.0);}`
const SFS = `precision mediump float;varying vec2 vQ;uniform float uA;void main(){float a=uA*pow(max(1.0-length(vQ),0.0),1.7);gl_FragColor=vec4(0.0,0.0,0.0,a);}`

const ATTR = { aP: 0, aN: 1, aC: 2, aS: 3, aT: 4 }
function program(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
    return s
  }
  const p = gl.createProgram()
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs))
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs))
  // sabit yerler: 0 her zaman açık kalır, diğerleri çizimden sonra kapatılır
  for (const [name, i] of Object.entries(ATTR)) gl.bindAttribLocation(p, i, name)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
  const loc = {}
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i)
    loc[u.name] = gl.getUniformLocation(p, u.name)
  }
  Object.assign(loc, ATTR)
  return { p, loc }
}

/** Küçük çizici: ağlar, tel çerçeve ve parçacıklar */
export class Renderer {
  constructor(canvas, { dpr = 2 } = {}) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true })
    if (!gl) throw new Error('webgl')
    this.gl = gl
    this.canvas = canvas
    this.maxDpr = dpr
    this.mesh = program(gl, VS, FS)
    this.line = program(gl, LVS, LFS)
    this.pts = program(gl, PVS, PFS)
    this.pbuf = { p: gl.createBuffer(), c: gl.createBuffer(), s: gl.createBuffer() }
    gl.enable(gl.DEPTH_TEST)
    gl.enable(gl.CULL_FACE)
    this.fog = [0.035, 0.04, 0.065]
    this.fogR = [9, 24]
    this.light = norm([0.55, 0.85, 0.35])
    this.pl = [0, 1.2, 0]
    this.pli = 0
  }
  upload(geo) {
    const gl = this.gl
    const mk = (data) => {
      const b = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      return b
    }
    return { pos: mk(geo.pos), nrm: mk(geo.nrm), col: mk(geo.col), lines: mk(geo.lines), count: geo.pos.length / 3, lineCount: geo.lines.length / 3, geo }
  }
  resize() {
    const c = this.canvas
    const d = Math.min(window.devicePixelRatio || 1, this.maxDpr)
    const w = Math.max(1, Math.round(c.clientWidth * d))
    const h = Math.max(1, Math.round(c.clientHeight * d))
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    return [w, h]
  }
  /** cam: { eye, target, fov }; view: [x, y, w, h] (piksel, isteğe bağlı) */
  begin(cam, view) {
    const gl = this.gl
    const [w, h] = view ? [view[2], view[3]] : [this.canvas.width, this.canvas.height]
    if (view) {
      gl.viewport(view[0], view[1], w, h)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(view[0], view[1], w, h)
    } else {
      gl.viewport(0, 0, w, h)
      gl.disable(gl.SCISSOR_TEST)
    }
    const P = persp(cam.fov ?? 0.8, w / h, 0.1, 80)
    // ekran kaydırma (NDC): sahne yazının yanına otursun, kamera yine adanın merkezine baksın
    P[8] -= cam.shift ?? 0
    this.vp = mul(P, lookAt(cam.eye, cam.target))
    this.eye = cam.eye
    this.ph = h
  }
  clear() {
    const gl = this.gl
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  }
  draw(m, M, { emit = 0, alpha = 1, wire = 0, clip = 0, side = 0 } = {}) {
    const gl = this.gl
    const { p, loc } = this.mesh
    gl.useProgram(p)
    gl.uniformMatrix4fv(loc.uVP, false, this.vp)
    gl.uniformMatrix4fv(loc.uM, false, M)
    gl.uniform3fv(loc.uEye, this.eye)
    gl.uniform3fv(loc.uL, this.light)
    gl.uniform3fv(loc.uFog, this.fog)
    gl.uniform2fv(loc.uFogR, this.fogR)
    gl.uniform3fv(loc.uPL, this.pl)
    gl.uniform1f(loc.uPLI, this.pli)
    gl.uniform1f(loc.uEmit, emit)
    gl.uniform1f(loc.uAlpha, alpha)
    gl.uniform1f(loc.uClip, clip)
    gl.uniform1f(loc.uSide, side)
    const bind = (buf, name, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.enableVertexAttribArray(loc[name])
      gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, 0, 0)
    }
    bind(m.pos, 'aP', 3)
    bind(m.nrm, 'aN', 3)
    bind(m.col, 'aC', 4)
    if (wire) {
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1, 1)
    }
    gl.drawArrays(gl.TRIANGLES, 0, m.count)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.disableVertexAttribArray(1)
    gl.disableVertexAttribArray(2)
    if (wire) this.wire(m, M, wire)
  }
  wire(m, M, a = 1) {
    const gl = this.gl
    const { p, loc } = this.line
    gl.useProgram(p)
    gl.uniformMatrix4fv(loc.uVP, false, this.vp)
    gl.uniformMatrix4fv(loc.uM, false, M)
    gl.uniform4fv(loc.uCol, [1 * a * 0.85, 0.62 * a * 0.85, 0.3 * a * 0.85, a * 0.85])
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindBuffer(gl.ARRAY_BUFFER, m.lines)
    gl.enableVertexAttribArray(loc.aP)
    gl.vertexAttribPointer(loc.aP, 3, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.LINES, 0, m.lineCount)
    gl.disable(gl.BLEND)
  }
  // --- Dokulu modeller, düşük çözünürlüklü hedef ve gölge (vitrin) -------------------------------------------------------
  /** İsteğe bağlı programlar ilk kullanımda kurulur (ada sahnesi bunları hiç derlemez) */
  extras() {
    if (this.tex) return
    const gl = this.gl
    this.deriv = !!gl.getExtension('OES_standard_derivatives')
    this.u32 = !!gl.getExtension('OES_element_index_uint')
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    this.tex = program(gl, TVS, TFS(this.deriv))
    this.blit = program(gl, BVS, BFS)
    this.shadowP = program(gl, SVS, SFS)
    const mk = (data) => {
      const b = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
      return b
    }
    this.tri = mk([-1, -1, 0, 3, -1, 0, -1, 3, 0])
    this.quad = mk([-1, 0, -1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1, 0, 1, 1, 0, 1])
  }
  /** Dizinli, dokulu ağ: { pos, nrm, uv, idx } */
  uploadTex(mesh, lines) {
    this.extras()
    const gl = this.gl
    const mk = (target, data) => {
      const b = gl.createBuffer()
      gl.bindBuffer(target, b)
      gl.bufferData(target, data, gl.STATIC_DRAW)
      return b
    }
    let idx = mesh.idx
    const big = mesh.pos.length / 3 > 65535
    if (big && !this.u32) throw new Error('büyük ağ desteklenmiyor')
    idx = big ? (idx instanceof Uint32Array ? idx : Uint32Array.from(idx)) : idx instanceof Uint16Array ? idx : Uint16Array.from(idx)
    return {
      pos: mk(gl.ARRAY_BUFFER, mesh.pos),
      nrm: mk(gl.ARRAY_BUFFER, mesh.nrm),
      uv: mk(gl.ARRAY_BUFFER, mesh.uv),
      idx: mk(gl.ELEMENT_ARRAY_BUFFER, idx),
      type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      count: idx.length,
      lines: lines ? mk(gl.ARRAY_BUFFER, lines) : null,
      lineCount: lines ? lines.length / 3 : 0,
      tris: idx.length / 3
    }
  }
  /** Görsel (img/canvas) → doku; mip = karıştırmalı küçültme */
  texture(src, { mip = true } = {}) {
    const gl = this.gl
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    const pot = (n) => (n & (n - 1)) === 0
    const w = src.naturalWidth || src.width
    const h = src.naturalHeight || src.height
    const canMip = mip && pot(w) && pot(h)
    if (canMip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, canMip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, canMip ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, canMip ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    if (this.aniso && canMip) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    return t
  }
  /** tex: { base, normal, mr }; mode 0 tam PBR, 1 orta */
  drawTex(m, M, tex, { mode = 0, alpha = 1, clip = 0, side = 0, exposure = 1, wire = 0 } = {}) {
    const gl = this.gl
    const { p, loc } = this.tex
    gl.useProgram(p)
    gl.uniformMatrix4fv(loc.uVP, false, this.vp)
    gl.uniformMatrix4fv(loc.uM, false, M)
    gl.uniform3fv(loc.uEye, this.eye)
    gl.uniform1f(loc.uMode, mode)
    gl.uniform1f(loc.uAlpha, alpha)
    gl.uniform1f(loc.uClip, clip)
    gl.uniform1f(loc.uSide, side)
    gl.uniform1f(loc.uExp, exposure)
    gl.uniform1f(loc.uNY, -1)
    ;[tex.base, tex.normal, tex.mr].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
    })
    gl.uniform1i(loc.uBase, 0)
    gl.uniform1i(loc.uNorm, 1)
    gl.uniform1i(loc.uMR, 2)
    const bind = (buf, i, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0)
    }
    bind(m.pos, 0, 3)
    bind(m.nrm, 1, 3)
    bind(m.uv, 4, 2)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx)
    gl.disable(gl.CULL_FACE)
    if (wire) {
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1, 1)
    }
    gl.drawElements(gl.TRIANGLES, m.count, m.type, 0)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.enable(gl.CULL_FACE)
    gl.disableVertexAttribArray(1)
    gl.disableVertexAttribArray(4)
    gl.activeTexture(gl.TEXTURE0)
    if (wire && m.lines) this.wire(m, M, wire)
  }
  /** Kaide üstünde yumuşak temas gölgesi (r = yarıçap) */
  shadow(M, a = 0.5) {
    this.extras()
    const gl = this.gl
    const { p, loc } = this.shadowP
    gl.useProgram(p)
    gl.uniformMatrix4fv(loc.uVP, false, this.vp)
    gl.uniformMatrix4fv(loc.uM, false, M)
    gl.uniform1f(loc.uA, a)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.enable(gl.CULL_FACE)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
  /** Düşük çözünürlüklü hedefe çizmeye başla (w×h piksel) */
  target(w, h) {
    this.extras()
    const gl = this.gl
    if (!this.fb || this.fbW !== w || this.fbH !== h) {
      if (this.fb) {
        gl.deleteFramebuffer(this.fb)
        gl.deleteTexture(this.fbTex)
        gl.deleteRenderbuffer(this.fbDepth)
      }
      this.fbTex = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, this.fbTex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v)
      this.fbDepth = gl.createRenderbuffer()
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.fbDepth)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h)
      this.fb = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbTex, 0)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.fbDepth)
      this.fbW = w
      this.fbH = h
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb)
  }
  /** Hedefi ekrana büyüterek aktar; palette verilirse (24 renk) piksel sanat süzgeci */
  present(palette) {
    const gl = this.gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.SCISSOR_TEST)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const { p, loc } = this.blit
    gl.useProgram(p)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.fbTex)
    gl.uniform1i(loc.uTex, 0)
    gl.uniform2f(loc.uRes, this.fbW, this.fbH)
    gl.uniform1f(loc.uPal, palette ? 1 : 0)
    if (palette) gl.uniform3fv(loc['uP[0]'], palette)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tri)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    gl.disable(gl.DEPTH_TEST)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)
  }

  /** Parçacıklar: P (xyz), Cc (rgba), S (boyut); toplamsal karışım */
  points(P, Cc, S, n) {
    if (!n) return
    const gl = this.gl
    const { p, loc } = this.pts
    gl.useProgram(p)
    gl.uniformMatrix4fv(loc.uVP, false, this.vp)
    gl.uniform1f(loc.uScale, this.ph * 0.5)
    const up = (buf, data, name, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      gl.enableVertexAttribArray(loc[name])
      gl.vertexAttribPointer(loc[name], size, gl.FLOAT, false, 0, 0)
    }
    up(this.pbuf.p, P.subarray(0, n * 3), 'aP', 3)
    up(this.pbuf.c, Cc.subarray(0, n * 4), 'aC', 4)
    up(this.pbuf.s, S.subarray(0, n), 'aS', 1)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.depthMask(false)
    gl.drawArrays(gl.POINTS, 0, n)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.disableVertexAttribArray(2)
    gl.disableVertexAttribArray(3)
  }
}

// --- Parçacık havuzu ----------------------------------------------------------------------------------------------------------
class Sparks {
  constructor(max = 400) {
    this.max = max
    this.n = 0
    this.p = new Float32Array(max * 3)
    this.v = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.age = new Float32Array(max)
    this.kind = new Uint8Array(max)
    this.P = new Float32Array(max * 3)
    this.C = new Float32Array(max * 4)
    this.S = new Float32Array(max)
  }
  spawn(x, y, z, vx, vy, vz, life, kind = 0) {
    if (this.n >= this.max) return
    const i = this.n++
    this.p.set([x, y, z], i * 3)
    this.v.set([vx, vy, vz], i * 3)
    this.life[i] = life
    this.age[i] = 0
    this.kind[i] = kind
  }
  step(dt) {
    let w = 0
    for (let i = 0; i < this.n; i++) {
      this.age[i] += dt
      if (this.age[i] >= this.life[i]) continue
      const k = this.kind[i]
      const g = k === 0 ? 5.5 : -0.25
      this.v[i * 3 + 1] -= g * dt
      if (k === 1) {
        this.v[i * 3] *= 0.99
        this.v[i * 3 + 2] *= 0.99
      }
      for (let a = 0; a < 3; a++) this.p[i * 3 + a] += this.v[i * 3 + a] * dt
      if (w !== i) {
        this.p.copyWithin(w * 3, i * 3, i * 3 + 3)
        this.v.copyWithin(w * 3, i * 3, i * 3 + 3)
        this.life[w] = this.life[i]
        this.age[w] = this.age[i]
        this.kind[w] = k
      }
      w++
    }
    this.n = w
    for (let i = 0; i < this.n; i++) {
      const t = this.age[i] / this.life[i]
      this.P.set(this.p.subarray(i * 3, i * 3 + 3), i * 3)
      const k = this.kind[i]
      if (k === 0) {
        this.C.set([1, 0.75 - t * 0.5, 0.3 - t * 0.25, 1 - t], i * 4)
        this.S[i] = 0.09 * (1 - t * 0.6)
      } else {
        this.C.set([1, 0.55, 0.2, Math.sin(t * Math.PI) * 0.7], i * 4)
        this.S[i] = 0.06
      }
    }
  }
}

// --- Arka plan dünyası: örs adası ---------------------------------------------------------------------------------------------
const ORBIT = ['sword', 'potion', 'gem', 'coin', 'shield', 'crate', 'barrel', 'mushroom', 'crystal', 'chest']

export function createWorld(canvas, { onStrike, onPop, reduced = false } = {}) {
  const R = new Renderer(canvas, { dpr: 1.75 })
  const island = R.upload(buildIsland())
  const ham = R.upload(hammer(new Geo()).build())
  const floater = R.upload(buildFloaters())
  const items = Object.fromEntries(ORBIT.map((k) => [k, R.upload(buildAsset(k))]))
  const sparks = new Sparks(500)
  // yıldızlar
  const NS = 260
  const star = { P: new Float32Array(NS * 3), C: new Float32Array(NS * 4), S: new Float32Array(NS), ph: new Float32Array(NS) }
  for (let i = 0; i < NS; i++) {
    const u = Math.random() * Math.PI * 2
    const v = Math.acos(Math.random() * 1.6 - 0.6)
    const r = 26 + Math.random() * 8
    star.P.set([Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r * 0.8 + 2, Math.sin(u) * Math.sin(v) * r], i * 3)
    star.S[i] = 0.25 + Math.random() * 0.35
    star.ph[i] = Math.random() * 10
  }
  const SLOTS = 8
  const slots = Array.from({ length: SLOTS }, (_, i) => ({ kind: ORBIT[i % ORBIT.length], born: -10, from: null }))
  let nextKind = SLOTS % ORBIT.length
  let nextSlot = 0
  let t = 0
  let last = performance.now()
  let raf = 0
  let running = false
  let strikes = 0
  let lastPhase = 0
  let flash = 0
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 }
  let scroll = 0
  let sscroll = 0
  const anvilTop = [0.02, 1.1, 0]

  function strike() {
    strikes++
    flash = 1
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 1.2 + Math.random() * 2.6
      sparks.spawn(
        anvilTop[0] + (Math.random() - 0.5) * 0.2,
        anvilTop[1],
        anvilTop[2] + (Math.random() - 0.5) * 0.1,
        Math.cos(a) * s * 0.7,
        1.6 + Math.random() * 3,
        Math.sin(a) * s * 0.7,
        0.5 + Math.random() * 0.7,
        0
      )
    }
    onStrike?.(strikes)
    if (strikes % 2 === 0) {
      const s = slots[nextSlot]
      s.kind = ORBIT[nextKind]
      s.born = t
      nextKind = (nextKind + 1) % ORBIT.length
      nextSlot = (nextSlot + 1) % SLOTS
      onPop?.(s.kind)
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    t += dt
    ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 3)
    ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 3)
    sscroll += (scroll - sscroll) * Math.min(1, dt * 4)
    const [w, h] = R.resize()
    const narrow = w / h < 1
    // çekiç: 1.7 sn'de bir vuruş
    const per = 1.7
    const ph = (t % per) / per
    if (lastPhase < 0.78 && ph >= 0.78) strike()
    lastPhase = ph
    const ang = ph < 0.62 ? -1.25 * smooth(ph / 0.62) : ph < 0.78 ? -1.25 * (1 - Math.pow((ph - 0.62) / 0.16, 2)) : 0.04 * Math.sin((ph - 0.78) * 40) * (1 - ph)
    flash = Math.max(0, flash - dt * 3)
    R.pli = 1.2 + flash * 4 + Math.sin(t * 9) * 0.15
    R.pl = [0.05, 1.35, 0.1]
    // köz
    if (Math.random() < dt * 14)
      sparks.spawn((Math.random() - 0.5) * 0.4, 1.1, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 2 + Math.random() * 2, 1)
    sparks.step(dt)
    // kamera: yavaş dönüş + imleç + kaydırma
    const az = 0.6 + t * 0.06 + ptr.sx * 0.35
    const el = 0.32 + ptr.sy * 0.12 + sscroll * 0.35
    const rad = (narrow ? 11.5 : 9.6) + sscroll * 4
    const tgt = [0, 0.75 + sscroll * 0.6, 0]
    const eye = [Math.cos(az) * Math.cos(el) * rad, tgt[1] + Math.sin(el) * rad, Math.sin(az) * Math.cos(el) * rad]
    R.begin({ eye, target: tgt, fov: 0.78, shift: narrow ? 0 : 0.48 * (1 - sscroll * 0.6) })
    R.clear()
    const bob = Math.sin(t * 0.8) * 0.08
    const base = xf([0, bob, 0])
    R.draw(island, base)
    R.draw(ham, mul(base, xf([0.8 * Math.cos(0.35), 1.25, -0.8 * Math.sin(0.35)], [0, 0.35, ang])))
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.5
      const fy = -0.6 + Math.sin(t * 0.7 + i * 2) * 0.18 - (i % 2) * 0.6
      R.draw(floater, xf([Math.cos(a) * (3.6 + i * 0.3), fy, Math.sin(a) * (3.6 + i * 0.3)], [0, t * 0.1 + i, 0], 0.45 + (i % 3) * 0.15))
    }
    slots.forEach((s, i) => {
      const a = (i / SLOTS) * Math.PI * 2 + t * 0.11
      const target = [Math.cos(a) * 3.1, 1.55 + Math.sin(t * 1.3 + i) * 0.15 + bob, Math.sin(a) * 3.35]
      const age = t - s.born
      let p = target
      let k = 1
      if (age < 1.1) {
        const u = smooth(Math.min(1, age / 1.1))
        const from = [anvilTop[0], anvilTop[1] + bob, anvilTop[2]]
        p = [from[0] + (target[0] - from[0]) * u, from[1] + (target[1] - from[1]) * u + Math.sin(u * Math.PI) * 1.4, from[2] + (target[2] - from[2]) * u]
        k = 0.15 + 0.85 * u
      }
      const [, scl] = ASSETS[s.kind]
      R.draw(items[s.kind], xf(p, [0.15 * Math.sin(t + i), t * 0.9 + i, 0], 0.55 * scl * k), { emit: age < 0.6 ? 0.6 * (1 - age / 0.6) : 0 })
    })
    for (let i = 0; i < NS; i++) star.C.set([0.8, 0.85, 1, 0.35 + 0.45 * Math.abs(Math.sin(t * 0.8 + star.ph[i]))], i * 4)
    R.points(star.P, star.C, star.S, NS)
    if (sparks.n) {
      for (let i = 0; i < sparks.n; i++) sparks.P[i * 3 + 1] += bob
      R.points(sparks.P, sparks.C, sparks.S, sparks.n)
    }
    if (running) raf = requestAnimationFrame(frame)
  }

  return {
    start() {
      if (running) return
      running = true
      last = performance.now()
      if (reduced) {
        running = false
        frame(last)
        return
      }
      raf = requestAnimationFrame(frame)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    },
    pointer(x, y) {
      ptr.x = x
      ptr.y = y
    },
    scroll(p) {
      scroll = p
    }
  }
}

// --- Vitrin: tek asset, döner kaide, sürükleyerek çevir, tel çerçeve ------------------------------------------------------------
export function createViewer(canvas, { reduced = false } = {}) {
  const R = new Renderer(canvas, { dpr: 2 })
  R.fogR = [30, 60]
  const pedestal = R.upload(
    new Geo()
      .add(cyl(1.15, 1.25, 0.16, 24), 0x2a2f3d, xf([0, -0.08, 0]), { vary: 0.03 })
      .add(cyl(1.2, 1.2, 0.035, 24), 0xff6a2b, xf([0, -0.035, 0]), { emit: 0.9, vary: 0 })
      .build()
  )
  const cache = new Map()
  let cur = null
  let name = ''
  let wire = 0
  let wireT = 0
  let yaw = 0.6
  let vel = 0.35
  let drag = null
  let raf = 0
  let running = false
  let last = performance.now()
  let pop = 0
  const get = (n, opt) => {
    const key = n + JSON.stringify(opt || {})
    if (!cache.has(key)) cache.set(key, R.upload(buildAsset(n, opt)))
    return cache.get(key)
  }
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, yaw }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return
    const ny = drag.yaw + (e.clientX - drag.x) * 0.01
    vel = (ny - yaw) * 30
    yaw = ny
  })
  const up = () => (drag = null)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!drag) {
      vel += (0.35 - vel) * Math.min(1, dt * 1.5)
      yaw += vel * dt
    }
    wireT += ((wire ? 1 : 0) - wireT) * Math.min(1, dt * 6)
    pop = Math.min(1, pop + dt * 2.5)
    R.resize()
    if (cur) {
      const g = cur.geo
      const size = Math.max(g.max[0] - g.min[0], g.max[1] - g.min[1], g.max[2] - g.min[2])
      const s = (1.4 / size) * (0.6 + 0.4 * smooth(pop))
      const cy = ((g.max[1] - g.min[1]) * s) / 2
      R.begin({ eye: [Math.sin(0.2) * 3.9, 1.35 + cy * 0.5, Math.cos(0.2) * 3.9], target: [0, cy * 0.85, 0], fov: 0.72 })
      R.clear()
      R.pl = [1.5, 2.5, 2]
      R.pli = 0.6
      R.draw(pedestal, xf([0, 0, 0], [0, yaw * 0.2, 0]))
      R.draw(cur, xf([-(g.min[0] + g.max[0]) * 0.5 * s, -g.min[1] * s + 0.01, -(g.min[2] + g.max[2]) * 0.5 * s], [0, 0, 0], s), { wire: wireT > 0.02 ? wireT : 0 })
    }
    if (running && !reduced) raf = requestAnimationFrame(frame)
  }
  // dönüşü matrise uygula: çizimde merkezlenmiş model y ekseninde döner
  const draw0 = R.draw.bind(R)
  R.draw = (m, M, o) => draw0(m, m === pedestal ? M : mul(ry(yaw), M), o)

  return {
    show(n, opt) {
      name = n
      cur = get(n, opt)
      pop = 0
      if (!running || reduced) frame(performance.now())
      return cur.geo.tris
    },
    get name() {
      return name
    },
    wire(on) {
      wire = on ? 1 : 0
      if (reduced) {
        wireT = wire
        frame(performance.now())
      }
    },
    start() {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    }
  }
}

// --- LOD vitrini: aynı kaya dört ayrıntı seviyesinde ------------------------------------------------------------------------
export const LOD_SUBS = [3, 2, 1, 0]
export function createLod(canvas, { reduced = false } = {}) {
  const R = new Renderer(canvas, { dpr: 2 })
  R.fogR = [30, 60]
  const meshes = LOD_SUBS.map((s) => R.upload(buildAsset('rock', { seed: 5, lod: s })))
  let raf = 0
  let running = false
  let yaw = 0
  let last = performance.now()
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    yaw += dt * 0.4
    const [w, h] = R.resize()
    R.gl.disable(R.gl.SCISSOR_TEST)
    R.clear()
    const cols = w > h * 1.6 ? 4 : 2
    const rows = 4 / cols
    const cw = Math.floor(w / cols)
    const ch = Math.floor(h / rows)
    meshes.forEach((m, i) => {
      const cx = (i % cols) * cw
      const cy = h - (Math.floor(i / cols) + 1) * ch
      R.begin({ eye: [0, 1.15, 2.9], target: [0, 0.32, 0], fov: 0.7 }, [cx, cy, cw, ch])
      R.pli = 0
      R.draw(m, mul(ry(yaw), xf([0, 0, 0], [0, 0, 0], 1.0)), { wire: 0.9 })
    })
    R.gl.disable(R.gl.SCISSOR_TEST)
    if (running && !reduced) raf = requestAnimationFrame(frame)
  }
  return {
    tris: meshes.map((m) => m.geo.tris),
    start() {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
      if (reduced) frame(last)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    }
  }
}

// --- Kalite skalası vitrini: aynı asset piksel sanattan gerçekçiye ---------------------------------------------------------
// 0 piksel sanat (düşük çözünürlük + palet + kontur, 8 yön), 1 voksel, 2 low poly (düz renk), 3 orta (küçük doku),
// 4 gerçekçi (tam PBR: renk, normal, metal/pürüzlülük). Basamak değişince bir "dövme" çizgisi modeli aşağıdan yukarı
// yeniden kurar; piksel basamağına geçişte görüntü pikselleşir.
export const QUALITY = ['pixel', 'voxel', 'low', 'mid', 'real']
const FORGE_T = 1.1
/** Piksel basamağında bir sanat pikselinin ekran pikseli karşılığı */
const pixelSize = (h) => Math.max(3, Math.round(h / 92))

async function decodeImage(img) {
  const url = URL.createObjectURL(new Blob([img.bytes], { type: img.mime }))
  const el = new Image()
  el.src = url
  try {
    await el.decode()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return el
}
function shrink(img, n) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, n, n)
  return c
}
function solid(r, g, b) {
  const c = document.createElement('canvas')
  c.width = c.height = 2
  const x = c.getContext('2d')
  x.fillStyle = `rgb(${r},${g},${b})`
  x.fillRect(0, 0, 2, 2)
  return c
}

export function createQualityViewer(canvas, { reduced = false } = {}) {
  const R = new Renderer(canvas, { dpr: 2 })
  R.fogR = [30, 60]
  R.extras()
  const pedestal = R.upload(
    new Geo()
      .add(cyl(1.15, 1.25, 0.16, 32), 0x2a2f3d, xf([0, -0.08, 0]), { vary: 0.03 })
      .add(cyl(1.2, 1.2, 0.035, 32), 0xff6a2b, xf([0, -0.035, 0]), { emit: 0.9, vary: 0 })
      .build()
  )
  const heroes = new Map()
  let hero = null
  let name = ''
  let level = 4
  let from = 4
  let t = 1
  let wire = 0
  let wireT = 0
  let yaw = 0.6
  let vel = 0.35
  let drag = null
  let raf = 0
  let running = false
  let last = performance.now()
  let pop = 1
  let fb = [0, 0]
  let sprite = [0, 0]
  const sparks = new Sparks(300)
  /** Modelin piksel basamağındaki boyu (sprite): kutusunun köşeleri düşük çözünürlüklü hedefe izdüşürülür */
  function measure(M, w, h) {
    const P = pixelSize(h)
    const fw = Math.ceil(w / P)
    const fh = Math.ceil(h / P)
    const { min, max } = hero
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (let i = 0; i < 8; i++) {
      const p = apply(M, [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]])
      const c = R.vp
      const cw = c[3] * p[0] + c[7] * p[1] + c[11] * p[2] + c[15]
      const nx = (c[0] * p[0] + c[4] * p[1] + c[8] * p[2] + c[12]) / cw
      const ny = (c[1] * p[0] + c[5] * p[1] + c[9] * p[2] + c[13]) / cw
      x0 = Math.min(x0, nx)
      x1 = Math.max(x1, nx)
      y0 = Math.min(y0, ny)
      y1 = Math.max(y1, ny)
    }
    // kutu, döndükçe modelin kendisinden biraz büyük kalır
    sprite = [Math.round(((x1 - x0) / 2) * fw * 0.85), Math.round(((y1 - y0) / 2) * fh * 0.92)]
  }

  async function build(n) {
    const res = await fetch(new URL(`models/${n}.glb`, import.meta.url))
    if (!res.ok) throw new Error(`${n}: ${res.status}`)
    const g = parseGlb(await res.arrayBuffer())
    const [baseImg, nImg, mrImg] = await Promise.all([g.images.base, g.images.normal, g.images.mr].map((i) => (i ? decodeImage(i) : null)))
    const small = shrink(baseImg, 256)
    const sample = sampler(small.getContext('2d').getImageData(0, 0, 256, 256).data, 256, 256)
    const tex = { base: R.texture(baseImg), normal: R.texture(nImg || solid(128, 128, 255)), mr: R.texture(mrImg || solid(255, 160, 0)) }
    const texMid = { base: R.texture(small), normal: tex.normal, mr: mrImg ? R.texture(shrink(mrImg, 256)) : tex.mr }
    const lp = lowPoly(g.meshes.low, sample, 8, g.meshes.mid)
    const vx = voxelize(g.meshes.mid, sample, 24, 14)
    const pos = g.meshes.real.pos
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i += 3)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], pos[i + k])
        max[k] = Math.max(max[k], pos[i + k])
      }
    // piksel paleti: 7 ana renk × 3 ton + kaidenin renkleri
    const pal = []
    for (const c of lp.palette.slice(0, 7)) for (const k of [0.42, 0.72, 1.05]) pal.push(...c.map((x) => Math.min(1, x * k)))
    while (pal.length < 63) pal.push(0, 0, 0)
    pal.push(0.1, 0.11, 0.15, 0.21, 0.23, 0.3, 1, 0.45, 0.18)
    return {
      real: R.uploadTex(g.meshes.real, edgeLines(g.meshes.real)),
      mid: R.uploadTex(g.meshes.mid, edgeLines(g.meshes.mid)),
      low: R.upload(lp),
      voxel: R.upload(vx),
      voxels: vx.voxels,
      colors: lp.palette.length,
      tex,
      texMid,
      min,
      max,
      palette: new Float32Array(pal)
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, yaw }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return
    const ny = drag.yaw + (e.clientX - drag.x) * 0.01
    vel = (ny - yaw) * 30
    yaw = ny
    if (reduced) frame(performance.now())
  })
  const up = () => (drag = null)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)

  function drawLevel(i, M, o) {
    const w = wireT > 0.02 ? wireT : 0
    if (i === 4) R.drawTex(hero.real, M, hero.tex, { mode: 0, wire: w, ...o })
    else if (i === 3 || i === 0) R.drawTex(hero.mid, M, hero.texMid, { mode: 1, wire: i ? w : 0, exposure: i ? 1 : 1.35, ...o })
    else R.draw(i === 1 ? hero.voxel : hero.low, M, { wire: w, ...o })
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!drag && !reduced) {
      vel += (0.35 - vel) * Math.min(1, dt * 1.5)
      yaw += vel * dt
    }
    wireT += ((wire ? 1 : 0) - wireT) * Math.min(1, dt * 6)
    pop = Math.min(1, pop + dt * 2.5)
    t = reduced ? 1 : Math.min(1, t + dt / FORGE_T)
    const [w, h] = R.resize()
    const pedM = xf([0, 0, 0], [0, yaw * 0.2, 0])
    const cam = { eye: [Math.sin(0.2) * 3.9, 1.35, Math.cos(0.2) * 3.9], target: [0, 0.45, 0], fov: 0.72 }
    if (!hero) {
      R.begin(cam)
      R.clear()
      R.pl = [1.5, 2.5, 2]
      R.pli = 0.6
      R.draw(pedestal, pedM)
      if (running && !reduced) raf = requestAnimationFrame(frame)
      return
    }
    const { min, max } = hero
    const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2])
    const s = (1.45 / size) * (0.6 + 0.4 * smooth(pop))
    const H = max[1] - min[1]
    const cy = H * s * 0.5
    cam.eye[1] = 1.35 + cy * 0.5
    cam.target[1] = cy * 0.85
    const e = smooth(t)
    const P = pixelSize(h)
    let px = 1
    let pal = false
    let draws
    if (t >= 1) {
      draws = [[level, 0, 0]]
      if (level === 0) {
        px = P
        pal = true
      }
    } else if (level === 0) {
      if (e < 0.5) draws = [[from, 0, 0]]
      else {
        draws = [[0, 0, 0]]
        pal = true
      }
      px = e < 0.5 ? 1 + (P - 1) * e * 2 : P
    } else if (from === 0) {
      draws = [[level, 0, 0]]
      px = P + (1 - P) * e
    } else {
      const clip = min[1] - 0.03 * H + e * 1.06 * H
      draws = [
        [level, 1, clip],
        [from, -1, clip]
      ]
      // dövme çizgisinden kıvılcım
      const r = (Math.max(max[0] - min[0], max[2] - min[2]) * s) / 2
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2
        const y = (clip - min[1]) * s + 0.01
        sparks.spawn(Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8, Math.cos(a) * 0.9, 0.6 + Math.random() * 0.9, Math.sin(a) * 0.9, 0.45 + Math.random() * 0.3, 0)
      }
    }
    px = Math.max(1, Math.round(px))
    const pixelish = draws[0][0] === 0 || pal
    const ya = pixelish ? Math.round(yaw / (Math.PI / 4)) * (Math.PI / 4) : yaw
    const M = mul(ry(ya), xf([-(min[0] + max[0]) * 0.5 * s, -min[1] * s + 0.01, -(min[2] + max[2]) * 0.5 * s], [0, 0, 0], s))
    if (px > 1) {
      fb = [Math.ceil(w / px), Math.ceil(h / px)]
      R.target(fb[0], fb[1])
      R.begin(cam, [0, 0, fb[0], fb[1]])
    } else R.begin(cam)
    R.clear()
    R.pl = [1.5, 2.5, 2]
    R.pli = 0.6
    R.draw(pedestal, pedM)
    const foot = (Math.max(max[0] - min[0], max[2] - min[2]) * s) / 2
    R.shadow(xf([0, 0.004, 0], [0, 0, 0], [foot * 1.25, 1, foot * 1.25]), 0.62)
    for (const [i, side, clip] of draws) drawLevel(i, M, { side, clip })
    if (pop >= 1) measure(M, w, h)
    sparks.step(dt)
    R.points(sparks.P, sparks.C, sparks.S, sparks.n)
    if (px > 1) R.present(pal ? hero.palette : null)
    if (running && !reduced) raf = requestAnimationFrame(frame)
  }

  const kick = () => {
    if (!running || reduced) frame(performance.now())
  }
  return {
    /** Modeli yükler (ilk seferde indirir) ve gösterir; bilgi nesnesiyle çözülür */
    async show(n) {
      name = n
      if (!heroes.has(n)) heroes.set(n, build(n))
      let h
      try {
        h = await heroes.get(n)
      } catch (err) {
        heroes.delete(n)
        throw err
      }
      if (name !== n) return null
      hero = h
      pop = 0
      t = 1
      kick()
      return this.info()
    },
    /** Önceden indir (gösterme) */
    preload(n) {
      if (!heroes.has(n))
        heroes.set(
          n,
          build(n).catch(() => heroes.delete(n))
        )
    },
    setLevel(i) {
      i = Math.max(0, Math.min(4, i | 0))
      if (i === level) return this.info()
      from = level
      level = i
      t = 0
      kick()
      return this.info()
    },
    info() {
      if (!hero) return { level, ready: false }
      const tris = [0, hero.voxel.geo.tris, hero.low.geo.tris, hero.mid.tris, hero.real.tris][level]
      return { level, ready: true, tris, voxels: hero.voxels, colors: hero.colors, sprite, all: [hero.voxel.geo.tris, hero.low.geo.tris, hero.mid.tris, hero.real.tris] }
    },
    get name() {
      return name
    },
    wire(on) {
      wire = on ? 1 : 0
      if (reduced) {
        wireT = wire
        kick()
      }
    },
    start() {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(frame)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    }
  }
}
