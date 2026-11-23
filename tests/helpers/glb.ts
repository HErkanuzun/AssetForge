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
