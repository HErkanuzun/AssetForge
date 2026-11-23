// SPDX-License-Identifier: AGPL-3.0-only
// GLB / glTF içindeki materyal ve görsel adlarını asset'e özgü yapar (M_<ad>, T_<ad>_<n>). Unreal Interchange materyal ve
// dokuları bu adlarla oluşturur: Meshy / Blender çıktılarındaki "Material_0" gibi ortak adlar aynı klasördeki başka bir
// asset'in materyalinin üstüne yazılmasın.
import fs from 'node:fs'

interface GltfJson {
  materials?: { name?: string }[]
  images?: { name?: string; uri?: string }[]
  textures?: { name?: string }[]
}

function rename(json: GltfJson, base: string, naming: { material: string; texture: string }): boolean {
  let changed = false
  const mats = json.materials ?? []
  mats.forEach((m, i) => {
    const name = `${naming.material}${base}${mats.length > 1 ? `_${i + 1}` : ''}`
    if (m.name !== name) {
      m.name = name
      changed = true
    }
  })
  const imgs = json.images ?? []
  imgs.forEach((im, i) => {
    const name = `${naming.texture}${base}_${i + 1}`
    if (im.name !== name) {
      im.name = name
      changed = true
    }
  })
  for (const t of json.textures ?? []) {
    if (t.name) {
      delete t.name
      changed = true
    }
  }
  return changed
}

/** Dosyayı yerinde günceller; değişiklik olduysa true. GLB dışı ikili / bozuk dosyada dokunmaz (false). */
export function renameGltfAssets(file: string, base: string, naming = { material: 'M_', texture: 'T_' }): boolean {
  const ext = file.toLowerCase().slice(file.lastIndexOf('.'))
  if (ext === '.gltf') {
    const json = JSON.parse(fs.readFileSync(file, 'utf8')) as GltfJson
    if (!rename(json, base, naming)) return false
    fs.writeFileSync(file, JSON.stringify(json))
    return true
  }
  if (ext !== '.glb') return false
  const buf = fs.readFileSync(file)
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(16) !== 0x4e4f534a) return false
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(
    buf
      .subarray(20, 20 + jsonLen)
      .toString('utf8')
      .trimEnd()
  ) as GltfJson
  if (!rename(json, base, naming)) return false
  let js = Buffer.from(JSON.stringify(json), 'utf8')
  if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)])
  const rest = buf.subarray(20 + jsonLen) // BIN parçası (başlığıyla) aynen kalır
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(buf.readUInt32LE(4), 4)
  head.writeUInt32LE(20 + js.length + rest.length, 8)
  head.writeUInt32LE(js.length, 12)
  head.writeUInt32LE(0x4e4f534a, 16)
  fs.writeFileSync(file, Buffer.concat([head, js, rest]))
  return true
}
