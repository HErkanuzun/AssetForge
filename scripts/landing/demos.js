// SPDX-License-Identifier: AGPL-3.0-only
// Stüdyo demoları (2B tuval): piksel sprite, dikişsiz doku + 3B küre önizlemesi, VFX parçacıkları ve flipbook atlası,
// blend space'li animasyon mankeni, ses dalgası/frekans göstergesi. Hepsi tarayıcıda o an üretilir.

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)

/** Tuvali CSS boyutuna ve piksel yoğunluğuna uydurur */
function fit(c, maxDpr = 2) {
  const d = Math.min(window.devicePixelRatio || 1, maxDpr)
  const w = Math.max(1, Math.round(c.clientWidth * d))
  const h = Math.max(1, Math.round(c.clientHeight * d))
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  return [w, h, d]
}

/** requestAnimationFrame döngüsü: start/stop; reduced ise tek kare */
function loop(draw, reduced) {
  let raf = 0
  let on = false
  let last = 0
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    draw(dt, now / 1000)
    if (on) raf = requestAnimationFrame(tick)
  }
  return {
    start() {
      if (on) return
      last = performance.now()
      if (reduced) return draw(0, last / 1000)
      on = true
      raf = requestAnimationFrame(tick)
    },
    stop() {
      on = false
      cancelAnimationFrame(raf)
    },
    once() {
      draw(0, performance.now() / 1000)
    }
  }
}

// --- Piksel sprite ----------------------------------------------------------------------------------------------------------
export const PALETTES = [
  // zırh, parlak, gölge, vizör, göz, pelerin, pelerin gölge, çizme, kılıç, kılıç parlak, altın, kontur
  ['#9aa6b8', '#d5dde8', '#66718a', '#1b1f2b', '#7ff3ff', '#d2433b', '#8e2b2b', '#4a3226', '#e2e8f0', '#ffffff', '#f0b941', '#14121c'],
  ['#5f9a4e', '#a6d67c', '#3d6a37', '#1d2618', '#ffe066', '#8a5a35', '#5d3b22', '#3b2a1e', '#d9e1c8', '#ffffff', '#e0a83c', '#121a10'],
  ['#6b5aa8', '#a99cf0', '#463a78', '#120f22', '#ff6ad5', '#2fb7a6', '#1d7a70', '#2a2240', '#c7d0ff', '#ffffff', '#ffcf5a', '#0d0a18']
]
export const ANIMS = { idle: 4, walk: 4, attack: 4 }
const N = 20

