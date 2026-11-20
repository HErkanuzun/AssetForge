// SPDX-License-Identifier: AGPL-3.0-only
// Master materyal seçimi: düğümde açık seçim önce, sonra Proje Kitabı kategori kuralı, yoksa Bitki → rüzgârlı Foliage.
// AF_UE_LIVE=1: M_AF_Foliage /Game/__AFTest altında kurulur; rüzgâr World Position Offset'e bağlı mı bakılır, sonra silinir.
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { FOLIAGE_CATEGORIES, materialVariant } from '../src/shared/material'
import { NODE_DEFS } from '../src/shared/nodes'

describe('materyal seçimi', () => {
  it('açık seçim, kategori kuralı, varsayılan', () => {
    expect(materialVariant('Masked', 'Bitki')).toBe('Masked')
    expect(materialVariant('Standard', 'Bitki')).toBe('Standard')
    expect(materialVariant('category', 'Bitki')).toBe('Foliage')
    expect(materialVariant('category', 'Kaya')).toBe('Standard')
    expect(materialVariant('category', 'Kaya', { material: 'Masked' })).toBe('Masked')
    expect(materialVariant('category', 'Bitki', { material: 'Standard' })).toBe('Standard')
    expect(materialVariant('', 'Ağaç')).toBe('Foliage')
    expect(FOLIAGE_CATEGORIES.has('Bitki')).toBe(true)
  })
  it('Unreal aktarım düğümünün varsayılanı kategoriden', () => {
    const p = NODE_DEFS.flatMap((d) => d.params ?? []).find((x) => x.id === 'material')!
    expect(p.default).toBe('category')
    expect(p.options!.map((o) => o.value)).toEqual(['category', 'Standard', 'Masked', 'Foliage'])
  })
})

describe.skipIf(process.env.AF_UE_LIVE !== '1')('M_AF_Foliage (canlı Unreal)', () => {
  afterAll(async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    await runInUe(
      `import unreal
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [o for o in (unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("/Game/__AFTest", recursive=True, include_folder=False)) if o]
    if objs:
        eal.delete_loaded_assets(objs)
    objs = None
    eal.delete_directory("/Game/__AFTest")
`,
      120_000
    )
  }, 180_000)
  it('rüzgâr WPO’ya bağlı, iki yüzlü bitki gölgelemesi, alfa kesmeli', async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    const code =
      'MANIFEST = {"forge_root": "/Game/__AFTest", "items": []}\n' +
      fs.readFileSync(path.join(__dirname, '../resources/python/ue_import.py'), 'utf8') +
      `
mat = ensure_forge_material("Foliage")
wpo = MEL.get_material_property_input_node(mat, unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)
print("FOLIAGE " + json.dumps({
    "wpo": wpo.get_class().get_name() if wpo else None,
    "connected": [bool(x) for x in MEL.get_inputs_for_material_expression(mat, wpo)] if wpo else [],
    "subsurface": bool(MEL.get_material_property_input_node(mat, unreal.MaterialProperty.MP_SUBSURFACE_COLOR)),
    "model": str(mat.get_editor_property("shading_model")),
    "blend": str(mat.get_editor_property("blend_mode")),
    "two_sided": mat.get_editor_property("two_sided"),
}))
`
    const r = await runInUe(code, 180_000)
    const line = r.output.split('\n').find((l) => l.startsWith('FOLIAGE '))
    expect(line, r.result || r.output.slice(-600)).toBeTruthy()
    const o = JSON.parse(line!.slice(8))
    expect(o).toMatchObject({ wpo: 'MaterialExpressionMaterialFunctionCall', connected: [true, true, true, true], subsurface: true, two_sided: true })
    expect(o.model).toMatch(/TWO_SIDED_FOLIAGE/)
    expect(o.blend).toMatch(/MASKED/)
  }, 240_000)
  it('bitki mesh’inde Nanite yaprak alanını korur, diğerlerinde dokunmaz', async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    const code =
      'MANIFEST = {"forge_root": "/Game/__AFTest", "items": []}\n' +
      fs.readFileSync(path.join(__dirname, '../resources/python/ue_import.py'), 'utf8') +
      `
out = {}
for name, variant in (("SM_Leaf", "Foliage"), ("SM_Rock", "Standard")):
    m = unreal.EditorAssetLibrary.duplicate_asset("/Engine/BasicShapes/Cube", "/Game/__AFTest/" + name)
    notes = []
    setup_static(m, {"nanite": True, "variant": variant}, notes)
    ns = m.get_editor_property("nanite_settings")
    out[name] = {"enabled": ns.enabled, "shape": str(ns.get_editor_property("shape_preservation")), "notes": notes}
print("NANITE " + json.dumps(out))
`
    const r = await runInUe(code, 180_000)
    const line = r.output.split('\n').find((l) => l.startsWith('NANITE '))
    expect(line, r.result || r.output.slice(-600)).toBeTruthy()
    const o = JSON.parse(line!.slice(7))
    expect(o.SM_Leaf.enabled).toBe(true)
    expect(o.SM_Leaf.shape).toMatch(/PRESERVE_AREA/)
    expect(o.SM_Leaf.notes.join(' ')).toMatch(/yaprak alanı/)
    expect(o.SM_Rock.enabled).toBe(true)
    expect(o.SM_Rock.shape).toMatch(/NONE/)
  }, 240_000)
})
