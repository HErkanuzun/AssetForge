// SPDX-License-Identifier: AGPL-3.0-only
// Uygulama güncellemesi (electron-updater, GitHub Releases: latest.yml + kurulum + blockmap).
// Otomatik güncelleme açıksa (varsayılan) kurulu sürüm açılışta ve birkaç saatte bir yeni sürüme bakar, bulursa
// arka planda indirir ve SHA-512 ile doğrular (imzalı derlemede yayıncı imzasını da). İndirilen sürüm uygulama
// kapanırken sessizce kurulur; "Yeniden başlat ve kur" hemen kurar. Taşınabilir sürüm yalnızca haber verir;
// geliştirmede kapalı.
// Deneme: FORGE_UPDATE_URL=<klasör adresi> → latest.yml'i oradan okur (generic sağlayıcı). Bu modda indirilen
// kurulum çalıştırılmaz (ne kapanışta ne de düğmeyle); yalnızca FORGE_UPDATE_INSTALL=1 ile kurulur.
import { app } from 'electron'
import type { AppUpdater, ProgressInfo, UpdateInfo } from 'electron-updater'
import type { UpdateState } from '../shared/types'
import { L } from '../shared/i18n'

export const RELEASES_URL = 'https://github.com/HErkanuzun/AssetForge/releases'

export function updateMode(env: NodeJS.ProcessEnv, packaged: boolean): UpdateState['mode'] {
  if (!packaged) return 'dev'
  // electron-builder'ın taşınabilir başlatıcısı bu değişkenleri koyar
  if (env.PORTABLE_EXECUTABLE_DIR || env.PORTABLE_EXECUTABLE_FILE) return 'portable'
  return 'installed'
}

