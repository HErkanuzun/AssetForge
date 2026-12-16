// SPDX-License-Identifier: AGPL-3.0-only
import { SYSTEM_LOCALE } from './langBoot'
import { appendLedger, clearLedger, readLedger } from './qualityLedger'
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, net, Notification, protocol, shell, Tray } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { AccountSignUp, SurveyAnswers, AgentInput, AssetKind, Bible, Brief, BriefInput, BriefMode, CliEngine, ConnectEvent, ConnectService, Job, Project, SettingsPatch } from '../shared/types'
import { connectCancel, connectStart, connectTryClipboard } from './connect'
import { buildDiagnostics, saveDiagnostics } from './diagnostics'
import { initLog, logDir, writeLog } from './log'
import { getLang } from '../shared/i18n'
import { hardenApp, isInside, openExternal, openInsideProject, showInsideProject } from './security'
import { createJobTaskbar, pageFromArgv, setupJumpList } from './taskbar'
import { approve, createConv, deleteConv, listConvs, loadConv, sendAgent, stopConv } from './agent/assistant'
import { agentClis } from './agent/taskAgent'
import { mcpStatus, mcpTest } from './agent/mcpClient'
import { mcpServerRunning, mcpUrl, syncMcpServer } from './agent/mcpServer'
import { oaTest } from './ai/openai'
import { suggestPipeline } from '../shared/templates'
import { ensureKimodo, kimodoInstall, kimodoLogs, kimodoPrecheck, kimodoSetupProblem, kimodoStatus, kimodoStep } from './integrations/kimodo'
import { assertNeeds, missingNeeds, needsReport } from './needs'
import type { NeedsQuery } from '../shared/needs'
import { comfyLocalLogs, comfyLocalStatus, comfyLocalStep, managedServer } from './integrations/comfy'
import { discoverLocal, findServer, serverStates, testServer } from './integrations/comfyServers'
import {
  duplicateWorkflow,
  fitWorkflow,
  importWorkflow,
  migrateLegacyWorkflow,
  removeWorkflow,
  replaceWorkflow,
  setDefaultWorkflow,
  updateWorkflow,
  workflowFilePath
} from './integrations/comfyLibrary'
import { normalizeComfyUrl } from '../shared/comfyServers'
import { addBackend, backendFolder, backendLogs, backendStatuses, backendUrl, ensureBackend, getBackend, installBackend, removeBackend, stopBackend, updateRecipe } from './integrations/backends'
import { gradioEndpoints } from './providers/gradio'
import { briefToAssets, createBrief, libraryThumbnails, sendBrief } from './providers/brief'
import { analyzeStyle, importStyleRefs, type Shrink } from './providers/style'
import { genrePipeline, type StyleAnalyzeInput } from '../shared/gameStyle'
import { Runner } from './engine/runner'
import { BatchManager, listBatches, pipelineFor, readReport, type StartOptions } from './engine/batch'
import { clearCache } from './engine/nodeCache'
import { checkPipelineLicenses } from './engine/provenance'
import { buildPack } from './release/pack'
import { runScatter, type ScatterOptions } from './world/scatter'
import { applyEnvironment } from './world/env'
import { buildRunning, cancelBuild, runBuild, ueProjectInfo } from './release/build'
import { restrictPluginsToEditor } from './release/uePlugins'
import { producedImages, runPromo } from './release/promo'
import { captureScreenshots, type ShotOptions } from './release/shots'
import { buildTrailer, cancelTrailer, trailerRunning, trailerSounds } from './release/trailer'
import { buildGameplay, exportGameDataToUe } from './integrations/ueGame'
import { buildSlice } from './integrations/ueSlice'
import { buildUmg } from './integrations/ueUmg'
import type { TrailerOptions } from '../shared/trailer'
import type { PromoOptions } from '../shared/promo'
import type { BuildOptions, ReleaseSettings } from '../shared/build'
import type { PackOptions } from '../shared/pack'
import { buildLedger, ledgerCsv, ledgerMarkdown, steamDisclosure } from '../shared/licenses'
import { downloadPack, packStatus } from './integrations/comfyPack'
import { importAssetList } from './importers/assetList'
import { checkUpdates, downloadUpdate, initUpdater, installUpdate, updateState } from './updater'
import { discoverUe, ueStatus } from './integrations/ue'
import { revealInUe } from './integrations/ueReveal'
import { tidyUe } from './integrations/ueTidy'
import { syncUeCollections } from './integrations/ueCollections'
import { makeUeSearchable } from './integrations/ueSearch'
import { auditUe, showInUe } from './integrations/ueAudit'
import { gameDataCsv, normalizeGameData } from '../shared/gamedata'
import { generateGameData } from './providers/gamedata'
import type { GameDataTable } from '../shared/types'
import { deleteBrief, listBriefs, listJobs, loadBrief, loadProject, saveBrief, saveProject, setLiveJobCheck } from './project'
import { clientFor, extractBible, planAnimSystem, suggestMotion, testClaude } from './providers/claude'
import { cliLogin, cliStatus, cliTest } from './ai/cli'
import { assignClaudeApi } from './settings'
import { autoPickLlm, saveKey, selectCli } from './ai/autoLlm'
import { attachContextMenu } from './contextMenu'
import type { KeyService } from './connect'
import { generateDesignSection } from './providers/design'
import { aiAsk, aiFill, type AiFillInput } from './ai/formFill'
import type { AiEngine } from '../shared/aiFill'
import { storyAi, type StoryAiInput } from './ai/story'
import { loopAi, type LoopAiRequest } from './ai/loops'
import { sfxAi, type SfxAiRequest } from './ai/sfx'
import { qualityAi, type QualityAiRequest } from './ai/qualityAi'
import { ambAi, type AmbAiRequest } from './ai/ambience'
import { texAi, type TexAiRequest } from './ai/texture'
import { saveTexture, type TexFile } from './texture'
import { vfxAi, type VfxAiRequest } from './ai/vfxLab'
import { saveVfx, sendVfxToUe } from './vfxLab'
import { musicAi, type MusicAiRequest } from './ai/music'
import { saveMusic, sendMusicToUe } from './music'
import { uiAi, type UiAiRequest } from './ai/uiStudio'
import { saveUi, sendUiToUe } from './uiStudio'
import { exportPixel, listPixel, readImage, removePixel, savePixel, type PixelExportFile } from './pixel'
import { aiPlaceStory } from './world/mapStoryAi'
import { sendMenuSceneToUe } from './integrations/ueMenuScene'
import { decodeImage, exportMap, helperStatus, installHelper, loadMapRasters, mapLevelStatus, removeMapFromUe, saveMapRasters, sendMapToUe, trashMap, type MapUeOptions } from './world/maps'
import { paletteAi, spriteAi, spriteImage, type PaletteAiRequest, type SpriteAiRequest, type SpriteImageRequest } from './ai/pixel'
import { storyMarkdown } from '../shared/story'
import { importSounds, listSounds, saveMix } from './sound'
import { detectTools, openWith, publicTools, revertModelEdit, stopWatching } from './external'
import { teachUe } from './integrations/ueSkills'
import { designMarkdown } from '../shared/design'
import type { DesignSection } from '../shared/types'
import type { AgentTrustView, ParamValue } from '../shared/types'
import { describeTrust, grantTrust, pendingTrust, revokeTrust, trustItem, type TrustItem } from './agent/trust'
import { appSkills, skillInfo } from './agent/skillRegistry'
import type { SliceOptions } from '../shared/slice'
import type { AgentEngine } from './agent/taskAgent'
import { animSystemInfo, newAnimSystem } from '../shared/animSystems'
import type { AnimSystem, AnimSystemKind } from '../shared/types'
import { applyPlan, buildSystemInUe, deleteSystem, getSystem, listSystems, produceSystem, saveSystem, stopProduce, systemStates, type ProduceOptions } from './anim/systems'
import { balance } from './providers/meshy'
import { allProviders, getSettings, publicSettings, setSettings } from './settings'
import { adoptSynced, loadSynced, saveSynced } from './projectSync'
import { onProjectSaved } from './project'
import {
  cloudPending,
  cloudState,
  deleteCloudProject,
  downloadCloudProject,
  flushCloud,
  initCloud,
  listCloudProjects,
  noteProjectSaved,
  noteSettingsChanged,
  prepareCloudProject,
  pushProject,
  stopCloud,
  syncCloud,
  takeCloudSettingsOnce
} from './account/cloud'
import { initRemote, remoteCancel, remoteDevices, remoteJobs, remoteOnJob, remoteState, remoteTick, setRemoteEnabled, stopRemote } from './account/remote'
import { currentCaller } from './web/caller'
import { dropUser, emit, onlineClients, setDesktopSink } from './web/hub'
import { beginCall, canWaitFor, describeBusy, longCalls, type BusyItem, type BusyState, type CloseAsk, type CloseChoice } from './closeGuard'
import {
  accountActive,
  accountAllows,
  accountState,
  accountStateForWeb,
  adminInstalls,
  adminUsers,
  continueAsGuest,
  deleteAccount,
  dismissNudge,
  initAccount,
  recoverAccount,
  reserveTrial,
  resendAccount,
  setAnonStats,
  setNewPassword,
  shutdownAccount,
  signInAccount,
  signOutAccount,
  signUpAccount,
  submitSurvey,
  trackPage,
  updateAccount,
  verifyAccount,
  whenAccountActive
} from './account/account'
import { getNews } from './account/news'
import { shellEscalation } from './web/policy'
import { syncWebServer, webError, webRunning, webUrls, type Handler } from './web/server'
import { createInvite, listInvites, listUsers, ownerSet, removeUser, revokeInvite, setOwner, setRole } from './web/access'
import type { WebRole, WebStatus } from '../shared/types'
import { L } from '../shared/i18n'
import { trialCost } from '../shared/trial'

