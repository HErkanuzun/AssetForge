// SPDX-License-Identifier: AGPL-3.0-only
// Küçük glTF 2.0 ikili (GLB) yazıcı: üçgen mesh'ler (konum, normal, UV), düz renkli ya da dokulu PBR materyal.
// Harita Masası arazi mesh'i, su düzlemleri / nehir şeritleri ve oynanış alanı hacimleri için. Birimler metre, Y yukarı
// (glTF); Unreal'ın glTF içe aktarıcısı (x, y, z) → (X, Z, Y) × 100 cm çevirir.
import fs from 'node:fs'

export interface GlbMaterial {
  name: string
  /** Doğrusal RGBA 0-1 */
  color: [number, number, number, number]
  roughness?: number
  /** Temel renk dokusu (PNG baytları) */
  texture?: Buffer
  /** Yarı saydam (alpha blend) */
  blend?: boolean
  doubleSided?: boolean
}

export interface GlbMesh {
  name: string
  positions: Float32Array
  normals?: Float32Array
  uvs?: Float32Array
  indices: Uint32Array
  material?: GlbMaterial
}

const pad4 = (n: number) => (n + 3) & ~3

export function encodeGlb(meshes: GlbMesh[]): Buffer {
  const bin: Buffer[] = []
  let offset = 0
  const bufferViews: Record<string, unknown>[] = []
  const accessors: Record<string, unknown>[] = []
  const view = (data: Buffer, target?: number) => {
    const at = offset
    const padded = Buffer.alloc(pad4(data.length))
    data.copy(padded)
    bin.push(padded)
    offset += padded.length
    bufferViews.push({ buffer: 0, byteOffset: at, byteLength: data.length, ...(target ? { target } : {}) })
    return bufferViews.length - 1
  }
  const f32 = (a: Float32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
  const materials: Record<string, unknown>[] = []
  const textures: Record<string, unknown>[] = []
  const images: Record<string, unknown>[] = []
  const matIndex = new Map<string, number>()
  const gltfMeshes = meshes.map((m) => {
    const n = m.positions.length / 3
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const v = m.positions[i * 3 + k]
        if (v < min[k]) min[k] = v
        if (v > max[k]) max[k] = v
      }
    const attributes: Record<string, number> = {}
    accessors.push({ bufferView: view(f32(m.positions), 34962), componentType: 5126, count: n, type: 'VEC3', min, max })
    attributes.POSITION = accessors.length - 1
    if (m.normals) {
      accessors.push({ bufferView: view(f32(m.normals), 34962), componentType: 5126, count: n, type: 'VEC3' })
      attributes.NORMAL = accessors.length - 1
    }
    if (m.uvs) {
      accessors.push({ bufferView: view(f32(m.uvs), 34962), componentType: 5126, count: n, type: 'VEC2' })
      attributes.TEXCOORD_0 = accessors.length - 1
    }
    accessors.push({ bufferView: view(Buffer.from(m.indices.buffer, m.indices.byteOffset, m.indices.byteLength), 34963), componentType: 5125, count: m.indices.length, type: 'SCALAR' })
    const indices = accessors.length - 1
    let material: number | undefined
    if (m.material) {
      const key = m.material.name
      material = matIndex.get(key)
      if (material === undefined) {
        const pbr: Record<string, unknown> = { baseColorFactor: m.material.color, metallicFactor: 0, roughnessFactor: m.material.roughness ?? 0.9 }
        if (m.material.texture) {
          images.push({ bufferView: view(m.material.texture), mimeType: 'image/png' })
          textures.push({ source: images.length - 1, sampler: 0 })
          pbr.baseColorTexture = { index: textures.length - 1 }
        }
        materials.push({ name: key, pbrMetallicRoughness: pbr, ...(m.material.blend ? { alphaMode: 'BLEND' } : {}), ...(m.material.doubleSided ? { doubleSided: true } : {}) })
        material = materials.length - 1
        matIndex.set(key, material)
      }
    }
    return { name: m.name, primitives: [{ attributes, indices, mode: 4, ...(material !== undefined ? { material } : {}) }] }
  })
  const json: Record<string, unknown> = {
    asset: { version: '2.0', generator: 'AssetForge' },
    scene: 0,
    scenes: [{ nodes: meshes.map((_, i) => i) }],
    nodes: meshes.map((m, i) => ({ name: m.name, mesh: i })),
    meshes: gltfMeshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }]
  }
  if (materials.length) json.materials = materials
  if (textures.length) {
    json.textures = textures
    json.images = images
    json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }]
  }
  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8')
  const jsonPad = Buffer.alloc(pad4(jsonBuf.length), 0x20)
  jsonBuf.copy(jsonPad)
  const binBuf = Buffer.concat(bin)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonPad.length + 8 + binBuf.length, 8)
  const jh = Buffer.alloc(8)
  jh.writeUInt32LE(jsonPad.length, 0)
  jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8)
  bh.writeUInt32LE(binBuf.length, 0)
  bh.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, jh, jsonPad, bh, binBuf])
}