/** Şövalye karesi: 20x20 renk dizini ızgarası (0 boş), sonra otomatik kontur */
export function knight(anim, f) {
  const G = Array.from({ length: N }, () => new Array(N).fill(0))
  const rect = (x, y, w, h, c) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && i < N && j >= 0 && j < N) G[j][i] = c
  }
  const line = (x0, y0, x1, y1, c) => {
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let e = dx + dy
    for (;;) {
      rect(x0, y0, 1, 1, c)
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * e
      if (e2 >= dy) {
        e += dy
        x0 += sx
      }
      if (e2 <= dx) {
        e += dx
        y0 += sy
      }
    }
  }
  let bob = 0
  let cape = 0
  let legs = [0, 0, 0, 0]
  if (anim === 'idle') {
    bob = [0, 0, 1, 1][f]
    cape = [0, 1, 1, 0][f]
  } else if (anim === 'walk') {
    legs = [
      [-1, 1, 0, 1],
      [0, 0, 0, 0],
      [1, -1, 1, 0],
      [0, 0, 0, 0]
    ][f]
    bob = [0, 1, 0, 1][f]
    cape = [1, 2, 1, 2][f]
  } else {
    bob = [1, 0, 0, 1][f]
    cape = [0, 1, 2, 1][f]
    legs = [
      [0, 0, 0, 0],
      [-1, 1, 0, 0],
      [-1, 2, 0, 0],
      [0, 1, 0, 0]
    ][f]
  }
  // pelerin (arkada)
  rect(5 - cape, 8 + bob, 3, 6, 6)
  rect(5 - cape, 13 + bob, 2, 2, 7)
  rect(4 - cape, 14 + bob, 2, 1, 7)
  // bacaklar ve çizmeler
  const leg = (x, lift, c1) => {
    rect(x, 14 - lift, 2, 3, c1)
    rect(x, 17 - lift, 2, 1, 8)
    rect(x, 18 - lift, 3, 1, 8)
  }
  leg(11 + legs[1], legs[3], 3)
  leg(8 + legs[0], legs[2], 1)
  // gövde
  rect(7, 8 + bob, 6, 6, 1)
  rect(8, 9 + bob, 1, 3, 2)
  rect(12, 8 + bob, 1, 6, 3)
  rect(7, 12 + bob, 6, 1, 11)
  rect(10, 12 + bob, 1, 1, 10)
  // kask
  rect(7, 3 + bob, 6, 5, 1)
  rect(8, 3 + bob, 2, 1, 2)
  rect(12, 3 + bob, 1, 5, 3)
  rect(9, 5 + bob, 4, 1, 4)
  rect(11, 5 + bob, 1, 1, 5)
  rect(9, 2 + bob, 2, 1, 6)
  rect(10, 1 + bob, 2, 1, 6)
  // kol ve kılıç (önde)
  if (anim !== 'attack') {
    rect(13, 9 + bob, 1, 3, 1)
    line(14, 3 + bob, 14, 10 + bob, 9)
    rect(13, 11 + bob, 3, 1, 11)
    rect(14, 12 + bob, 1, 1, 8)
  } else if (f === 0) {
    rect(12, 7 + bob, 1, 3, 1)
    line(11, 6 + bob, 6, 1 + bob, 9)
    rect(11, 6 + bob, 2, 1, 11)
  } else if (f === 1) {
    rect(13, 7 + bob, 1, 3, 1)
    line(14, 0, 14, 5 + bob, 9)
    rect(13, 6 + bob, 3, 1, 11)
  } else if (f === 2) {
    rect(13, 9 + bob, 2, 1, 1)
    line(16, 10 + bob, 19, 10 + bob, 9)
    line(16, 9 + bob, 19, 9 + bob, 10)
    rect(15, 9 + bob, 1, 3, 11)
  } else {
    rect(13, 10 + bob, 1, 2, 1)
    line(15, 13 + bob, 18, 16 + bob, 9)
    rect(14, 12 + bob, 2, 1, 11)
  }
  // otomatik kontur (4 komşu)
  const O = G.map((r) => r.slice())
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (G[y][x]) continue
      if ((G[y - 1]?.[x] ?? 0) || (G[y + 1]?.[x] ?? 0) || G[y][x - 1] || G[y][x + 1]) O[y][x] = 12
    }
  return O
}

export function createPixel(canvas, sheet, { reduced = false } = {}) {
  const ctx = canvas.getContext('2d')
  const sctx = sheet?.getContext('2d')
  const st = { anim: 'walk', pal: 0, f: 0, acc: 0 }
  const speed = { idle: 0.28, walk: 0.15, attack: 0.11 }
  const paint = (c, g, ox, oy, s, pal) => {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const v = g[y][x]
        if (!v) continue
        c.fillStyle = pal[v - 1]
        c.fillRect(ox + x * s, oy + y * s, s, s)
      }
  }
  const drawSheet = () => {
    if (!sctx) return
    const [w, h] = fit(sheet)
    sctx.clearRect(0, 0, w, h)
    const n = ANIMS[st.anim]
    const s = Math.max(1, Math.floor(Math.min(w / (n * (N + 4)), h / (N + 4))))
    const cell = (N + 4) * s
    const ox = Math.floor((w - n * cell) / 2)
    for (let i = 0; i < n; i++) {
      sctx.fillStyle = i === st.f ? 'rgba(255,106,43,.22)' : 'rgba(255,255,255,.04)'
      sctx.fillRect(ox + i * cell + s, Math.floor((h - cell) / 2) + s, cell - 2 * s, cell - 2 * s)
      paint(sctx, knight(st.anim, i), ox + i * cell + 2 * s, Math.floor((h - cell) / 2) + 2 * s, s, PALETTES[st.pal])
    }
  }
  const L = loop((dt) => {
    st.acc += dt
    let changed = false
    while (st.acc >= speed[st.anim]) {
      st.acc -= speed[st.anim]
      st.f = (st.f + 1) % ANIMS[st.anim]
      changed = true
    }
    const [w, h] = fit(canvas)
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, w, h)
    const s = Math.floor(Math.min(w, h) / (N + 4))
    const ox = Math.floor((w - N * s) / 2)
    const oy = Math.floor((h - N * s) / 2)
    // dama zemin
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        ctx.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.015)'
        ctx.fillRect(ox + x * s, oy + y * s, s, s)
      }
    ctx.fillStyle = 'rgba(0,0,0,.35)'
    ctx.fillRect(ox + 6 * s, oy + 19 * s, 9 * s, s)
    paint(ctx, knight(st.anim, st.f), ox, oy, s, PALETTES[st.pal])
    if (changed || dt === 0) drawSheet()
  }, reduced)
  return {
    ...L,
    set(anim) {
      st.anim = anim
      st.f = 0
      st.acc = 0
      L.once()
      drawSheet()
    },
    palette(i) {
      st.pal = i % PALETTES.length
      L.once()
      drawSheet()
    }
  }
}

