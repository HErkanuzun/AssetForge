// SPDX-License-Identifier: AGPL-3.0-only
// Vitrin modelleri: AssetForge'un ürettiği GLB'yi okur (kendi küçük ayrıştırıcımız, dış kütüphane yok) ve aynı modelden
// kalite skalasının alt basamaklarını kurar: low poly (dokudan örneklenmiş düz yüz renkleri) ve voksel.
// Bu dosyadaki her şey saf JavaScript'tir; tarayıcı olmadan da çalışır ve test edilir.

const COMP = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

/**
 * GLB → { meshes: { ad: { pos, nrm, uv, idx } }, images: { base, normal, mr } }
 * images: { bytes: Uint8Array, mime } (dokular malzemeden: renk, normal, metal/pürüzlülük)
 */
export function parseGlb(buf) {
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB değil')
  const jsonLen = dv.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)))
  const bin = 20 + jsonLen + 8
  const bytes = (bvi) => {
    const bv = json.bufferViews[bvi]
    return new Uint8Array(buf.slice(bin + (bv.byteOffset || 0), bin + (bv.byteOffset || 0) + bv.byteLength))
  }
  const acc = (i) => {
    const a = json.accessors[i]
    const bv = json.bufferViews[a.bufferView]
    const T = COMP[a.componentType]
    const n = SIZE[a.type]
    if (!T || !n) throw new Error('desteklenmeyen erişimci')
    if (bv.byteStride && bv.byteStride !== n * T.BYTES_PER_ELEMENT) throw new Error('aralıklı tampon desteklenmiyor')
    const off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0)
    return new T(buf.slice(off, off + a.count * n * T.BYTES_PER_ELEMENT))
  }
  const meshes = {}
  for (const node of json.nodes || []) {
    if (node.mesh === undefined) continue
    const m = json.meshes[node.mesh]
    const p = m.primitives[0]
    const pos = acc(p.attributes.POSITION)
    meshes[node.name || m.name] = {
      pos,
      nrm: p.attributes.NORMAL !== undefined ? acc(p.attributes.NORMAL) : null,
      uv: p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null,
      idx: p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, k) => k)
    }
  }
  const mat = (json.materials || [])[0] || {}
  const img = (tex) => {
    if (!tex) return null
    const im = json.images[json.textures[tex.index].source]
    return { bytes: bytes(im.bufferView), mime: im.mimeType }
  }
  return {
    meshes,
    images: { base: img(mat.pbrMetallicRoughness?.baseColorTexture), normal: img(mat.normalTexture), mr: img(mat.pbrMetallicRoughness?.metallicRoughnessTexture) }
  }
}

/** RGBA piksellerden (sRGB 0–255) doku örnekleyici: (u, v) → [r, g, b] 0–1; glTF'te v aşağı doğru artar */
export function sampler(data, w, h) {
  return (u, v) => {
    const x = Math.min(w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * w)))
    const y = Math.min(h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * h)))
    const i = (y * w + x) * 4
    return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]
  }
}

export function bounds(pos) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      if (pos[i + k] < min[k]) min[k] = pos[i + k]
      if (pos[i + k] > max[k]) max[k] = pos[i + k]
    }
  return { min, max }
}

/** Deterministik k-ortalama: renkleri (ağırlıklı) k kümeye indirger → { palette, assign } */
export function kmeans(colors, weights, k, iters = 10) {
  const n = colors.length
  if (!n) return { palette: [], assign: [] }
  k = Math.min(k, n)
  // k-means++ benzeri başlangıç: her seferinde en uzaktaki renk (deterministik)
  const pal = [colors[0].slice()]
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  while (pal.length < k) {
    let best = 0
    let bi = 0
    for (let i = 0; i < n; i++) {
      let m = Infinity
      for (const p of pal) m = Math.min(m, d2(colors[i], p))
      const s = m * (weights ? weights[i] : 1)
      if (s > best) {
        best = s
        bi = i
      }
    }
    if (best <= 0) break
    pal.push(colors[bi].slice())
  }
  const assign = new Array(n).fill(0)
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      let m = Infinity
      for (let j = 0; j < pal.length; j++) {
        const d = d2(colors[i], pal[j])
        if (d < m) {
          m = d
          assign[i] = j
        }
      }
    }
    const sum = pal.map(() => [0, 0, 0, 0])
    for (let i = 0; i < n; i++) {
      const w = weights ? weights[i] : 1
      const s = sum[assign[i]]
      s[0] += colors[i][0] * w
      s[1] += colors[i][1] * w
      s[2] += colors[i][2] * w
      s[3] += w
    }
    sum.forEach((s, j) => s[3] > 0 && (pal[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]))
  }
  return { palette: pal, assign }
}

