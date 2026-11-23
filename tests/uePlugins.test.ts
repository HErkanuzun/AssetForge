// SPDX-License-Identifier: AGPL-3.0-only
// Paketli oyunu açılışta çökerten eklenti zincirleri, .uproject düzeltmesi ve açılış denemesinin günlük okuması.
// Örnekler UE 5.8'de gerçek paketli oyunun düştüğü durumlardan: EditorToolset → ToolsetRegistry (NoRedist),
// Fab'den Cargo → USDImporter (varsayılan açık, bağımlılığı işaretsiz).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { fatalOf, loadedOf } from '../src/main/release/launchTest'
import {
  checkPlugins,
  hasGameModules,
  issueFromGameError,
  manifestFile,
  pluginIssuesMessage,
  refForGame,
  restrictPluginsToEditor,
  stagedPluginIssues,
  type PluginDesc,
  type PluginSet
} from '../src/main/release/uePlugins'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-plugins-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const editorMod = (Name: string) => ({ Name, Type: 'Editor', TargetAllowList: ['Editor'] })
const DESCS: Record<string, PluginDesc> = {
  PythonScriptPlugin: { Modules: [{ Name: 'PythonScriptPlugin', Type: 'Runtime' }], Plugins: [{ Name: 'ContentBrowserFileDataSource', Enabled: true, TargetAllowList: ['Editor', 'Program'] }] },
  EditorToolset: { Modules: [editorMod('EditorToolset')], Plugins: [{ Name: 'ToolsetRegistry', Enabled: true }] },
  UMGToolSet: { Modules: [editorMod('UMGToolSet')], Plugins: [{ Name: 'ToolsetRegistry', Enabled: true }] },
  Cargo: { EnabledByDefault: true, Modules: [{ Name: 'KitBash3dUsdTools', Type: 'Editor' }], Plugins: [{ Name: 'USDImporter', Enabled: true }] },
  // Epic: editör bağımlılığı işaretli → sorun değil
  UVEditor: { EnabledByDefault: true, Modules: [{ Name: 'UVEditor', Type: 'Editor' }], Plugins: [{ Name: 'MeshModelingToolsetExp', Enabled: true, TargetAllowList: ['Editor'] }] },
  LevelSequenceNavigatorBridge: { EnabledByDefault: true, Modules: [{ Name: 'B', Type: 'Editor' }], Plugins: [{ Name: 'SequenceNavigator', Enabled: true, Optional: true }] },
  // oyunda da çalışan, bağımlılığı eksik eklenti: düzeltilemez
  RuntimeThing: { EnabledByDefault: true, Modules: [{ Name: 'RuntimeThing', Type: 'Runtime' }], Plugins: [{ Name: 'MissingRuntimeDep', Enabled: true }] },
  Paper2D: { EnabledByDefault: true, Modules: [{ Name: 'Paper2D', Type: 'Runtime' }] }
}
const staged = (names: string[]): PluginSet => new Map(names.map((n) => [n, { desc: DESCS[n], engine: true }]))

describe('eklenti başvuruları', () => {
  it('oyun hedefi, platform ve isteğe bağlılık', () => {
    expect(refForGame({ Name: 'A', Enabled: true })).toBe(true)
    expect(refForGame({ Name: 'A', Enabled: false })).toBe(false)
    expect(refForGame({ Name: 'A', Enabled: true, Optional: true })).toBe(false)
    expect(refForGame({ Name: 'A', Enabled: true, TargetAllowList: ['Editor'] })).toBe(false)
    expect(refForGame({ Name: 'A', Enabled: true, TargetAllowList: ['Editor', 'Game'] })).toBe(true)
    expect(refForGame({ Name: 'A', Enabled: true, TargetDenyList: ['Game'] })).toBe(false)
    expect(refForGame({ Name: 'A', Enabled: true, PlatformAllowList: ['Mac'] })).toBe(false)
    expect(refForGame({ Name: 'A', Enabled: true, PlatformDenyList: ['Win64'] })).toBe(false)
    expect(hasGameModules(DESCS.Cargo)).toBe(false)
    expect(hasGameModules(DESCS.PythonScriptPlugin)).toBe(true)
    expect(hasGameModules({ Modules: [{ Name: 'X', Type: 'Runtime', TargetAllowList: ['Editor'] }] })).toBe(false)
  })
})

