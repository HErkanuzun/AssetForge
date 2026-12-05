// SPDX-License-Identifier: AGPL-3.0-only
// Mobil hedef: Proje Kitabı önerisi, Unreal Export'ta Nanite yerine LOD ve doku sınırı, UMG güvenli alanı,
// Google Play / App Store görselleri ve Android / iOS uygulama simgeleri.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { isMobile, MOBILE, mobileSuggestions, platformLine, platformOf } from '../src/shared/platform'
import { IOS_APPICON_CONTENTS, promoReadme, STORE_ASSETS, storeFolders } from '../src/shared/promo'
import { defaultBible, defaultProject } from '../src/shared/templates'
import { umgPlan } from '../src/shared/umg'
import type { AssetSpec, Job } from '../src/shared/types'

const ue = vi.hoisted(() => ({ scripts: [] as string[] }))
vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ue.scripts.push(code)
    return { success: true, result: '', output: 'FORGE_RESULT []', via: 'remote' }
  },
  ueFindToolset: async () => null,
  ueTool: async () => ({})
}))
const { getExecutor } = await import('../src/main/engine/executors')

const mobileBible = () => {
  const b = defaultBible()
  b.technical.platform = 'mobile'
  return b
}

describe('hedef platform', () => {
  it('varsayılan PC / konsol; eski projeler de öyle', () => {
    expect(platformOf(defaultBible())).toBe('pc')
    const b = defaultBible()
    delete b.technical.platform
    expect(isMobile(b)).toBe(false)
    expect(isMobile(mobileBible())).toBe(true)
  })

  it('mobile geçerken yalnızca bütçeyi düşüren öneriler', () => {
    const b = defaultBible() // 8000 üçgen, 2k
    expect(mobileSuggestions(b).patch).toEqual({ defaultTriBudget: MOBILE.triBudget, textureRes: '1k' })
    expect(mobileSuggestions(b).lines).toHaveLength(2)
    b.technical.defaultTriBudget = 1500
    b.technical.textureRes = '1k'
    expect(mobileSuggestions(b)).toEqual({ patch: {}, lines: [] })
  })

  it('dil modeline giden özet platformu söyler', () => {
    expect(platformLine(mobileBible())).toMatch(/mobile.*no Nanite/i)
    expect(platformLine(defaultBible())).toBe('PLATFORM: PC / console')
  })
})

describe('Unreal Export: mobil hedef', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-mobile-'))
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))
  const f = (n: string) => {
    const p = path.join(dir, n)
    fs.writeFileSync(p, 'x')
    return p
  }
  const run = async (bible: ReturnType<typeof defaultBible>) => {
    ue.scripts.length = 0
    const logs: string[] = []
    const asset = { id: 'R', name: 'Kaya', kind: 'model', category: 'Doğa', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
    const ctx = {
      job: { id: 'j' } as Job,
      nodeId: 'export',
      asset,
      bible,
      projectDir: dir,
      dir,
      feedback: [],
      signal: new AbortController().signal,
      log: (m: string) => logs.push(m),
      warn: () => undefined,
      progress: () => undefined,
      cost: () => undefined
    }
    await getExecutor('export.ue')(ctx, { nanite: 'yes' }, { subject: { kind: 'model', file: f('rock.fbx'), textures: { BaseColor: f('bc.png') } } })
    const manifest = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(ue.scripts[0])![1], 'base64').toString('utf8')) as {
      items: Record<string, unknown>[]
      mobile: { max_texture_size: number } | null
    }
    return { manifest, logs }
  }

  it('mobilde Nanite yerine LOD, dokular en çok 1024 px', async () => {
    const { manifest, logs } = await run(mobileBible())
    // düğümün LOD ayarı (varsayılan 0.5, 0.25, 0.1) korunur; Nanite istense de kapalı
    expect(manifest.items[0]).toMatchObject({ type: 'static_mesh', nanite: false, lods: [0.5, 0.25, 0.1] })
    expect(manifest.mobile).toEqual({ max_texture_size: MOBILE.maxTextureSize })
    expect(logs.join('\n')).toMatch(/Mobil hedef|Mobile target/)
    expect(logs.join('\n')).not.toMatch(/Statik mesh: Nanite|Static mesh: Nanite/)
  })

  it('PC hedefinde Nanite kalır, doku sınırı yok', async () => {
    const { manifest } = await run(defaultBible())
    expect(manifest.items[0]).toMatchObject({ type: 'static_mesh', nanite: true, lods: [] })
    expect(manifest.mobile).toBeNull()
  })
})

