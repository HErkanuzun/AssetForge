// SPDX-License-Identifier: AGPL-3.0-only
// Canlı testler için küçük bir GLB: tabanı orijinde kutu (sandık), normal + UV + temel renk materyali. glTF metre ve Y-yukarı.
import fs from 'node:fs'

type V3 = [number, number, number]

export function boxGlb(size: V3 = [0.8, 0.8, 0.8], color: V3 = [0.55, 0.36, 0.2], name = 'Crate'): Buffer {
  const h: V3 = [size[0] / 2, size[1] / 2, size[2] / 2]
  // her yüz: normal, u, v (u × v = normal → dışarıdan bakınca saat yönünün tersi)
  const faces: [V3, V3, V3][] = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1]
    ],
    [
      [-1, 0, 0],
      [0, 0, 1],
      [0, 1, 0]
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0]
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1]
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0]
    ],
    [
      [0, 0, -1],
      [0, 1, 0],
      [1, 0, 0]
    ]
  ]
  const pos: number[] = []
  const nrm: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  faces.forEach(([n, u, v], f) => {
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ]
    for (const [a, b] of corners) {
      for (let k = 0; k < 3; k++) pos.push((n[k] + u[k] * a + v[k] * b) * h[k] + (k === 1 ? h[1] : 0))
      nrm.push(...n)
      uv.push((a + 1) / 2, 1 - (b + 1) / 2)
    }
    const o = f * 4
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  })
  const f32 = (a: number[]) => Buffer.from(new Float32Array(a).buffer)
  const parts = [f32(pos), f32(nrm), f32(uv), Buffer.from(new Uint16Array(idx).buffer)]
  const bin = Buffer.concat(parts)
  let off = 0
  const views = parts.map((p, i) => {
    const v = { buffer: 0, byteOffset: off, byteLength: p.length, target: i === 3 ? 34963 : 34962 }
    off += p.length
    return v
  })
  const json = {
    asset: { version: '2.0', generator: 'AssetForge test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: `${name}Mat`, pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 0.85 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-h[0], 0, -h[2]], max: [h[0], size[1], h[2]] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 24, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 36, type: 'SCALAR' }
    ]
  }
  let js = Buffer.from(JSON.stringify(json), 'utf8')
  if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)])
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8)
  const chunk = (type: number, data: Buffer) => {
    const c = Buffer.alloc(8)
    c.writeUInt32LE(data.length, 0)
    c.writeUInt32LE(type, 4)
    return Buffer.concat([c, data])
  }
  return Buffer.concat([head, chunk(0x4e4f534a, js), chunk(0x004e4942, bin)])
}

export function writeBoxGlb(file: string, ...args: Parameters<typeof boxGlb>): string {
  fs.writeFileSync(file, boxGlb(...args))
  return file
}

/** GLB parçalarını 4 bayta hizalı birleştirir, bufferView listesini döndürür */
function packViews(parts: { data: Buffer; target?: number }[]): { bin: Buffer; views: Record<string, number>[] } {
  const bufs: Buffer[] = []
  const views: Record<string, number>[] = []
  let off = 0
  for (const p of parts) {
    const pad = (4 - (p.data.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: off, byteLength: p.data.length, ...(p.target ? { target: p.target } : {}) })
    bufs.push(p.data, Buffer.alloc(pad))
    off += p.data.length + pad
  }
  return { bin: Buffer.concat(bufs), views }
}

function glbFromJson(json: Record<string, unknown>, bin: Buffer): Buffer {
  let js = Buffer.from(JSON.stringify(json), 'utf8')
  if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)])
  const head = Buffer.alloc(12)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(2, 4)
  head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8)
  const chunk = (type: number, data: Buffer) => {
    const c = Buffer.alloc(8)
    c.writeUInt32LE(data.length, 0)
    c.writeUInt32LE(type, 4)
    return Buffer.concat([c, data])
  }
  return Buffer.concat([head, chunk(0x4e4f534a, js), chunk(0x004e4942, bin)])
}

/**
 * İskeletli GLB: 1,8 m'lik on iki kenarlı sütun, üç kemik (root → spine → head), ağırlıklar yüksekliğe göre
 * komşu kemikler arasında dağılır. Interchange bunu SkeletalMesh + Skeleton + PhysicsAsset olarak alır.
 */
