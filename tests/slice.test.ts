// SPDX-License-Identifier: AGPL-3.0-only
// Deneme haritası (dikey dilim): plan, NavMesh bekleme döngüsü ve kayıt; Unreal editör hedefleme (birden çok editör açıkken).
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { navCheckPy, buildSlice } from '../src/main/integrations/ueSlice'
import { pickUeNode, ueTargetProject } from '../src/main/integrations/ue'
import { setSettings } from '../src/main/settings'
import { sliceManifest, sliceMapPath } from '../src/shared/slice'
import { defaultProject } from '../src/shared/templates'
import type { UeNode } from '../src/shared/types'

const project = (root = '/Game/Kule/') => {
  const p = defaultProject('Kule')
  p.bible.technical.ueContentRoot = root
  return p
}

describe('plan', () => {
  it('harita ve klasör yolları içerik kökünden', () => {
    const m = sliceManifest(project())
    expect(sliceMapPath(project())).toBe('/Game/Kule/Maps/L_AF_Slice')
    expect(m).toMatchObject({
      map: '/Game/Kule/Maps/L_AF_Slice',
      content: '/Game/Kule',
      gameplay: '/Game/Kule/Gameplay',
      ui: '/Game/Kule/UI',
      game_mode: 'BP_AF_GameMode',
      props: 12,
      default_map: false,
      lang: 'tr'
    })
    // AssetForge'un kendi klasörleri sergiye girmez
    expect(m.skip).toEqual(['/Game/Kule/Gameplay', '/Game/Kule/UI', '/Game/Kule/Data', '/Game/Kule/Maps'])
    expect(sliceManifest(project(), { props: 500, defaultMap: true })).toMatchObject({ props: 32, default_map: true })
    expect(sliceManifest(project(), { props: -3 }).props).toBe(0)
  })

  it('betik: yalnız AF_Slice etiketlileri siler, kaydedilmemiş seviyeye dokunmaz', () => {
    const py = fs.readFileSync(path.join(__dirname, '../resources/python/ue_slice.py'), 'utf8')
    expect(py).toMatch(/if TAG in \[str\(t\) for t in a\.tags\]:\s+eas\.destroy_actor\(a\)/)
    expect(py).toMatch(/get_dirty_map_packages\(\)/)
    expect(py).toMatch(/is_in_play_in_editor\(\)/)
    // hareketli düşmana bağlanan görünüm Movable olmalı (yoksa PIE'de "cannot attach static" ile kopar)
    expect(py).toMatch(/set_mobility\(unreal\.ComponentMobility\.MOVABLE\)\s+body\.attach_to_actor/)
    expect(py).not.toMatch(/\.ini.*open\(.*"a"/)
  })
})

type Run = (code: string, timeoutMs?: number) => Promise<{ success: boolean; result: string; output: string; via: 'remote' | 'mcp' }>
const ok = (o: unknown) => ({ success: true, result: '', output: `FORGE_RESULT ${JSON.stringify(o)}\n`, via: 'remote' as const })
const base = { map: '/Game/Kule/Maps/L_AF_Slice', status: 'created', actors: { BP_AF_Pickup: 3 }, props: [], game_mode: '', errors: [], notes: [], previous: '/Temp/Untitled_1' }

function fake(checks: object[], first: object = base): { run: Run; calls: string[] } {
  const calls: string[] = []
  const run: Run = async (code) => {
    if (code.includes('SL = json.loads')) {
      const sl = JSON.parse(Buffer.from(/b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(code)![1], 'base64').toString('utf8'))
      calls.push(`slice:${sl.map}:${sl.default_map}`)
      return ok(first)
    }
    if (code.includes('RebuildNavigation')) {
      calls.push('nav:start')
      return ok({ same: true })
    }
    calls.push('nav:check')
    return ok(checks.shift() ?? { same: true, building: true, ok: false, saved: false })
  }
  return { run, calls }
}

describe('buildSlice', () => {
  const sleep = async () => undefined

  it('kurulum bitene dek bekler, ağ hazır olunca seviye kaydedilir', async () => {
    const { run, calls } = fake([
      { same: true, building: true, ok: false, saved: false },
      { same: true, building: false, ok: true, saved: true }
    ])
    const r = await buildSlice(project(), { defaultMap: true }, { run, sleep })
    expect(calls).toEqual(['slice:/Game/Kule/Maps/L_AF_Slice:true', 'nav:start', 'nav:check', 'nav:check'])
    expect(r).toMatchObject({ status: 'created', nav: true, via: 'remote', errors: [] })
    expect(r.notes).toEqual([])
  })

  it('ağ kurulamazsa ya da kullanıcı başka seviyeye geçerse not düşer', async () => {
    const t = await buildSlice(project(), {}, { ...fake([]), sleep, navTimeoutMs: 0 })
    expect(t.nav).toBe(false)
    expect(t.notes.join(' ')).toMatch(/Build Paths/)
    const moved = fake([{ same: false, building: false, ok: false, saved: false }])
    const m = await buildSlice(project(), {}, { run: moved.run, sleep })
    expect(moved.calls.filter((c) => c === 'nav:check')).toHaveLength(1)
    expect(m.nav).toBe(false)
    const unsaved = await buildSlice(project(), {}, { ...fake([{ same: true, building: false, ok: true, saved: false }]), sleep })
    expect(unsaved.errors.join(' ')).toMatch(/kaydedilemedi/)
  })

  it('seviye kurulamadıysa (ör. kaydedilmemiş değişiklik) NavMesh adımı atlanır', async () => {
    const { run, calls } = fake([], { ...base, status: '', errors: ['Açık seviyede kaydedilmemiş değişiklik var (/Game/Harita): önce kaydedin'] })
    const r = await buildSlice(project(), {}, { run, sleep })
    expect(calls).toHaveLength(1)
    expect(r.errors[0]).toMatch(/kaydedilmemiş/)
  })

  it('sonuç satırı yoksa Unreal hatası iletilir', async () => {
    const run: Run = async () => ({ success: false, result: 'ModuleNotFoundError: editor_toolset', output: '', via: 'remote' })
    await expect(buildSlice(project(), {}, { run, sleep })).rejects.toThrow(/editor_toolset/)
  })

  it('NavMesh denetimi başka seviyede kaydetmez', () => {
    const py = navCheckPy('/Game/Kule/Maps/L_AF_Slice')
    expect(py).toContain('"/Game/Kule/Maps/L_AF_Slice"')
    expect(py.indexOf('save_current_level')).toBeGreaterThan(py.indexOf('if o["ok"]'))
  })
})

describe('Unreal editör hedefleme', () => {
  const nodes: UeNode[] = [
    { nodeId: 'a', projectName: 'KirilmaProto', engineVersion: '5.8', machine: 'pc' },
    { nodeId: 'b', projectName: 'AFSliceTest', engineVersion: '5.8', machine: 'pc' }
  ]
  afterEach(() => {
    delete process.env.FORGE_UE_PROJECT
    setSettings({ ueProject: '' })
  })

  it('hedef yoksa ilk editör, varsa yalnız o proje (büyük / küçük harf fark etmez)', () => {
    expect(pickUeNode(nodes, '')?.nodeId).toBe('a')
    expect(pickUeNode(nodes, 'afslicetest')?.nodeId).toBe('b')
    expect(pickUeNode(nodes, 'Baska')).toBeUndefined()
    expect(pickUeNode([], '')).toBeUndefined()
  })

  it('hedef: önce FORGE_UE_PROJECT, sonra ayar', () => {
    expect(ueTargetProject()).toBe('')
    setSettings({ ueProject: ' KirilmaProto ' })
    expect(ueTargetProject()).toBe('KirilmaProto')
    expect(pickUeNode(nodes)?.nodeId).toBe('a')
    process.env.FORGE_UE_PROJECT = 'AFSliceTest'
    expect(pickUeNode(nodes)?.nodeId).toBe('b')
  })
})

describe('saveDirtyInPy', () => {
  it('yalnızca klasörlerin doğrudan içindeki kirli paketler kaydedilir', async () => {
    const { saveDirtyInPy } = await import('../src/main/integrations/ue')
    const py = saveDirtyInPy(['/Game/Slice/Props/', '/Game/Slice/Audio'])
    expect(py).toContain('F = set(["/Game/Slice/Props","/Game/Slice/Audio"])')
    expect(py).toContain('n.rsplit("/", 1)[0] in F')
    expect(py).toContain('only_if_is_dirty=True')
    expect(py).toContain('FORGE_RESULT')
  })
})