/** GitHub sürüm notları HTML gelir: düz metne çevir, çok uzunsa kırp */
export function notesText(n: UpdateInfo['releaseNotes'], max = 4000): string {
  const raw = Array.isArray(n) ? n.map((x) => `${x.version}\n${x.note ?? ''}`).join('\n\n') : (n ?? '')
  const text = raw
    .replace(/<\/(p|h\d|li|ul|ol|pre|div)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text.length > max ? text.slice(0, max).trimEnd() + '\n…' : text
}

/** a > b mi (yalnızca x.y.z; ön sürüm eki yok sayılır) */
export function newer(a: string, b: string): boolean {
  const p = (v: string) =>
    v
      .replace(/^v/, '')
      .split(/[.-]/)
      .slice(0, 3)
      .map((x) => Number(x) || 0)
  const [x, y] = [p(a), p(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

/** Güncelleme denetiminde ağ / sunucu hatasını kullanıcıya kısa anlat */
export function friendlyError(e: unknown): string {
  const m = (e as Error)?.message ?? String(e)
  if (/latest\.yml|Cannot find .*in the latest release|404/i.test(m))
    return L(
      'Sunucuda güncelleme bilgisi yok (sürüm henüz yayımlanmamış olabilir)',
      'No update information on the server (the release may not be published yet)',
      '服务器上没有更新信息（可能尚未发布）'
    )
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET_DISCONNECTED|net::/i.test(m))
    return L('Sunucuya ulaşılamadı (internet bağlantını kontrol et)', 'Could not reach the server (check your internet connection)', '无法连接到服务器（请检查你的网络连接）')
  if (/sha512 checksum mismatch/i.test(m))
    return L(
      'İndirilen dosya doğrulanamadı (bozuk ya da değiştirilmiş); kurulmadı',
      'The downloaded file failed verification (corrupt or altered); not installed',
      '下载的文件未通过校验（已损坏或被篡改），未安装'
    )
  if (/not signed|publisherName|signature/i.test(m))
    return L('İndirilen kurulumun imzası doğrulanamadı; kurulmadı', 'The downloaded installer signature could not be verified; not installed', '无法验证下载的安装程序签名，未安装')
  return m.split('\n')[0].slice(0, 300)
}

interface Deps {
  emit: (state: UpdateState) => void
  log: (level: string, text: string) => void
  /** İş, derleme ya da fragman sürüyor mu (sürerken kurulmaz) */
  busy: () => boolean
}

/** Otomatik denetim aralığı (açılıştan sonra) */
export const CHECK_EVERY_MS = 4 * 3600_000

let deps: Deps | null = null
let updater: AppUpdater | null = null
/** Otomatik güncelleme açık mı (ayar); açıksa bulunan sürüm kendiliğinden indirilir */
let autoOn: () => boolean = () => false
let state: UpdateState = { mode: 'dev', current: '0.0.0', status: 'idle' }

/** Deneme beslemesi: indirir ve doğrular ama kurmaz (bu bilgisayardaki kurulu AssetForge değişmesin) */
const dryRun = () => !!process.env.FORGE_UPDATE_URL && process.env.FORGE_UPDATE_INSTALL !== '1'

function set(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch }
  deps?.emit(state)
}

export function updateState(): UpdateState {
  return state
}

/** Sürüm bir ön sürüm mü (semver ön sürüm eki: 0.52.0-dev.1) */
export const isPrerelease = (version: string): boolean => /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(version)

async function load(): Promise<AppUpdater | null> {
  if (state.mode === 'dev' && !process.env.FORGE_UPDATE_URL) return null
  if (updater) return updater
  // CommonJS paketi: autoUpdater bir getter olduğu için ESM içe aktarmada adıyla görünmeyebilir (default altında gelir)
  const mod = (await import('electron-updater')) as typeof import('electron-updater') & { default?: typeof import('electron-updater') }
  const autoUpdater = mod.autoUpdater ?? mod.default?.autoUpdater
  if (!autoUpdater) throw new Error(L('Güncelleyici yüklenemedi (electron-updater)', 'The updater could not be loaded (electron-updater)', '无法加载更新器（electron-updater）'))
  autoUpdater.autoDownload = false
  // İndirildiyse ve kullanıcı "şimdi kur" demediyse uygulama kapanırken kurulur (deneme beslemesinde asla)
  autoUpdater.autoInstallOnAppQuit = state.mode === 'installed' && !dryRun()
  // Kararlı kurulum yalnız kararlı sürümleri alır; development dalından kurulan ön sürüm (ör. 0.52.0-dev.1) yalnız kendi kanalındaki yeni ön sürümleri
  autoUpdater.allowPrerelease = isPrerelease(app.getVersion())
  // Web kurulum paketi kullanılmıyor (tam NSIS kurulumu + blockmap)
  autoUpdater.disableWebInstaller = true
  autoUpdater.logger = { info: (m) => deps?.log('info', `[update] ${m}`), warn: (m) => deps?.log('warn', `[update] ${m}`), error: (m) => deps?.log('error', `[update] ${m}`), debug: () => undefined }
  if (process.env.FORGE_UPDATE_URL) {
    autoUpdater.setFeedURL({ provider: 'generic', url: process.env.FORGE_UPDATE_URL })
    // Geliştirme derlemesinde de denenebilsin
    if (!app.isPackaged) autoUpdater.forceDevUpdateConfig = true
  }
  autoUpdater.on('checking-for-update', () => set({ status: 'checking', error: undefined }))
  autoUpdater.on('update-not-available', () => set({ status: 'none', checkedAt: Date.now() }))
  autoUpdater.on('update-available', (i: UpdateInfo) => {
    set({ status: 'available', version: i.version, releaseDate: i.releaseDate, notes: notesText(i.releaseNotes), checkedAt: Date.now(), pageUrl: `${RELEASES_URL}/tag/v${i.version}` })
    if (shouldAutoDownload(state.mode, autoOn())) {
      deps?.log('info', `[update] v${i.version} bulundu, arka planda indiriliyor`)
      downloadUpdate().catch((e: Error) => deps?.log('warn', `[update] otomatik indirme başarısız: ${e.message}`))
    }
  })
  autoUpdater.on('download-progress', (p: ProgressInfo) => set({ status: 'downloading', percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i: UpdateInfo) => {
    deps?.log('info', `[update] v${i.version} indirildi ve doğrulandı`)
    set({ status: 'ready', version: i.version, percent: 100 })
  })
  autoUpdater.on('error', (e: Error) => set({ status: 'error', error: friendlyError(e), checkedAt: Date.now() }))
  updater = autoUpdater
  return updater
}

/** Bulunan sürüm kendiliğinden indirilsin mi: yalnızca kurulu sürümde ve otomatik güncelleme açıkken */
export function shouldAutoDownload(mode: UpdateState['mode'], auto: boolean): boolean {
  return mode === 'installed' && auto
}

export function initUpdater(d: Deps, o: { auto: () => boolean }): void {
  deps = d
  autoOn = o.auto
  state = { mode: updateMode(process.env, app.isPackaged), current: app.getVersion(), status: 'idle' }
  if (state.mode === 'dev' && !process.env.FORGE_UPDATE_URL) return
  const tick = () => {
    if (o.auto()) checkUpdates(true).catch((e: Error) => deps?.log('warn', `[update] denetlenemedi: ${e.message}`))
  }
  // Açılış ağır işleri bitsin; sonra birkaç saatte bir
  setTimeout(tick, process.env.FORGE_UPDATE_URL ? 1500 : 15_000)
  setInterval(tick, CHECK_EVERY_MS).unref()
}

/** Yeni sürümü denetler. quiet: otomatik denetim (hata yalnızca günlüğe) */
export async function checkUpdates(quiet = false): Promise<UpdateState> {
  const u = await load()
  if (!u) throw new Error(L('Geliştirme sürümünde güncelleme denetlenmez', 'Updates are not checked in a development build', '开发构建中不检查更新'))
  if (state.status === 'downloading' || state.status === 'ready') return state
  const before = state
  try {
    const r = await u.checkForUpdates()
    // Sunucudaki sürüm eski ya da aynıysa electron-updater 'update-not-available' yayar
    if (r && !newer(r.updateInfo.version, state.current)) set({ status: 'none', checkedAt: Date.now() })
  } catch (e) {
    if (quiet) {
      deps?.log('warn', `[update] otomatik denetim başarısız: ${(e as Error).message}`)
      set({ ...before, checkedAt: Date.now() })
    } else set({ status: 'error', error: friendlyError(e), checkedAt: Date.now() })
  }
  return state
}

export async function downloadUpdate(): Promise<void> {
  const u = await load()
  if (!u || state.status !== 'available') throw new Error(L('İndirilecek güncelleme yok', 'There is no update to download', '没有要下载的更新'))
  if (state.mode === 'portable')
    throw new Error(
      L(
        'Taşınabilir sürüm kendini güncelleyemez; yeni sürümü sürüm sayfasından indir',
        'The portable version cannot update itself; download the new version from the release page',
        '便携版无法自动更新；请从发布页面下载新版本'
      )
    )
  set({ status: 'downloading', percent: 0 })
  try {
    await u.downloadUpdate()
  } catch (e) {
    set({ status: 'error', error: friendlyError(e) })
    throw new Error(state.error, { cause: e })
  }
}

/** İndirilen sürümü kurar: uygulama kapanır, kurulum sessiz çalışır ve uygulama yeniden açılır */
export async function installUpdate(): Promise<void> {
  const u = await load()
  if (!u || state.status !== 'ready') throw new Error(L('Kurulacak güncelleme yok', 'There is no update to install', '没有要安装的更新'))
  if (dryRun())
    throw new Error(
      L(
        'Deneme beslemesi (FORGE_UPDATE_URL): güncelleme indirildi ama kurulmadı',
        'Test feed (FORGE_UPDATE_URL): the update was downloaded but not installed',
        '测试更新源（FORGE_UPDATE_URL）：更新已下载但未安装'
      )
    )
  if (deps?.busy())
    throw new Error(
      L(
        'Bir iş, derleme ya da fragman sürüyor. Bitince kur ya da uygulamayı kapat; güncelleme kapanırken kurulur.',
        'A job, build or trailer is running. Install when it finishes, or close the app; the update installs on exit.',
        '有任务、构建或预告片正在运行。请等它完成后再安装，或关闭应用；更新会在退出时安装。'
      )
    )
  deps?.log('info', `[update] v${state.version} kuruluyor, uygulama yeniden açılacak`)
  setImmediate(() => u.quitAndInstall(true, true))
}
