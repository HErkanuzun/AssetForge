// SPDX-License-Identifier: AGPL-3.0-only
// Oyun derlemesi: Unreal BuildCookRun komut satırı, UAT çıktısından aşama, Steam (SteamPipe) ve itch.io
// yükleme betikleri. Saf; çalıştırma src/main/release/build.ts'te.
import { L } from './i18n'

export type BuildConfig = 'Development' | 'Shipping'

export interface ReleaseSettings {
  /** .uproject yolu (boş = açık editörden) */
  uproject?: string
  /** Motor klasörü (…/UE_5.8/Engine); boş = EngineAssociation'dan ya da açık editörden */
  engineDir?: string
  /** Oyun sürümü (ör. 1.0.0) */
  version?: string
  config?: BuildConfig
  steamAppId?: string
  steamDepotId?: string
  /** Yükleme sonrası canlıya alınacak dal (boş = yalnızca yükle; varsayılan dal Steamworks'ten elle açılır) */
  steamBranch?: string
  /** itch.io hedefi: kullanıcı/oyun */
  itchTarget?: string
  /** Mağaza görselleri: başlık, alt başlık, anahtar görsel, logo */
  title?: string
  subtitle?: string
  keyArt?: string
  logo?: string
  font?: string
  accent?: string
  /** "x,y" (0-1); boş = otomatik */
  focus?: string
  stores?: ('steam' | 'itch' | 'gplay' | 'appstore')[]
  /** Fragman: çekim başına saniye */
  trailerShot?: number
  trailerFps?: 24 | 30 | 60
  /** '' otomatik, 'none' sessiz, ya da Unreal ses asset yolu */
  trailerMusic?: string
  /** "1920x1080" */
  trailerRes?: string
}

export interface BuildOptions {
  config: BuildConfig
  version: string
  /** Önceki pişirilmiş içeriği silip baştan pişir */
  clean: boolean
  /** Derlemeyi ZIP'le (itch.io / elle yükleme için) */
  zip: boolean
  /** Derlemeden sonra oyunu penceresiz kısa süre açıp haritanın yüklendiğini denetle (varsayılan açık) */
  launchTest?: boolean
  /** Eklenti denetimi sorun bulsa da derle */
  ignorePluginIssues?: boolean
}

/** Paketli oyunu açılışta çökerten eklenti zinciri: `plugin` oyun için açık, `missing` pakette yok */
export interface PluginIssue {
  plugin: string
  missing: string
  chain: string[]
  source: 'project' | 'default'
  /** Eklentinin oyunda modülü yok: .uproject'te editörle sınırlamak güvenli */
  editorOnly: boolean
}

export function describePluginIssue(i: PluginIssue): string {
  const why = i.source === 'default' ? L('varsayılan açık', 'enabled by default', '默认启用') : L('.uproject’te açık', 'enabled in the .uproject', '在 .uproject 中启用')
  return i.missing === i.plugin
    ? L(`${i.plugin} (${why}) pakette yok`, `${i.plugin} (${why}) is not in the build`, `${i.plugin}（${why}）未包含在构建中`)
    : L(
        `${i.chain.join(' → ')} (${why}): “${i.missing}” pakette yok`,
        `${i.chain.join(' → ')} (${why}): “${i.missing}” is not in the build`,
        `${i.chain.join(' → ')}（${why}）：“${i.missing}”未包含在构建中。`
      )
}

/** Derlemeden sonra paketli oyunun kısa açılış denemesi (-nullrhi, pencere yok) */
export interface LaunchTest {
  ok: boolean
  seconds: number
  map?: string
  gameMode?: string
  exitCode?: number | null
  error?: string
  log?: string
}

export interface BuildTarget {
  uproject: string
  engineDir: string
  /** Source/*.Target.cs yok = yalnızca Blueprint (motorun hazır ikilileri kullanılır) */
  blueprintOnly: boolean
  /** C++ projede oyun hedefinin adı */
  gameTarget?: string
}