export function skinnedGlb(name = 'Golem'): Buffer {
  const sides = 12
  const rings = 13
  const height = 1.8
  const radius = 0.2
  const joints = [0, 0.9, 1.5] // kemiklerin dünya yüksekliği
  const pos: number[] = []
  const nrm: number[] = []
  const uv: number[] = []
  const jnt: number[] = []
  const wgt: number[] = []
  const idx: number[] = []
  const weigh = (y: number) => {
    if (y <= joints[1]) {
      const t = y / joints[1]
      jnt.push(0, 1, 0, 0)
      wgt.push(1 - t, t, 0, 0)
    } else {
      const t = Math.min(1, (y - joints[1]) / (joints[2] - joints[1]))
      jnt.push(1, 2, 0, 0)
      wgt.push(1 - t, t, 0, 0)
    }
  }
  for (let r = 0; r < rings; r++) {
    const y = (height * r) / (rings - 1)
    for (let s = 0; s <= sides; s++) {
      const a = (2 * Math.PI * s) / sides
      pos.push(Math.cos(a) * radius, y, Math.sin(a) * radius)
      nrm.push(Math.cos(a), 0, Math.sin(a))
      uv.push(s / sides, 1 - y / height)
      weigh(y)
    }
  }
  const row = sides + 1
  for (let r = 0; r < rings - 1; r++)
    for (let s = 0; s < sides; s++) {
      const a = r * row + s
      const b = a + row
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  // kapaklar: alt (aşağı bakan) ve üst (yukarı bakan) merkez
  for (const [y, ny] of [
    [0, -1],
    [height, 1]
  ]) {
    const center = pos.length / 3
    pos.push(0, y, 0)
    nrm.push(0, ny, 0)
    uv.push(0.5, 0.5)
    weigh(y)
    const first = pos.length / 3
    for (let s = 0; s <= sides; s++) {
      const a = (2 * Math.PI * s) / sides
      pos.push(Math.cos(a) * radius, y, Math.sin(a) * radius)
      nrm.push(0, ny, 0)
      uv.push(0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2)
      weigh(y)
    }
    for (let s = 0; s < sides; s++) idx.push(...(ny < 0 ? [center, first + s, first + s + 1] : [center, first + s + 1, first + s]))
  }
  const count = pos.length / 3
  // ters bağlama matrisleri: kemiğin dünya konumunun tersi (sütun öncelikli)
  const ibm: number[] = []
  for (const jy of joints) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -jy, 0, 1)
  const f32 = (a: number[]) => Buffer.from(new Float32Array(a).buffer)
  const { bin, views } = packViews([
    { data: f32(pos), target: 34962 },
    { data: f32(nrm), target: 34962 },
    { data: f32(uv), target: 34962 },
    { data: Buffer.from(Uint8Array.from(jnt)), target: 34962 },
    { data: f32(wgt), target: 34962 },
    { data: Buffer.from(new Uint16Array(idx).buffer), target: 34963 },
    { data: f32(ibm) }
  ])
  const json = {
    asset: { version: '2.0', generator: 'AssetForge test' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: [
      { name, mesh: 0, skin: 0 },
      { name: 'root', children: [2] },
      { name: 'spine', translation: [0, joints[1], 0], children: [3] },
      { name: 'head', translation: [0, joints[2] - joints[1], 0] }
    ],
    skins: [{ name: `${name}Skin`, joints: [1, 2, 3], inverseBindMatrices: 6, skeleton: 1 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, JOINTS_0: 3, WEIGHTS_0: 4 }, indices: 5, material: 0 }] }],
    materials: [{ name: `${name}Mat`, pbrMetallicRoughness: { baseColorFactor: [0.4, 0.42, 0.45, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: [-radius, 0, -radius], max: [radius, height, radius] },
      { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count, type: 'VEC2' },
      { bufferView: 3, componentType: 5121, count, type: 'VEC4' },
      { bufferView: 4, componentType: 5126, count, type: 'VEC4' },
      { bufferView: 5, componentType: 5123, count: idx.length, type: 'SCALAR' },
      { bufferView: 6, componentType: 5126, count: joints.length, type: 'MAT4' }
    ]
  }
  return glbFromJson(json, bin)
}

export function writeSkinnedGlb(file: string, ...args: Parameters<typeof skinnedGlb>): string {
  fs.writeFileSync(file, skinnedGlb(...args))
  return file
}
