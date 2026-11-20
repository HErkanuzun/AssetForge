// SPDX-License-Identifier: AGPL-3.0-only
// v0.7 oyuna hazır 3D: statik mesh kurulumu (LOD / Nanite / çarpışma), doku çözünürlüğü, mesh uyarıları, şablonlar
import { describe, expect, it } from 'vitest'
import { meshWarnings, parseLods, staticMeshSetup, textureRes } from '../src/main/engine/executors'
import { NODE_DEF_MAP } from '../src/shared/nodes'
import { defaultBible, PIPELINE_TEMPLATES } from '../src/shared/templates'
import type { CategoryRule, ModelStats } from '../src/shared/types'

const rule = (patch: Partial<CategoryRule> = {}): CategoryRule => ({ code: 'YAP', name: 'Yapı', styleNotes: '', triBudget: 0, textureRes: '4k', ...patch })

describe('parseLods', () => {
  it('yalnız 0-1 arası oranları alır', () => {
    expect(parseLods('0.5, 0.25;0.1')).toEqual([0.5, 0.25, 0.1])
    expect(parseLods('1, 0, 2, 0.3')).toEqual([0.3])
    expect(parseLods('')).toEqual([])
  })
})

describe('staticMeshSetup', () => {
  const node = { lods: '0.5,0.25,0.1', collision: 'category', nanite: 'category' }

  it('kategori kuralı yoksa otomatik çarpışma ve düğümdeki LOD', () => {
    expect(staticMeshSetup(node, undefined)).toEqual({ lods: [0.5, 0.25, 0.1], collision: 'auto', nanite: false })
  })

  it('kategori kuralı çarpışma, LOD ve Nanite verir', () => {
    expect(staticMeshSetup(node, rule({ collision: 'box', lods: '0.4' }))).toEqual({ lods: [0.4], collision: 'box', nanite: false })
  })

  it('Nanite açıkken LOD üretilmez', () => {
    expect(staticMeshSetup(node, rule({ nanite: true }))).toEqual({ lods: [], collision: 'auto', nanite: true })
  })

  it('düğüm seçimi kategoriyi ezer', () => {
    expect(staticMeshSetup({ lods: '', collision: 'complex', nanite: 'no' }, rule({ nanite: true, collision: 'box' }))).toEqual({ lods: [], collision: 'complex', nanite: false })
  })
})

describe('textureRes', () => {
  it('kategori → kitap → 2K', () => {
    const b = defaultBible()
    expect(textureRes(b)).toBe(2048)
    expect(textureRes(b, rule())).toBe(4096)
    b.technical.textureRes = '1k'
    expect(textureRes(b)).toBe(1024)
  })
})

describe('meshWarnings', () => {
  const base: ModelStats = { tris: 1000, originalTris: 1000, verts: 600, objects: 1, materials: 1, hasUV: true, dims: [1, 1, 1], rigged: false, decimated: false, scaled: 1 }

  it('temiz mesh için uyarı yok', () => {
    expect(meshWarnings({ ...base, uvCoverage: 0.6, uvOverlap: 0.01, texelDensity: 800, nonManifoldEdges: 0 }, 512)).toEqual([])
  })

  it('UV çakışması, düşük kaplama, düşük texel ve manifold dışı kenarları bildirir', () => {
    const w = meshWarnings({ ...base, uvCoverage: 0.1, uvOverlap: 0.4, texelDensity: 100, nonManifoldEdges: 400 }, 512)
    expect(w).toHaveLength(4)
  })

  it('hedef yoğunluk 0 ise texel kontrolü yok', () => {
    expect(meshWarnings({ ...base, texelDensity: 10 }, 0)).toEqual([])
  })
})

describe('v0.7 şablonları ve düğümleri', () => {
  it('doku şablonları PBR seti üretip Unreal’a verir', () => {
    for (const id of ['tpl_texture_comfy', 'tpl_texture_openai']) {
      const t = PIPELINE_TEMPLATES.find((p) => p.id === id)!
      expect(t, id).toBeTruthy()
      const pbr = t.nodes.find((n) => n.type === 'texture.pbr')!
      expect(pbr).toBeTruthy()
      expect(t.edges.some((e) => e.source === pbr.id && e.target === 'export')).toBe(true)
    }
  })

  it('Blender Temizlik varsayılan olarak UCX çarpışma üretir; Unreal Export çarpışma, Nanite ve materyal sorar', () => {
    expect(NODE_DEF_MAP['blender.process'].params.find((p) => p.id === 'collision')?.default).toBe('ucx')
    const ids = NODE_DEF_MAP['export.ue'].params.map((p) => p.id)
    expect(ids).toEqual(expect.arrayContaining(['collision', 'nanite', 'material', 'lods']))
  })

  it('varsayılan kitapta hedef texel yoğunluğu var ve master materyal boş (AssetForge materyali)', () => {
    const b = defaultBible()
    expect(b.technical.texelDensity).toBe(512)
    expect(b.technical.masterMaterial).toBe('')
  })
})
