// SPDX-License-Identifier: AGPL-3.0-only
// VFX, UI ve 2D: davranış seçimi, hat yönlendirme, Unreal export manifesti ve Niagara kurulumu (sahte Unreal ile)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { vfxProfile, NIAGARA_TEMPLATE } from '../src/shared/vfx'
import { assetBaseName, defaultBible, PIPELINE_TEMPLATES, suggestPipeline } from '../src/shared/templates'
import { NODE_DEF_MAP, PROMPT_TARGETS } from '../src/shared/nodes'
import type { Artifact, AssetSpec, Job } from '../src/shared/types'

const ue = vi.hoisted(() => ({
  scripts: [] as string[],
  saved: [] as string[][],
  calls: [] as { tool: string; args: Record<string, unknown> }[],
  result: [] as unknown[],
  toolset: 'NiagaraToolset_System' as string | null,
  reject: new Set<string>()
}))

vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ue.scripts.push(code)
    return { success: true, result: '', output: code.includes('MANIFEST') ? `FORGE_RESULT ${JSON.stringify(ue.result)}` : '', via: 'remote' }
  },
  saveDirtyIn: async (folders: string[]) => {
    ue.saved.push(folders)
    return []
  },
  ueFindToolset: async () => ue.toolset,
  ueTool: async (_ts: string, tool: string, args: Record<string, unknown>) => {
    ue.calls.push({ tool, args })
    // İlk biçim (camelCase + refPath) reddedilirse PascalCase / düz yol denenmeli
    if (ue.reject.has(tool) && !('System' in args || 'Renderer' in args)) throw new Error('bad args')
    if (tool === 'AddEmitter')
      return {
        EmitterName: 'Fire',
        Renderers: [
          { RendererIndex: 0, RendererClass: '/Script/Niagara.NiagaraLightRendererProperties' },
          { RendererIndex: 1, RendererClass: '/Script/Niagara.NiagaraSpriteRendererProperties' }
        ]
      }
    return {}
  }
}))

const { getExecutor } = await import('../src/main/engine/executors')
const { pascalKeys, field, spriteRendererIndex } = await import('../src/main/engine/ueNiagara')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-vfx-'))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

const png = (name: string) => {
  const f = path.join(dir, name)
  fs.writeFileSync(f, 'png')
  return f
}

function ctx(kind: string, name: string) {
  const logs: string[] = []
  const warns: string[] = []
  const asset = { id: 'A', name, kind, category: 'FX', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
  const c = {
    job: { id: 'j1' } as Job,
    nodeId: 'export',
    asset,
    bible: defaultBible(),
    projectDir: dir,
    dir,
    feedback: [],
    signal: new AbortController().signal,
    log: (m: string) => logs.push(m),
    warn: (m: string) => warns.push(m),
    progress: () => undefined,
    cost: () => undefined
  }
  return { c, logs, warns }
}

const B = (name: string) => assetBaseName({ id: 'A', name } as AssetSpec)
const manifestOf = (script: string) => JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(script)![1], 'base64').toString('utf8')) as { items: Record<string, unknown>[] }

beforeEach(() => {
  ue.scripts.length = 0
  ue.calls.length = 0
  ue.result = []
  ue.toolset = 'NiagaraToolset_System'
  ue.reject.clear()
})

describe('vfxProfile', () => {
  it.each([
    ['Meşale alevi', 'loop', 'flicker', 'additive'],
    ['Ateş patlaması', 'burst', 'grow_fade', 'additive'],
    ['Kıvılcım', 'sparks', 'grow_fade', 'additive'],
    ['Toz bulutu', 'ambient', 'pulse', 'translucent'],
    ['Yağmur damlası', 'weather', 'none', 'translucent'],
    ['Kan sıçraması', 'directional', 'grow_fade', 'translucent'],
    ['Büyü çemberi', 'loop', 'spin', 'additive'],
    ['Duman', 'burst', 'grow_fade', 'translucent']
  ])('%s → %s / %s / %s', (text, behavior, motion, blend) => {
    expect(vfxProfile(text)).toEqual({ behavior, motion, blend })
  })
  it('her davranışın bir Niagara emitter şablonu var', () => {
    for (const t of Object.values(NIAGARA_TEMPLATE)) expect(t).toMatch(/^\/Niagara\/DefaultAssets\/Templates\/Emitters\/(\w+)\.\1$/)
  })
})