describe('checkPlugins (oyunun açılış denetimi)', () => {
  const all = ['PythonScriptPlugin', 'EditorToolset', 'UMGToolSet', 'Cargo', 'UVEditor', 'LevelSequenceNavigatorBridge', 'Paper2D']

  it('UE 5.8 Toolset + Cargo zincirlerini bulur; işaretli / isteğe bağlı bağımlılıklar sorun değil', () => {
    const project = {
      Plugins: [
        { Name: 'PythonScriptPlugin', Enabled: true },
        { Name: 'EditorToolset', Enabled: true },
        { Name: 'UMGToolSet', Enabled: true }
      ]
    }
    const issues = checkPlugins(project, staged(all))
    expect(issues.map((i) => `${i.chain.join('>')}|${i.missing}|${i.source}|${i.editorOnly}`).sort()).toEqual([
      'Cargo>USDImporter|USDImporter|default|true',
      'EditorToolset>ToolsetRegistry|ToolsetRegistry|project|true',
      'UMGToolSet>ToolsetRegistry|ToolsetRegistry|project|true'
    ])
    const msg = pluginIssuesMessage(issues)
    expect(msg).toContain('Cargo')
    expect(msg).toMatch(/\.uproject/)
  })

  it('editörle sınırlanmış eklentiler (düzeltilmiş .uproject) sorun çıkarmaz', () => {
    const project = {
      Plugins: [
        { Name: 'PythonScriptPlugin', Enabled: true },
        { Name: 'EditorToolset', Enabled: true, TargetAllowList: ['Editor'] },
        { Name: 'UMGToolSet', Enabled: true, TargetAllowList: ['Editor'] },
        { Name: 'Cargo', Enabled: true, TargetAllowList: ['Editor'] }
      ]
    }
    // düzeltmeden sonra UBT onları pakete koymaz
    expect(checkPlugins(project, staged(['PythonScriptPlugin', 'UVEditor', 'LevelSequenceNavigatorBridge', 'Paper2D']))).toEqual([])
  })

  it('oyunda modülü olan eklentinin eksik bağımlılığı düzeltilemez sayılır; DisableEnginePluginsByDefault varsayılanları kapatır', () => {
    const s = staged(['RuntimeThing', 'Paper2D'])
    const [i] = checkPlugins({ Plugins: [] }, s)
    expect(i).toMatchObject({ plugin: 'RuntimeThing', missing: 'MissingRuntimeDep', editorOnly: false })
    expect(pluginIssuesMessage([i])).toMatch(/RuntimeThing/)
    expect(checkPlugins({ Plugins: [], DisableEnginePluginsByDefault: true }, s)).toEqual([])
    // .uproject'te kapatılmış varsayılan eklenti kök değildir
    expect(checkPlugins({ Plugins: [{ Name: 'RuntimeThing', Enabled: false }] }, s)).toEqual([])
  })

  it('.uproject’te açık ama pakette olmayan eklenti: tanımı bulunursa düzeltilebilir', () => {
    const [i] = checkPlugins({ Plugins: [{ Name: 'EditorToolset', Enabled: true }] }, staged(['Paper2D']), { lookup: (n) => DESCS[n] })
    expect(i).toMatchObject({ plugin: 'EditorToolset', missing: 'EditorToolset', editorOnly: true })
  })
})

