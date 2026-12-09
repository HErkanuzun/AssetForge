// SPDX-License-Identifier: AGPL-3.0-only
// Blender'ın glTF içe aktarıcısı rigli modellerde kemik görünüşü için 2 m'lik bir "Icosphere" ekler. Mesh sayılınca
// ölçek hesabı bozuluyordu (Meshy'nin 1,78 m rigli karakteri x0,64 küçülüp 1,14 m çıkıyordu) ve küre FBX'e giriyordu.
// Her glTF içe aktarımından hemen sonra drop_gltf_bone_shapes() çağrılmalı.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = path.join(__dirname, '..', 'resources', 'python')
const scripts = fs.readdirSync(dir).filter((f) => f.endsWith('.py'))

describe('glTF kemik görünüşü küresi', () => {
  const importing = scripts.filter((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('import_scene.gltf('))

  it('glTF içe aktaran betikler bulunur', () => {
    expect(importing).toEqual(expect.arrayContaining(['blender_process.py', 'blender_icon.py', 'blender_bridge.py', 'forge_assembly.py']))
  })

  it.each(importing)('%s her glTF içe aktarımından sonra küreyi kaldırır', (f) => {
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/)
    expect(lines.some((l) => l.startsWith('def drop_gltf_bone_shapes('))).toBe(true)
    lines.forEach((l, i) => {
      if (!l.includes('import_scene.gltf(')) return
      expect(lines[i + 1]?.trim(), `${f}:${i + 2}`).toBe('drop_gltf_bone_shapes()')
    })
  })
})