describe('hatlar ve düğümler', () => {
  it('yeni türler kendi hattına gider; silah ikonlu 3D hattına', () => {
    expect(suggestPipeline({ kind: 'vfx' })).toBe('tpl_vfx_flipbook')
    expect(suggestPipeline({ kind: 'icon' })).toBe('tpl_icon_2d')
    expect(suggestPipeline({ kind: 'ui' })).toBe('tpl_ui_element')
    expect(suggestPipeline({ kind: 'sprite' })).toBe('tpl_sprite_2d')
    expect(suggestPipeline({ kind: 'tileset' })).toBe('tpl_tileset_2d')
    expect(suggestPipeline({ kind: 'weapon' })).toBe('tpl_item_icon3d')
    for (const id of ['tpl_vfx_flipbook', 'tpl_icon_2d', 'tpl_ui_element', 'tpl_sprite_2d', 'tpl_tileset_2d', 'tpl_item_icon3d']) expect(PIPELINE_TEMPLATES.some((t) => t.id === id)).toBe(true)
  })
  it('ikonlu 3D hattında ikon aynı modelden render edilir ve ayrı export edilir', () => {
    const t = PIPELINE_TEMPLATES.find((x) => x.id === 'tpl_item_icon3d')!
    expect(t.edges.some((e) => e.source === 'blender' && e.target === 'icon')).toBe(true)
    expect(t.nodes.filter((n) => n.type === 'export.ue')).toHaveLength(2)
  })
  it('prompt hedefleri ve düğüm tanımları var', () => {
    for (const id of ['ui_element', 'icon_2d', 'sprite_2d', 'tileset_2d']) expect(PROMPT_TARGETS[id]).toBeTruthy()
    for (const id of ['vfx.flipbook', 'image.ui', 'image.icon_render']) expect(NODE_DEF_MAP[id]).toBeTruthy()
  })
})

describe('Niagara yardımcıları', () => {
  it('anahtarları PascalCase yapar, refPath’e dokunmaz; alanları harf duyarsız okur', () => {
    expect(pascalKeys({ system: { refPath: '/Game/X' }, emitterName: 'A' })).toEqual({ System: { refPath: '/Game/X' }, EmitterName: 'A' })
    expect(field({ bEnabled: true }, 'enabled')).toBe(true)
    expect(field({ RendererIndex: 2 }, 'rendererIndex')).toBe(2)
  })
  it('sprite renderer’ı seçer, yoksa ilkini', () => {
    expect(
      spriteRendererIndex({
        renderers: [
          { rendererIndex: 0, rendererClass: 'Mesh' },
          { rendererIndex: 3, rendererClass: 'NiagaraSpriteRendererProperties' }
        ]
      })
    ).toBe(3)
    expect(spriteRendererIndex({ renderers: [{ rendererIndex: 0, rendererClass: 'Mesh' }] })).toBe(0)
    expect(spriteRendererIndex({})).toBe(0)
  })
})