/** Rengi biraz canlandırır (stilize basamaklar albedonun soluk tonlarını taşımasın) */
function vivid([r, g, b], sat = 1.25, gain = 1.08) {
  const l = r * 0.3 + g * 0.59 + b * 0.11
  return [r, g, b].map((c) => Math.min(1, Math.max(0, (l + (c - l) * sat) * gain)))
}

/** Geo.build() biçimi: düz yüz normalleri, renk (+ışık), tel çerçeve kenarları */
function soup(P, C) {
  const pos = new Float32Array(P)
  const nrm = new Float32Array(P.length)
  const lines = new Float32Array(P.length * 2)
  for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i]
    const uy = pos[i + 4] - pos[i + 1]
    const uz = pos[i + 5] - pos[i + 2]
    const vx = pos[i + 6] - pos[i]
    const vy = pos[i + 7] - pos[i + 1]
    const vz = pos[i + 8] - pos[i + 2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    for (let k = 0; k < 3; k++) nrm.set([nx, ny, nz], i + k * 3)
    const a = pos.subarray(i, i + 3)
    const b = pos.subarray(i + 3, i + 6)
    const c = pos.subarray(i + 6, i + 9)
    lines.set([...a, ...b, ...b, ...c, ...c, ...a], i * 2)
  }
  const { min, max } = bounds(pos)
  return { pos, nrm, col: new Float32Array(C), lines, tris: pos.length / 9, min, max }
}

/**
 * En yakın köşenin UV'si: (x, y, z) → [u, v]. İndirgenmiş ağın UV'leri bozulabildiği için renkler daha ayrıntılı
 * bir ağdan (ref) okunur; köşeler bir ızgarada tutulur.
 */
export function nearestUv(ref) {
  const { pos, uv } = ref
  const { min, max } = bounds(pos)
  const cell = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 32 || 1
  const grid = new Map()
  const key = (x, y, z) => `${x},${y},${z}`
  for (let i = 0; i < pos.length / 3; i++) {
    const k = key(Math.floor((pos[i * 3] - min[0]) / cell), Math.floor((pos[i * 3 + 1] - min[1]) / cell), Math.floor((pos[i * 3 + 2] - min[2]) / cell))
    let a = grid.get(k)
    if (!a) grid.set(k, (a = []))
    a.push(i)
  }
  return (x, y, z) => {
    const cx = Math.floor((x - min[0]) / cell)
    const cy = Math.floor((y - min[1]) / cell)
    const cz = Math.floor((z - min[2]) / cell)
    let best = -1
    let bd = Infinity
    for (let r = 1; r <= 4 && best < 0; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++)
          for (let dz = -r; dz <= r; dz++)
            for (const i of grid.get(key(cx + dx, cy + dy, cz + dz)) || []) {
              const d = (pos[i * 3] - x) ** 2 + (pos[i * 3 + 1] - y) ** 2 + (pos[i * 3 + 2] - z) ** 2
              if (d < bd) {
                bd = d
                best = i
              }
            }
    return best < 0 ? [0, 0] : [uv[best * 2], uv[best * 2 + 1]]
  }
}

