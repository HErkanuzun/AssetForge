// SPDX-License-Identifier: AGPL-3.0-only
// Oyun derlemesi: BuildCookRun satırı, tırnaklama, UAT aşamaları, Steam / itch betikleri; motor ve hedef bulma;
// sahte RunUAT.bat ile uçtan uca (aşamalar, oyun klasörü, ZIP, betikler, BUILD_INFO) ve iptal (süreç ağacı)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

vi.mock('../src/main/integrations/ue', () => ({ runInUe: vi.fn(async () => Promise.reject(new Error('Unreal bağlı değil'))) }))

import { buildCookRunArgs, cleanVersion, isErrorLine, itchUploadBat, quoteArg, stageOfLine, steamAppBuildVdf, steamUploadBat, type BuildStage } from '../src/shared/build'
import { buildFolder, cancelBuild, detectTarget, launcherEngines, projectVersionOf, resolveEngineDir, runBuild, ueProjectInfo } from '../src/main/release/build'
import { defaultProject } from '../src/shared/templates'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-build-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const win = process.platform === 'win32'

function fakeProject(name: string, opts: { assoc?: string; source?: string; version?: string } = {}) {
  const d = path.join(tmp, name)
  fs.mkdirSync(path.join(d, 'Config'), { recursive: true })
  const up = path.join(d, `${name}.uproject`)
  fs.writeFileSync(up, '\uFEFF' + JSON.stringify({ FileVersion: 3, EngineAssociation: opts.assoc ?? '5.8' }))
  if (opts.version) fs.writeFileSync(path.join(d, 'Config', 'DefaultGame.ini'), `[/Script/EngineSettings.GeneralProjectSettings]\nProjectID=X\nProjectVersion=${opts.version}\n`)
  if (opts.source) {
    fs.mkdirSync(path.join(d, 'Source'), { recursive: true })
    fs.writeFileSync(path.join(d, 'Source', `${opts.source}.Target.cs`), 'public class X : TargetRules { public X(TargetInfo t) : base(t) { Type = TargetType.Game; } }')
    fs.writeFileSync(path.join(d, 'Source', `${opts.source}Editor.Target.cs`), 'Type = TargetType.Editor;')
  }
  return up
}

/** Sahte motor: RunUAT.bat aşama satırlarını basar, arşiv klasörüne exe + pak yazar (ya da bekler) */
function fakeEngine(name: string, archive: string, mode: 'ok' | 'fail' | 'slow' | 'plugin', uproject?: string) {
  const eng = path.join(tmp, name, 'Engine')
  const bat = path.join(eng, 'Build', 'BatchFiles')
  fs.mkdirSync(bat, { recursive: true })
  const w = path.join(archive, 'Windows')
  const L = ['@echo off', 'echo Parsing command line: %*', 'echo ********** BUILD COMMAND STARTED **********']
  if (mode === 'plugin' && uproject) {
    // UBT'nin hedef makbuzu: EditorToolset pakette, bağımlılığı ToolsetRegistry yok (UE 5.8)
    const pl = path.join(eng, 'Plugins', 'Experimental', 'EditorToolset')
    fs.mkdirSync(pl, { recursive: true })
    fs.writeFileSync(
      path.join(pl, 'EditorToolset.uplugin'),
      JSON.stringify({ EditorOnly: true, Modules: [{ Name: 'EditorToolset', Type: 'Editor', TargetAllowList: ['Editor'] }], Plugins: [{ Name: 'ToolsetRegistry', Enabled: true }] })
    )
    const tpl = path.join(eng, 'receipt.json')
    fs.writeFileSync(tpl, JSON.stringify({ TargetType: 'Game', RuntimeDependencies: [{ Path: '$(EngineDir)/Plugins/Experimental/EditorToolset/EditorToolset.uplugin', Type: 'UFS' }] }))
    const bin = path.join(path.dirname(uproject), 'Binaries', 'Win64')
    // "type" yeni dosya yazar (copy eski zaman damgasını korur)
    L.push(`mkdir "${bin}" 2>nul`, `type "${tpl}" > "${bin}\\${path.basename(uproject, '.uproject')}.target"`)
  }
  L.push('echo ********** COOK COMMAND STARTED **********')
  if (mode === 'slow' || mode === 'plugin') L.push('ping -n 60 127.0.0.1 >nul')
  if (mode === 'fail') L.push('echo LogCook: Error: Missing package /Game/Broken', 'echo BUILD FAILED', 'echo AutomationTool exiting with ExitCode=25 (Error_UnknownCookFailure)', 'exit /b 25')
  L.push(
    'echo ********** STAGE COMMAND STARTED **********',
    `mkdir "${w}\\Oyun\\Content\\Paks"`,
    `echo exe> "${w}\\Oyun.exe"`,
    `echo pak> "${w}\\Oyun\\Content\\Paks\\Oyun-Windows.pak"`,
    'echo ********** ARCHIVE COMMAND STARTED **********',
    'echo BUILD SUCCESSFUL',
    'echo AutomationTool exiting with ExitCode=0 (Success)',
    'exit /b 0'
  )
  fs.writeFileSync(path.join(bat, 'RunUAT.bat'), L.join('\r\n') + '\r\n')
  return eng
}