describe('Unreal Export: VFX ve 2D', () => {
  const run = (kind: string, name: string, subject: Artifact) => {
    const t = ctx(kind, name)
    return getExecutor('export.ue')(t.c, {}, { subject }).then(() => ({ ...t, manifest: manifestOf(ue.scripts[0]) }))
  }

  it('flipbook: doku + MI + NS, ardından emitter şablonu ve sprite materyali', async () => {
    ue.result = [{ name: 'T_Fire_Flipbook', errors: [], notes: ['flipbook materyali'], niagara: { system: '/Game/AssetForge/FX/NS_Fire.NS_Fire', created: true } }]
    ue.reject.add('AddEmitter')
    const { manifest, logs, warns } = await run('vfx', 'Fire', {
      kind: 'image',
      files: [png('fb.png')],
      flipbook: { rows: 4, cols: 4, frames: 16, blend: 'additive', behavior: 'loop', loop: true, loops: 1 }
    })
    expect(manifest.items[0]).toMatchObject({ type: 'flipbook', name: `T_${B('Fire')}_Flipbook`, material: `MI_${B('Fire')}`, niagara: `NS_${B('Fire')}`, rows: 4, cols: 4, blend: 'additive' })
    const add = ue.calls.filter((c) => c.tool === 'AddEmitter')
    expect(add.length).toBeGreaterThan(1) // ilk biçim reddedildi, sonraki denendi
    expect(JSON.stringify(add.at(-1)!.args)).toContain('SingleLoopingParticle')
    const set = ue.calls.find((c) => c.tool === 'SetRendererData')!
    expect(JSON.stringify(set.args)).toContain('"rendererIndex":1')
    expect(JSON.stringify(set.args)).toContain(`MI_${B('Fire')}.MI_${B('Fire')}`)
    expect(ue.scripts.at(-1)).toContain('save_asset')
    // içe aktarmadan sonra hedef klasörde kirli kalanlar kaydedilir
    expect(ue.saved.at(-1)).toEqual(['/Game/AssetForge/VFX/FX/A_Fire'])
    expect(warns).toEqual([])
    expect(logs.some((l) => /Niagara: NS_Fire/.test(l))).toBe(true)
  })

  it('Niagara araç seti yoksa elle yapılacakları söyler; sistem zaten varsa dokunmaz', async () => {
    ue.toolset = null
    ue.result = [{ name: 'x', errors: [], niagara: { system: '/Game/AssetForge/FX/NS_Dust.NS_Dust', created: true } }]
    const fb: Artifact = { kind: 'image', files: [png('d.png')], flipbook: { rows: 2, cols: 4, frames: 8, blend: 'translucent', behavior: 'ambient', loop: true, loops: 1 } }
    const a = await run('vfx', 'Dust', fb)
    expect(a.warns.join()).toMatch(new RegExp(`HangingParticulates.*Sprite Renderer → Material = MI_${B('Dust')}`))
    ue.scripts.length = 0
    ue.result = [{ name: 'x', errors: [], niagara: { system: '/Game/AssetForge/FX/NS_Dust.NS_Dust', created: false } }]
    const b = await run('vfx', 'Dust', fb)
    expect(b.logs.some((l) => /zaten vardı/.test(l))).toBe(true)
  })

  it('ikon boyutları, 9-slice fırça, Paper2D sprite ve tileset öğeleri', async () => {
    const icon = await run('icon', 'Sword', { kind: 'image', files: [png('i512.png'), png('i256.png')], ui: { use: 'icon', width: 10, height: 10, sizes: [512, 256] } })
    expect(icon.manifest.items.map((x) => x.name)).toEqual([`T_${B('Sword')}_Icon_512`, `T_${B('Sword')}_Icon_256`])
    ue.scripts.length = 0
    const btn = await run('ui', 'Button', { kind: 'image', files: [png('b.png')], ui: { use: 'ui', width: 320, height: 140, nine: [10, 10, 10, 10] } })
    expect(btn.manifest.items[0]).toMatchObject({ type: 'ui_texture', brush: `SB_${B('Button')}`, nine: [10, 10, 10, 10], width: 320 })
    ue.scripts.length = 0
    const sp = await run('sprite', 'Hero', { kind: 'image', files: [png('h.png')], ui: { use: 'sprite', width: 64, height: 64, pixel: true } })
    expect(sp.manifest.items[0]).toMatchObject({ type: 'paper_sprite', sprite: `SPR_${B('Hero')}`, pixel: true })
    ue.scripts.length = 0
    const ts = await run('tileset', 'Forest', { kind: 'image', files: [png('t.png')], ui: { use: 'tileset', width: 256, height: 256, tile: 32, cols: 8, rows: 8 } })
    expect(ts.manifest.items[0]).toMatchObject({ type: 'paper_tileset', tileset: `TS_${B('Forest')}`, tile: 32 })
  })
})

describe('logNote', () => {
  it('"! " uyarı, "· " bilgi, gerisi tamamlanan adım', async () => {
    const { logNote } = await import('../src/main/engine/executors')
    const logs: string[] = []
    const warns: string[] = []
    const c = { log: (m: string) => logs.push(m), warn: (m: string) => warns.push(m) }
    logNote(c, 'S_X', '! altyazı eklenemedi: hata')
    logNote(c, 'SK_X', '· Manny IK Rig bulunamadı')
    logNote(c, 'SM_X', 'LOD: 4 seviye')
    expect(warns).toEqual(['S_X: altyazı eklenemedi: hata'])
    expect(logs).toEqual(['  · Manny IK Rig bulunamadı', '  ✓ LOD: 4 seviye'])
  })
})