// Deneme: web'den gelen işlerin indirdiği projeler gerçek Belgeler klasörü yerine buraya
if (process.env.FORGE_DOCUMENTS_DIR) app.setPath('documents', path.resolve(process.env.FORGE_DOCUMENTS_DIR))

initLog(app.getPath('logs'))
console.info(`[app] AssetForge ${app.getVersion()} başlıyor (Electron ${process.versions.electron}, ${process.platform} ${process.arch})`)

// Tek örnek: ikinci açılış mevcut pencereyi öne getirir (MCP portu ve ayar dosyası çakışmasın).
// Geliştirme kancaları (anlık görüntü, otomatik çalıştırma) ayrı örnek olarak çalışabilir.
const devHook = process.env.FORGE_SNAPSHOT || process.env.FORGE_AUTORUN || process.env.FORGE_AGENT_TEST || process.env.FORGE_DIAG
if (!devHook && !app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}
app.on('second-instance', (_e, argv) => {
  // Yalnızca sunucu modundayken uygulama yeniden açılırsa pencereyi göster
  if (!win) return showWindow()
  if (win.isMinimized()) win.restore()
  win.focus()
  // Görev çubuğu sağ tık kısayolu: --page=<ad> ile açılan sayfaya git
  const page = pageFromArgv(argv)
  if (page) win.webContents.send('nav:page', page)
})

protocol.registerSchemesAsPrivileged([{ scheme: 'forge', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }])

let win: BrowserWindow | null = null

const taskbarJob = createJobTaskbar(() => win)

// ---- Kapanış koruması
/** Kapanmaya izin var (soruldu ya da sorulacak bir şey yoktu). Geliştirme kancaları sormadan kapanır. */
let closeOk = !!devHook
/** Pencere kapandı ama uygulama tepside sürüyor: izin yalnız bu kapanış için */
let closeOnce = false
let closeAsk: Promise<void> | null = null
let idleTimer: ReturnType<typeof setInterval> | null = null

/** Arayüzdeki bekleyen kaydı yazdırır; başka işi bekleyen iş sayısını ve kaydın başarısını döndürür */
async function flushRenderer(): Promise<{ deferred: number; saved: boolean }> {
  const w = win
  if (!w || w.isDestroyed() || w.webContents.isCrashed()) return { deferred: 0, saved: true }
  try {
    const r = (await Promise.race([
      w.webContents.executeJavaScript('window.__forgeBeforeClose ? window.__forgeBeforeClose() : null', true),
      new Promise((res) => setTimeout(() => res(null), 2500))
    ])) as { deferred?: unknown; saved?: unknown } | null
    return { deferred: typeof r?.deferred === 'number' ? r.deferred : 0, saved: r?.saved !== false }
  } catch {
    return { deferred: 0, saved: true }
  }
}

function busyState(r: { deferred: number; saved: boolean }): BusyState {
  return { ...runner.counts(), build: buildRunning(), trailer: trailerRunning(), calls: longCalls(1000), deferred: r.deferred, unsaved: !r.saved }
}

function finishClose(kind: 'window' | 'quit'): void {
  stopWaiting(false)
  closeOk = true
  if (kind === 'quit') return app.quit()
  if (!win || win.isDestroyed()) return app.quit()
  closeOnce = webRunning()
  win.close()
}

function stopWaiting(tell = true): void {
  if (idleTimer) clearInterval(idleTimer)
  idleTimer = null
  if (tell) emit('app:closing', { waiting: false })
}

/** "İşler bitince kapat": her şey bitince (başka işi bekleyen iş kalmayınca) kendisi kapanır */
function closeWhenIdle(kind: 'window' | 'quit'): void {
  stopWaiting(false)
  emit('app:closing', { waiting: true })
  writeLog('info', '[app] işler bitince kapanacak')
  let quietTicks = 0
  idleTimer = setInterval(() => {
    void flushRenderer().then((r) => {
      if (!idleTimer) return
      // biten işin ardından sıradaki iş başlayabilsin diye iki ölçüm boyunca boş kalması beklenir
      quietTicks = describeBusy(busyState(r)).length ? 0 : quietTicks + 1
      if (quietTicks >= 2) {
        writeLog('info', '[app] işler bitti, kapanıyor')
        finishClose(kind)
      }
    })
  }, 1500)
}

/**
 * Soruyu uygulamanın kendi tasarımındaki pencerede sorar (CloseAskHost). Pencere yoksa (web sunucusu açıkken tepsiden
 * çıkış) ya da arayüz yanıt veremiyorsa Windows ileti kutusuna düşer. Arayüz soru açıkken yenilenirse vazgeçilmiş sayılır.
 */
async function askClose(items: BusyItem[], canWait: boolean): Promise<CloseChoice> {
  const w = win
  if (w && !w.isDestroyed() && !w.webContents.isCrashed()) {
    const ask: CloseAsk = { items, canWait }
    let off = (): void => undefined
    const gone = new Promise<'gone'>((res) => {
      const f = (): void => res('gone')
      w.webContents.once('did-start-loading', f)
      w.webContents.once('render-process-gone', f)
      w.once('closed', f)
      off = () => {
        if (w.isDestroyed()) return
        w.webContents.removeListener('did-start-loading', f)
        w.webContents.removeListener('render-process-gone', f)
        w.removeListener('closed', f)
      }
    })
    const r = await Promise.race([w.webContents.executeJavaScript(`window.__forgeCloseAsk ? window.__forgeCloseAsk(${JSON.stringify(ask)}) : null`, true).catch(() => null) as Promise<unknown>, gone])
    off()
    if (r === 'cancel' || r === 'wait' || r === 'close') return r
    if (r === 'gone') return 'cancel'
  }
  const buttons = canWait
    ? [L('Vazgeç', 'Cancel', '取消'), L('İşler bitince kapat', 'Close when done', '任务完成后关闭'), L('Yine de kapat', 'Close anyway', '仍要关闭')]
    : [L('Vazgeç', 'Cancel', '取消'), L('Yine de kapat', 'Close anyway', '仍要关闭')]
  const opts = {
    type: 'warning' as const,
    title: L('AssetForge', 'AssetForge', '造物工坊'),
    message: L('Üretim sürüyor. AssetForge kapatılsın mı?', 'Work is still running. Close AssetForge?', '仍有任务在运行。要关闭造物工坊吗？'),
    detail:
      items.map((l) => `• ${l.text}`).join('\n') + '\n\n' + L('Kapatırsanız süren işler yarıda kalır.', 'If you close now, running work stops halfway.', '如果现在关闭，正在运行的任务会中途停止。'),
    buttons,
    defaultId: 0,
    cancelId: 0,
    noLink: true
  }
  const res = w && !w.isDestroyed() ? await dialog.showMessageBox(w, opts) : await dialog.showMessageBox(opts)
  return res.response === 0 ? 'cancel' : canWait && res.response === 1 ? 'wait' : 'close'
}

/** Az önce reddedilen izinler: aynı içerik için art arda başlatmalarda (ör. kuyruktaki asset'ler) tekrar tekrar sorulmaz */
const trustDenied = new Map<string, number>()

/**
 * Masaüstünden başlatılan bir çalıştırmada, onay sormadan dış araç / terminal kullanacak ve henüz izin verilmemiş Ajan
 * Görevleri varsa bir kez sorar. Web'den, uzaktan ya da asistandan başlatılanlarda sorulmaz: izin yoksa adım çalışmaz.
 */
async function askAgentTrust(project: Project, projectDir: string, pipelineIds: string[]): Promise<void> {
  if (currentCaller().kind !== 'desktop') return
  const items = pendingTrust(project, projectDir, pipelineIds, getSettings().mcpServers)
  if (!items.length) return
  const denied = L('Başlatılmadı: Ajan Görevi’ne izin verilmedi', 'Not started: the Agent Task was not given permission', '未启动：智能体任务未获得授权')
  const now = Date.now()
  if (items.every((it) => now - (trustDenied.get(it.key) ?? 0) < 60_000)) throw new Error(denied)
  const opts = {
    type: 'warning' as const,
    title: L('AssetForge', 'AssetForge', '造物工坊'),
    message: L(
      'Bu hattaki Ajan Görevi onay sormadan dış araç ya da terminal kullanacak. İzin verilsin mi?',
      'An Agent Task in this pipeline will use external tools or the terminal without asking. Allow it?',
      '此管线中的智能体任务将不经询问直接使用外部工具或终端。是否允许？'
    ),
    detail:
      describeTrust(items) +
      '\n\n' +
      L(
        'İzin bu bilgisayarda bu proje için verilir. Görev, araçlar ya da terminal ayarı değişirse yeniden sorulur. Hatlar’da düğümü seçip izni kaldırabilirsin.',
        'Permission is given on this computer for this project. If the task, the tools or the terminal setting change, you are asked again. You can remove it by selecting the node in Pipelines.',
        '授权仅适用于此电脑上的当前项目。任务、工具或终端设置发生变化时，会再次询问你。在“生成管线”中选择该节点即可撤销授权。'
      ),
    buttons: [L('Vazgeç', 'Cancel', '取消'), L('İzin ver ve başlat', 'Allow and start', '允许并启动')],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  }
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
  const res = win && !win.isDestroyed() ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts)
  if (res.response !== 1) {
    for (const it of items) trustDenied.set(it.key, Date.now())
    throw new Error(denied)
  }
  for (const it of items) grantTrust(it.key, `${it.pipelineName} / ${it.nodeId}`)
  writeLog('info', `[agent] izin verildi: ${items.map((it) => `${it.pipelineName}/${it.nodeId}`).join(', ')}`)
}