// --- Dikişsiz doku ------------------------------------------------------------------------------------------------------------
function h2(x, y, s) {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 17.17) * 43758.5453
  return v - Math.floor(v)
}
/** Periyodik değer gürültüsü: p hücre, kenarlar birbirine oturur */
function pnoise(u, v, p, s) {
  const x = u * p
  const y = v * p
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = smooth(x - xi)
  const fy = smooth(y - yi)
  const m = (a) => ((a % p) + p) % p
  const a = h2(m(xi), m(yi), s)
  const b = h2(m(xi + 1), m(yi), s)
  const c = h2(m(xi), m(yi + 1), s)
  const d = h2(m(xi + 1), m(yi + 1), s)
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy)
}
const fbm = (u, v, p, s, o = 4) => {
  let t = 0
  let a = 0.5
  let w = 0
  for (let i = 0; i < o; i++) {
    t += pnoise(u, v, p << i, s + i * 13) * a
    w += a
    a *= 0.5
  }
  return t / w
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

export const TEXTURES = ['brick', 'stone', 'wood', 'sand', 'metal', 'grass']
/** Doku: [renk (RGB, 0..255), yükseklik 0..1] döndüren örnekleyici */
function sampler(kind, seed) {
  if (kind === 'brick')
    return (u, v) => {
      const rows = 8
      const ry = v * rows + 0.5
      const row = Math.floor(ry) % rows
      const bx = u * 4 + (row % 2) * 0.5 + 0.25
      const col = Math.floor(bx)
      const fx = bx - col
      const fy = ry - Math.floor(ry)
      const mort = Math.min(fx, 1 - fx) * 4 < 0.12 || Math.min(fy, 1 - fy) < 0.09
      const n = fbm(u, v, 8, seed, 3)
      const tint = h2((col % 4) + 0.5, row, seed)
      if (mort) return [mix3([150, 142, 130], [110, 104, 96], n), 0.15 + n * 0.1]
      const base = mix3([168, 72, 48], [120, 52, 36], tint)
      const c = mix3(base, [200, 110, 80], fbm(u, v, 16, seed + 3, 3) * 0.5)
      return [c, 0.75 + n * 0.25]
    }
  if (kind === 'stone')
    return (u, v) => {
      const P = 5
      let d1 = 9
      let d2 = 9
      let id = 0
      const x = u * P
      const y = v * P
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const cx = Math.floor(x) + i
          const cy = Math.floor(y) + j
          const m = (a) => ((a % P) + P) % P
          const px = cx + 0.15 + 0.7 * h2(m(cx), m(cy), seed)
          const py = cy + 0.15 + 0.7 * h2(m(cx), m(cy), seed + 7)
          const d = Math.hypot(x - px, y - py)
          if (d < d1) {
            d2 = d1
            d1 = d
            id = h2(m(cx), m(cy), seed + 2)
          } else if (d < d2) d2 = d
        }
      const edge = clamp((d2 - d1) * 6)
      const n = fbm(u, v, 8, seed, 4)
      const c = mix3([92, 98, 108], [150, 154, 160], id * 0.7 + n * 0.3)
      return [mix3([40, 42, 48], c, edge), edge * (0.6 + n * 0.4)]
    }
  if (kind === 'wood')
    return (u, v) => {
      const n = fbm(u, v, 4, seed, 4)
      const ring = Math.sin((v * 10 + n * 3.2) * Math.PI * 2) * 0.5 + 0.5
      const grain = pnoise(u, v, 64, seed + 5)
      const pu = (u * 3 + 0.5) % 1
      const plank = Math.min(pu, 1 - pu) < 0.015
      const c = mix3([120, 74, 40], [196, 138, 82], ring * 0.7 + grain * 0.3)
      return plank ? [[70, 42, 24], 0.1] : [c, 0.5 + ring * 0.3 + grain * 0.2]
    }
  if (kind === 'sand')
    return (u, v) => {
      const n = fbm(u, v, 4, seed, 3)
      const rip = Math.sin((v * 14 + n * 4 + u * 2) * Math.PI * 2) * 0.5 + 0.5
      const g = h2(Math.floor(u * 256), Math.floor(v * 256), seed)
      const c = mix3([196, 158, 104], [232, 204, 150], rip * 0.6 + n * 0.4)
      return [mix3(c, [255, 240, 210], g > 0.96 ? 0.6 : 0), rip * 0.6 + n * 0.3 + g * 0.1]
    }
  if (kind === 'metal')
    return (u, v) => {
      // fırçalanmış çizgiler: v'de tam sayı frekanslı dalgalar (dikişsiz), u'da hafif gürültü
      let brush = 0
      for (const [k, a] of [
        [37, 0.3],
        [61, 0.25],
        [89, 0.2],
        [113, 0.15],
        [151, 0.1]
      ])
        brush += a * Math.sin(Math.PI * 2 * (k * v + h2(k, 1, seed)))
      brush = clamp(0.5 + brush * 0.6 + (pnoise(u, v, 16, seed + 1) - 0.5) * 0.3)
      const n = fbm(u, v, 4, seed + 2, 3)
      const cell = 2
      const fu = (u * cell + 0.5) % 1
      const fv = (v * cell + 0.5) % 1
      const riv = Math.hypot(fu - 0.1, fv - 0.1) < 0.035 || Math.hypot(fu - 0.9, fv - 0.1) < 0.035 || Math.hypot(fu - 0.1, fv - 0.9) < 0.035 || Math.hypot(fu - 0.9, fv - 0.9) < 0.035
      const seam = Math.min(fu, 1 - fu) < 0.01 || Math.min(fv, 1 - fv) < 0.01
      let c = mix3([110, 118, 128], [170, 178, 188], brush * 0.6 + n * 0.4)
      if (seam) c = [60, 64, 72]
      if (riv) c = [200, 206, 214]
      return [c, seam ? 0.1 : riv ? 1 : 0.5 + brush * 0.1]
    }
  return (u, v) => {
    const n = fbm(u, v, 6, seed, 4)
    const blade = pnoise(u, v, 96, seed + 4)
    const c = mix3([52, 110, 46], [120, 180, 72], n * 0.5 + blade * 0.5)
    const flower = h2(Math.floor(u * 64), Math.floor(v * 64), seed + 9) > 0.985
    return [flower ? [240, 220, 110] : c, n * 0.5 + blade * 0.5]
  }
}

