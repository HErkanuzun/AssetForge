// SPDX-License-Identifier: AGPL-3.0-only
// Oyun derlemesi: Unreal projesini ve motorunu bulur, RunUAT BuildCookRun ile Win64 paketini çıkarır,
// derlemeyi ZIP'ler, Steam (SteamPipe) ve itch.io (butler) yükleme betiklerini yazar.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {
  buildCookRunArgs,
  cleanVersion,
  isErrorLine,
  isSteamId,
  itchUploadBat,
  quoteArg,
  stageOfLine,
  steamAppBuildVdf,
  steamUploadBat,
  type BuildOptions,
  type BuildResult,
  type BuildStage,
  type BuildTarget,
  type PluginIssue,
  type ReleaseSettings,
  type UeProjectInfo
} from '../../shared/build'
import { packFolderName } from '../../shared/pack'
import type { Project } from '../../shared/types'
import { runInUe } from '../integrations/ue'
import { launchTest } from './launchTest'
import { issueFromGameError, pluginIssuesMessage, stagedPluginIssues } from './uePlugins'
import { L } from '../../shared/i18n'

const LAUNCHER_DAT = 'C:\\ProgramData\\Epic\\UnrealEngineLauncher\\LauncherInstalled.dat'

export function readUproject(file: string): { EngineAssociation?: string; Modules?: { Name: string }[] } {
  if (!fs.existsSync(file)) throw new Error(L(`.uproject bulunamadı: ${file}`, `.uproject not found: ${file}`, `未找到 .uproject 文件：${file}`))
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}

/** Epic Launcher kurulumları: AppName (UE_5.8) → klasör */
export function launcherEngines(datFile = LAUNCHER_DAT): { appName: string; location: string; version: string }[] {
  try {
    const j = JSON.parse(fs.readFileSync(datFile, 'utf8')) as { InstallationList?: { AppName: string; InstallLocation: string; AppVersion: string }[] }
    return (j.InstallationList ?? []).filter((i) => /^UE_\d/.test(i.AppName)).map((i) => ({ appName: i.AppName, location: i.InstallLocation, version: i.AppVersion }))
  } catch {
    return []
  }
}

function regQuery(key: string, value: string): Promise<string | undefined> {
  return new Promise((resolve) =>
    execFile('reg', ['query', key, '/v', value], { windowsHide: true }, (err, out) => {
      if (err) return resolve(undefined)
      const m = new RegExp(`${value.replace(/[{}]/g, '\\$&')}\\s+REG_SZ\\s+(.+)`, 'i').exec(out)
      resolve(m?.[1].trim())
    })
  )
}

/** EngineAssociation → motor kök klasörü (…/UE_5.8 ya da kaynak derleme kökü); Engine alt klasörünü döndürür */
export async function resolveEngineDir(uproject: string): Promise<string> {
  const assoc = (readUproject(uproject).EngineAssociation ?? '').trim()
  let root: string | undefined
  if (/^\d+\.\d+/.test(assoc)) {
    const want = `UE_${assoc.split('.').slice(0, 2).join('.')}`
    root = launcherEngines().find((e) => e.appName === want)?.location
    if (!root) {
      const guess = `C:\\Program Files\\Epic Games\\${want}`
      if (fs.existsSync(guess)) root = guess
    }
  } else if (assoc) root = await regQuery('HKCU\\SOFTWARE\\Epic Games\\Unreal Engine\\Builds', assoc)
  if (!root)
    throw new Error(
      L(
        `Unreal Engine ${assoc || '(ilişkisiz)'} kurulumu bulunamadı. Projeyi Unreal editöründe açın ya da “Motor klasörü”ne motorun yolunu yazın.`,
        `The Unreal Engine ${assoc || '(unassociated)'} install was not found. Open the project in the Unreal editor, or enter the engine path in “Engine folder”.`,
        `未找到 Unreal Engine ${assoc || '(未关联)'} 的安装。请在 Unreal 编辑器中打开项目，或在“引擎文件夹”中输入引擎路径。`
      )
    )
  return path.join(root, 'Engine')
}