describe('UMG: mobilde güvenli alan', () => {
  it('plan mobil bayrağını taşır', () => {
    const p = defaultProject('m')
    expect(umgPlan(p)).toMatchObject({ mobile: false, scale: 1, touch: 0 })
    p.bible.technical.platform = 'mobile'
    // mobilde yazı ve öğeler büyür, düğmeler parmakla basılacak boyutta
    expect(umgPlan(p)).toMatchObject({ mobile: true, scale: MOBILE.uiScale, touch: MOBILE.touchMin })
  })
  it('ue_umg.py mobilde ekranları SafeZone içine alır, arka plan tam ekran kalır', () => {
    const py = fs.readFileSync(path.join(__dirname, '../resources/python/ue_umg.py'), 'utf8')
    expect(py).toMatch(/unreal\.SafeZone/)
    expect(py).toMatch(/set_min_desired_height\(TOUCH\)/)
    // menüde arka plan SafeZone'dan önce eklenir (altta çizilir)
    expect(py.indexOf('"Background", root')).toBeLessThan(py.indexOf('area = safe_area(wbp, root)  # arka plan'))
  })
})

describe('mobil mağaza görselleri', () => {
  const by = (id: string) => STORE_ASSETS.find((a) => a.id === id)!
  it('Google Play, Android başlatıcı ve App Store ölçüleri', () => {
    expect([by('gplay_icon').w, by('gplay_icon').h]).toEqual([512, 512])
    expect([by('gplay_feature').w, by('gplay_feature').h]).toEqual([1024, 500])
    expect(STORE_ASSETS.filter((a) => a.id.startsWith('android_')).map((a) => [a.file, a.w])).toEqual([
      ['android/res/mipmap-mdpi/ic_launcher.png', 48],
      ['android/res/mipmap-hdpi/ic_launcher.png', 72],
      ['android/res/mipmap-xhdpi/ic_launcher.png', 96],
      ['android/res/mipmap-xxhdpi/ic_launcher.png', 144],
      ['android/res/mipmap-xxxhdpi/ic_launcher.png', 192]
    ])
    expect([by('appstore_icon').w, by('appstore_icon').file]).toEqual([1024, 'app-store/AppIcon.appiconset/icon_1024.png'])
    // simgelerde metin yok (mağazalar ve işletim sistemi kendi adını yazar)
    for (const a of STORE_ASSETS.filter((x) => /icon/.test(x.id) || x.id.startsWith('android_'))) expect(a.logo).toBe('no')
    expect(IOS_APPICON_CONTENTS.images[0]).toEqual({ filename: 'icon_1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' })
  })
  it('her mağazanın kendi klasörleri; dosya yolları benzersiz', () => {
    expect(storeFolders('gplay')).toEqual(['google-play', 'android'])
    expect(storeFolders('appstore')).toEqual(['app-store'])
    expect(storeFolders('steam')).toEqual(['steam'])
    expect(new Set(STORE_ASSETS.map((a) => a.file)).size).toBe(STORE_ASSETS.length)
    expect(new Set(STORE_ASSETS.map((a) => a.id)).size).toBe(STORE_ASSETS.length)
  })
  it('yükleme notunda mobil mağaza bölümleri', () => {
    const md = promoReadme(defaultProject('m'), {
      dir: 'x',
      files: [
        { id: 'gplay_icon', label: 'App icon', store: 'gplay', file: 'x', w: 512, h: 512 },
        { id: 'appstore_icon', label: 'App icon', store: 'appstore', file: 'y', w: 1024, h: 1024 }
      ],
      focus: [0.5, 0.5],
      keyArt: [3840, 2160],
      warnings: []
    })
    expect(md).toContain('Google Play')
    expect(md).toContain('App Store')
    expect(md).toContain('AppIcon.appiconset')
    expect(md).not.toContain('## Steam')
  })
})

describe('staticMeshSetup: mobil', () => {
  it('Nanite kuralı mobilde LOD olur; LOD verilmemişse mobil LOD’lar', async () => {
    const { staticMeshSetup } = await import('../src/main/engine/executors')
    const rule = (r: object) => ({ code: 'X', name: 'X', triBudget: 0, ...r }) as never
    expect(staticMeshSetup({ lods: '0.5,0.25,0.1', collision: 'category', nanite: 'category' }, rule({ nanite: true }), true)).toEqual({ lods: [0.5, 0.25, 0.1], collision: 'auto', nanite: false })
    expect(staticMeshSetup({ lods: '', collision: 'category', nanite: 'yes' }, undefined, true)).toEqual({ lods: MOBILE.lods, collision: 'auto', nanite: false })
    expect(staticMeshSetup({ lods: '0.5', collision: 'category', nanite: 'yes' }, undefined, false).nanite).toBe(true)
  })
})