describe('BuildCookRun komutu', () => {
  const t = { uproject: 'C:/Users/u/Documents/Unreal Projects/Kırılma_Proto/KirilmaProto.uproject', engineDir: 'C:/Program Files/Epic Games/UE_5.8/Engine/', blueprintOnly: true }
  it('yalnızca Blueprint, Shipping', () => {
    const a = buildCookRunArgs(t, { config: 'Shipping', version: '1.0.0', clean: false, zip: true }, 'D:/out/Game')
    expect(a[0]).toBe('BuildCookRun')
    expect(a).toContain('-project=C:\\Users\\u\\Documents\\Unreal Projects\\Kırılma_Proto\\KirilmaProto.uproject')
    expect(a).toContain('-unrealexe=C:\\Program Files\\Epic Games\\UE_5.8\\Engine\\Binaries\\Win64\\UnrealEditor-Cmd.exe')
    expect(a).toContain('-archivedirectory=D:\\out\\Game')
    for (const f of ['-cook', '-stage', '-pak', '-iostore', '-archive', '-prereqs', '-clientconfig=Shipping', '-nocompile', '-nocompileuat', '-nodebuginfo']) expect(a).toContain(f)
    expect(a.some((x) => x.startsWith('-target='))).toBe(false)
    expect(a).not.toContain('-clean')
  })
  it('C++ hedef, Development, temiz', () => {
    const a = buildCookRunArgs({ ...t, blueprintOnly: false, gameTarget: 'Kirilma' }, { config: 'Development', version: '1', clean: true, zip: false }, 'D:/o')
    expect(a).toContain('-target=Kirilma')
    expect(a).toContain('-clean')
    expect(a).not.toContain('-nocompile')
    expect(a).not.toContain('-nodebuginfo')
  })
  it('tırnaklama', () => {
    expect(quoteArg('-cook')).toBe('-cook')
    expect(quoteArg('-project=C:\\a b\\x.uproject')).toBe('-project="C:\\a b\\x.uproject"')
    expect(quoteArg('C:\\a b\\RunUAT.bat')).toBe('"C:\\a b\\RunUAT.bat"')
    expect(quoteArg('-x=a"b c')).toBe('-x="ab c"')
  })
  it('UAT aşamaları ve hata satırları', () => {
    expect(stageOfLine('********** COOK COMMAND STARTED **********')).toBe('cook')
    expect(stageOfLine('********** STAGE COMMAND STARTED **********')).toBe('stage')
    expect(stageOfLine('BUILD SUCCESSFUL')).toBe('done')
    expect(stageOfLine('AutomationTool exiting with ExitCode=25 (Error_UnknownCookFailure)')).toBe('failed')
    expect(stageOfLine('LogCook: Display: Cooked packages 120')).toBeNull()
    expect(isErrorLine('LogCook: Error: Missing package')).toBe(true)
    expect(isErrorLine('Warning/Error Summary (Unique only)')).toBe(false)
    expect(isErrorLine('Success - 0 error(s), 3 warning(s)')).toBe(false)
    expect(isErrorLine("Unable to find required SDK version 'MainVersion' for platform LinuxArm64. Check your SDK.json files")).toBe(false)
    expect(isErrorLine('Unable to find package /Game/Maps/Ana')).toBe(true)
  })
  it('Steam VDF ve betikler', () => {
    const v = steamAppBuildVdf({ appId: '480', depotId: '481', contentRoot: 'D:\\b\\Game\\Windows', buildOutput: 'D:\\b\\steam\\output', desc: 'Oyun "1.0"', branch: 'beta', exclude: ['*.pdb'] })
    expect(v).toContain('"AppID" "480"')
    expect(v).toContain('"ContentRoot" "D:\\\\b\\\\Game\\\\Windows"')
    expect(v).toContain('"SetLive" "beta"')
    expect(v).toContain('"FileExclusion" "*.pdb"')
    expect(v).toContain('"Desc" "Oyun 1.0"')
    expect(steamAppBuildVdf({ appId: '1', depotId: '2', contentRoot: 'c', buildOutput: 'o', desc: 'd', branch: 'default' })).toContain('"SetLive" ""')
    expect(steamUploadBat('D:/b/steam/app_build_480.vdf')).toContain('+run_app_build "D:\\b\\steam\\app_build_480.vdf" +quit')
    expect(itchUploadBat({ dir: 'D:/b/Game/Windows', target: 'ben/oyun & del', version: '1.0 x' })).toContain('push "D:\\b\\Game\\Windows" ben/oyundel:windows --userversion 1.0x')
    expect(cleanVersion('')).toBe('1.0.0')
    expect(cleanVersion(' 0.3.1-beta ')).toBe('0.3.1-beta')
  })
})

