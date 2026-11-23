// SPDX-License-Identifier: AGPL-3.0-only
// GLB materyal / görsel adları asset'e özgü olur; ikili veri ve başlık uzunlukları bozulmaz.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { renameGltfAssets } from '../src/main/engine/gltfNames'
import { boxGlb } from './helpers/glb'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-gltf-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

function parse(buf: Buffer) {
  expect(buf.readUInt32LE(0)).toBe(0x46546c67)
  expect(buf.readUInt32LE(8)).toBe(buf.length)
  const jl = buf.readUInt32LE(12)
  expect(jl % 4).toBe(0)
  const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'))
  const binLen = buf.readUInt32LE(20 + jl)
  expect(buf.readUInt32LE(24 + jl)).toBe(0x004e4942)
  return { json, bin: buf.subarray(28 + jl, 28 + jl + binLen) }
}

describe('renameGltfAssets', () => {
  it('GLB: materyal M_<ad>, görsel T_<ad>_<n>; ikili parça aynen', () => {
    const file = path.join(tmp, 'a.glb')
    const src = boxGlb()
    fs.writeFileSync(file, src)
    const before = parse(src)
    expect(before.json.materials[0].name).toBe('CrateMat')
    expect(renameGltfAssets(file, 'PRP01_WoodenCrate')).toBe(true)
    const after = parse(fs.readFileSync(file))
    expect(after.json.materials[0].name).toBe('M_PRP01_WoodenCrate')
    expect(after.json.meshes).toEqual(before.json.meshes)
    expect(Buffer.compare(after.bin, before.bin)).toBe(0)
    // ikinci kez: değişiklik yok
    expect(renameGltfAssets(file, 'PRP01_WoodenCrate')).toBe(false)
  })

  it('glTF (JSON): birden çok materyal ve görsel numaralanır; FBX ve bozuk dosyaya dokunulmaz', () => {
    const file = path.join(tmp, 'b.gltf')
    fs.writeFileSync(file, JSON.stringify({ asset: { version: '2.0' }, materials: [{ name: 'Material_0' }, {}], images: [{ uri: 'a.png' }, { name: 'x' }], textures: [{ name: 'tex' }] }))
    expect(renameGltfAssets(file, 'Kule', { material: 'M_', texture: 'TX_' })).toBe(true)
    const j = JSON.parse(fs.readFileSync(file, 'utf8'))
    expect(j.materials.map((m: { name: string }) => m.name)).toEqual(['M_Kule_1', 'M_Kule_2'])
    expect(j.images.map((m: { name: string }) => m.name)).toEqual(['TX_Kule_1', 'TX_Kule_2'])
    expect(j.images[0].uri).toBe('a.png')
    expect(j.textures[0].name).toBeUndefined()
    const fbx = path.join(tmp, 'c.fbx')
    fs.writeFileSync(fbx, 'Kaydara FBX Binary')
    expect(renameGltfAssets(fbx, 'X')).toBe(false)
    const bad = path.join(tmp, 'd.glb')
    fs.writeFileSync(bad, 'not a glb at all, really')
    expect(renameGltfAssets(bad, 'X')).toBe(false)
    expect(fs.readFileSync(bad, 'utf8')).toBe('not a glb at all, really')
  })
})