describe('makbuzla denetim', () => {
  it('Binaries/Win64/*.target içindeki .uplugin’ler paket listesidir; .uproject makbuzdan yeniyse bilinmiyor', () => {
    const eng = path.join(tmp, 'Engine')
    const proj = path.join(tmp, 'Game')
    for (const n of ['EditorToolset', 'Paper2D']) {
      fs.mkdirSync(path.join(eng, 'Plugins', n), { recursive: true })
      fs.writeFileSync(path.join(eng, 'Plugins', n, `${n}.uplugin`), JSON.stringify(DESCS[n]))
    }
    fs.mkdirSync(path.join(proj, 'Binaries', 'Win64'), { recursive: true })
    const uproject = path.join(proj, 'Game.uproject')
    fs.writeFileSync(uproject, JSON.stringify({ FileVersion: 3, Plugins: [{ Name: 'EditorToolset', Enabled: true }] }))
    const receipt = path.join(proj, 'Binaries', 'Win64', 'Game.target')
    fs.writeFileSync(path.join(proj, 'Binaries', 'Win64', 'GameEditor.target'), JSON.stringify({ TargetType: 'Editor', RuntimeDependencies: [] }))
    fs.writeFileSync(
      receipt,
      JSON.stringify({
        TargetType: 'Game',
        RuntimeDependencies: [
          { Path: '$(EngineDir)/Plugins/EditorToolset/EditorToolset.uplugin', Type: 'UFS' },
          { Path: '$(EngineDir)/Plugins/Paper2D/Paper2D.uplugin', Type: 'UFS' },
          { Path: '$(EngineDir)/Binaries/Win64/x.dll', Type: 'NonUFS' }
        ]
      })
    )
    const later = new Date(Date.now() + 5000)
    fs.utimesSync(receipt, later, later)
    const res = stagedPluginIssues(uproject, eng)
    expect(res?.source).toBe('receipt')
    const issues = res?.issues
    expect(issues?.map((i) => `${i.plugin}>${i.missing}`)).toEqual(['EditorToolset>ToolsetRegistry'])
    // .uproject sonradan değişti (ör. düzeltildi): eski makbuz geçersiz
    const later2 = new Date(Date.now() + 10000)
    fs.utimesSync(uproject, later2, later2)
    expect(stagedPluginIssues(uproject, eng)).toBeUndefined()
    // derleme sırasında: since'ten yeni makbuz şart
    expect(stagedPluginIssues(uproject, eng, { since: Date.now() + 60_000 })).toBeUndefined()
    expect(stagedPluginIssues(uproject, eng, { since: 0 })?.issues.length).toBe(1)
  })

  it('yalnızca Blueprint proje: UBT çalışmaz, sahneleme manifest’i (tanımlar içinde) kullanılır ve makbuzdan önce gelir', () => {
    const proj = path.join(tmp, 'Bp')
    fs.mkdirSync(proj, { recursive: true })
    const uproject = path.join(proj, 'Bp.uproject')
    fs.writeFileSync(
      uproject,
      JSON.stringify({
        FileVersion: 3,
        Plugins: [
          { Name: 'EditorToolset', Enabled: true },
          { Name: 'UMGToolSet', Enabled: true }
        ]
      })
    )
    const old = new Date(Date.now() - 60_000)
    fs.utimesSync(uproject, old, old)
    const mf = manifestFile(uproject)
    fs.mkdirSync(path.dirname(mf), { recursive: true })
    fs.writeFileSync(
      mf,
      JSON.stringify({
        Contents: ['EditorToolset', 'UMGToolSet', 'Cargo', 'Paper2D', 'UVEditor'].map((n) => ({ File: `../../../Engine/Plugins/X/${n}/${n}.uplugin`, Descriptor: DESCS[n] }))
      })
    )
    const res = stagedPluginIssues(uproject, path.join(tmp, 'NoEngine'))
    expect(res?.source).toBe('manifest')
    expect(res?.issues.map((i) => `${i.plugin}>${i.missing}`).sort()).toEqual(['Cargo>USDImporter', 'EditorToolset>ToolsetRegistry', 'UMGToolSet>ToolsetRegistry'])
    // yalnızca makbuz istenirse manifest okunmaz
    expect(stagedPluginIssues(uproject, path.join(tmp, 'NoEngine'), { only: 'receipt' })).toBeUndefined()
  })

  it('oyunun hata satırından zincir (liste bulunamazsa)', () => {
    const msg =
      "Unable to load plugin 'Cargo'. It was requested by .uplugin files that are enabled by default, but it has a dependency that is missing on disk. The missing dependency is USDImporter (ReferenceChain: Cargo -> USDImporter)."
    const eng = path.join(tmp, 'Eng2')
    fs.mkdirSync(path.join(eng, 'Plugins', 'Marketplace', 'Cargo'), { recursive: true })
    fs.writeFileSync(path.join(eng, 'Plugins', 'Marketplace', 'Cargo', 'Cargo.uplugin'), JSON.stringify(DESCS.Cargo))
    expect(issueFromGameError(msg, path.join(tmp, 'Bp', 'Bp.uproject'), eng)).toEqual({ plugin: 'Cargo', missing: 'USDImporter', chain: ['Cargo', 'USDImporter'], source: 'default', editorOnly: true })
    expect(issueFromGameError('Fatal error: something else', 'x', eng)).toBeUndefined()
  })
})