describe('proje ve motor', () => {
  it('Blueprint / C++ hedefi ve ProjectVersion', () => {
    const bp = fakeProject('BpOnly', { version: '0.4.2' })
    expect(detectTarget(bp)).toEqual({ blueprintOnly: true })
    expect(projectVersionOf(bp)).toBe('0.4.2')
    const cpp = fakeProject('Cpp', { source: 'Kirilma' })
    expect(detectTarget(cpp)).toEqual({ blueprintOnly: false, gameTarget: 'Kirilma' })
    expect(projectVersionOf(cpp)).toBeUndefined()
  })
  it('Epic Launcher kayıtları', () => {
    const dat = path.join(tmp, 'LauncherInstalled.dat')
    fs.writeFileSync(
      dat,
      JSON.stringify({
        InstallationList: [
          { AppName: 'UE_5.8', InstallLocation: 'C:\\UE_5.8', AppVersion: '5.8.4' },
          { AppName: 'Fortnite', InstallLocation: 'x', AppVersion: '1' }
        ]
      })
    )
    expect(launcherEngines(dat)).toEqual([{ appName: 'UE_5.8', location: 'C:\\UE_5.8', version: '5.8.4' }])
    expect(launcherEngines(path.join(tmp, 'yok.dat'))).toEqual([])
  })
  it('bulunamayan motor anlaşılır hata verir', async () => {
    await expect(resolveEngineDir(fakeProject('Eski', { assoc: '4.2' }))).rejects.toThrow(/Unreal Engine 4.2 kurulumu bulunamadı/)
  })
  it.skipIf(!fs.existsSync('C:\\Program Files\\Epic Games\\UE_5.8\\Engine\\Build\\BatchFiles\\RunUAT.bat'))('bu bilgisayardaki UE 5.8', async () => {
    expect(await resolveEngineDir(fakeProject('Yerel'))).toMatch(/UE_5\.8[\\/]Engine$/)
  })
  it('editör kapalı + proje yok → hata; motor elle verilebilir', async () => {
    await expect(ueProjectInfo({})).rejects.toThrow(/Unreal projesi seçilmedi/)
    const i = await ueProjectInfo({ uproject: fakeProject('Elle'), engineDir: 'D:/Motor/Engine' })
    expect(i).toMatchObject({ via: 'file', blueprintOnly: true, dirty: [] })
    expect(i.engineDir).toBe(path.resolve('D:/Motor/Engine'))
  })
})