export function makeTexture(kind, seed = 1, S = 128) {
  const f = sampler(kind, seed)
  const albedo = new Uint8ClampedArray(S * S * 4)
  const height = new Float32Array(S * S)
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const [c, hgt] = f(x / S, y / S)
      const i = y * S + x
      albedo.set([c[0], c[1], c[2], 255], i * 4)
      height[i] = hgt
    }
  const normal = new Uint8ClampedArray(S * S * 4)
  const H = (x, y) => height[((y + S) % S) * S + ((x + S) % S)]
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * 2.5
      const dy = (H(x, y + 1) - H(x, y - 1)) * 2.5
      const l = Math.hypot(dx, dy, 1)
      normal.set([(-dx / l) * 127 + 128, (-dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], (y * S + x) * 4)
    }
  return { S, albedo, normal, height }
}

export function createTexture(canvas, normalCanvas, sphereCanvas, { reduced = false } = {}) {
  let tex = null
  let kind = 'brick'
  let seed = 1
  const img = (data, S) => {
    const c = document.createElement('canvas')
    c.width = S
    c.height = S
    c.getContext('2d').putImageData(new ImageData(data, S, S), 0, 0)
    return c
  }
  let alb = null
  let nrm = null
  const paint = () => {
    const [w, h] = fit(canvas)
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingEnabled = false
    const pat = ctx.createPattern(alb, 'repeat')
    const s = Math.max(1, Math.round(Math.min(w, h) / 2 / tex.S))
    ctx.save()
    ctx.scale(s, s)
    ctx.fillStyle = pat
    ctx.fillRect(0, 0, w / s, h / s)
    ctx.restore()
    // dikiş çizgileri: dört kopya birbirine oturuyor
    ctx.strokeStyle = 'rgba(255,255,255,.35)'
    ctx.setLineDash([4, 6])
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = tex.S * s; x < w; x += tex.S * s) {
      ctx.moveTo(x + 0.5, 0)
      ctx.lineTo(x + 0.5, h)
    }
    for (let y = tex.S * s; y < h; y += tex.S * s) {
      ctx.moveTo(0, y + 0.5)
      ctx.lineTo(w, y + 0.5)
    }
    ctx.stroke()
    ctx.setLineDash([])
    if (normalCanvas) {
      const [nw, nh] = fit(normalCanvas)
      const nc = normalCanvas.getContext('2d')
      nc.imageSmoothingEnabled = false
      nc.drawImage(nrm, 0, 0, nw, nh)
    }
  }
  // 3B küre önizlemesi: normal haritası ve dönen ışık
  const SP = 132
  const out = new ImageData(SP, SP)
  const L = loop((dt, t) => {
    if (!tex || !sphereCanvas) return
    const S = tex.S
    const lx = Math.cos(t * 0.9) * 0.6
    const ly = -0.55
    const lz = 0.6
    const ll = Math.hypot(lx, ly, lz)
    const rot = t * 0.12
    const d = out.data
    for (let y = 0; y < SP; y++)
      for (let x = 0; x < SP; x++) {
        const nx = (x - SP / 2 + 0.5) / (SP / 2)
        const ny = (y - SP / 2 + 0.5) / (SP / 2)
        const r2 = nx * nx + ny * ny
        const i = (y * SP + x) * 4
        if (r2 > 1) {
          d[i + 3] = 0
          continue
        }
        const nz = Math.sqrt(1 - r2)
        const uu = (Math.atan2(nx, nz) / (Math.PI * 2) + rot + 1) % 1
        const vv = Math.acos(-ny) / Math.PI
        const tx = Math.floor(uu * S * 2) % S
        const ty = Math.floor(vv * S) % S
        const k = (ty * S + tx) * 4
        const px = (tex.normal[k] - 128) / 127
        const py = (tex.normal[k + 1] - 128) / 127
        // teğet uzayından kabaca: yüzey normalini haritayla eğ
        const Nx = nx + px * 0.6
        const Ny = ny + py * 0.6
        const Nz = nz
        const nl = Math.hypot(Nx, Ny, Nz)
        const diff = Math.max(0, (Nx * lx + Ny * ly + Nz * lz) / (nl * ll))
        const sh = 0.28 + diff * 0.95
        d[i] = Math.min(255, tex.albedo[k] * sh)
        d[i + 1] = Math.min(255, tex.albedo[k + 1] * sh)
        d[i + 2] = Math.min(255, tex.albedo[k + 2] * sh)
        d[i + 3] = 255
      }
    if (sphereCanvas.width !== SP) sphereCanvas.width = SP
    if (sphereCanvas.height !== SP) sphereCanvas.height = SP
    sphereCanvas.getContext('2d').putImageData(out, 0, 0)
  }, reduced)
  const make = () => {
    tex = makeTexture(kind, seed)
    alb = img(tex.albedo, tex.S)
    nrm = img(tex.normal, tex.S)
    paint()
    L.once()
  }
  return {
    ...L,
    set(k) {
      kind = k
      make()
    },
    reroll() {
      seed = Math.floor(Math.random() * 1000) + 2
      make()
    },
    resize() {
      if (tex) paint()
    },
    get kind() {
      return kind
    },
    init() {
      make()
    }
  }
}