export function writeGlb(file: string, meshes: GlbMesh[]): void {
  const tmp = `${file}.forge-tmp`
  fs.writeFileSync(tmp, encodeGlb(meshes))
  fs.renameSync(tmp, file)
}

// ---------------------------------------------------------------------------
// Mesh yapıcılar (harita: x doğu, z güney, y yukarı; metre)

/** Izgara arazi mesh'i: heights n×n (metre), kenar sizeM, merkez orijinde; UV 0-1 (görselin sol üstü 0,0) */
export function gridMesh(name: string, heights: Float32Array, n: number, sizeM: number, material?: GlbMaterial): GlbMesh {
  const positions = new Float32Array(n * n * 3)
  const normals = new Float32Array(n * n * 3)
  const uvs = new Float32Array(n * n * 2)
  const step = sizeM / (n - 1)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i
      positions[k * 3] = i * step - sizeM / 2
      positions[k * 3 + 1] = heights[k]
      positions[k * 3 + 2] = j * step - sizeM / 2
      const hl = heights[j * n + Math.max(0, i - 1)]
      const hr = heights[j * n + Math.min(n - 1, i + 1)]
      const hu = heights[Math.max(0, j - 1) * n + i]
      const hd = heights[Math.min(n - 1, j + 1) * n + i]
      const nx = -(hr - hl) / (2 * step)
      const nz = -(hd - hu) / (2 * step)
      const l = Math.hypot(nx, 1, nz)
      normals[k * 3] = nx / l
      normals[k * 3 + 1] = 1 / l
      normals[k * 3 + 2] = nz / l
      uvs[k * 2] = i / (n - 1)
      uvs[k * 2 + 1] = j / (n - 1)
    }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6)
  let t = 0
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i
      const b = a + 1
      const c = a + n
      const d = c + 1
      // yukarıdan bakınca (y+) saat yönü tersine: a, c, b ve b, c, d
      indices.set([a, c, b, b, c, d], t)
      t += 6
    }
  return { name, positions, normals, uvs, indices, material }
}

/** Yatay dikdörtgen (su düzlemi): merkez (x, z), boyut (w, d), yükseklik y */
export function planeMesh(name: string, x: number, z: number, w: number, d: number, y: number, material?: GlbMaterial): GlbMesh {
  const positions = Float32Array.from([x - w / 2, y, z - d / 2, x + w / 2, y, z - d / 2, x - w / 2, y, z + d / 2, x + w / 2, y, z + d / 2])
  const normals = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0])
  const uvs = Float32Array.from([0, 0, 1, 0, 0, 1, 1, 1])
  return { name, positions, normals, uvs, indices: Uint32Array.from([0, 2, 1, 1, 2, 3]), material }
}

/** Kulak kesme üçgenleme (basit çokgen, 2B: [x, z] çiftleri); dönüş: üçgen köşe indeksleri, yukarıdan saat yönü tersine */
export function triangulate(poly: [number, number][]): number[] {
  const n = poly.length
  if (n < 3) return []
  let area = 0
  for (let i = 0, j = n - 1; i < n; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  // (a, b, c) üçgeni yukarı (y+) bakar ⇔ cross(a, b, c) < 0. Çokgen bu yöne çevrilir; kulaklar cross < 0 olan köşeler
  const idx = Array.from({ length: n }, (_, i) => i)
  if (area > 0) idx.reverse()
  const out: number[] = []
  const cross = (a: [number, number], b: [number, number], c: [number, number]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const inside = (p: [number, number], a: [number, number], b: [number, number], c: [number, number]) => cross(a, b, p) <= 0 && cross(b, c, p) <= 0 && cross(c, a, p) <= 0
  let guard = 0
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false
    for (let k = 0; k < idx.length; k++) {
      const i0 = idx[(k + idx.length - 1) % idx.length]
      const i1 = idx[k]
      const i2 = idx[(k + 1) % idx.length]
      const a = poly[i0]
      const b = poly[i1]
      const c = poly[i2]
      if (cross(a, b, c) >= 0) continue
      if (idx.some((j) => j !== i0 && j !== i1 && j !== i2 && inside(poly[j], a, b, c))) continue
      out.push(i0, i1, i2)
      idx.splice(k, 1)
      cut = true
      break
    }
    if (!cut) break
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2])
  return out
}