/** Source/*.Target.cs: oyun hedefi; yoksa yalnızca Blueprint */
export function detectTarget(uproject: string): { blueprintOnly: boolean; gameTarget?: string } {
  const src = path.join(path.dirname(uproject), 'Source')
  if (!fs.existsSync(src)) return { blueprintOnly: true }
  const targets = fs.readdirSync(src).filter((f) => f.endsWith('.Target.cs'))
  const game = targets.find((f) => /TargetType\.Game\b/.test(fs.readFileSync(path.join(src, f), 'utf8')))
  if (!targets.length) return { blueprintOnly: true }
  return { blueprintOnly: false, gameTarget: game?.replace(/\.Target\.cs$/, '') }
}

/** Config/DefaultGame.ini → ProjectVersion */
export function projectVersionOf(uproject: string): string | undefined {
  const ini = path.join(path.dirname(uproject), 'Config', 'DefaultGame.ini')
  if (!fs.existsSync(ini)) return undefined
  return /^\s*ProjectVersion\s*=\s*(.+)$/m.exec(fs.readFileSync(ini, 'utf8'))?.[1].trim()
}

/** Açık editördeki proje (bağlı değilse null) */
export async function editorProject(): Promise<{ uproject: string; engineDir: string; engineVersion: string; dirty: string[] } | null> {
  try {
    const r = await runInUe(
      [
        'import json, unreal',
        'P = unreal.Paths',
        'd = [str(p.get_name()) for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages()]',
        'print("FORGE_RESULT " + json.dumps({"uproject": P.convert_relative_path_to_full(P.get_project_file_path()), "engine": P.convert_relative_path_to_full(P.engine_dir()), "version": unreal.SystemLibrary.get_engine_version(), "dirty": d}))'
      ].join('\n'),
      30000
    )
    const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
    if (!line) return null
    const j = JSON.parse(line.slice(13)) as { uproject: string; engine: string; version: string; dirty: string[] }
    return { uproject: path.normalize(j.uproject), engineDir: path.normalize(j.engine), engineVersion: j.version, dirty: j.dirty }
  } catch {
    return null
  }
}

/** Derlenecek proje: ayarlı .uproject, yoksa açık editör */
export async function ueProjectInfo(rs: ReleaseSettings = {}): Promise<UeProjectInfo> {
  const ed = await editorProject()
  const file = rs.uproject?.trim() || ed?.uproject
  if (!file)
    throw new Error(
      L(
        'Unreal projesi seçilmedi: .uproject yolunu girin ya da projeyi editörde açın',
        'No Unreal project selected: enter the .uproject path or open the project in the editor',
        '未选择 Unreal 项目：请输入 .uproject 路径，或在编辑器中打开项目'
      )
    )
  const same = !!ed && path.resolve(ed.uproject).toLowerCase() === path.resolve(file).toLowerCase()
  const override = rs.engineDir?.trim()
  const engineDir = override ? path.resolve(override) : same ? ed.engineDir.replace(/[\\/]+$/, '') : await resolveEngineDir(file)
  return {
    uproject: path.resolve(file),
    engineDir,
    engineVersion: same ? ed.engineVersion : undefined,
    projectVersion: projectVersionOf(file),
    ...detectTarget(file),
    dirty: same ? ed.dirty : [],
    via: same ? 'editor' : 'file',
    pluginIssues: safePluginIssues(path.resolve(file), engineDir)
  }
}

/** Son derlemenin makbuzuyla eklenti denetimi (makbuz yoksa ya da .uproject daha yeniyse boş) */
function safePluginIssues(uproject: string, engineDir: string) {
  try {
    return stagedPluginIssues(uproject, engineDir)?.issues ?? []
  } catch {
    return []
  }
}

function walk(dir: string): { files: number; bytes: number } {
  let files = 0
  let bytes = 0
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      const s = walk(p)
      files += s.files
      bytes += s.bytes
    } else {
      files++
      bytes += fs.statSync(p).size
    }
  }
  return { files, bytes }
}