// --- VFX ---------------------------------------------------------------------------------------------------------------------
export const VFX = ['fire', 'smoke', 'sparks', 'magic', 'explosion']
function glow(color, size = 64) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  r.addColorStop(0, color)
  r.addColorStop(0.4, color.replace(/[\d.]+\)$/, '0.5)'))
  r.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'))
  g.fillStyle = r
  g.fillRect(0, 0, size, size)
  return c
}

export function createVfx(canvas, strip, { reduced = false, onBurst } = {}) {
  const ctx = canvas.getContext('2d')
  const sctx = strip?.getContext('2d')
  const spr = {
    fire: glow('rgba(255,150,60,1)'),
    core: glow('rgba(255,235,170,1)'),
    smoke: glow('rgba(140,140,155,0.55)'),
    spark: glow('rgba(255,200,90,1)', 24),
    magic: glow('rgba(120,220,255,1)'),
    magic2: glow('rgba(220,120,255,1)'),
    red: glow('rgba(255,80,40,1)')
  }
  let kind = 'fire'
  const P = []
  let acc = 0
  let burstT = 0
  let frameT = 0
  let slot = 0
  const add = (o) => P.length < 900 && P.push(o)
  const emit = (dt, w, h) => {
    const cx = w / 2
    const by = h * 0.78
    const s = Math.min(w, h) / 300
    acc += dt
    if (kind === 'fire')
      while (acc > 0.008) {
        acc -= 0.008
        add({
          x: cx + (Math.random() - 0.5) * 50 * s,
          y: by,
          vx: (Math.random() - 0.5) * 20 * s,
          vy: -(60 + Math.random() * 80) * s,
          life: 0.7 + Math.random() * 0.5,
          age: 0,
          size: (26 + Math.random() * 24) * s,
          img: Math.random() < 0.3 ? 'core' : Math.random() < 0.5 ? 'red' : 'fire',
          drag: 0.98,
          grow: -0.6
        })
      }
    else if (kind === 'smoke')
      while (acc > 0.03) {
        acc -= 0.03
        add({
          x: cx + (Math.random() - 0.5) * 30 * s,
          y: by,
          vx: (Math.random() - 0.3) * 18 * s,
          vy: -(30 + Math.random() * 30) * s,
          life: 2.4 + Math.random(),
          age: 0,
          size: (24 + Math.random() * 16) * s,
          img: 'smoke',
          drag: 0.995,
          grow: 1.4,
          comp: 'source-over'
        })
      }
    else if (kind === 'sparks')
      while (acc > 0.012) {
        acc -= 0.012
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6
        const v = (120 + Math.random() * 160) * s
        add({ x: cx, y: by - 10 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.6, age: 0, size: 10 * s, img: 'spark', g: 380 * s, drag: 0.99, streak: true })
      }
    else if (kind === 'magic')
      while (acc > 0.01) {
        acc -= 0.01
        const a = Math.random() * Math.PI * 2
        const r = (40 + Math.random() * 30) * s
        add({
          x: cx + Math.cos(a) * r,
          y: h * 0.5 + Math.sin(a) * r * 0.5,
          vx: -Math.sin(a) * 50 * s,
          vy: Math.cos(a) * 25 * s - 30 * s,
          life: 0.9 + Math.random() * 0.6,
          age: 0,
          size: (10 + Math.random() * 14) * s,
          img: Math.random() < 0.5 ? 'magic' : 'magic2',
          drag: 0.985,
          grow: -0.5
        })
      }
    else {
      burstT -= dt
      if (burstT <= 0) {
        burstT = 1.6
        onBurst?.()
        for (let i = 0; i < 140; i++) {
          const a = Math.random() * Math.PI * 2
          const v = Math.random() * 260 * s
          add({
            x: cx,
            y: h * 0.55,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 40 * s,
            life: 0.5 + Math.random() * 0.7,
            age: 0,
            size: (18 + Math.random() * 30) * s,
            img: i % 3 ? 'fire' : 'core',
            drag: 0.94,
            grow: 0.4
          })
        }
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2
          add({
            x: cx,
            y: h * 0.55,
            vx: Math.cos(a) * 60 * s,
            vy: Math.sin(a) * 40 * s - 20 * s,
            life: 1.6 + Math.random(),
            age: 0,
            size: 30 * s,
            img: 'smoke',
            drag: 0.97,
            grow: 1.2,
            comp: 'source-over'
          })
        }
      }
    }
  }
  const L = loop((dt) => {
    const [w, h] = fit(canvas, 1.5)
    emit(dt, w, h)
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, w, h)
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]
      p.age += dt
      if (p.age >= p.life) {
        P.splice(i, 1)
        continue
      }
      p.vx *= p.drag ?? 1
      p.vy = p.vy * (p.drag ?? 1) + (p.g ?? 0) * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    for (const comp of ['source-over', 'lighter']) {
      ctx.globalCompositeOperation = comp
      for (const p of P) {
        if ((p.comp ?? 'lighter') !== comp) continue
        const t = p.age / p.life
        const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85
        const sz = Math.max(1, p.size * (1 + (p.grow ?? 0) * t))
        ctx.globalAlpha = clamp(a)
        if (p.streak) {
          ctx.strokeStyle = 'rgba(255,210,120,1)'
          ctx.lineWidth = Math.max(1, sz * 0.18)
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03)
          ctx.stroke()
        }
        ctx.drawImage(spr[p.img], p.x - sz / 2, p.y - sz / 2, sz, sz)
      }
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    // flipbook atlası: her 0.12 sn'de bir kare
    frameT += dt
    if (sctx && frameT > 0.12) {
      frameT = 0
      const [sw, sh] = fit(strip)
      const n = 8
      const cw = sw / n
      sctx.clearRect(slot * cw, 0, cw, sh)
      sctx.fillStyle = 'rgba(255,255,255,.03)'
      sctx.fillRect(slot * cw + 1, 1, cw - 2, sh - 2)
      const side = Math.min(w, h)
      sctx.drawImage(canvas, (w - side) / 2, (h - side) / 2, side, side, slot * cw + (cw - Math.min(cw, sh)) / 2, (sh - Math.min(cw, sh)) / 2, Math.min(cw, sh), Math.min(cw, sh))
      slot = (slot + 1) % n
    }
  }, reduced)
  return {
    ...L,
    set(k) {
      kind = k
      P.length = 0
      burstT = 0
      slot = 0
      if (sctx) {
        const [sw, sh] = fit(strip)
        sctx.clearRect(0, 0, sw, sh)
      }
    },
    get kind() {
      return kind
    }
  }
}