/** kind: 'window' pencere kapatılıyor, 'quit' uygulamadan çıkılıyor (tepsi menüsü, güncelleme, dil değişimi) */
function guardClose(kind: 'window' | 'quit'): Promise<void> {
  if (closeAsk) return closeAsk
  closeAsk = (async () => {
    const r = await flushRenderer()
    // Web sunucusu açıkken pencereyi kapatmak işleri durdurmaz: uygulama tepside çalışmayı sürdürür
    const keepsRunning = kind === 'window' && webRunning()
    const state = busyState(r)
    const lines = keepsRunning ? [] : describeBusy(state)
    if (!lines.length) return finishClose(kind)
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
    const pick = await askClose(lines, canWaitFor(state))
    if (pick === 'close') {
      writeLog('warn', `[app] üretim sürerken kapatıldı: ${lines.map((l) => l.text).join('; ')}`)
      finishClose(kind)
    } else if (pick === 'wait') closeWhenIdle(kind)
  })().finally(() => {
    closeAsk = null
  })
  return closeAsk
}

/** İki klasör yolu aynı mı (Windows'ta büyük / küçük harf fark etmez) */
const sameDir = (a: string, b: string): boolean => !!a && !!b && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()

/** Açılıştaki arayüz dili (sabit metinler bu dille oluştu) */
const BOOT_LANG = getLang()

const runner = new Runner(
  (job: Job) => {
    emit('job:update', job)
    taskbarJob(job)
    remoteOnJob(job)
    // Geliştirme: FORGE_AUTORUN ile başlatılan iş bitince sonucu yazdırıp kapan
    if (process.env.FORGE_AUTORUN && ['done', 'failed', 'canceled'].includes(job.status)) {
      console.log('[autorun] ' + JSON.stringify(job, null, 1))
      setTimeout(() => app.quit(), 500)
    }
  },
  {
    concurrency: () => getSettings().concurrency,
    parallelSteps: () => getSettings().parallelSteps ?? 3,
    useCache: () => getSettings().nodeCache ?? true,
    licenseGate: (pl) => (getSettings().commercialMode ? checkPipelineLicenses(pl, { paidPlans: getSettings().paidPlans ?? [] }) : { blocked: [], warnings: [] }),
    quality: () => getSettings().quality,
    onQuality: appendLedger
  }
)

// Bu oturumda sürmeyen "çalışıyor" kayıtları (uygulama iş ortasında kapandı) iptal edilmiş olarak düzeltilir
setLiveJobCheck((id) => runner.has(id))

const batches = new BatchManager(
  runner,
  (b) => emit('batch:update', b),
  (title, body) => {
    if (Notification.isSupported()) new Notification({ title, body }).show()
  }
)

function createWindow(): void {
  win = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#07080c',
    title: L('AssetForge', 'AssetForge', '造物工坊'),
    autoHideMenuBar: true,
    // Launcher görünümü: çerçevesiz, Windows pencere düğmeleri üst şeride bindirilir
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c9cdd6', height: 40 },
    icon: appIcon(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      spellcheck: false,
      // Arayüzün "otomatik" dili ana süreçle aynı kaynaktan (langBoot)
      additionalArguments: [`--forge-sys-locale=${SYSTEM_LOCALE}`]
    }
  })
  // Arayüz hatalarını da günlüğe yaz (yakalanmamış istisnalar konsola "error" olarak düşer)
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error' || e.level === 'warning') writeLog(`renderer:${e.level === 'error' ? 'error' : 'warn'}`, `${e.message} (${e.sourceId.split('/').pop()}:${e.lineNumber})`)
  })
  win.webContents.on('render-process-gone', (_e, d) => console.error('[renderer] süreç kapandı:', d.reason, d.exitCode))
  attachContextMenu(win)
  // Kapatma: önce arayüzdeki kaydedilmemiş değişiklik yazılır; üretim sürüyorsa sorulur (closeGuard)
  // Windows oturumu kapanıyor ya da bilgisayar kapanıyor: soru penceresi kapanmayı engellemesin
  win.on('query-session-end', () => {
    closeOk = true
  })
  win.on('session-end', () => {
    closeOk = true
  })
  win.on('close', (e) => {
    if (closeOk) return
    e.preventDefault()
    void guardClose('window')
  })
  win.on('closed', () => {
    win = null
    // Web sunucusu açıkken pencere kapandı, uygulama tepside sürüyor: sonraki çıkışta yine sorulsun
    if (closeOnce) {
      closeOnce = false
      closeOk = !!devHook
    }
  })
  win.on('unresponsive', () => console.warn('[renderer] pencere yanıt vermiyor'))
  win.on('responsive', () => console.info('[renderer] pencere yeniden yanıt veriyor'))
  const page = process.env.FORGE_PAGE ?? pageFromArgv(process.argv) ?? ''
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'] + (page ? '#' + page : ''))
  else win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: page })

  // Geliştirme: FORGE_SNAPSHOT=dosya.png → sayfa yüklenince ekran görüntüsü alıp kapanır
  const snap = process.env.FORGE_SNAPSHOT
  if (snap) {
    win.webContents.on('console-message', (e) => console.log(`[renderer:${e.level}] ${e.message}`))
    win.webContents.on('render-process-gone', (_e, d) => console.log('[renderer gone]', d.reason))
    // FORGE_SNAPSHOT_SIZE=1100x700: dar / kısa pencerede nasıl göründüğü
    const size = /^(\d+)x(\d+)$/.exec(process.env.FORGE_SNAPSHOT_SIZE ?? '')
    if (size) win.setSize(Number(size[1]), Number(size[2]))
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        // FORGE_SNAPSHOT_JS: çekimden önce çalışacak JS (ör. kaydırma)
        if (process.env.FORGE_SNAPSHOT_JS) {
          await win!.webContents.executeJavaScript(process.env.FORGE_SNAPSHOT_JS).catch(() => undefined)
          await new Promise((r) => setTimeout(r, 600))
        }
        for (let i = 0; i < 5; i++) {
          try {
            const img = await win!.webContents.capturePage()
            fs.writeFileSync(snap, img.toPNG())
            break
          } catch (e) {
            console.log('[snapshot failed]', (e as Error).message)
            await new Promise((r) => setTimeout(r, 1000))
          }
        }
        app.quit()
      }, 3500)
    })
  }
}

/** forge://local/<encoded path> → yalnızca proje klasörü içindeki dosyalar */
function registerFileProtocol(): void {
  protocol.handle('forge', (req) => {
    const url = new URL(req.url)
    const file = path.resolve(decodeURIComponent(url.pathname.slice(1)))
    if (!isInside(getSettings().projectDir, file)) return new Response('forbidden', { status: 403 })
    // Arayüz file:// kökenli; fetch (BVH önizleme) için CORS başlığı ekle
    return net.fetch(pathToFileURL(file).toString()).then((r) => {
      const headers = new Headers(r.headers)
      headers.set('Access-Control-Allow-Origin', '*')
      return new Response(r.body, { status: r.status, headers })
    })
  })
}

/** Tüm işlemler: masaüstü IPC'si ve web sunucusu aynı işleyicileri kullanır */
const registry = new Map<string, Handler>()

function handle<T extends unknown[], R>(channel: string, raw: (...args: T) => R | Promise<R>): void {
  // Hesapsız deneme: yapay zekâ istekleri ve üretim başlatma bir hak harcar; istek hata verirse hak geri verilir
  const cost = trialCost(channel)
  const fn = !cost
    ? raw
    : async (...args: T): Promise<R> => {
        const refund = reserveTrial(cost)
        try {
          return await raw(...args)
        } catch (e) {
          refund()
          throw e
        }
      }
  registry.set(channel, fn as unknown as Handler)
  ipcMain.handle(channel, async (_e, ...args) => {
    // Üyelik açıksa girişten önce yalnızca hesap, güncelleme ve tanılama işlemleri
    if (!accountAllows(channel)) return { ok: false, error: L('Önce AssetForge hesabınızla giriş yapın', 'Sign in with your AssetForge account first', '请先登录造物工坊账号') }
    // Süren istekler kapanış sorusunda listelenir (yapay zekâ, Unreal, ComfyUI…)
    const done = beginCall(channel)
    try {
      return { ok: true, value: await fn(...(args as T)) }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    } finally {
      done()
    }
  })
}