export interface UeProjectInfo {
  uproject: string
  engineDir: string
  engineVersion?: string
  projectVersion?: string
  blueprintOnly: boolean
  gameTarget?: string
  /** Editörde kaydedilmemiş paketler (pişirme diskteki hâli kullanır) */
  dirty: string[]
  via: 'editor' | 'file'
  /** Paketli oyunu açılışta çökertecek eklentiler (derleme öncesi tahmin) */
  pluginIssues: PluginIssue[]
}

export interface BuildResult {
  ok: boolean
  stage: BuildStage
  dir: string
  gameDir: string
  exe?: string
  files: number
  bytes: number
  seconds: number
  zip?: string
  steam?: { vdf: string; bat: string }
  itch?: { bat: string }
  log: string
  errors: string[]
  warnings: string[]
  command: string
  pluginIssues?: PluginIssue[]
  launch?: LaunchTest
}

/** Windows yolu: ileri eğik çizgiler ters çevrilir, sondaki ayraç atılır */
export const winPath = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '')

/**
 * Editörün "Package Project" komutuyla aynı BuildCookRun satırı (Win64).
 * Yalnızca Blueprint projede motor ikilileri derlenmez (-nocompile -nocompileuat), C++ projede oyun hedefi derlenir.
 */
export function buildCookRunArgs(t: BuildTarget, o: BuildOptions, archiveDir: string): string[] {
  const engine = winPath(t.engineDir)
  const args = [
    'BuildCookRun',
    `-project=${winPath(t.uproject)}`,
    '-noP4',
    '-utf8output',
    '-unattended',
    '-nocompileeditor',
    '-skipbuildeditor',
    `-unrealexe=${engine}\\Binaries\\Win64\\UnrealEditor-Cmd.exe`,
    '-platform=Win64',
    `-clientconfig=${o.config}`,
    '-installed',
    '-build',
    '-cook',
    '-stage',
    '-package',
    '-pak',
    '-iostore',
    '-compressed',
    '-prereqs',
    '-archive',
    `-archivedirectory=${winPath(archiveDir)}`
  ]
  if (t.blueprintOnly) args.push('-nocompile', '-nocompileuat')
  else if (t.gameTarget) args.push(`-target=${t.gameTarget}`)
  if (o.config === 'Shipping') args.push('-nodebuginfo')
  if (o.clean) args.push('-clean')
  return args
}