describe('restrictPluginsToEditor', () => {
  it('sekme ve CRLF korunur, yedek alınır, var olan girdi güncellenir, yoksa eklenir; ikinci kez değişmez', () => {
    const f = path.join(tmp, 'P.uproject')
    const src = '{\r\n\t"FileVersion": 3,\r\n\t"Plugins": [\r\n\t\t{\r\n\t\t\t"Name": "EditorToolset",\r\n\t\t\t"Enabled": true\r\n\t\t}\r\n\t]\r\n}'
    fs.writeFileSync(f, src)
    const r = restrictPluginsToEditor(f, ['EditorToolset', 'Cargo'], new Date('2026-11-23T10:11:12Z'))
    expect(r.changed).toEqual(['EditorToolset', 'Cargo'])
    expect(r.backup).toBe(`${f}.20261123-101112.bak`)
    expect(fs.readFileSync(r.backup, 'utf8')).toBe(src)
    const out = fs.readFileSync(f, 'utf8')
    expect(out).toContain('\r\n\t"Plugins"')
    expect(out).not.toMatch(/[^\r]\n/)
    const j = JSON.parse(out)
    expect(j.Plugins).toEqual([
      { Name: 'EditorToolset', Enabled: true, TargetAllowList: ['Editor'] },
      { Name: 'Cargo', Enabled: true, TargetAllowList: ['Editor'] }
    ])
    expect(restrictPluginsToEditor(f, ['EditorToolset', 'Cargo'])).toEqual({ changed: [], backup: '' })
  })
})

describe('açılış denemesi günlüğü', () => {
  const crash = [
    '[2026.11.22-15.12.01:001][  0]LogAssetRegistry: Premade AssetRegistry loaded',
    'LogWindows: Error: === Critical error: ===',
    'LogWindows: Error: ',
    'LogWindows: Error: Fatal error: [File:D:\\build\\++UE5\\Sync\\Engine\\Source\\Runtime\\Projects\\Private\\PluginManager.cpp] [Line: 2353] ',
    "LogWindows: Error: Unable to load plugin 'Cargo'. It was requested by .uplugin files that are enabled by default, but it has a dependency that is missing on disk.",
    'LogWindows: Error: \tThe missing dependency is USDImporter (ReferenceChain: Cargo -> USDImporter).',
    'LogWindows: Error: \tAborting.'
  ].join('\r\n')

  it('eksik eklenti satırını ve nedenini okur', () => {
    const f = fatalOf(crash)!
    expect(f).toContain("Unable to load plugin 'Cargo'")
    expect(f).toContain('USDImporter')
    expect(fatalOf('LogWindows: Error: Fatal error: [File:x.cpp] [Line: 1]\nLogWindows: Error: Something broke')).toBe('Fatal error: [File:x.cpp] [Line: 1] Something broke')
    expect(fatalOf('LogInit: ok')).toBeUndefined()
  })

  it('yüklenen haritayı ve oyun modunu okur', () => {
    const ok = [
      '[2026.11.22-15.20.17:729][  0]LogLoad: LoadMap: /Game/Slice/Maps/L_AF_Slice?Name=Player',
      "[2026.11.22-15.20.17:743][  0]LogLoad: Game class is 'BP_AF_GameMode_C'",
      '[2026.11.22-15.20.17:748][  0]LogGlobalStatus: UEngine::LoadMap Load map complete /Game/Slice/Maps/L_AF_Slice'
    ].join('\n')
    expect(loadedOf(ok)).toEqual({ map: '/Game/Slice/Maps/L_AF_Slice', gameMode: 'BP_AF_GameMode_C', complete: true })
    expect(loadedOf('LogLoad: LoadMap: /Game/X').complete).toBe(false)
  })
})