// --- Animasyon: blend space mankeni -------------------------------------------------------------------------------------------
const GAITS = {
  idle: { thigh: 0.03, knee: 0.08, cad: 0.35, lean: 0.02, arm: 0.04, elbow: 0.25, bounce: 0.012 },
  walk: { thigh: 0.42, knee: 0.75, cad: 1.7, lean: 0.06, arm: 0.42, elbow: 0.35, bounce: 0.03 },
  run: { thigh: 0.85, knee: 1.55, cad: 2.7, lean: 0.24, arm: 0.95, elbow: 1.45, bounce: 0.07 }
}
export function gait(speed) {
  const s = clamp(speed)
  const [a, b, t] = s < 0.5 ? [GAITS.idle, GAITS.walk, s / 0.5] : [GAITS.walk, GAITS.run, (s - 0.5) / 0.5]
  const o = {}
  for (const k of Object.keys(a)) o[k] = lerp(a[k], b[k], t)
  return o
}

export function createAnim(canvas, { reduced = false } = {}) {
  const ctx = canvas.getContext('2d')
  let speed = 0.5
  let ph = 0
  let ground = 0
  let jump = -1
  const L = loop((dt) => {
    const [w, h] = fit(canvas)
    const g = gait(speed)
    ph += dt * g.cad * Math.PI * 2
    ground += dt * speed * speed * 1.9
    const U = Math.min(w, h * 1.1) / 5.2
    const gy = h * 0.83
    ctx.clearRect(0, 0, w, h)
    // zemin çizgileri hızla kayar
    ctx.strokeStyle = 'rgba(255,255,255,.08)'
    ctx.lineWidth = Math.max(1, U * 0.02)
    ctx.beginPath()
    ctx.moveTo(0, gy)
    ctx.lineTo(w, gy)
    ctx.stroke()
    for (let i = -1; i < 12; i++) {
      const x = ((i * w) / 10 - ((ground * U * 2) % (w / 10)) + w) % (w + w / 10)
      ctx.fillStyle = 'rgba(255,255,255,.12)'
      ctx.fillRect(x, gy + U * 0.06, U * 0.25, Math.max(1, U * 0.03))
    }
    // zıplama (montaj)
    let jy = 0
    let tuck = 0
    if (jump >= 0) {
      jump += dt
      const T = 0.75
      const u = jump / T
      if (u >= 1) jump = -1
      else {
        jy = Math.sin(u * Math.PI) * U * 0.9
        tuck = Math.sin(u * Math.PI)
      }
    }
    const L1 = U * 0.95
    const L2 = U * 0.95
    const hip = [w / 2, gy - L1 - L2 + U * 0.04 - Math.abs(Math.cos(ph)) * g.bounce * U * 2 - jy]
    const lean = g.lean + tuck * 0.1
    const T = U * 1.25
    const sh = [hip[0] + Math.sin(lean) * T, hip[1] - Math.cos(lean) * T]
    const limb = (a, b, wdt, col) => {
      ctx.strokeStyle = col
      ctx.lineWidth = wdt
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(b[0], b[1])
      ctx.stroke()
    }
    const joint = (p, r) => {
      ctx.fillStyle = '#ff7a3d'
      ctx.beginPath()
      ctx.arc(p[0], p[1], r, 0, Math.PI * 2)
      ctx.fill()
    }
    const leg = (off, col) => {
      const p = ph + off
      const th = g.thigh * Math.sin(p) + lean * 0.3 + tuck * 0.9
      const k = g.knee * Math.max(0, Math.cos(p)) + 0.05 + tuck * 1.5
      const knee = [hip[0] + Math.sin(th) * L1, hip[1] + Math.cos(th) * L1]
      const foot = [knee[0] + Math.sin(th - k) * L2, knee[1] + Math.cos(th - k) * L2]
      limb(hip, knee, U * 0.26, col)
      limb(knee, foot, U * 0.22, col)
      limb(foot, [foot[0] + U * 0.28, foot[1] + U * 0.02], U * 0.14, col)
      joint(knee, U * 0.07)
    }
    const arm = (off, col) => {
      const p = ph + off
      const a = -g.arm * Math.sin(p) + lean * 0.5 - tuck * 2.2
      const e = g.elbow + tuck * 0.4
      const el = [sh[0] + Math.sin(a) * U * 0.75, sh[1] + Math.cos(a) * U * 0.75]
      const hd = [el[0] + Math.sin(a + e) * U * 0.7, el[1] + Math.cos(a + e) * U * 0.7]
      limb(sh, el, U * 0.2, col)
      limb(el, hd, U * 0.17, col)
      joint(el, U * 0.06)
    }
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,.35)'
    ctx.beginPath()
    ctx.ellipse(w / 2 + U * 0.1, gy + U * 0.02, U * (0.8 - jy / U / 3), U * 0.1, 0, 0, Math.PI * 2)
    ctx.fill()
    arm(0, '#5d6577')
    leg(Math.PI, '#5d6577')
    limb(hip, sh, U * 0.42, '#aeb6c6')
    leg(0, '#c9d0dc')
    ctx.fillStyle = '#c9d0dc'
    ctx.beginPath()
    ctx.arc(sh[0] + Math.sin(lean) * U * 0.42, sh[1] - Math.cos(lean) * U * 0.42, U * 0.3, 0, Math.PI * 2)
    ctx.fill()
    arm(Math.PI, '#dfe4ec')
    joint(hip, U * 0.09)
    joint(sh, U * 0.08)
  }, reduced)
  return {
    ...L,
    speed(v) {
      speed = clamp(v)
      if (reduced) L.once()
    },
    jump() {
      if (jump < 0) jump = 0
    }
  }
}