/** cmd.exe için tırnak: boşluk / özel karakter içeren argümanın değer kısmı tırnağa alınır */
export function quoteArg(a: string): string {
  if (!/[\s&()^|<>"]/.test(a)) return a
  const eq = a.indexOf('=')
  if (a.startsWith('-') && eq > 0) return `${a.slice(0, eq + 1)}"${a.slice(eq + 1).replace(/"/g, '')}"`
  return `"${a.replace(/"/g, '')}"`
}

export type BuildStage = 'prepare' | 'build' | 'cook' | 'stage' | 'package' | 'archive' | 'launch' | 'done' | 'failed'
export const STAGE_LABEL: Record<BuildStage, string> = {
  prepare: L('Hazırlık', 'Preparing', '准备中'),
  build: L('Derleme', 'Compiling', '编译中'),
  cook: L('Pişirme (cook)', 'Cooking', '烘焙中'),
  stage: L('Sahneleme', 'Staging', '暂存中'),
  package: L('Paketleme', 'Packaging', '打包中'),
  archive: L('Arşivleme', 'Archiving', '归档中'),
  launch: L('Açılış denemesi', 'Launch test', '启动测试'),
  done: L('Bitti', 'Done', '完成'),
  failed: L('Başarısız', 'Failed', '失败')
}

/** UAT satırından aşama (yoksa null). "********** COOK COMMAND STARTED **********" biçimi. */
export function stageOfLine(line: string): BuildStage | null {
  const m = /\*{5,}\s*(BUILD|COOK|STAGE|PACKAGE|ARCHIVE) COMMAND STARTED/i.exec(line)
  if (m) return m[1].toLowerCase() as BuildStage
  if (/BUILD SUCCESSFUL|AutomationTool exiting with ExitCode=0\b/.test(line)) return 'done'
  if (/BUILD FAILED|AutomationTool exiting with ExitCode=[1-9]/.test(line)) return 'failed'
  return null
}

/** Hata satırları: kullanıcıya özet için (UAT, cook, derleyici) */
export function isErrorLine(line: string): boolean {
  // UAT her platformun SDK'sını tarar: "Unable to find required SDK version … LinuxArm64" zararsız
  return (
    /(^|\s)(Error|ERROR):|LogCook: Error|LogInit: Error|error [A-Z]+\d+:|Unable to find|ExitCode=[1-9]/.test(line) &&
    !/0 error\(s\)|Error: 0\b|SuppressErrors|required SDK version|SDK\.json/i.test(line)
  )
}

/** Steam SteamPipe uygulama derlemesi (depo satır içi) */
export function steamAppBuildVdf(o: { appId: string; depotId: string; contentRoot: string; buildOutput: string; desc: string; branch?: string; exclude?: string[] }): string {
  const q = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '')
  const lines = [
    '"AppBuild"',
    '{',
    `\t"AppID" "${q(o.appId)}"`,
    `\t"Desc" "${q(o.desc)}"`,
    `\t"ContentRoot" "${q(o.contentRoot)}"`,
    `\t"BuildOutput" "${q(o.buildOutput)}"`,
    `\t"SetLive" "${o.branch && o.branch !== 'default' ? q(o.branch) : ''}"`,
    '\t"Preview" "0"',
    '\t"Depots"',
    '\t{',
    `\t\t"${q(o.depotId)}"`,
    '\t\t{',
    '\t\t\t"FileMapping"',
    '\t\t\t{',
    '\t\t\t\t"LocalPath" "*"',
    '\t\t\t\t"DepotPath" "."',
    '\t\t\t\t"recursive" "1"',
    '\t\t\t}',
    ...(o.exclude ?? []).map((x) => `\t\t\t"FileExclusion" "${q(x)}"`),
    '\t\t}',
    '\t}',
    '}',
    ''
  ]
  return lines.join('\r\n')
}

/** steamcmd yükleme betiği: kullanıcı adı ortam değişkeninden ya da sorulur; parola / Steam Guard steamcmd'de girilir */
export function steamUploadBat(vdf: string): string {
  return [
    '@echo off',
    'rem AssetForge: Steam yukleme (SteamPipe). steamcmd: https://partner.steamgames.com/doc/sdk/uploading',
    'setlocal',
    'if "%STEAMCMD%"=="" set STEAMCMD=steamcmd',
    'if "%STEAM_USER%"=="" set /p STEAM_USER=Steam kullanici adi: ',
    `"%STEAMCMD%" +login %STEAM_USER% +run_app_build "${winPath(vdf)}" +quit`,
    'pause',
    ''
  ].join('\r\n')
}

/** itch.io butler betiği */
export function itchUploadBat(o: { dir: string; target: string; channel?: string; version: string }): string {
  return [
    '@echo off',
    'rem AssetForge: itch.io yukleme. butler: https://itch.io/docs/butler/  (ilk kez: butler login)',
    'setlocal',
    'if "%BUTLER%"=="" set BUTLER=butler',
    `"%BUTLER%" push "${winPath(o.dir)}" ${o.target.replace(/[^\w./:-]/g, '')}:${o.channel || 'windows'} --userversion ${o.version.replace(/[^\w.-]/g, '')}`,
    'pause',
    ''
  ].join('\r\n')
}

export function isSteamId(s?: string): boolean {
  return !!s && /^\d{3,10}$/.test(s)
}

/** Sürüm: yalnızca rakam, nokta, tire, harf; boşsa 1.0.0 */
export function cleanVersion(v?: string): string {
  const s = (v ?? '').trim().replace(/[^\w.-]/g, '')
  return s || '1.0.0'
}