/** Low poly: üçgen başına dokudan birkaç örnek (ref verilirse en yakın ayrıntılı köşeden), sonra k renge indirgenmiş canlı palet */
export function lowPoly(mesh, sample, k = 8, ref = null) {
  const { pos, uv, idx } = mesh
  const near = ref ? nearestUv(ref) : null
  const W = [
    [1 / 3, 1 / 3, 1 / 3],
    [0.6, 0.2, 0.2],
    [0.2, 0.6, 0.2],
    [0.2, 0.2, 0.6]
  ]
  const P = []
  const cols = []
  const areas = []
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
    const pa = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]]
    const pb = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]]
    const pc = [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]]
    P.push(...pa, ...pb, ...pc)
    const acc = [0, 0, 0]
    for (const [wa, wb, wc] of W) {
      const q = near
        ? near(pa[0] * wa + pb[0] * wb + pc[0] * wc, pa[1] * wa + pb[1] * wb + pc[1] * wc, pa[2] * wa + pb[2] * wb + pc[2] * wc)
        : [uv[a * 2] * wa + uv[b * 2] * wb + uv[c * 2] * wc, uv[a * 2 + 1] * wa + uv[b * 2 + 1] * wb + uv[c * 2 + 1] * wc]
      const s = sample(q[0], q[1])
      acc[0] += s[0] / W.length
      acc[1] += s[1] / W.length
      acc[2] += s[2] / W.length
    }
    cols.push(acc)
    const ux = pb[0] - pa[0]
    const uy = pb[1] - pa[1]
    const uz = pb[2] - pa[2]
    const vx = pc[0] - pa[0]
    const vy = pc[1] - pa[1]
    const vz = pc[2] - pa[2]
    areas.push(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2)
  }
  const { palette, assign } = kmeans(cols, areas, k)
  const pv = palette.map((c) => vivid(c, 1.3, 1.14))
  const C = []
  assign.forEach((j) => {
    const c = pv[j]
    for (let v = 0; v < 3; v++) C.push(c[0], c[1], c[2], 0)
  })
  return { ...soup(P, C), palette: pv }
}

/**
 * Voksel: yüzeyi res bölmeli bir ızgaraya örnekler (her vokselin rengi içine düşen doku örneklerinin ortalaması),
 * renkleri k'ya indirger ve yalnızca açıkta kalan küp yüzlerini üretir.
 */