function registerIpc(): void {
  const dir = () => getSettings().projectDir

  handle('settings:get', () => {
    const s = publicSettings()
    if (currentCaller().role === 'owner') return s
    // Web'den bağlanan editör/izleyici: MCP anahtarı ve dış MCP başlık/ortam değerleri gizli
    return { ...s, mcpExpose: { ...s.mcpExpose, token: '' }, mcpServers: s.mcpServers.map((m) => ({ ...m, env: '', headers: '' })) }
  })
  handle('settings:set', async (patch: SettingsPatch) => {
    setSettings(patch)
    noteSettingsChanged(publicSettings())
    if (patch.cloudSync) void syncCloud()
    if (patch.mcpExpose) await startMcp()
    if (patch.web) await startWeb()
    // Dil değişti: ana süreçteki sabit metinler (yapay zekâ istemleri, düğüm adları) açılışta oluştuğu için
    // iş yoksa uygulama yeni dille yeniden başlar; iş sürüyorsa yalnızca arayüz yenilenir.
    // Geliştirme sunucusu Electron ile birlikte durur, bu yüzden geliştirmede yalnızca arayüz yenilenir.
    if (patch.language && getLang() !== BOOT_LANG && currentCaller().role === 'owner' && !process.env.ELECTRON_RENDERER_URL && !runner.busy() && !buildRunning() && !trailerRunning()) {
      writeLog('info', `[app] dil değişti (${BOOT_LANG} → ${getLang()}), yeniden başlatılıyor`)
      setTimeout(() => {
        app.relaunch()
        app.quit()
      }, 600)
    }
    return publicSettings()
  })

  handle('project:load', () => loadSynced(dir()))
  handle('project:save', (p: Project) => {
    const who = currentCaller()
    if (who.role !== 'owner') {
      const why = shellEscalation(loadProject(dir()), p)
      if (why) throw new Error(why)
    }
    // Başkası bu arada kaydettiyse değişiklikler birleştirilir; diğer pencerelere yeni hal gider
    const r = saveSynced(dir(), p)
    emit('project:changed', r.project, who.clientId)
    return { rev: r.rev, project: r.merged ? r.project : undefined }
  })
  handle('project:pickDir', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'], title: L('Proje klasörü seç', 'Choose project folder', '选择项目文件夹') })
    if (r.canceled || !r.filePaths[0]) return null
    setSettings({ projectDir: r.filePaths[0] })
    void syncCloud()
    return loadProject(r.filePaths[0])
  })

  handle('dialog:pickFiles', async (filters: { name: string; extensions: string[] }[], multi: boolean) => {
    const r = await dialog.showOpenDialog(win!, { properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters })
    return r.canceled ? [] : r.filePaths
  })

  handle('assets:import', (file: string) => importAssetList(file))
  handle('bible:extract', (pdfs: string[], current: Bible, categoryHint: string) => extractBible({ pdfs, current, categoryHint }))
  handle('design:generate', (project: Project, section: DesignSection, instruction: string, engine: AgentEngine) =>
    generateDesignSection({ project, section, instruction, engine, outDir: path.join(dir(), 'design', '.agent') })
  )
  handle('design:teachUe', (project: Project) => teachUe(project))
  // Yapay zekâ ile doldur: herhangi bir form ya da liste (önce sorular, sonra değerler; kaydetmez)
  handle('ai:ask', (input: AiFillInput) => aiAsk(input))
  handle('ai:fill', (input: AiFillInput) => aiFill(input))
  handle('story:ai', (input: StoryAiInput) => storyAi(input))
  // Ses Stüdyosu (yalnız sahip: dışarıdan dosya okur / diske yazar)
  handle('sound:list', () => listSounds(dir()))
  handle('sound:import', (files: string[]) => importSounds(dir(), Array.isArray(files) ? files.filter((f) => typeof f === 'string') : []))
  handle('sound:saveMix', (name: string, wav: Uint8Array) => saveMix(dir(), String(name ?? ''), wav))
  handle('sound:saveLoop', (name: string, wav: Uint8Array) => saveMix(dir(), String(name ?? ''), wav, 'loops'))
  handle('loops:ai', (input: LoopAiRequest) => loopAi(input))
  handle('sound:saveSfx', (name: string, wav: Uint8Array) => saveMix(dir(), String(name ?? ''), wav, 'sfx'))
  handle('sfx:ai', (input: SfxAiRequest) => sfxAi(input))
  handle('quality:ledger', () => readLedger())
  handle('quality:clear', () => clearLedger())
  handle('quality:ai', (input: QualityAiRequest) => qualityAi(input, readLedger()))
  handle('sound:saveAmbience', (name: string, wav: Uint8Array) => saveMix(dir(), String(name ?? ''), wav, 'ambience'))
  handle('amb:ai', (input: AmbAiRequest) => ambAi(input))
  handle('texture:save', (name: string, files: TexFile[]) => saveTexture(dir(), String(name ?? ''), files))
  handle('texture:ai', (input: TexAiRequest) => texAi(input))
  handle('texture:show', (folder: string) => showInsideProject(String(folder ?? ''), dir()))
  handle('vfx:save', (name: string, png: Uint8Array, meta: unknown) => saveVfx(dir(), String(name ?? ''), png, meta))
  handle('vfx:ue', (file: string, meta: unknown) => sendVfxToUe(dir(), loadProject(dir()), String(file ?? ''), meta))
  handle('vfx:ai', (input: VfxAiRequest) => vfxAi(input))
  handle('music:save', (name: string, wav: Uint8Array, meta: unknown) => saveMusic(dir(), String(name ?? ''), wav, meta))
  handle('music:ue', (items: unknown) => sendMusicToUe(dir(), loadProject(dir()), items))
  handle('music:ai', (input: MusicAiRequest) => musicAi(input))
  handle('uistudio:save', (name: string, theme: unknown, textures: unknown, sounds: unknown) => saveUi(dir(), String(name ?? ''), theme, textures, sounds))
  handle('uistudio:ue', (name: string) => sendUiToUe(dir(), loadProject(dir()), String(name ?? '')))
  handle('uistudio:ai', (input: UiAiRequest) => uiAi(input))
  handle('app:cancelClose', () => stopWaiting())
  handle('pixel:list', () => listPixel(dir()))
  handle('pixel:save', (doc: unknown) => savePixel(dir(), doc))
  handle('pixel:remove', (id: string) => removePixel(dir(), id))
  handle('pixel:export', (name: string, files: PixelExportFile[]) => exportPixel(dir(), String(name ?? ''), files))
  handle('pixel:readImage', (file: string) => readImage(file))
  handle('pixel:palette', (input: PaletteAiRequest) => paletteAi(input))
  handle('pixel:sprite', (input: SpriteAiRequest) => spriteAi(input))
  handle('pixel:image', (input: SpriteImageRequest) => spriteImage(dir(), input))

  // Dış araçlar (yalnızca masaüstü sahibi): Blender köprüsü, Krita / GIMP / Audacity… ile aç
  handle('external:tools', () => publicTools(detectTools(getSettings().blenderPath, true)))
  handle('external:open', (toolId: string, file: string, jobId?: string) =>
    openWith(String(toolId ?? ''), file, typeof jobId === 'string' && jobId ? jobId : undefined, { dir: dir(), blenderPath: getSettings().blenderPath, lang: getLang(), emit }, (f) =>
      openInsideProject(f, dir())
    )
  )
  handle('external:revert', (jobId: string, file: string) => {
    const job = revertModelEdit(dir(), String(jobId ?? ''), String(file ?? ''))
    emit('job:update', job)
    return job
  })
  handle('story:exportMd', (project: Project) => {
    const file = path.join(dir(), 'story', 'Story.md')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, storyMarkdown(project))
    return file
  })
  handle('gamedata:generate', (project: Project, tables: GameDataTable[], instruction: string, engine: AgentEngine) =>
    generateGameData({ project, tables, instruction, engine, outDir: path.join(dir(), 'gamedata', '.agent') })
  )
  handle('gamedata:exportFiles', (project: Project) => {
    const out = path.join(dir(), 'gamedata')
    fs.mkdirSync(out, { recursive: true })
    const d = normalizeGameData(project.gameData)
    for (const [t, csv] of Object.entries(gameDataCsv(project, d))) fs.writeFileSync(path.join(out, `${t}.csv`), csv)
    fs.writeFileSync(path.join(out, 'gamedata.json'), JSON.stringify(d, null, 2))
    return out
  })
  handle('gamedata:exportUe', (project: Project, tables?: GameDataTable[]) => exportGameDataToUe(project, tables, path.join(dir(), 'gamedata')))
  handle('gameplay:build', (project: Project, o?: { only?: string[]; rebuild?: boolean }) => buildGameplay(project, o))
  handle('umg:build', (project: Project, o?: { rebuild?: boolean }) => buildUmg(project, o))
  handle('slice:build', (project: Project, o?: SliceOptions) => buildSlice(project, o))
  const ledgerOf = (project: Project) => {
    const entries = buildLedger(project, listJobs(dir(), 100000), { paidPlans: getSettings().paidPlans ?? [] })
    return { entries, steam: steamDisclosure(entries) }
  }
  handle('release:ledger', (project: Project) => ledgerOf(project))
  handle('release:pack', (project: Project, o: PackOptions) => buildPack(project, dir(), listJobs(dir(), 100000), { paidPlans: getSettings().paidPlans ?? [] }, o))
  handle('release:ueProject', (rs?: ReleaseSettings) => ueProjectInfo(rs))
  handle('release:images', (project: Project) => producedImages(project, listJobs(dir(), 100000)))
  handle('release:promo', (project: Project, o: PromoOptions) => runPromo(project, dir(), o))
  handle('release:shots', (o: ShotOptions) => captureScreenshots(dir(), o))
  handle('release:build', async (project: Project, rs: ReleaseSettings, o: BuildOptions) => {
    // UAT saniyede yüzlerce satır yazar: arayüze 250 ms'lik demetler halinde
    let buf: string[] = []
    const flush = () => {
      if (buf.length) emit('release:build:log', buf)
      buf = []
    }
    const timer = setInterval(flush, 250)
    try {
      return await runBuild(
        project,
        dir(),
        rs,
        o,
        (l) => buf.push(l),
        (s) => emit('release:build:stage', s)
      )
    } finally {
      clearInterval(timer)
      flush()
    }
  })
  handle('release:fixPlugins', async (rs: ReleaseSettings, names: string[]) => {
    if (buildRunning()) throw new Error(L('Derleme sürerken .uproject değiştirilmez', 'The .uproject is not changed while a build is running', '构建运行期间无法修改 .uproject'))
    const info = await ueProjectInfo(rs)
    return { uproject: info.uproject, ...restrictPluginsToEditor(info.uproject, names) }
  })
  handle('release:build:cancel', () => cancelBuild())
  handle('release:build:running', () => buildRunning())
  handle('release:trailer', (project: Project, o: TrailerOptions) => buildTrailer(project, dir(), o, (m) => emit('release:trailer:progress', m)))
  handle('release:trailer:cancel', () => cancelTrailer())
  handle('release:trailer:running', () => trailerRunning())
  handle('release:trailer:sounds', (project: Project) => trailerSounds(project))
  handle('release:export', (project: Project) => {
    const out = path.join(dir(), 'release')
    fs.mkdirSync(out, { recursive: true })
    const { entries, steam } = ledgerOf(project)
    fs.writeFileSync(path.join(out, 'ledger.md'), ledgerMarkdown(project, entries))
    fs.writeFileSync(path.join(out, 'ledger.csv'), ledgerCsv(entries))
    fs.writeFileSync(path.join(out, 'ledger.json'), JSON.stringify(entries, null, 2))
    fs.writeFileSync(path.join(out, 'steam_ai_disclosure.txt'), steam + '\n')
    return out
  })
  handle('design:exportMd', (project: Project) => {
    const file = path.join(dir(), 'design', 'GDD.md')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, designMarkdown(project))
    return file
  })

  handle('run:start', async (pipelineId: string, assetIds: string[], group?: string) => {
    const project = loadProject(dir())
    await askAgentTrust(project, dir(), [pipelineId])
    return runner.start(project, dir(), pipelineId, assetIds, typeof group === 'string' && group ? { group: group.slice(0, 80) } : {})
  })
  handle('run:cancel', (jobId: string) => runner.cancel(jobId))
  handle('run:estimate', (assetIds: string[], o: { pipelineId?: string; skipDone?: boolean } = {}) =>
    batches.plan(loadProject(dir()), dir(), assetIds, { ...o, concurrency: getSettings().concurrency })
  )
  handle('batch:start', async (assetIds: string[], o: Omit<StartOptions, 'concurrency'>) => {
    const project = loadProject(dir())
    const ids = new Set(Array.isArray(assetIds) ? assetIds : [])
    const pipelines = project.assets.filter((a) => ids.has(a.id)).map((a) => pipelineFor(project, a, o?.pipelineId))
    await askAgentTrust(
      project,
      dir(),
      pipelines.filter((x): x is string => !!x)
    )
    return batches.start(project, dir(), assetIds, { ...o, concurrency: getSettings().concurrency })
  })
  // Ajan Görevi izni: düğüm paneli düzenlenmekte olan değerlerle sorar; vermek / kaldırmak yalnızca sahibin (policy.ts)
  const trustOf = (pipelineId: string, nodeId: string, params: unknown): TrustItem => {
    const pl = loadProject(dir()).pipelines.find((x) => x.id === pipelineId)
    const values: Record<string, ParamValue> = {}
    if (params && typeof params === 'object')
      for (const [k, v] of Object.entries(params as Record<string, unknown>)) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') values[k] = v
    return trustItem(dir(), { id: String(pipelineId ?? ''), name: pl?.name ?? String(pipelineId ?? '') }, String(nodeId ?? ''), values, getSettings().mcpServers)
  }
  const trustView = (it: TrustItem): AgentTrustView => ({ needs: it.needs, granted: it.granted, servers: it.servers, shell: it.shell })
  handle('agent:trust:state', (pipelineId: string, nodeId: string, params: unknown) => trustView(trustOf(pipelineId, nodeId, params)))
  handle('agent:trust:grant', (pipelineId: string, nodeId: string, params: unknown) => {
    const it = trustOf(pipelineId, nodeId, params)
    if (it.needs) grantTrust(it.key, `${it.pipelineName} / ${it.nodeId}`)
    return trustView(trustOf(pipelineId, nodeId, params))
  })
  handle('agent:trust:revoke', (pipelineId: string, nodeId: string, params: unknown) => {
    revokeTrust(trustOf(pipelineId, nodeId, params).key)
    return trustView(trustOf(pipelineId, nodeId, params))
  })
  handle('agent:skills', () => appSkills().skills.map(skillInfo))
  handle('batch:list', () => listBatches(dir(), (id) => batches.isLive(id)))
  handle('batch:stop', (id: string) => batches.stop(id))
  handle('batch:retry', (id: string) => batches.retry(loadProject(dir()), dir(), id))
  handle('batch:report', (id: string) => readReport(dir(), id))
  handle('cache:clear', () => clearCache(dir()))
  handle('jobs:list', () => listJobs(dir()))

  handle('ue:discover', () => discoverUe())
  handle('ue:status', () => ueStatus())
  handle('ue:reveal', (assetId: string) => revealInUe(loadProject(dir()), String(assetId ?? '')))
  handle('ue:tidy', (apply: boolean) => tidyUe(loadProject(dir()), apply === true))
  handle('ue:collections', () => syncUeCollections(loadProject(dir())))
  handle('ue:searchable', () => makeUeSearchable(loadProject(dir())))
  handle('ue:audit', () => auditUe(loadProject(dir())))
  handle('ue:show', (paths: string[]) => showInUe(paths))
  handle('world:env', async (regionId: string) => {
    const region = loadProject(dir()).world?.regions.find((r) => r.id === regionId)
    if (!region) throw new Error(L('Bölge bulunamadı', 'Region not found', '找不到区域'))
    return applyEnvironment(region)
  })
  handle('world:scatter', (regionId: string, o?: ScatterOptions) => runScatter(loadProject(dir()), listJobs(dir(), 100000), regionId, o))
  handle('map:load', (id: string) => loadMapRasters(dir(), String(id ?? '')))
  handle('map:save', (id: string, res: number, height: Uint16Array | null, paint: Uint8Array | null, paintSize?: number) =>
    saveMapRasters(dir(), String(id ?? ''), Number(res), height ?? null, paint ?? null, paintSize ? Number(paintSize) : undefined)
  )
  handle('map:trash', (id: string) => trashMap(dir(), String(id ?? '')))
  handle('map:readImage', (file: string) => decodeImage(String(file ?? '')))
  handle('map:export', (id: string, o?: MapUeOptions) => {
    const r = exportMap(dir(), loadProject(dir()), String(id ?? ''), o ?? {})
    return { folder: r.folder, files: r.files }
  })
  handle('map:ue', (id: string, o?: MapUeOptions) => sendMapToUe(dir(), loadProject(dir()), String(id ?? ''), o ?? {}))
  handle('map:helper', () => helperStatus())
  handle('map:level', (id: string) => mapLevelStatus(loadProject(dir()), String(id ?? '')))
  handle('map:ueRemove', (id: string) => removeMapFromUe(loadProject(dir()), String(id ?? '')))
  handle('menuScene:ue', (o?: { rebuildMenus?: boolean }) => sendMenuSceneToUe(loadProject(dir()), { rebuildMenus: !!o?.rebuildMenus }))
  handle('map:storyAi', (digest: string, engine: AiEngine, prompt?: string) =>
    aiPlaceStory({ project: loadProject(dir()), digest: String(digest ?? '').slice(0, 20000), engine, prompt: String(prompt ?? '').slice(0, 4000) })
  )
  handle('map:installHelper', () => installHelper())
  handle('setup:status', () => ({ blender: !!getSettings().blenderPath && fs.existsSync(getSettings().blenderPath) }))
  handle('test:claude', () => testClaude())
  handle('test:meshy', () => balance())
  handle('test:comfy', (id?: string, draft?: { url?: string; token?: string }) => testServer(id || managedServer().id, draft))
  // Yerel ComfyUI: kurulum, başlat/durdur, tarayıcıda düğüm editörünü aç
  handle('comfy:status', () => comfyLocalStatus())
  handle('comfy:step', (step: string) => comfyLocalStep(step, (line) => emit('comfy:log', line)))
  handle('comfy:logs', () => comfyLocalLogs())
  handle('comfy:open', (id?: string) => openExternal(normalizeComfyUrl((id && findServer(id)?.url) || managedServer().url)))
  // Birden çok sunucu ve workflow kitaplığı
  handle('comfy:servers', () => serverStates())
  handle('comfy:pack:status', () => packStatus())
  handle('comfy:pack:download', (id: string) =>
    downloadPack(
      id,
      (line) => emit('comfy:log', line),
      (pr) => emit('comfy:pack:progress', pr)
    )
  )
  handle('comfy:discover', () => discoverLocal())
  handle('comfy:wf:import', (o: { file?: string; json?: string; name?: string }) => importWorkflow(o))
  handle('comfy:wf:replace', (id: string, o: { file?: string; json?: string }) => replaceWorkflow(id, o))
  handle('comfy:wf:update', (id: string, patch: { name?: string; serverId?: string }) => updateWorkflow(id, patch))
  handle('comfy:wf:remove', (id: string) => removeWorkflow(id))
  handle('comfy:wf:duplicate', (id: string) => duplicateWorkflow(id))
  handle('comfy:wf:default', (id: string) => setDefaultWorkflow(id))
  handle('comfy:wf:fit', (id: string) => fitWorkflow(id))
  handle('comfy:wf:show', (id: string) => shell.showItemInFolder(workflowFilePath(id)))
  // Özel arka uçlar (git deposundan) ve Gradio uygulamaları
  const backendLog = (id: string) => (line: string) => emit('backends:log', { id, line })
  handle('backends:status', () => backendStatuses())
  handle('backends:add', (url: string) => addBackend(url, backendLog('_add')))
  handle('backends:recipe', (id: string, json: string) => updateRecipe(id, json))
  handle('backends:install', (id: string) => installBackend(id, backendLog(id)))
  handle('backends:start', (id: string) => ensureBackend(id, backendLog(id)))
  handle('backends:stop', (id: string) => stopBackend(id))
  handle('backends:logs', (id: string) => backendLogs(id))
  handle('backends:remove', (id: string) => removeBackend(id))
  handle('backends:folder', (id: string) => shell.openPath(backendFolder(id)))
  handle('backends:open', (id: string) => openExternal(backendUrl(getBackend(id))))
  handle('gradio:inspect', (url: string) => gradioEndpoints(normalizeComfyUrl(url)))

  // Brief Chat
  handle('brief:create', (seed?: { title?: string; kind?: AssetKind; mode?: BriefMode }) => ({ ...createBrief(dir(), seed), history: [] }))
  handle('brief:list', () => listBriefs(dir()))
  handle('brief:get', (id: string) => {
    const b = loadBrief(dir(), id)
    return b ? { ...b, history: [] } : null
  })
  handle('brief:send', (id: string, input: BriefInput) => sendBrief(dir(), loadProject(dir()), id, input, (ev) => emit('brief:event', ev)))
  handle('brief:patch', (id: string, patch: Partial<Pick<Brief, 'title' | 'kit' | 'status' | 'committedAssetIds' | 'mode'>>) => {
    const b = loadBrief(dir(), id)
    if (!b) throw new Error(L('Brief bulunamadı', 'Brief not found', '找不到需求简报'))
    // Yalnız bilinen alanlar: sohbet geçmişi ve maliyet arayüzden değiştirilemez
    const { title, kit, status, committedAssetIds, mode } = patch
    Object.assign(b, Object.fromEntries(Object.entries({ title, kit, status, committedAssetIds }).filter(([, v]) => v !== undefined)), mode ? { mode: mode === 'auto' ? 'auto' : 'guided' } : {}, {
      updatedAt: Date.now()
    })
    saveBrief(dir(), b)
    return { ...b, history: [] }
  })
  handle('brief:delete', (id: string) => deleteBrief(dir(), id))
  handle('brief:toAssets', (id: string) => {
    const b = loadBrief(dir(), id)
    if (!b) throw new Error(L('Brief bulunamadı', 'Brief not found', '找不到需求简报'))
    const p = loadProject(dir())
    // Oyun türünün tercih ettiği hazır hat (ör. 2D oyunda karakter → 2D sprite hattı), yoksa genel öneri
    return briefToAssets(b, p.assets, (a) => (a.dynamic ? undefined : genrePipeline(p.bible, a.kind)) ?? suggestPipeline(a))
  })
  handle('library:thumbs', () => libraryThumbnails(dir()))

  // Tasarım dili: oyunun görsellerini projeye al, birlikte bakıp tasarım dilini çıkar (Atölye → Oyununu tanıt)
  const shrinkImage: Shrink = (file) => {
    const img = nativeImage.createFromPath(file)
    if (img.isEmpty()) return null
    const { width, height } = img.getSize()
    if (Math.max(width, height) <= 1568 && fs.statSync(file).size < 4 * 1024 * 1024) return null
    const small = width >= height ? img.resize({ width: 1568, quality: 'best' }) : img.resize({ height: 1568, quality: 'best' })
    return { buf: small.toJPEG(88), ext: '.jpg' }
  }
  handle('style:import', (files: string[]) => importStyleRefs(dir(), Array.isArray(files) ? files.slice(0, 40) : [], shrinkImage))
  handle('style:analyze', (input: StyleAnalyzeInput) => analyzeStyle(dir(), input))

  // Kimodo (NVIDIA hareket üretimi)
  handle('kimodo:status', () => kimodoStatus())
  // Gereksinimler: iş başlamadan önce neyin eksik olduğu (shared/needs.ts)
  handle('needs:status', () => needsReport())
  handle('needs:check', (q: NeedsQuery) => missingNeeds(loadProject(dir()), q ?? {}))
  handle('kimodo:step', (step: string) => kimodoStep(step, (line) => emit('kimodo:log', line)))
  handle('kimodo:logs', () => kimodoLogs())
  handle('kimodo:precheck', () => kimodoPrecheck())
  handle('kimodo:install', async () => {
    const log = (line: string) => emit('kimodo:log', line)
    await kimodoInstall(log)
    await ensureKimodo(undefined, log)
  })
  handle('kimodo:suggest', async (text: string, character: string) => {
    const { data, usd } = await suggestMotion(loadProject(dir()).bible, text, character)
    return { ...data, usd }
  })

  // Animasyon sistemleri
  const sysCtx = () => ({ dir: dir(), runner, notify: (p: Project) => emit('project:changed', adoptSynced(getSettings().projectDir, p)) })
  handle('animsys:list', (characterId?: string) => listSystems(dir(), characterId))
  handle('animsys:create', (kind: AnimSystemKind, characterId: string, name?: string, style?: string) => saveSystem(sysCtx(), newAnimSystem(kind, characterId, name, style)))
  handle('animsys:save', (sys: AnimSystem) => saveSystem(sysCtx(), sys))
  handle('animsys:delete', (id: string, withAssets?: boolean) => deleteSystem(sysCtx(), id, !!withAssets))
  handle('animsys:states', (id: string) => systemStates(dir(), getSystem(dir(), id)))
  handle('animsys:plan', async (id: string, request: string) => {
    const p = loadProject(dir())
    const sys = getSystem(dir(), id)
    const ch = p.assets.find((a) => a.id === sys.characterId)
    const { data, usd } = await planAnimSystem(
      p.bible,
      { kind: sys.kind, title: animSystemInfo(sys.kind).title, style: sys.style, clips: sys.clips.map(({ assetId: _a, ...c }) => c) },
      ch ? `${ch.name}: ${ch.description}` : '',
      request
    )
    const next = saveSystem(sysCtx(), { ...applyPlan(sys, data), description: request || sys.description })
    return { system: next, rationale: data.rationale, usd }
  })
  handle('animsys:produce', (id: string, opts?: ProduceOptions) => {
    // Kimodo kurulu değilse klipler kuyruğa girip tek tek düşmesin: ne eksik olduğu hemen söylenir
    const why = kimodoSetupProblem()
    if (why) throw new Error(why)
    return produceSystem(sysCtx(), id, { ...opts, log: (m) => console.log('[animsys]', m) })
  })
  handle('animsys:stop', (id: string) => stopProduce(sysCtx(), id))
  handle('animsys:build', (id: string) => buildSystemInUe(sysCtx(), id))

  // Yapımcı asistanı
  const deps = {
    runner,
    notify: (p: Project) => emit('project:changed', adoptSynced(getSettings().projectDir, p)),
    emit: (e: unknown) => emit('agent:event', e)
  }
  handle('agent:clis', (force?: boolean) => agentClis(!!force))
  handle('agent:list', () => listConvs(dir()))
  handle('agent:get', (id: string) => {
    const c = loadConv(dir(), id)
    return c ? { ...c, history: [] } : null
  })
  handle('agent:create', (providerId?: string) => ({ ...createConv(dir(), providerId), history: [] }))
  handle('agent:send', (id: string, input: AgentInput) => sendAgent(dir(), id, input, deps))
  handle('agent:approve', (id: string, toolId: string, ok: boolean) => approve(id, toolId, ok))
  handle('agent:stop', (id: string) => stopConv(id))
  handle('agent:delete', (id: string) => deleteConv(dir(), id))

  // Sağlayıcılar ve MCP
  handle('llm:test', async (providerId: string) => {
    const p = allProviders().find((x) => x.id === providerId)
    if (!p) throw new Error(L('Sağlayıcı bulunamadı', 'Provider not found', '找不到服务商'))
    if (p.kind === 'openai') return oaTest(p)
    if (p.kind === 'cli') return cliTest(p)
    if (p.builtin) return testClaude()
    const r = await clientFor(p).messages.create({ model: p.model, max_tokens: 20, messages: [{ role: 'user', content: 'Sadece "hazır" yaz.' }] })
    return `${r.model}: ${r.content.map((b) => (b.type === 'text' ? b.text : '')).join('')}`
  })
  // Bu bilgisayardaki Claude Code / Codex: durum, tek tıkla kullan, giriş penceresi
  // Tarama: hiçbir görev çalışan bir dil modeline ulaşmıyorsa bulunan CLI kendiliğinden seçilir
  handle('llm:clis', async () => {
    const list = await cliStatus()
    const auto = await autoPickLlm({ status: list }).catch(() => null)
    if (auto) {
      emit('settings:changed', publicSettings())
      emit('llm:auto', { message: auto.message })
    }
    return list
  })
  handle('llm:selectCli', (engine: CliEngine) => {
    if (engine !== 'claude' && engine !== 'codex') throw new Error(L('Bilinmeyen CLI', 'Unknown CLI', '未知的 CLI'))
    selectCli(engine)
    return publicSettings()
  })
  // "Otomatik seç": Claude API anahtarı, yoksa bu bilgisayardaki Claude Code / Codex
  handle('llm:auto', async () => {
    const r = await autoPickLlm({ force: true })
    return { message: r?.message ?? '', settings: publicSettings() }
  })
  handle('llm:assignClaude', () => {
    assignClaudeApi(true)
    return publicSettings()
  })
  // Elle girilen anahtar: önce servise sorulur, sonra kaydedilir
  handle('keys:save', (name: KeyService, value: string) => saveKey(name, value))
  handle('llm:cliLogin', (engine: CliEngine) => {
    if (engine !== 'claude' && engine !== 'codex') throw new Error(L('Bilinmeyen CLI', 'Unknown CLI', '未知的 CLI'))
    cliLogin(engine)
  })
  // Üyelik (yalnızca bu bilgisayarda; web'den bağlananlar ana bilgisayarın hesabını görmez)
  handle('account:state', () => (currentCaller().kind === 'web' ? accountStateForWeb() : accountState()))
  handle('account:signUp', (input: AccountSignUp) => signUpAccount(input))
  handle('account:signIn', (email: string, password: string) => signInAccount(email, password))
  handle('account:verify', (email: string, code: string, kind: 'signup' | 'recovery') => verifyAccount(email, code, kind))
  handle('account:resend', (email: string) => resendAccount(email))
  handle('account:recover', (email: string) => recoverAccount(email))
  handle('account:setPassword', (password: string) => setNewPassword(password))
  handle('account:update', (patch: { name?: string; usageStats?: boolean }) => updateAccount(patch))
  handle('account:signOut', () => signOutAccount())
  handle('account:delete', () => deleteAccount())
  handle('account:admin', () => adminUsers())
  handle('account:adminInstalls', () => adminInstalls())
  handle('account:guest', () => continueAsGuest())
  handle('account:survey', (answers: SurveyAnswers | null) => submitSurvey(answers))
  handle('account:anon', (on: boolean) => setAnonStats(on))
  handle('account:nudged', () => dismissNudge())
  handle('account:track', (page: string) => trackPage(page))
  // Giriş ekranının duyuruları ve planları (girişten önce de açık: account: kanalı)
  handle('account:news', () => getNews())
  // Web'den (ya da başka bilgisayardan) istenen üretim: bu bilgisayar işi alır, dosyalar burada kalır
  handle('remote:state', () => remoteState())
  handle('remote:enable', (on: boolean) => setRemoteEnabled(on === true))
  handle('remote:devices', () => remoteDevices())
  handle('remote:jobs', () => remoteJobs())
  handle('remote:cancel', (id: string) => remoteCancel(String(id ?? '')))
  handle('remote:send', () => {
    throw new Error(
      L(
        'Masaüstünde üretimi doğrudan başlatın; masaüstüne iş göndermek web sürümünden yapılır',
        'Start production directly on the desktop; sending work to a desktop is done from the web version',
        '请直接在桌面端开始生成；向桌面端发送任务需在网页版中操作'
      )
    )
  })
  handle('cloud:state', () => cloudState())
  handle('cloud:sync', () => syncCloud())
  handle('cloud:list', () => listCloudProjects())
  handle('cloud:delete', (id: string) => deleteCloudProject(String(id)))
  // Masaüstünde yeni proje bir klasördür (Ayarlar → Genel ve proje); boş bulut projesi yalnız web sürümünde açılır
  handle('cloud:create', () => {
    throw new Error(
      L(
        'Masaüstünde yeni proje için Ayarlar → Genel ve proje’den boş bir klasör seçin',
        'On the desktop, choose an empty folder in Settings → General and project to start a new project',
        '要新建项目，请在桌面端打开“设置 → 常规与项目”，选择一个空文件夹。'
      )
    )
  })
  // Bulut projesini boş bir klasöre indirir ve onu açar
  handle('cloud:download', async (id: string) => {
    const r = await dialog.showOpenDialog(win!, {
      properties: ['openDirectory', 'createDirectory'],
      title: L('Projenin indirileceği boş klasör', 'Empty folder for the project', '用于下载项目的空文件夹')
    })
    if (r.canceled || !r.filePaths[0]) return null
    const p = await downloadCloudProject(String(id), r.filePaths[0])
    setSettings({ projectDir: r.filePaths[0] })
    return adoptSynced(r.filePaths[0], p)
  })
  handle('mcp:status', async () => ({ servers: await mcpStatus(), expose: { running: mcpServerRunning(), url: mcpUrl() } }))
  handle('mcp:test', (id: string) => mcpTest(id))

  // Hızlı bağlantı: servis sayfasını tarayıcıda aç, anahtarı yakala
  handle('connect:start', (service: ConnectService) =>
    connectStart(
      service,
      (e: ConnectEvent) => emit('connect:event', e),
      () => {
        if (win?.isMinimized()) win.restore()
        win?.flashFrame(true)
      }
    )
  )
  handle('connect:cancel', () => connectCancel())
  handle('connect:tryClipboard', () => connectTryClipboard())

  handle('shell:openPath', (p: string) => openInsideProject(p, dir()))
  handle('shell:showItem', (p: string) => showInsideProject(p, dir()))

  // Web sunucusu: hesaplar, davetler, durum
  handle('web:me', () => {
    const c = currentCaller()
    return { name: c.name, role: c.role, web: c.kind === 'web' }
  })
  handle('web:status', (): WebStatus => {
    const cfg = getSettings().web
    return {
      running: webRunning(),
      port: cfg.port,
      urls: webRunning() ? webUrls() : [],
      error: webError(),
      ownerSet: ownerSet(),
      users: listUsers(),
      invites: listInvites(inviteBase()),
      online: onlineClients().map((c) => ({ name: c.name, role: c.role, since: c.since }))
    }
  })
  handle('web:setOwner', (name: string, password: string) => setOwner(name, password))
  handle('web:invite', (role: WebRole, hours?: number, maxUses?: number) => {
    const inv = createInvite(role, hours, maxUses)
    return `${inviteBase()}/join/${inv.token}`
  })
  handle('web:revokeInvite', (token: string) => revokeInvite(token))
  handle('web:removeUser', (id: string) => {
    removeUser(id)
    dropUser(id)
  })
  handle('web:setRole', (id: string, role: WebRole) => {
    setRole(id, role)
    dropUser(id)
  })
  // Pencereyi kapat, sunucu bildirim alanında çalışmaya devam etsin
  handle('web:headless', () => {
    if (!webRunning()) throw new Error(L('Önce web sunucusunu açın', 'Turn on the web server first', '请先启动 Web 服务器'))
    ensureTray()
    setTimeout(() => win?.close(), 100)
  })

  // Tanılama: hata bildirimine eklenecek dosya ve günlük klasörü
  handle('diag:save', () => saveDiagnostics(win))
  handle('diag:openLogs', async () => {
    const err = await shell.openPath(logDir())
    if (err) throw new Error(err)
  })

  // Uygulama güncellemesi (yalnızca sahip: web'den bağlanan kişiler göremez ve kuramaz)
  handle('update:state', () => updateState())
  handle('update:check', () => checkUpdates(false))
  handle('update:download', () => downloadUpdate())
  handle('update:install', () => installUpdate())
}