/** Windows'un tar.exe'si (bsdtar) ile ZIP: akışlı, büyük derlemelerde zip64 */
function tarZip(srcDir: string, outFile: string): Promise<void> {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  if (!fs.existsSync(tar)) return Promise.reject(new Error(L('tar.exe bulunamadı (Windows 10 1803+ gerekir)', 'tar.exe not found (needs Windows 10 1803+)', '未找到 tar.exe（需要 Windows 10 1803+）')))
  fs.rmSync(outFile, { force: true })
  const entries = fs.readdirSync(srcDir)
  return new Promise((resolve, reject) =>
    execFile(tar, ['-a', '-c', '-f', outFile, '-C', srcDir, ...entries], { windowsHide: true, maxBuffer: 1 << 24 }, (err, _o, se) => (err ? reject(new Error(`ZIP: ${se || err.message}`)) : resolve()))
  )
}

let running: { abort: () => void } | null = null

export function cancelBuild(): boolean {
  if (!running) return false
  running.abort()
  return true
}

export const buildRunning = () => !!running

export function buildFolder(project: Project, version: string, config: string): string {
  return `${packFolderName(project.bible.projectName || project.name)}_${version}_${config}`
}

export async function runBuild(project: Project, projectDir: string, rs: ReleaseSettings, o: BuildOptions, log: (line: string) => void, onStage: (s: BuildStage) => void): Promise<BuildResult> {
  if (running) throw new Error(L('Bir derleme zaten sürüyor', 'A build is already running', '已有构建正在运行'))
  if (process.platform !== 'win32') throw new Error(L('Oyun derlemesi şimdilik yalnızca Windows’ta', 'Game builds are Windows-only for now', '游戏构建目前仅支持 Windows'))
  let canceled = false
  let kill: (() => void) | null = null
  running = {
    abort: () => {
      canceled = true
      kill?.()
    }
  }
  try {
    return await buildInner(
      project,
      projectDir,
      rs,
      o,
      log,
      onStage,
      () => canceled,
      (k) => (kill = k)
    )
  } finally {
    running = null
  }
}