export function voxelize(mesh, sample, res = 22, k = 14) {
  const { pos, uv, idx } = mesh
  const { min, max } = bounds(pos)
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2])
  const s = size / res
  const dim = [0, 1, 2].map((a) => Math.max(1, Math.ceil((max[a] - min[a]) / s + 1e-6)))
  // ızgarayı modelin ortasına hizala, taban y = min[1] kalsın
  const org = [min[0] - (dim[0] * s - (max[0] - min[0])) / 2, min[1], min[2] - (dim[2] * s - (max[2] - min[2])) / 2]
  const cells = new Map()
  const put = (x, y, z, c) => {
    const ix = Math.min(dim[0] - 1, Math.max(0, Math.floor((x - org[0]) / s)))
    const iy = Math.min(dim[1] - 1, Math.max(0, Math.floor((y - org[1]) / s)))
    const iz = Math.min(dim[2] - 1, Math.max(0, Math.floor((z - org[2]) / s)))
    const key = (ix * dim[1] + iy) * dim[2] + iz
    let v = cells.get(key)
    if (!v) cells.set(key, (v = [ix, iy, iz, 0, 0, 0, 0]))
    v[3] += c[0]
    v[4] += c[1]
    v[5] += c[2]
    v[6]++
  }
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]
    const pa = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]]
    const pb = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]]
    const pc = [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]]
    const len = Math.max(Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]), Math.hypot(pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]), Math.hypot(pc[0] - pb[0], pc[1] - pb[1], pc[2] - pb[2]))
    const n = Math.max(1, Math.ceil((len / s) * 2.2))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const wa = i / n
        const wb = j / n
        const wc = 1 - wa - wb
        const col = uv ? sample(uv[a * 2] * wa + uv[b * 2] * wb + uv[c * 2] * wc, uv[a * 2 + 1] * wa + uv[b * 2 + 1] * wb + uv[c * 2 + 1] * wc) : [0.7, 0.7, 0.7]
        put(pa[0] * wa + pb[0] * wb + pc[0] * wc, pa[1] * wa + pb[1] * wb + pc[1] * wc, pa[2] * wa + pb[2] * wb + pc[2] * wc, col)
      }
  }
  const list = [...cells.values()]
  const { palette, assign } = kmeans(
    list.map((v) => [v[3] / v[6], v[4] / v[6], v[5] / v[6]]),
    null,
    k
  )
  const pv = palette.map((c) => vivid(c, 1.2, 1.05))
  // dışarıdan doldurma: yüzey vokselleri kapalı bir kabuk oluşturur; içerideki boşluğa bakan yüzler hiç görünmez
  const cell = (x, y, z) => (x * dim[1] + y) * dim[2] + z
  const outside = new Uint8Array(dim[0] * dim[1] * dim[2])
  const stack = []
  for (let x = 0; x < dim[0]; x++)
    for (let y = 0; y < dim[1]; y++)
      for (let z = 0; z < dim[2]; z++) {
        const edge = x === 0 || y === 0 || z === 0 || x === dim[0] - 1 || y === dim[1] - 1 || z === dim[2] - 1
        const id = cell(x, y, z)
        if (edge && !cells.has(id)) {
          outside[id] = 1
          stack.push(x, y, z)
        }
      }
  while (stack.length) {
    const z = stack.pop()
    const y = stack.pop()
    const x = stack.pop()
    for (const [dx, dy, dz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1]
    ]) {
      const nx = x + dx
      const ny = y + dy
      const nz = z + dz
      if (nx < 0 || ny < 0 || nz < 0 || nx >= dim[0] || ny >= dim[1] || nz >= dim[2]) continue
      const id = cell(nx, ny, nz)
      if (outside[id] || cells.has(id)) continue
      outside[id] = 1
      stack.push(nx, ny, nz)
    }
  }
  const P = []
  const C = []
  const FACES = [
    [
      [1, 0, 0],
      [
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
        [1, 0, 1]
      ]
    ],
    [
      [-1, 0, 0],
      [
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
        [0, 0, 0]
      ]
    ],
    [
      [0, 1, 0],
      [
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
        [0, 1, 0]
      ]
    ],
    [
      [0, -1, 0],
      [
        [0, 0, 0],
        [1, 0, 0],
        [1, 0, 1],
        [0, 0, 1]
      ]
    ],
    [
      [0, 0, 1],
      [
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
        [0, 0, 1]
      ]
    ],
    [
      [0, 0, -1],
      [
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [1, 0, 0]
      ]
    ]
  ]
  list.forEach((v, i) => {
    const [ix, iy, iz] = v
    // yüz yalnızca dışarıdaki boşluğa bakıyorsa üretilir (komşu voksel ya da iç boşluk: görünmez)
    const shade = 0.92 + ((ix * 7 + iy * 13 + iz * 5) % 5) * 0.03
    const c = pv[assign[i]].map((x) => Math.min(1, x * shade))
    for (const [d, q] of FACES) {
      const nx = ix + d[0]
      const ny = iy + d[1]
      const nz = iz + d[2]
      if (nx >= 0 && ny >= 0 && nz >= 0 && nx < dim[0] && ny < dim[1] && nz < dim[2] && !outside[cell(nx, ny, nz)]) continue
      const w = q.map(([x, y, z]) => [org[0] + (ix + x) * s, org[1] + (iy + y) * s, org[2] + (iz + z) * s])
      // köşeler dışarıdan bakınca saat yönünün tersine dizili: normal dışarı bakar
      P.push(...w[0], ...w[1], ...w[2], ...w[0], ...w[2], ...w[3])
      for (let r = 0; r < 6; r++) C.push(c[0], c[1], c[2], 0)
    }
  })
  return { ...soup(P, C), voxels: list.length, palette: pv }
}

/** Dizinli ağın tel çerçevesi: her kenar bir kez */
export function edgeLines(mesh) {
  const { pos, idx } = mesh
  const seen = new Set()
  const out = []
  for (let t = 0; t < idx.length; t += 3)
    for (const [a, b] of [
      [idx[t], idx[t + 1]],
      [idx[t + 1], idx[t + 2]],
      [idx[t + 2], idx[t]]
    ]) {
      const key = a < b ? a * 1e7 + b : b * 1e7 + a
      if (seen.has(key)) continue
      seen.add(key)
      out.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2])
    }
  return new Float32Array(out)
}