/** Davet bağlantısı için adres: ağa açıksa bu bilgisayarın ağ adresi */
function inviteBase(): string {
  const cfg = getSettings().web
  const urls = webUrls(cfg.port, cfg.lan)
  return urls[urls.length > 1 ? 1 : 0]
}

function startWeb(): Promise<void> {
  return syncWebServer(getSettings().web, {
    registry,
    rendererDir: path.join(__dirname, '../renderer'),
    projectDir: () => getSettings().projectDir,
    diagnostics: buildDiagnostics
  }).then(() => updateTray())
}

let tray: Tray | null = null

function trayMenu(): Menu {
  const urls = webRunning() ? webUrls() : []
  return Menu.buildFromTemplate([
    { label: L('AssetForge’u aç', 'Open AssetForge', '打开造物工坊'), click: () => showWindow() },
    { type: 'separator' },
    {
      label: webRunning()
        ? L(`Web sunucusu açık · ${onlineClients().length} bağlı`, `Web server is on · ${onlineClients().length} connected`, `Web 服务器已开启 · ${onlineClients().length} 个连接`)
        : L('Web sunucusu kapalı', 'Web server is off', 'Web 服务器已关闭'),
      enabled: false
    },
    ...urls.map((u) => ({ label: L(`Kopyala: ${u}`, `Copy: ${u}`, `复制：${u}`), click: () => clipboard.writeText(u) })),
    { type: 'separator' },
    { label: L('Çık', 'Quit', '退出'), click: () => app.quit() }
  ])
}

