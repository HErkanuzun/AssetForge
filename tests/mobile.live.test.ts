// SPDX-License-Identifier: AGPL-3.0-only
// Canlı mobil hedef (AF_MOBILE_LIVE=1): geçici ve boş bir UE 5.8 projesinde (Editor Toolset + UMG Toolset açık)
// - mobil hedefli bir model Unreal Export düğümüyle aktarılır: Nanite kapalı, LOD'lar kurulmuş, doku en çok 1024 px;
// - mobil hedefli tasarım ekranlarından UMG kurulur: HUD ve menü içeriği SafeZone içinde, menü arka planı tam ekran;
// - müzik, arayüz sesi ve konuşma aktarılır: yükleme biçimi, örnekleme hızı ve sıkıştırma amaca göre.
// Kullanıcının projelerine dokunulmaz: proje AF_UE_TMP (varsayılan D:\GameDev) altında kurulur, sonunda kapatılıp silinir.
//   AF_MOBILE_LIVE=1 npx vitest run tests/mobile.live.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getExecutor } from '../src/main/engine/executors'
import { buildUmg } from '../src/main/integrations/ueUmg'
import { MOBILE } from '../src/shared/platform'
import { assetBaseName, defaultProject } from '../src/shared/templates'
import { uePaths } from '../src/shared/ueLayout'
import type { Artifact, AssetSpec, Job, UiScreen } from '../src/shared/types'
import { writeBoxGlb } from './helpers/glb'
import { writePng, writeWav } from './helpers/media'
import { closeTempEditor, MIN, openTempEditor, py, type UeSession } from './helpers/ueSession'

const LIVE = process.env.AF_MOBILE_LIVE === '1'
const ROOT = '/Game/AFM'
const project = defaultProject('Mobil')
project.bible.technical.ueContentRoot = ROOT
project.bible.technical.platform = 'mobile'
const bible = project.bible

let s: UeSession | undefined
let afDir = ''

const scr = (id: string, name: string, layer: UiScreen['layer'], widgets: UiScreen['widgets'], next: string[] = []): UiScreen => ({ id, name, purpose: '', when: '', layer, widgets, next })