describe.skipIf(!win)('derleme (sahte RunUAT)', () => {
  const project = defaultProject('Derleme Testi')
  project.bible.projectName = 'Kırılma Oyunu'

  it('başarılı: aşamalar, oyun klasörü, ZIP, Steam / itch betikleri, BUILD_INFO', async () => {
    const pdir = path.join(tmp, 'af-ok')
    const out = path.join(pdir, 'release', 'builds', buildFolder(project, '0.9.0', 'Shipping'))
    const engineDir = fakeEngine('EngOk', path.join(out, 'Game'), 'ok')
    const stages: BuildStage[] = []
    const lines: string[] = []
    const r = await runBuild(
      project,
      pdir,
      { uproject: fakeProject('OkProj', { version: '0.9.0' }), engineDir, steamAppId: '480', steamDepotId: '481', itchTarget: 'ben/oyun' },
      { config: 'Shipping', version: '', clean: false, zip: true, launchTest: false },
      (l) => lines.push(l),
      (s) => stages.push(s)
    )
    expect(r.ok).toBe(true)
    expect(r.launch).toBeUndefined()
    expect(path.basename(r.dir)).toBe('KirilmaOyunu_0.9.0_Shipping')
    expect(stages).toEqual(['prepare', 'build', 'cook', 'stage', 'archive', 'done'])
    expect(r.exe).toBe('Oyun.exe')
    expect(r.files).toBe(2)
    expect(lines.some((l) => l.includes('-nocompile') && l.includes('-clientconfig=Shipping'))).toBe(true)
    const zip = fs.readFileSync(r.zip!)
    expect(zip.readUInt32LE(0)).toBe(0x04034b50)
    expect(zip.includes(Buffer.from('Oyun.exe'))).toBe(true)
    expect(fs.readFileSync(r.steam!.vdf, 'utf8')).toContain('"FileExclusion" "*.pdb"')
    expect(fs.readFileSync(r.itch!.bat, 'utf8')).toContain('ben/oyun:windows --userversion 0.9.0')
    const info = fs.readFileSync(path.join(r.dir, 'BUILD_INFO.md'), 'utf8')
    expect(info).toContain('Başlatılacak dosya: `Oyun.exe`')
    expect(fs.readFileSync(r.log, 'utf8')).toContain('COOK COMMAND STARTED')
  }, 60000)

  it('başarısız: çıkış kodu, hata satırları, betik yok', async () => {
    const pdir = path.join(tmp, 'af-fail')
    const out = path.join(pdir, 'release', 'builds', buildFolder(project, '1.0.0', 'Development'))
    const engineDir = fakeEngine('EngFail', path.join(out, 'Game'), 'fail')
    const stages: BuildStage[] = []
    const r = await runBuild(
      project,
      pdir,
      { uproject: fakeProject('FailProj'), engineDir, steamAppId: '480', steamDepotId: '481' },
      { config: 'Development', version: '', clean: false, zip: true },
      () => undefined,
      (s) => stages.push(s)
    )
    expect(r.ok).toBe(false)
    expect(stages.at(-1)).toBe('failed')
    expect(r.errors.some((e) => e.includes('Missing package'))).toBe(true)
    expect(r.warnings.join(' ')).toMatch(/çıkış kodu 25/)
    expect(r.steam).toBeUndefined()
    expect(r.zip).toBeUndefined()
  }, 60000)

  it('açılış denemesi: açılmayan oyun derlemeyi başarısız yapar, ZIP / betik yazılmaz', async () => {
    const pdir = path.join(tmp, 'af-launch')
    const out = path.join(pdir, 'release', 'builds', buildFolder(project, '1.0.0', 'Development'))
    const engineDir = fakeEngine('EngLaunch', path.join(out, 'Game'), 'ok')
    const stages: BuildStage[] = []
    const r = await runBuild(
      project,
      pdir,
      { uproject: fakeProject('LaunchProj'), engineDir, itchTarget: 'ben/oyun' },
      { config: 'Development', version: '', clean: false, zip: true },
      () => undefined,
      (s) => stages.push(s)
    )
    expect(stages).toContain('launch')
    expect(stages.at(-1)).toBe('failed')
    expect(r.ok).toBe(false)
    expect(r.launch?.ok).toBe(false)
    expect(r.errors[0]).toMatch(/Paketli oyun açılmıyor/)
    expect(r.zip).toBeUndefined()
    expect(r.itch).toBeUndefined()
  }, 60000)

  it('eklenti denetimi: makbuz pişirmeden önce okunur, derleme durur; sonraki derleme hiç başlamaz', async () => {
    const pdir = path.join(tmp, 'af-plugin')
    const out = path.join(pdir, 'release', 'builds', buildFolder(project, '1.0.0', 'Development'))
    const up = fakeProject('PluginProj')
    fs.writeFileSync(up, JSON.stringify({ FileVersion: 3, EngineAssociation: '5.8', Plugins: [{ Name: 'EditorToolset', Enabled: true }] }))
    const old = new Date(Date.now() - 60_000)
    fs.utimesSync(up, old, old)
    const engineDir = fakeEngine('EngPlugin', path.join(out, 'Game'), 'plugin', up)
    const t0 = Date.now()
    const stages: BuildStage[] = []
    const r = await runBuild(
      project,
      pdir,
      { uproject: up, engineDir },
      { config: 'Development', version: '', clean: false, zip: false },
      () => undefined,
      (s) => stages.push(s)
    )
    expect(Date.now() - t0).toBeLessThan(30000)
    expect(r.ok).toBe(false)
    expect(stages).toContain('cook')
    expect(stages).not.toContain('stage')
    expect(r.pluginIssues).toEqual([{ plugin: 'EditorToolset', missing: 'ToolsetRegistry', chain: ['EditorToolset', 'ToolsetRegistry'], source: 'project', editorOnly: true }])
    expect(r.errors[0]).toMatch(/EditorToolset → ToolsetRegistry/)
    expect(r.errors[0]).toMatch(/uproject/)
    // makbuz .uproject'ten yeni: ikinci derleme RunUAT'ı hiç çalıştırmaz
    const stages2: BuildStage[] = []
    const r2 = await runBuild(
      project,
      pdir,
      { uproject: up, engineDir },
      { config: 'Development', version: '', clean: false, zip: false },
      () => undefined,
      (s) => stages2.push(s)
    )
    expect(stages2).toEqual(['failed'])
    expect(r2.pluginIssues?.[0].plugin).toBe('EditorToolset')
  }, 60000)

  it('iptal: süreç ağacı kapanır, ikinci derleme reddedilir', async () => {
    const pdir = path.join(tmp, 'af-cancel')
    const out = path.join(pdir, 'release', 'builds', buildFolder(project, '1.0.0', 'Shipping'))
    const engineDir = fakeEngine('EngSlow', path.join(out, 'Game'), 'slow')
    const t0 = Date.now()
    const p = runBuild(
      project,
      pdir,
      { uproject: fakeProject('SlowProj'), engineDir },
      { config: 'Shipping', version: '', clean: false, zip: false },
      () => undefined,
      (s) => s === 'cook' && setTimeout(() => cancelBuild(), 300)
    )
    await expect(
      runBuild(
        project,
        pdir,
        {},
        { config: 'Shipping', version: '', clean: false, zip: false },
        () => undefined,
        () => undefined
      )
    ).rejects.toThrow(/zaten sürüyor/)
    const r = await p
    expect(r.ok).toBe(false)
    expect(r.warnings).toContain('Derleme iptal edildi')
    expect(Date.now() - t0).toBeLessThan(30000)
    expect(cancelBuild()).toBe(false)
  }, 60000)
})