function updateTray(): void {
  tray?.setContextMenu(trayMenu())
  tray?.setToolTip(
    webRunning()
      ? L(`AssetForge — web sunucusu açık (${webUrls()[0]})`, `AssetForge — web server is on (${webUrls()[0]})`, `造物工坊 — Web 服务器已开启（${webUrls()[0]}）`)
      : L('AssetForge', 'AssetForge', '造物工坊')
  )
}

/** Uygulama simgesi (PNG): kurulu uygulamada resources/icon.png (package.json extraResources), geliştirmede build/icon.png */
function appIcon(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(app.getAppPath(), 'build', 'icon.png')
}

/** Pencere yokken uygulamanın yaşadığını gösteren bildirim alanı simgesi */
function ensureTray(): void {
  if (tray) return updateTray()
  const png = appIcon()
  const make = (img: Electron.NativeImage) => {
    if (tray) return
    tray = new Tray(img.resize({ width: 16, height: 16 }))
    tray.on('click', () => showWindow())
    // Menü her açılışta tazelensin (bağlı kişi sayısı, adresler)
    tray.on('right-click', () => tray?.popUpContextMenu(trayMenu()))
    updateTray()
  }
  if (fs.existsSync(png)) make(nativeImage.createFromPath(png))
  else app.getFileIcon(process.execPath, { size: 'small' }).then(make, () => make(nativeImage.createEmpty()))
}