// --- Ses göstergesi --------------------------------------------------------------------------------------------------------------
export function createScope(canvas, sound, mode = 'wave') {
  const ctx = canvas.getContext('2d')
  let buf = null
  return loop((dt, t) => {
    const [w, h] = fit(canvas)
    ctx.clearRect(0, 0, w, h)
    const an = sound.analyser
    const grad = ctx.createLinearGradient(0, 0, w, 0)
    grad.addColorStop(0, '#ff6a2b')
    grad.addColorStop(1, '#ffc07a')
    if (mode === 'wave') {
      ctx.strokeStyle = grad
      ctx.lineWidth = Math.max(1.5, h / 70)
      ctx.beginPath()
      if (an) {
        buf = buf && buf.length === an.fftSize ? buf : new Uint8Array(an.fftSize)
        an.getByteTimeDomainData(buf)
        for (let i = 0; i < buf.length; i++) {
          const x = (i / (buf.length - 1)) * w
          const y = h / 2 + ((buf[i] - 128) / 128) * h * 0.45
          if (i) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
        }
      } else
        for (let x = 0; x <= w; x += 4) {
          const y = h / 2 + Math.sin(x * 0.03 + t * 2) * h * 0.02
          if (x) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
        }
      ctx.stroke()
    } else {
      const n = 40
      const bw = w / n
      let data = null
      if (an) {
        buf = buf && buf.length === an.frequencyBinCount ? buf : new Uint8Array(an.frequencyBinCount)
        an.getByteFrequencyData(buf)
        data = buf
      }
      ctx.fillStyle = grad
      for (let i = 0; i < n; i++) {
        const k = Math.floor(Math.pow(i / n, 1.7) * (data ? data.length * 0.55 : 1))
        const v = data ? data[k] / 255 : 0.04 + 0.03 * Math.sin(t * 2 + i * 0.4)
        const bh = Math.max(2, v * h * 0.95)
        ctx.globalAlpha = 0.35 + v * 0.65
        ctx.fillRect(i * bw + bw * 0.15, h - bh, bw * 0.7, bh)
      }
      ctx.globalAlpha = 1
    }
  })
}