async function buildInner(
  project: Project,
  projectDir: string,
  rs: ReleaseSettings,
  o: BuildOptions,
  log: (line: string) => void,
  onStage: (s: BuildStage) => void,
  isCanceled: () => boolean,
  setKill: (k: () => void) => void
): Promise<BuildResult> {
  const t0 = Date.now()
  const info = await ueProjectInfo(rs)
  const version = cleanVersion(o.version || info.projectVersion)
  const dir = path.join(projectDir, 'release', 'builds', buildFolder(project, version, o.config))
  const archive = path.join(dir, 'Game')
  fs.rmSync(archive, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const uat = path.join(info.engineDir, 'Build', 'BatchFiles', 'RunUAT.bat')
  if (!fs.existsSync(uat)) throw new Error(L(`RunUAT.bat bulunamadı: ${uat}`, `RunUAT.bat not found: ${uat}`, `未找到 RunUAT.bat：${uat}`))
  const target: BuildTarget = { uproject: info.uproject, engineDir: info.engineDir, blueprintOnly: info.blueprintOnly, gameTarget: info.gameTarget }
  const args = buildCookRunArgs(target, { ...o, version }, archive)
  const command = `"${uat}" ${args.map(quoteArg).join(' ')}`
  const logFile = path.join(dir, 'build.log')
  const out = fs.createWriteStream(logFile, { encoding: 'utf8' })
  const warnings: string[] = []
  if (info.dirty.length)
    warnings.push(
      L(
        `Editörde kaydedilmemiş ${info.dirty.length} paket var; derleme diskteki hâli kullanır (${info.dirty.slice(0, 5).join(', ')}${info.dirty.length > 5 ? '…' : ''})`,
        `The editor has ${info.dirty.length} unsaved packages; the build uses the version on disk (${info.dirty.slice(0, 5).join(', ')}${info.dirty.length > 5 ? '…' : ''})`,
        `编辑器中有 ${info.dirty.length} 个未保存的资产包；构建将使用磁盘上的版本（${info.dirty.slice(0, 5).join(', ')}${info.dirty.length > 5 ? '…' : ''}）`
      )
    )
  const errors: string[] = []
  // Önceki derlemenin makbuzu paketli oyunun açılışta çökeceğini gösteriyorsa hiç pişirmeden dur
  if (info.pluginIssues.length && !o.ignorePluginIssues) {
    out.end()
    onStage('failed')
    return {
      ok: false,
      stage: 'failed',
      dir,
      gameDir: archive,
      files: 0,
      bytes: 0,
      seconds: 0,
      log: logFile,
      errors: [pluginIssuesMessage(info.pluginIssues)],
      warnings,
      command,
      pluginIssues: info.pluginIssues
    }
  }
  let stage: BuildStage = 'prepare'
  let killUat: (() => void) | null = null
  // Paketin eklenti listesi: UBT makbuzu pişirmeden önce (kendi hedefi derlenen projede), sahneleme manifest'i
  // sahnelemeden sonra (her projede). Paketli oyun açılışta çökecekse pak / arşivi beklemeden dur.
  let pluginStop: PluginIssue[] | null = null
  const checkStaged = (only: 'manifest' | 'receipt') => {
    if (o.ignorePluginIssues || pluginStop) return
    let issues: PluginIssue[] | undefined
    try {
      issues = stagedPluginIssues(info.uproject, info.engineDir, { since: t0 - 5000, only })?.issues
    } catch {
      return
    }
    if (!issues?.length) return
    pluginStop = issues
    emitLine(`[AssetForge] ${pluginIssuesMessage(issues).replace(/\n/g, ' ')}`)
    killUat?.()
  }
  const setStage = (s: BuildStage) => {
    // durdurulan derleme ilerlemez: süreç ağacı kapanırken gelen son satırlar sonraki aşamayı göstermesin
    if (s === stage || pluginStop || isCanceled()) return
    stage = s
    onStage(s)
    if (s === 'cook') checkStaged('receipt')
    if (s === 'package' || s === 'archive') checkStaged('manifest')
  }
  const emitLine = (l: string) => {
    out.write(l + '\n')
    log(l)
    const s = stageOfLine(l)
    if (s && s !== 'done' && s !== 'failed') setStage(s)
    if (isErrorLine(l)) {
      errors.push(l.slice(0, 400))
      if (errors.length > 40) errors.shift()
    }
  }
  emitLine(
    `[AssetForge] ${info.uproject} → ${archive} (${o.config}, ${version}${info.blueprintOnly ? L(', yalnızca Blueprint', ', Blueprint only', '，仅蓝图') : `, ${L('C++ hedef', 'C++ target', 'C++ 目标')} ${info.gameTarget ?? '?'}`})`
  )
  emitLine(`[AssetForge] ${command}`)
  onStage('prepare')
  if (isCanceled()) throw new Error(L('Derleme iptal edildi', 'Build canceled', '构建已取消'))
  const code = await new Promise<number>((resolve) => {
    const proc = spawn('cmd.exe', ['/d', '/s', '/c', `"${command}"`], { windowsVerbatimArguments: true, windowsHide: true, cwd: path.dirname(uat) })
    // cmd.exe'yi öldürmek UAT / cook alt süreçlerini bırakır; ağacın tamamı
    killUat = () => proc.pid && spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true })
    setKill(killUat)
    let pending = ''
    const onData = (d: Buffer) => {
      pending += d.toString('utf8')
      const lines = pending.split(/\r?\n/)
      pending = lines.pop() ?? ''
      for (const l of lines) if (l.trim()) emitLine(l.trimEnd())
    }
    proc.stdout.on('data', onData)
    proc.stderr.on('data', onData)
    proc.on('error', (e) => {
      emitLine(`[AssetForge] ${e.message}`)
      resolve(-1)
    })
    proc.on('close', (c) => {
      if (pending.trim()) emitLine(pending.trimEnd())
      resolve(c ?? -1)
    })
  })
  const canceled = isCanceled()
  const gameDir = fs.existsSync(path.join(archive, 'Windows')) ? path.join(archive, 'Windows') : archive
  // sahneleme son aşamaysa (ya da aşama satırı gelmediyse) liste şimdi denetlenir
  if (code === 0 && !isCanceled()) checkStaged('manifest')
  const stopped = pluginStop as PluginIssue[] | null
  const ok = !stopped && code === 0 && !canceled && fs.existsSync(gameDir) && fs.readdirSync(gameDir).some((f) => f.toLowerCase().endsWith('.exe'))
  const res: BuildResult = { ok, stage: ok ? 'done' : 'failed', dir, gameDir, files: 0, bytes: 0, seconds: 0, log: logFile, errors, warnings, command }
  if (stopped) {
    res.errors = [pluginIssuesMessage(stopped)]
    res.pluginIssues = stopped
  } else if (canceled) warnings.push(L('Derleme iptal edildi', 'Build canceled', '构建已取消'))
  else if (!ok) warnings.push(L(`RunUAT çıkış kodu ${code}; ayrıntı: build.log`, `RunUAT exit code ${code}; details: build.log`, `RunUAT 退出代码 ${code}；详情见 build.log`))
  if (ok) {
    res.exe = fs.readdirSync(gameDir).find((f) => f.toLowerCase().endsWith('.exe'))
    Object.assign(res, walk(gameDir))
    if (o.launchTest !== false && res.exe) {
      setStage('launch')
      emitLine(L('[AssetForge] Açılış denemesi (pencere ve ses yok)…', '[AssetForge] Launch test (no window, no sound)…', '[AssetForge] 启动测试（无窗口、无声音）…'))
      const t = await launchTest(gameDir, res.exe, { log: path.join(dir, 'launch-test.log'), shipping: o.config === 'Shipping' })
      res.launch = t
      if (t.ok)
        emitLine(
          t.map
            ? L(
                `[AssetForge] Oyun açıldı: ${t.map}${t.gameMode ? ` (${t.gameMode})` : ''}, ${t.seconds} sn`,
                `[AssetForge] The game started: ${t.map}${t.gameMode ? ` (${t.gameMode})` : ''}, ${t.seconds} s`,
                `[AssetForge] 游戏已启动：${t.map}${t.gameMode ? ` (${t.gameMode})` : ''}，${t.seconds} 秒`
              )
            : L(
                `[AssetForge] Oyun ${t.seconds} sn çökmeden açık kaldı (Shipping günlük yazmaz)`,
                `[AssetForge] The game stayed up for ${t.seconds} s (Shipping writes no log)`,
                `[AssetForge] 游戏保持了 ${t.seconds} 秒未崩溃（Shipping 版本不写日志）`
              )
        )
      else {
        emitLine(`[AssetForge] ${t.error}`)
        res.ok = false
        res.stage = 'failed'
        res.errors = [L(`Paketli oyun açılmıyor: ${t.error}`, `The packaged game does not start: ${t.error}`, `打包后的游戏无法启动：${t.error}`), ...errors.slice(-5)]
        const issues = (() => {
          try {
            const staged = stagedPluginIssues(info.uproject, info.engineDir, { since: t0 - 5000 })?.issues
            if (staged?.length) return staged
            const one = t.error ? issueFromGameError(t.error, info.uproject, info.engineDir) : undefined
            return one ? [one] : undefined
          } catch {
            return undefined
          }
        })()
        if (issues?.length) {
          res.pluginIssues = issues
          res.errors.unshift(pluginIssuesMessage(issues))
        }
      }
    }
  }
  if (res.ok) {
    const name = path.basename(dir)
    if (o.zip) {
      emitLine(L('[AssetForge] ZIP hazırlanıyor…', '[AssetForge] Making the ZIP…', '[AssetForge] 正在生成 ZIP…'))
      res.zip = path.join(dir, `${name}_Win64.zip`)
      try {
        await tarZip(gameDir, res.zip)
      } catch (e) {
        warnings.push((e as Error).message)
        res.zip = undefined
      }
    }
    if (isSteamId(rs.steamAppId) && isSteamId(rs.steamDepotId)) {
      const sd = path.join(dir, 'steam')
      fs.mkdirSync(path.join(sd, 'output'), { recursive: true })
      const vdf = path.join(sd, `app_build_${rs.steamAppId}.vdf`)
      const exclude = o.config === 'Shipping' ? ['*.pdb'] : []
      fs.writeFileSync(
        vdf,
        steamAppBuildVdf({
          appId: rs.steamAppId!,
          depotId: rs.steamDepotId!,
          contentRoot: gameDir,
          buildOutput: path.join(sd, 'output'),
          desc: `${project.bible.projectName || project.name} ${version} (${o.config})`,
          branch: rs.steamBranch,
          exclude
        })
      )
      const bat = path.join(sd, 'upload_steam.bat')
      fs.writeFileSync(bat, steamUploadBat(vdf))
      res.steam = { vdf, bat }
    } else if (rs.steamAppId || rs.steamDepotId)
      warnings.push(
        L(
          'Steam App ID / Depot ID sayı olmalı; Steam betiği yazılmadı',
          'Steam App ID / Depot ID must be numbers; the Steam script was not written',
          'Steam App ID / Depot ID 必须是数字；未写入 Steam 脚本'
        )
      )
    if (rs.itchTarget?.includes('/')) {
      const bat = path.join(dir, 'upload_itch.bat')
      fs.writeFileSync(bat, itchUploadBat({ dir: gameDir, target: rs.itchTarget, version }))
      res.itch = { bat }
    }
  }
  res.seconds = Math.round((Date.now() - t0) / 1000)
  fs.writeFileSync(path.join(dir, 'BUILD_INFO.md'), buildInfoMd(project, info, o, version, res))
  setStage(res.stage)
  await new Promise<void>((r) => out.end(r))
  return res
}