/** Dikey prizma (oynanış alanı hacmi): taban çokgeni [x, z], y0 → y1; yan yüzler dışa, üst yukarı, alt aşağı bakar */
export function prismMesh(name: string, poly: [number, number][], y0: number, y1: number, material?: GlbMaterial): GlbMesh {
  const n = poly.length
  const tri = triangulate(poly)
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  // üst ve alt
  for (const [y, up] of [
    [y1, true],
    [y0, false]
  ] as const) {
    const base = positions.length / 3
    for (const [x, z] of poly) {
      positions.push(x, y, z)
      normals.push(0, up ? 1 : -1, 0)
    }
    for (let t = 0; t < tri.length; t += 3) indices.push(base + tri[t], base + (up ? tri[t + 1] : tri[t + 2]), base + (up ? tri[t + 2] : tri[t + 1]))
  }
  // yanlar: çokgen yönünü üçgenlemeden al (dışa bakan normal)
  let area = 0
  for (let i = 0, j = n - 1; i < n; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  // area > 0: (x, z) düzleminde matematiksel saat yönü tersine; dış normal kenarın sağı (ez, -ex)
  const sgn = area > 0 ? -1 : 1
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const ex = b[0] - a[0]
    const ez = b[1] - a[1]
    const l = Math.hypot(ex, ez) || 1
    const nx = (-ez / l) * sgn
    const nz = (ex / l) * sgn
    const base = positions.length / 3
    positions.push(a[0], y0, a[1], b[0], y0, b[1], a[0], y1, a[1], b[0], y1, b[1])
    for (let k = 0; k < 4; k++) normals.push(nx, 0, nz)
    // (a0, b0, a1) sırasının normali (-ez, ex): dış normal buysa bu sıra, değilse ters
    if (sgn > 0) indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
    else indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
  }
  return { name, positions: Float32Array.from(positions), normals: Float32Array.from(normals), indices: Uint32Array.from(indices), material }
}

/** Şerit (nehir yüzeyi): merkez çizgisi [x, y, z] noktaları, genişlik (m) */
export function ribbonMesh(name: string, line: [number, number, number][], width: number | number[], material?: GlbMaterial): GlbMesh {
  const n = line.length
  const positions = new Float32Array(n * 2 * 3)
  const normals = new Float32Array(n * 2 * 3)
  const uvs = new Float32Array(n * 2 * 2)
  let along = 0
  for (let i = 0; i < n; i++) {
    const p = line[i]
    const a = line[Math.max(0, i - 1)]
    const b = line[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0]
    const dz = b[2] - a[2]
    const l = Math.hypot(dx, dz) || 1
    const w = typeof width === 'number' ? width : (width[i] ?? width[width.length - 1] ?? 1)
    // sol dik (x sağ, z aşağı düzleminde)
    const px = (dz / l) * (w / 2)
    const pz = (-dx / l) * (w / 2)
    if (i > 0) along += Math.hypot(p[0] - line[i - 1][0], p[2] - line[i - 1][2])
    positions.set([p[0] + px, p[1], p[2] + pz, p[0] - px, p[1], p[2] - pz], i * 6)
    normals.set([0, 1, 0, 0, 1, 0], i * 6)
    uvs.set([0, along / w, 1, along / w], i * 4)
  }
  const indices = new Uint32Array((n - 1) * 6)
  for (let i = 0; i < n - 1; i++) {
    const l0 = i * 2
    const r0 = l0 + 1
    const l1 = l0 + 2
    const r1 = l0 + 3
    // yukarı bakan sıra; yönü normalden doğrula
    const ax = positions[r0 * 3] - positions[l0 * 3]
    const az = positions[r0 * 3 + 2] - positions[l0 * 3 + 2]
    const bx = positions[l1 * 3] - positions[l0 * 3]
    const bz = positions[l1 * 3 + 2] - positions[l0 * 3 + 2]
    // (c-a)×(b-a) y bileşeni = (c.z-a.z)*(b.x-a.x) - (c.x-a.x)*(b.z-a.z); a=l0, b=r0, c=l1
    const up = bz * ax - bx * az > 0
    if (up) indices.set([l0, l1, r0, r0, l1, r1], i * 6)
    else indices.set([l0, r0, l1, r0, r1, l1], i * 6)
  }
  return { name, positions, normals, uvs, indices, material }
}