describe.skipIf(!LIVE)('canlı mobil hedef (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    s = await openTempEditor('AFMobileTest', { prefix: 'af-mobile-', plugins: ['EditorToolset', 'UMGToolSet'] })
    afDir = path.join(s.tmp, 'af')
    fs.mkdirSync(afDir, { recursive: true })
  }, 30 * MIN)

  afterAll(async () => {
    await closeTempEditor(s, process.env.AF_MOBILE_KEEP === '1')
  }, 5 * MIN)

  it(
    'model: Nanite yerine LOD, doku en çok 1024 px',
    async () => {
      const files = path.join(afDir, 'in')
      fs.mkdirSync(files, { recursive: true })
      const rock = { id: 'R01', name: 'Kaya', kind: 'model', category: 'Doga', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
      const glb = writeBoxGlb(path.join(files, 'rock.glb'), [1, 0.8, 1.2], [0.4, 0.38, 0.35], 'Rock')
      const tex = { BaseColor: writePng(path.join(files, 'rock_bc.png'), 2048, 2048, (x, y) => [100 + ((x >> 5) % 8) * 8, 96, 90 + ((y >> 5) % 8) * 6, 255]) }
      const warns: string[] = []
      const logs: string[] = []
      const ctx = {
        job: { id: 'j_rock' } as Job,
        nodeId: 'ue',
        asset: rock,
        bible,
        projectDir: afDir,
        dir: afDir,
        feedback: [],
        signal: new AbortController().signal,
        log: (m: string) => logs.push(m),
        warn: (m: string) => warns.push(m),
        progress: () => undefined,
        cost: () => undefined
      }
      // düğümde Nanite açık istense de mobil hedef kapatır
      await getExecutor('export.ue')(ctx as never, { auto_import: true, nanite: 'yes' }, { subject: { kind: 'model', file: glb, textures: tex } as Artifact })
      console.log('[mobil model]', logs.join('\n'), warns)
      expect(warns).toEqual([])
      const home = uePaths(bible, rock).own
      const sm = `${bible.technical.naming.staticMesh}${assetBaseName(rock)}`
      const x = await py<{ nanite: boolean; lods: number; tex: Record<string, number> }>(`
import unreal, json
m = unreal.load_asset(${JSON.stringify(`${home}/${sm}`)})
sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
ar = unreal.AssetRegistryHelpers.get_asset_registry()
tex = {}
for d in ar.get_assets(unreal.ARFilter(package_paths=[${JSON.stringify(home)}], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/Engine", "Texture2D")])):
    t = unreal.load_asset(str(d.package_name))
    tex[str(d.asset_name)] = int(t.get_editor_property("max_texture_size"))
print("OUT " + json.dumps({"nanite": m.get_editor_property("nanite_settings").get_editor_property("enabled"), "lods": sub.get_lod_count(m), "tex": tex}))
`)
      console.log('[mobil model sonuç]', JSON.stringify(x))
      expect(x.nanite).toBe(false)
      expect(x.lods).toBe(1 + MOBILE.lods.length)
      expect(Object.keys(x.tex).length).toBeGreaterThan(0)
      for (const v of Object.values(x.tex)) expect(v).toBe(MOBILE.maxTextureSize)
    },
    15 * MIN
  )

  it(
    'UMG: HUD ve menü içeriği SafeZone içinde, menü arka planı tam ekran',
    async () => {
      project.design = {
        ...(project.design ?? { pitch: '', fantasy: '', audience: '', pillars: [], mechanics: [], loops: [], story: { premise: '', themes: [], acts: [], characters: [] } }),
        screens: [
          scr('m', 'Ana Menü', 'menu', [{ type: 'button', label: 'Yeni Oyun', binding: '' }], ['h']),
          scr('h', 'Oyun HUD', 'hud', [
            { type: 'bar', label: 'Can', binding: 'Player.Health' },
            { type: 'button', label: 'Zıpla', binding: '' }
          ])
        ]
      } as never
      const r = await buildUmg(project, { rebuild: true })
      console.log('[mobil umg]', JSON.stringify(r))
      expect(r.errors).toEqual([])
      const assets = r.widgets.map((w) => w.asset)
      const x = await py<Record<string, Record<string, string[]> & { _touch: [string, number][]; _font: number[] }>>(`
import unreal, json
TOOLS = unreal.get_default_object(unreal.UMGToolSet)
out = {}
for a in ${JSON.stringify(assets)}:
    wbp = unreal.load_asset("${r.root}/%s" % a)
    # GetWidgets: ağaçtaki her widget ebeveyniyle (UMG Toolset)
    par, cls, obj = {}, {}, {}
    for w in TOOLS.call_method("GetWidgets", (wbp,)).get_editor_property("widgets"):
        n = str(w.get_editor_property("widget_name"))
        p = w.get_editor_property("parent")
        par[n] = p.get_name() if p else None
        obj[n] = w.get_editor_property("widget")
        cls[n] = obj[n].get_class().get_name()
    def chain(n):
        res, p = [], par.get(n)
        while p:
            res.append("%s:%s" % (p, cls.get(p)))
            p = par.get(p)
        return res
    out[a] = {n: chain(n) for n in ["Stats", "Actions", "Center", "Background"] if n in par}
    # düğmenin dokunma alanı (ebeveyn SizeBox'ın en küçük yüksekliği) ve düğme yazılarının punto değeri
    out[a]["_touch"] = [[cls.get(par[n]), float(obj[par[n]].get_editor_property("min_desired_height"))] for n in cls if cls[n] == "Button"]
    out[a]["_font"] = [int(obj[n].get_editor_property("font").get_editor_property("size")) for n in cls if cls[n] == "TextBlock" and n.endswith("_Label")]
print("OUT " + json.dumps(out))
`)
      console.log('[mobil umg ağaç]', JSON.stringify(x, null, 1))
      const hud = x[assets.find((a) => /HUD/i.test(a))!]
      const menu = x[assets.find((a) => /Menu|Menü|AnaMenu/i.test(a))!]
      // HUD grupları: SafeArea (CanvasPanel) → SafeZone → Root
      expect(hud.Stats.slice(0, 3).map((c) => c.split(':')[1])).toEqual(['CanvasPanel', 'SafeZone', 'CanvasPanel'])
      expect(hud.Actions[1]).toMatch(/:SafeZone$/)
      // menü: içerik güvenli alanda, arka plan doğrudan kökte (tam ekran)
      expect(menu.Center[1]).toMatch(/:SafeZone$/)
      expect(menu.Background).toEqual([expect.stringMatching(/^Root:CanvasPanel$/)])
      // dokunmaya uygun: her düğme en az MOBILE.touchMin birimlik bir SizeBox içinde, yazılar MOBILE.uiScale kat (HUD 18 → 36)
      for (const scr of [hud, menu]) {
        expect(scr._touch.length).toBeGreaterThan(0)
        for (const [c, h] of scr._touch) expect([c, h]).toEqual(['SizeBox', MOBILE.touchMin])
      }
      expect(hud._font).toContain(18 * MOBILE.uiScale)
    },
    15 * MIN
  )

  it(
    'sesler: müzik çalınınca yüklenir, arayüz sesi bellekte ve ADPCM, konuşma orta örnekleme',
    async () => {
      const files = path.join(afDir, 'snd')
      fs.mkdirSync(files, { recursive: true })
      const cases = [
        { asset: { id: 'M01', name: 'Tema', kind: 'music', category: 'Muzik' }, purpose: 'music', loop: true, wav: writeWav(path.join(files, 'tema.wav'), 4, 220, { stereo: true }) },
        { asset: { id: 'U01', name: 'Tik', kind: 'sfx', category: 'Arayuz' }, purpose: 'ui', loop: false, wav: writeWav(path.join(files, 'tik.wav'), 0.15, 1200) },
        { asset: { id: 'V01', name: 'Selam', kind: 'sfx', category: 'Konusma' }, purpose: 'voice', loop: false, wav: writeWav(path.join(files, 'selam.wav'), 1.2, 180) }
      ]
      const homes: string[] = []
      for (const c of cases) {
        const asset = { subcategory: '', description: '', extra: {}, ...c.asset } as unknown as AssetSpec
        const warns: string[] = []
        const logs: string[] = []
        const ctx = {
          job: { id: `j_${c.asset.id}` } as Job,
          nodeId: 'ue',
          asset,
          bible,
          projectDir: afDir,
          dir: afDir,
          feedback: [],
          signal: new AbortController().signal,
          log: (m: string) => logs.push(m),
          warn: (m: string) => warns.push(m),
          progress: () => undefined,
          cost: () => undefined
        }
        await getExecutor('export.ue')(ctx as never, { auto_import: true }, { subject: { kind: 'audio', files: [c.wav], meta: { purpose: c.purpose, loop: c.loop } } as Artifact })
        console.log(`[mobil ses ${c.purpose}]`, logs.join('\n'), warns)
        expect(warns).toEqual([])
        expect(logs.some((l) => l.includes('mobil ses:'))).toBe(true)
        homes.push(uePaths(bible, asset).own!)
      }
      const x = await py<Record<string, { cls: string; loading: string; rate: string; codec: string; quality: number }>>(`
import unreal, json
ar = unreal.AssetRegistryHelpers.get_asset_registry()
out = {}
for home in ${JSON.stringify(homes)}:
    for d in ar.get_assets(unreal.ARFilter(package_paths=[home], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/Engine", "SoundWave")])):
        w = unreal.load_asset(str(d.package_name))
        sc = w.get_editor_property("sound_class_object")
        out[sc.get_name()] = {
            "cls": sc.get_name(),
            "loading": str(w.get_editor_property("loading_behavior").name),
            "rate": str(w.get_editor_property("sample_rate_quality").name),
            "codec": str(w.get_editor_property("sound_asset_compression_type").name),
            "quality": int(w.get_editor_property("compression_quality")),
        }
print("OUT " + json.dumps(out))
`)
      console.log('[mobil ses sonuç]', JSON.stringify(x, null, 1))
      expect(x.SC_Music).toMatchObject({ loading: MOBILE.audio.music.loading, quality: MOBILE.audio.music.quality })
      expect(x.SC_UI).toMatchObject({ loading: MOBILE.audio.ui.loading, codec: MOBILE.audio.ui.codec, rate: MOBILE.audio.ui.rate })
      expect(x.SC_Voice).toMatchObject({ loading: MOBILE.audio.voice.loading, rate: MOBILE.audio.voice.rate })
    },
    15 * MIN
  )
})