function buildInfoMd(project: Project, info: UeProjectInfo, o: BuildOptions, version: string, r: BuildResult): string {
  const mb = (r.bytes / 1048576).toFixed(1)
  const md = [
    `# ${project.bible.projectName || project.name} — ${version} (${o.config}, Win64)`,
    '',
    L(`- Durum: ${r.ok ? 'başarılı' : 'başarısız'} · ${r.seconds} sn`, `- Status: ${r.ok ? 'succeeded' : 'failed'} · ${r.seconds} s`, `- 状态：${r.ok ? '成功' : '失败'} · ${r.seconds} 秒`),
    L(
      `- Unreal projesi: \`${info.uproject}\`${info.blueprintOnly ? ' (yalnızca Blueprint)' : ''}`,
      `- Unreal project: \`${info.uproject}\`${info.blueprintOnly ? ' (Blueprint only)' : ''}`,
      `- Unreal 项目：\`${info.uproject}\`${info.blueprintOnly ? '（仅蓝图）' : ''}`
    ),
    L('- Motor: ', '- Engine: ', '- 引擎：') + `\`${info.engineDir}\`${info.engineVersion ? ` (${info.engineVersion})` : ''}`,
    L('- Oyun klasörü: ', '- Game folder: ', '- 游戏文件夹：') +
      `\`${r.gameDir}\`` +
      (r.ok ? L(` · ${r.files} dosya · ${mb} MB`, ` · ${r.files} files · ${mb} MB`, ` · ${r.files} 个文件 · ${mb} MB`) : ''),
    ...(r.exe ? [L(`- Başlatılacak dosya: \`${r.exe}\``, `- File to launch: \`${r.exe}\``, `- 启动文件：\`${r.exe}\``)] : []),
    ...(r.zip ? [`- ZIP: \`${path.basename(r.zip)}\``] : []),
    '',
    L('## Mağazaya yükleme', '## Uploading to the store', '## 上传到商店'),
    '',
    '### Steam',
    '',
    r.steam
      ? L(
          `1. \`steam/upload_steam.bat\` dosyasını çalıştırın (steamcmd PATH'te olmalı ya da STEAMCMD ortam değişkeni).\n2. Steamworks → SteamPipe → Builds'ten yüklenen derlemeyi dala alın.`,
          `1. Run \`steam/upload_steam.bat\` (steamcmd must be on PATH or set the STEAMCMD environment variable).\n2. In Steamworks → SteamPipe → Builds, set the uploaded build live on a branch.`,
          '1. 运行 `steam/upload_steam.bat`（steamcmd 需位于 PATH 中，或设置 STEAMCMD 环境变量）。\n2. 在 Steamworks → SteamPipe → Builds 中将上传的构建设置为分支上的线上版本。'
        )
      : L(
          '1. Yayın sayfasına Steam App ID ve Depot ID girip yeniden derleyin; `steam/` betikleri yazılır.',
          '1. Enter the Steam App ID and Depot ID on the Release page and build again; the `steam/` scripts are written.',
          '1. 在发布页面填写 Steam App ID 和 Depot ID 后重新构建；将生成 `steam/` 下的脚本。'
        ),
    L(
      `3. Steamworks → Installation → General: başlatma seçeneği \`${r.exe ?? '<Proje>.exe'}\`.`,
      `3. Steamworks → Installation → General: launch option \`${r.exe ?? '<Project>.exe'}\`.`,
      `3. Steamworks → Installation → General：启动选项 \`${r.exe ?? '<Project>.exe'}\`。`
    ),
    L(
      '4. Redistributables: "Visual C++ Redist 2015-2022" ve DirectX işaretleyin (Unreal önkoşulları).',
      '4. Redistributables: tick "Visual C++ Redist 2015-2022" and DirectX (Unreal prerequisites).',
      '4. Redistributables：勾选“Visual C++ Redist 2015-2022”和 DirectX（Unreal 前置依赖）。'
    ),
    L(
      '5. Mağaza sayfasında AI içerik beyanını doldurun (Yayın → Steam AI içerik beyanı).',
      '5. Fill in the AI content disclosure on the store page (Release → Steam AI content disclosure).',
      '5. 在商店页面填写 AI 内容声明（发布 → Steam AI 内容声明）。'
    ),
    '',
    '### itch.io',
    '',
    r.itch
      ? L(
          '1. `upload_itch.bat` dosyasını çalıştırın (ilk kez `butler login`).',
          '1. Run `upload_itch.bat` (the first time, `butler login`).',
          '1. 运行 `upload_itch.bat`（首次使用需先执行 `butler login`）。'
        )
      : L(
          "1. Yayın sayfasına itch.io hedefini (kullanıcı/oyun) girin ya da ZIP'i elle yükleyin.",
          '1. Enter the itch.io target (user/game) on the Release page or upload the ZIP by hand.',
          '1. 在发布页面填写 itch.io 目标（用户/游戏），或手动上传 ZIP 压缩包。'
        ),
    L(
      '2. Sayfa ayarlarında "This file will be played in the browser" kapalı, Windows işaretli olsun.',
      '2. In the page settings, leave "This file will be played in the browser" off and tick Windows.',
      '2. 在页面设置中保持“This file will be played in the browser”为关闭状态，并勾选 Windows。'
    ),
    '',
    L('## Son kontroller', '## Final checks', '## 最终检查'),
    '',
    L(
      '- Derlemeyi temiz bir klasörden açıp ilk açılışta harita, ses ve kaydetme işlerini deneyin.',
      '- Open the build from a clean folder and test maps, audio and saving on first launch.',
      '- 从干净的文件夹启动构建，并在首次启动时测试地图、音频和存档功能。'
    ),
    L(
      '- Shipping derlemede konsol kapalıdır; hata ayıklama için Development derleyin.',
      '- The console is off in Shipping builds; build Development for debugging.',
      '- Shipping 构建中控制台默认关闭；调试请构建 Development 版本。'
    ),
    L(
      '- Lisans defterinde ticari kullanılamayan ya da koşullu asset kalmadığından emin olun (Yayın sayfası).',
      '- Make sure no non-commercial or conditional assets remain in the license ledger (Release page).',
      '- 确保许可证清单中没有遗留的非商业或附带条件资产（发布页面）。'
    ),
    ''
  ]
  if (r.warnings.length) md.push(L('## Uyarılar', '## Warnings', '## 警告'), '', ...r.warnings.map((w) => `- ${w}`), '')
  if (r.errors.length) md.push(L('## Hata satırları (son)', '## Error lines (last)', '## 错误行（最后）'), '', '```', ...r.errors.slice(-15), '```', '')
  md.push(L('## Komut', '## Command', '## 命令'), '', '```', r.command, '```', '')
  return md.join('\n')
}
