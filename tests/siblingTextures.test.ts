// SPDX-License-Identifier: AGPL-3.0-only
// "Mevcut Model" düğümü yanındaki dokuları bulur: önceki bir Meshy çıktısı Unreal'a dokularıyla (pürüzlülük dahil) gider
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { siblingTextures } from '../src/main/engine/executors'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-sibtex-'))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('siblingTextures', () => {
  it('finds a Meshy download’s maps next to the model', () => {
    for (const f of ['Rock.glb', 'T_Rock_BaseColor.png', 'T_Rock_Normal.png', 'T_Rock_Roughness.png', 'T_Rock_Metallic.png', 'Rock_thumb.png', 'T_Other_BaseColor.png'])
      fs.writeFileSync(path.join(dir, f), '')
    const t = siblingTextures(path.join(dir, 'Rock.glb'))
    expect(Object.keys(t).sort()).toEqual(['BaseColor', 'Metallic', 'Normal', 'Roughness'])
    expect(t.Roughness).toBe(path.join(dir, 'T_Rock_Roughness.png'))
  })

  it('also reads names without the T_ prefix, in any case', () => {
    fs.writeFileSync(path.join(dir, 'crate.fbx'), '')
    fs.writeFileSync(path.join(dir, 'crate_albedo.JPG'), '')
    fs.writeFileSync(path.join(dir, 'Crate_ORM.png'), '')
    expect(siblingTextures(path.join(dir, 'crate.fbx'))).toEqual({ BaseColor: path.join(dir, 'crate_albedo.JPG'), ORM: path.join(dir, 'Crate_ORM.png') })
  })

  it('returns nothing for a model without maps or a missing folder', () => {
    fs.writeFileSync(path.join(dir, 'Lonely.obj'), '')
    expect(siblingTextures(path.join(dir, 'Lonely.obj'))).toEqual({})
    expect(siblingTextures(path.join(dir, 'nope', 'x.glb'))).toEqual({})
  })
})