function showWindow(): void {
  if (!win) {
    console.info('[app] pencere açılıyor')
    createWindow()
  } else {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
}

function startMcp(): Promise<void> {
  return syncMcpServer(
    () => ({ dir: getSettings().projectDir, runner, notify: (p: Project) => emit('project:changed', adoptSynced(getSettings().projectDir, p)) }),
    (name) => emit('agent:external', name)
  )
}

app.on('child-process-gone', (_e, d) => {
  if (d.reason !== 'clean-exit') console.error('[app] alt süreç kapandı:', d.type, d.reason, d.exitCode, d.name ?? '')
})

app.whenReady().then(() => {
  migrateLegacyWorkflow()
  hardenApp()
  setupJumpList()
  registerFileProtocol()
  registerIpc()
  setDesktopSink((channel, payload) => {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
  })
  // Üyelik: kayıtlı oturum arka planda doğrulanır; giriş yoksa pencere giriş ekranıyla açılır
  // Bulut: proje her kaydedildiğinde gönderilir, girişte ve birkaç dakikada bir buluttaki değişiklikler alınır
  initCloud({
    enabled: () => getSettings().cloudSync !== false,
    dir: () => getSettings().projectDir,
    onPulled: (d, p) => {
      // Web'den gelen iş başka bir projeyi eşitleyebilir: arayüze yalnızca açık projenin yeni hali gider
      const r = adoptSynced(d, p)
      if (sameDir(d, getSettings().projectDir)) emit('project:changed', r)
    },
    emit: (st) => emit('cloud:state', st)
  })
  onProjectSaved(noteProjectSaved)
  initRemote({
    cloudOn: () => getSettings().cloudSync !== false,
    prepare: prepareCloudProject,
    start: (p, d, pl, ids) => {
      assertNeeds(p, { pipelineIds: [pl] })
      return runner.start(p, d, pl, ids, { group: 'web', external: sameDir(d, getSettings().projectDir) ? undefined : p.name })
    },
    finished: (d, done) => {
      // Açık proje değilse asset durumlarını arayüz yazamaz: dosyaya burada yazılır (açıksa arayüz yazdı ve kaydetti)
      if (done.length && !sameDir(d, getSettings().projectDir)) {
        try {
          const p = loadProject(d)
          saveProject(d, { ...p, assets: p.assets.map((a) => (done.includes(a.id) ? { ...a, status: 'Üretildi' } : a)) })
        } catch (e) {
          console.warn('[remote] asset durumları yazılamadı:', (e as Error).message)
        }
      }
      void pushProject(d)
    },
    notify: (title, body) => {
      if (Notification.isSupported()) new Notification({ title, body }).show()
    },
    emit: (st) => emit('remote:state', st)
  })
  let signedIn = false
  const cloudOnSignIn = async (): Promise<void> => {
    // Bu bilgisayarda bu hesapla ilk giriş: buluttaki tercihler (dil, model, ticari mod…) bir kez alınır
    const prefs = await takeCloudSettingsOnce().catch(() => null)
    if (prefs && Object.keys(prefs).length) {
      setSettings(prefs)
      emit('settings:changed', publicSettings())
    }
    await syncCloud()
  }
  void initAccount((s) => {
    emit('account:state', s)
    const now = s.status === 'signedIn'
    if (now && !signedIn) void cloudOnSignIn().then(() => remoteTick())
    signedIn = now
  })
  // Pencereli ya da yalnızca sunucu (--headless ya da Ayarlar → Web ve paylaşım → "Pencere açılmasın"); giriş gerekiyorsa pencere
  const cfg = getSettings().web
  const headless = !devHook && accountActive() && (process.argv.includes('--headless') || (cfg.enabled && cfg.headless))
  if (headless) {
    if (!cfg.enabled) setSettings({ web: { ...cfg, enabled: true } })
    startWeb()
      .then(() => {
        ensureTray()
        if (!webRunning()) {
          console.error('[web] yalnızca sunucu modunda sunucu açılamadı; pencere açılıyor:', webError())
          createWindow()
        }
      })
      .catch((e) => console.error('[web]', e))
  } else {
    createWindow()
    if (cfg.enabled) whenAccountActive(() => startWeb().catch((e) => console.error('[web]', e)))
  }
  whenAccountActive(() => startMcp().catch((e) => console.error('[mcp]', e)))
  // Dil modeli bağlı değilse bu bilgisayardaki Claude Code / Codex aranır ve seçilir (açılışı yavaşlatmasın diye biraz sonra)
  setTimeout(() => {
    void autoPickLlm()
      .then((r) => {
        if (!r) return
        writeLog('info', `[llm] otomatik seçildi: ${r.provider.id}`)
        emit('settings:changed', publicSettings())
        emit('llm:auto', { message: r.message })
      })
      .catch(() => undefined)
  }, 4000)
  initUpdater({ emit: (st) => emit('update:state', st), log: writeLog, busy: () => runner.busy() || buildRunning() || trailerRunning() }, { auto: () => getSettings().updateCheck ?? true })
  // Geliştirme: FORGE_AGENT_TEST="mesaj" → Yapımcı'ya mesaj gönder, sohbeti yazdır, kapan
  const agentTest = process.env.FORGE_AGENT_TEST
  if (agentTest) {
    const d = getSettings().projectDir
    const c = createConv(d)
    sendAgent(d, c.id, { text: agentTest, context: { page: 'library', selectedAssets: ['KAR001'] } }, { runner, notify: () => undefined, emit: () => undefined })
      .then((r) => console.log('[agent] ' + JSON.stringify(r.view, null, 1)))
      .catch((e) => console.log('[agent error] ' + (e as Error).message))
      .finally(() => setTimeout(() => app.quit(), 300))
  }
  // Geliştirme: FORGE_DIAG=dosya.txt → tanılama dosyasını kaydetme penceresi olmadan yazar
  if (process.env.FORGE_DIAG) {
    buildDiagnostics()
      .then((t) => fs.writeFileSync(process.env.FORGE_DIAG!, t))
      .finally(() => app.quit())
  }
  // Geliştirme: FORGE_AUTORUN="pipelineId|assetId" → arayüzsüz uçtan uca test
  const auto = process.env.FORGE_AUTORUN
  if (auto) {
    const [pipelineId, assetId] = auto.split('|')
    runner.start(loadProject(getSettings().projectDir), getSettings().projectDir, pipelineId, [assetId])
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Kapanırken son kayıt henüz buluta gitmediyse kısa süre beklenir (en çok 4 sn)
let cloudFlushed = false
app.on('before-quit', (e) => {
  if (!closeOk) {
    e.preventDefault()
    void guardClose('quit')
    return
  }
  if (cloudFlushed || !cloudPending()) return
  e.preventDefault()
  cloudFlushed = true
  void Promise.race([flushCloud(), new Promise((r) => setTimeout(r, 4000))]).finally(() => app.quit())
})
app.on('will-quit', () => {
  stopWatching()
  stopCloud()
  stopRemote()
  shutdownAccount()
})

app.on('window-all-closed', () => {
  // Web sunucusu açıksa uygulama bildirim alanında çalışmaya devam eder
  if (webRunning()) {
    ensureTray()
    return
  }
  if (process.platform !== 'darwin') app.quit()
})
