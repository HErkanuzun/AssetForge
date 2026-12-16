// SPDX-License-Identifier: AGPL-3.0-only
// Herkese açık web sürümü (npm run build:cloud): window.forge, masaüstü yerine doğrudan Supabase'e bağlanır.
// Hesap, projeler (server/cloud.sql) ve tercihler bulutta; tasarım, evren, oyun verisi, Proje Kitabı ve hatlar tarayıcıda
// düzenlenir. Hesapsız açılırsa projeler bu tarayıcıda (localStorage) tutulur, hesap açılınca buluta taşınır.
// Üretim hesabın masaüstüne gönderilir (server/remote.sql); yapay zekâ ve dosya işlemleri masaüstü uygulamasında kalır:
// bu işlemler anlaşılır bir hatayla döner, durum sorguları ise "bağlı değil" yanıtı verir ki sayfalar açılsın.
import type { ForgeApi } from '../../../preload/api'
import { BUILTIN_FEED } from '../../../shared/news'
import { defaultQuality } from '../../../shared/quality'
import { AccountError, rpc } from '../../../shared/accountClient'
import { CLOUD_LIMITS, jsonBytes, pickCloudSettings, sanitizeProject, type CloudSettings } from '../../../shared/cloudData'
import { createApi } from '../../../shared/forgeApi'
import { getLang, isLang, L, LANG_STORAGE_KEY, langFromSetting, type Lang } from '../../../shared/i18n'
import { merge3, same } from '../../../shared/merge'
import { upgradeProject } from '../../../shared/projectFormat'
import { cleanRunPayload, toRemoteDevice, toRemoteJob } from '../../../shared/remote'
import { WEB_GUEST_PROJECTS } from '../../../shared/trial'
import { defaultProject } from '../../../shared/templates'
import type { CloudProject, CloudState, Project, RemoteDevice, RemoteJob, RemoteState, SettingsPatch, SettingsPublic, WebMe } from '../../../shared/types'
import * as acct from './cloudAccount'
import { desktopOnlyMessage } from './desktopOnly'

const CURRENT = 'forge.cloud.project'
const PREFS = 'forge.cloud.prefs'
const POLL_MS = 60_000

class DesktopOnlyError extends Error {
  constructor() {
    super(desktopOnlyMessage())
  }
}

// --- Olaylar ----------------------------------------------------------------------------------------------
const listeners = new Map<string, Set<(p: unknown) => void>>()
function emit(channel: string, payload: unknown): void {
  for (const cb of listeners.get(channel) ?? []) cb(payload)
}
acct.onAccountState((s) => emit('account:state', s))

// --- Tercihler --------------------------------------------------------------------------------------------
function readPrefs(): CloudSettings {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? '{}') as CloudSettings
  } catch {
    return {}
  }
}
function writePrefs(p: CloudSettings): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p))
  } catch {
    /* depolama kapalı */
  }
}

let currentId: string | null = (() => {
  try {
    return localStorage.getItem(CURRENT)
  } catch {
    return null
  }
})()
function setCurrent(id: string | null): void {
  currentId = id
  try {
    if (id) localStorage.setItem(CURRENT, id)
    else localStorage.removeItem(CURRENT)
  } catch {
    /* depolama kapalı */
  }
}

function savedLang(): Lang | undefined {
  try {
    const v = localStorage.getItem(LANG_STORAGE_KEY)
    return isLang(v) ? v : undefined
  } catch {
    return undefined
  }
}

function settings(): SettingsPublic {
  const p = readPrefs()
  return {
    claudeModel: p.claudeModel ?? 'claude-opus-5-5',
    language: p.language ?? savedLang() ?? 'auto',
    hasKeys: { anthropic: false, meshy: false, elevenlabs: false, huggingface: false, comfy: false },
    mannyIkRig: '/Game/Characters/Mannequins/Rigs/IK_Mannequin',
    wslDistro: '',
    kimodoUrl: '',
    kimodoBackend: 'native',
    kimodoHome: '',
    comfyServers: [],
    comfyDefaultServer: 'auto',
    comfyWorkflows: [],
    comfyDefaultWorkflow: '',
    comfyHome: '',
    web: { enabled: false, port: 0, lan: false, headless: false },
    customBackends: [],
    backendsHome: '',
    blenderPath: '',
    ueMcpUrl: '',
    ueProject: '',
    // Açık bulut projesi: CloudCard bununla "Açık proje"yi işaretler
    projectDir: currentId ? `cloud:${currentId}` : '',
    audioFormat: p.audioFormat ?? 'pcm_24000',
    concurrency: p.concurrency ?? 2,
    parallelSteps: p.parallelSteps ?? 3,
    nodeCache: p.nodeCache ?? true,
    commercialMode: p.commercialMode ?? false,
    paidPlans: p.paidPlans ?? [],
    llmProviders: [],
    llmRoles: p.llmRoles ?? { assistant: 'claude', prompts: 'claude', vision: 'claude' },
    mcpServers: [],
    mcpExpose: { enabled: false, port: 0, token: '' },
    quality: defaultQuality(),
    webSearch: p.webSearch ?? true,
    updateCheck: false,
    cloudSync: true
  }
}

async function setSettings(patch: SettingsPatch): Promise<SettingsPublic> {
  const before = readPrefs()
  const next = { ...before, ...pickCloudSettings(patch as Partial<SettingsPublic>) }
  writePrefs(next)
  const a = await acct.cloudAuth().catch(() => null)
  if (a) await rpc(a.cfg, a.token, 'af_settings_save', { p_data: next }).catch(() => undefined)
  if (patch.language && langFromSetting(patch.language) !== getLang()) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, langFromSetting(patch.language))
    } catch {
      /* depolama kapalı */
    }
    setTimeout(() => location.reload(), 300)
  }
  return settings()
}

/** Bu tarayıcıda ilk girişte buluttaki tercihler alınır */
async function pullPrefs(): Promise<void> {
  const a = await acct.cloudAuth()
  const r = await rpc<{ data: Record<string, unknown>; updated_at: string | null }>(a.cfg, a.token, 'af_settings_get')
  if (!r.updated_at) return
  const prefs = pickCloudSettings(r.data as Partial<SettingsPublic>)
  writePrefs({ ...readPrefs(), ...prefs })
  if (prefs.language && langFromSetting(prefs.language) !== getLang()) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, langFromSetting(prefs.language))
    } catch {
      /* depolama kapalı */
    }
    location.reload()
  }
}

// --- Projeler ---------------------------------------------------------------------------------------------
interface GetReply {
  id: string
  name: string
  rev: number
  data: Project
  source: 'desktop' | 'web'
  updated_at: string
}
interface SaveReply {
  id: string
  rev: number
  conflict: boolean
  created: boolean
}
interface ListRow {
  id: string
  name: string
  rev: number
  bytes: number
  source: 'desktop' | 'web'
  created_at: string
  updated_at: string
}

/** Sunucu sürümü → o sürümün (ayıklanmış) içeriği: istemcinin eski sürüme dayalı kaydı birleştirilirken taban */
const history = new Map<number, Project>()
let latestRev = 0
let lastSync = 0
let saving: Promise<unknown> = Promise.resolve()

function remember(rev: number, data: Project): void {
  history.set(rev, structuredClone(data))
  latestRev = Math.max(latestRev, rev)
  for (const k of history.keys()) if (history.size > 30) history.delete(k)
}

const toProject = (data: Project, rev: number): Project => ({ ...upgradeProject(data).project, rev })

function friendly(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e)
  if (e instanceof AccountError && (e.code === 'PGRST202' || e.status === 404))
    return new Error(L('Sunucuda bulut depolama kurulu değil (server/cloud.sql)', 'Cloud storage is not set up on the server (server/cloud.sql)', '服务器端尚未配置云存储（server/cloud.sql）'))
  if (/too large/i.test(m)) return new Error(L('Proje bulut sınırından büyük (4 MB)', 'The project is larger than the cloud limit (4 MB)', '项目大小超过云端上限（4 MB）'))
  if (/limit reached/i.test(m))
    return new Error(L(`Bulutta en çok ${CLOUD_LIMITS.projects} proje tutulabilir`, `The cloud holds at most ${CLOUD_LIMITS.projects} projects`, `云端最多可保存 ${CLOUD_LIMITS.projects} 个项目`))
  return e instanceof Error ? e : new Error(m)
}

async function list(): Promise<ListRow[]> {
  const a = await acct.cloudAuth()
  return rpc<ListRow[]>(a.cfg, a.token, 'af_projects_list')
}

async function create(name: string): Promise<Project> {
  const a = await acct.cloudAuth()
  const p = defaultProject(name.trim().slice(0, 120) || L('Yeni proje', 'New project', '新建项目'))
  const { data } = sanitizeProject(p)
  const r = await rpc<SaveReply>(a.cfg, a.token, 'af_project_save', { p_id: null, p_name: data.name, p_data: data, p_base_rev: null, p_source: 'web' }).catch((e) => {
    throw friendly(e)
  })
  history.clear()
  latestRev = 0
  setCurrent(r.id)
  remember(r.rev, data)
  lastSync = Date.now()
  return toProject(data, r.rev)
}

async function open(id: string): Promise<Project> {
  const a = await acct.cloudAuth()
  const g = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: id })
  history.clear()
  latestRev = 0
  setCurrent(g.id)
  remember(g.rev, g.data)
  lastSync = Date.now()
  return toProject(g.data, g.rev)
}

async function load(): Promise<Project> {
  try {
    if (currentId) {
      try {
        return await open(currentId)
      } catch (e) {
        if (!(e instanceof AccountError && e.code === 'P0002')) throw e
        setCurrent(null)
      }
    }
    const rows = await list()
    if (rows.length) return await open(rows[0].id)
    return await create(L('İlk projem', 'My first project', '我的第一个项目'))
  } catch (e) {
    throw friendly(e)
  }
}

async function save(p: Project): Promise<{ rev: number; project?: Project }> {
  const run = async () => {
    const a = await acct.cloudAuth()
    if (!currentId) throw new Error(L('Açık bulut projesi yok', 'No cloud project is open', '没有打开的云端项目'))
    const id = currentId
    let mine = sanitizeProject(p).data
    if (jsonBytes(mine) > CLOUD_LIMITS.projectBytes) throw friendly(new Error('too large'))
    const base = p.rev ? history.get(p.rev) : undefined
    let baseRev: number | null = p.rev ?? latestRev
    let merged = false
    for (let tries = 0; tries < 4; tries++) {
      const r: SaveReply = await rpc<SaveReply>(a.cfg, a.token, 'af_project_save', { p_id: id, p_name: mine.name, p_data: mine, p_base_rev: baseRev, p_source: 'web' })
      if (r.created && r.id !== id) setCurrent(r.id) // bulutta silinmişti: yeni kopya açıldı
      if (!r.conflict) {
        remember(r.rev, mine)
        lastSync = Date.now()
        emit('cloud:state', state())
        return { rev: r.rev, project: merged ? toProject(mine, r.rev) : undefined }
      }
      // Başka yerde (masaüstü, başka sekme) kaydedilmiş: o hale birleştir
      const g: GetReply = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: id })
      remember(g.rev, g.data)
      const out = merge3(base ?? g.data, mine, g.data)
      merged = merged || !same(out, mine)
      mine = out
      baseRev = g.rev
    }
    throw new Error(L('Bulut kopyası sürekli değişiyor; birazdan yeniden deneyin', 'The cloud copy keeps changing; try again in a moment', '云端副本持续变化，请稍后重试'))
  }
  const job = saving.then(run, run)
  saving = job.catch(() => undefined)
  return job.catch((e) => {
    throw friendly(e)
  })
}

/** Başka yerde yapılan değişiklik var mı: varsa yeni hali arayüze gönder (arayüz kendi düzenlemesini üstüne birleştirir) */
async function poll(): Promise<void> {
  if (!currentId || acct.accountState().status !== 'signedIn') return
  await migrating
  const rows = await list()
  const meta = rows.find((r) => r.id === currentId)
  if (!meta || meta.rev <= latestRev) {
    lastSync = Date.now()
    return
  }
  const a = await acct.cloudAuth()
  const g = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: currentId })
  remember(g.rev, g.data)
  lastSync = Date.now()
  emit('project:changed', toProject(g.data, g.rev))
}

const state = (): CloudState =>
  isGuest()
    ? { status: 'off', projectId: readLocal().current }
    : { status: acct.accountState().status === 'signedIn' ? 'idle' : 'signedOut', projectId: currentId ?? undefined, lastSync: lastSync || undefined }

async function cloudList(): Promise<CloudProject[]> {
  return (await list()).map((r) => ({
    id: r.id,
    name: r.name,
    rev: r.rev,
    bytes: r.bytes,
    source: r.source,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    localDir: r.id === currentId ? `cloud:${r.id}` : undefined
  }))
}

async function remove(id: string): Promise<void> {
  const a = await acct.cloudAuth()
  await rpc<boolean>(a.cfg, a.token, 'af_project_delete', { p_id: id })
  if (id === currentId) {
    setCurrent(null)
    history.clear()
    latestRev = 0
  }
}

// --- Hesapsız: projeler bu tarayıcıda ------------------------------------------------------------------------
const LOCAL = 'forge.cloud.local'
interface LocalProject {
  name: string
  data: Project
  rev: number
  updated: string
}
interface LocalStore {
  current?: string
  projects: Record<string, LocalProject>
}
const isGuest = () => acct.accountState().status === 'guest'

function readLocal(): LocalStore {
  try {
    const s = JSON.parse(localStorage.getItem(LOCAL) ?? 'null') as LocalStore | null
    return s && typeof s.projects === 'object' && s.projects ? s : { projects: {} }
  } catch {
    return { projects: {} }
  }
}
function writeLocal(s: LocalStore): void {
  try {
    if (Object.keys(s.projects).length) localStorage.setItem(LOCAL, JSON.stringify(s))
    else localStorage.removeItem(LOCAL)
  } catch {
    throw new Error(
      L(
        'Tarayıcının depolama alanı doldu. Ücretsiz bir hesap açın: projeleriniz buluta taşınır.',
        'The browser’s storage is full. Open a free account to move your projects to the cloud.',
        '浏览器存储空间已满。注册免费账号即可将项目移到云端。'
      )
    )
  }
}
const localId = () => `local-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const stripRev = (p: Project): Project => {
  const { rev: _rev, ...data } = p
  return data as Project
}

function localCreate(name: string, first = false): Project {
  const s = readLocal()
  // Hesapsız web: bu tarayıcıda WEB_GUEST_PROJECTS proje; fazlası ücretsiz hesapla (projeler de buluta taşınır)
  if (!first && Object.keys(s.projects).length >= WEB_GUEST_PROJECTS) {
    throw new Error(
      L(
        `Hesapsız denerken bu tarayıcıda ${WEB_GUEST_PROJECTS} proje tutulur. Ücretsiz kayıt ol: sınırsız proje, mevcut projen de buluta taşınır.`,
        `Without an account this browser keeps ${WEB_GUEST_PROJECTS} project. Sign up free for unlimited projects; your current project moves to the cloud too.`,
        `不使用账号时，此浏览器最多保留 ${WEB_GUEST_PROJECTS} 个项目。免费注册后项目数量不限，当前项目也会移到云端。`
      )
    )
  }
  const p = defaultProject(name.trim().slice(0, 120) || L('Yeni proje', 'New project', '新建项目'))
  const id = localId()
  s.projects[id] = { name: p.name, data: p, rev: 1, updated: new Date().toISOString() }
  s.current = id
  writeLocal(s)
  return toProject(p, 1)
}
function localOpen(id: string): Project {
  const s = readLocal()
  const p = s.projects[id]
  if (!p) throw new Error(L('Proje bu tarayıcıda bulunamadı', 'The project was not found in this browser', '此浏览器中找不到该项目'))
  s.current = id
  writeLocal(s)
  return toProject(p.data, p.rev)
}
function localLoad(): Project {
  const s = readLocal()
  const id = s.current && s.projects[s.current] ? s.current : Object.keys(s.projects)[0]
  return id ? localOpen(id) : localCreate(L('İlk projem', 'My first project', '我的第一个项目'), true)
}
function localSave(p: Project): { rev: number } {
  const s = readLocal()
  const id = s.current && s.projects[s.current] ? s.current : null
  if (!id) throw new Error(L('Açık proje yok', 'No project is open', '没有打开的项目'))
  const data = stripRev(p)
  if (jsonBytes(data) > CLOUD_LIMITS.projectBytes) throw friendly(new Error('too large'))
  const rev = s.projects[id].rev + 1
  s.projects[id] = { name: data.name, data, rev, updated: new Date().toISOString() }
  writeLocal(s)
  return { rev }
}
function localList(): CloudProject[] {
  const s = readLocal()
  return Object.entries(s.projects)
    .map(([id, p]) => ({
      id,
      name: p.name,
      rev: p.rev,
      bytes: jsonBytes(p.data),
      source: 'web' as const,
      createdAt: p.updated,
      updatedAt: p.updated,
      localDir: id === s.current ? `cloud:${id}` : undefined
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
function localRemove(id: string): void {
  const s = readLocal()
  delete s.projects[id]
  if (s.current === id) s.current = undefined
  writeLocal(s)
}

/**
 * Hesap açıldı ya da giriş yapıldı: bu tarayıcıdaki projeler hesaba yüklenir, açık olan bulutta açılır. Yüklenemeyen
 * (sınır, boyut) proje tarayıcıda kalır; bir sonraki girişte yeniden denenir.
 */
let migrating: Promise<void> = Promise.resolve()
/** Son istenen kayıt (taşıma bitince başlar): masaüstüne iş gönderilmeden önce beklenir */
let lastSave: Promise<unknown> = Promise.resolve()
async function migrateLocal(): Promise<void> {
  const s = readLocal()
  const entries = Object.entries(s.projects)
  if (!entries.length) return
  const a = await acct.cloudAuth()
  let openId: string | null = null
  let moved = 0
  for (const [id, p] of entries) {
    try {
      const { data } = sanitizeProject(p.data)
      const r = await rpc<SaveReply>(a.cfg, a.token, 'af_project_save', { p_id: null, p_name: data.name, p_data: data, p_base_rev: null, p_source: 'web' })
      if (id === s.current) openId = r.id
      delete s.projects[id]
      if (s.current === id) s.current = undefined
      writeLocal(s)
      moved++
    } catch (e) {
      console.warn('[cloud] tarayıcıdaki proje buluta taşınamadı:', friendly(e).message)
    }
  }
  if (openId) emit('project:changed', await open(openId))
  if (moved) console.info(`[cloud] tarayıcıdaki ${moved} proje hesaba taşındı`)
}

// --- Masaüstünde üretim (server/remote.sql) ---------------------------------------------------------------
// Web üretim yapmaz: açık bulut projesi için iş sıraya konur, aynı hesapla açık masaüstü alır ve dosyaları kendi diskine
// kaydeder. Sonuç (asset durumları) masaüstünün bulut yedeğiyle projeye geri gelir.

function remoteError(e: unknown): Error {
  if (e instanceof AccountError && (e.code === 'PGRST202' || e.status === 404))
    return new Error(
      L(
        'Sunucuda masaüstüne iş gönderme kurulu değil (server/remote.sql)',
        'Sending work to a desktop is not set up on the server (server/remote.sql)',
        '服务器端尚未配置向桌面端发送任务（server/remote.sql）'
      )
    )
  const m = e instanceof Error ? e.message : String(e)
  if (/too many queued/i.test(m))
    return new Error(
      L('Sırada en çok 20 iş bekleyebilir; masaüstünün almasını bekleyin', 'At most 20 jobs can wait in the queue; let the desktop pick them up first', '队列中最多可等待 20 个任务；请等待桌面端接收')
    )
  if (/project not found/i.test(m)) return new Error(L('Proje bulutta bulunamadı; sayfayı yenileyin', 'The project was not found in the cloud; reload the page', '云端未找到该项目；请刷新页面'))
  return friendly(e)
}

const needAccount = () =>
  new Error(
    L(
      'Masaüstünde üretmek için ücretsiz bir hesap açın ve masaüstünde aynı hesapla giriş yapın',
      'To produce on your desktop, open a free account and sign in with it on the desktop',
      '要在桌面端生成，请注册免费账号并在桌面端用它登录'
    )
  )

async function remoteDevices(): Promise<RemoteDevice[]> {
  if (isGuest()) return []
  const a = await acct.cloudAuth()
  const rows = await rpc<unknown[] | null>(a.cfg, a.token, 'af_devices_list').catch((e) => {
    throw remoteError(e)
  })
  return (rows ?? []).map(toRemoteDevice)
}

async function remoteJobs(): Promise<RemoteJob[]> {
  if (isGuest()) return []
  const a = await acct.cloudAuth()
  const rows = await rpc<unknown[] | null>(a.cfg, a.token, 'af_remote_list').catch((e) => {
    throw remoteError(e)
  })
  return (rows ?? []).map(toRemoteJob)
}

async function remoteSend(input: unknown): Promise<RemoteJob> {
  if (isGuest()) throw needAccount()
  const run = cleanRunPayload(input)
  if (!run) throw new Error(L('Üretilecek asset seçin', 'Choose the assets to produce', '请选择要生成的资产'))
  if (!currentId) throw new Error(L('Açık bulut projesi yok', 'No cloud project is open', '没有打开的云端项目'))
  // Masaüstü projenin son halini almalı: bekleyen kayıt önce biter
  await lastSave
  await saving
  const a = await acct.cloudAuth()
  const device = (input as { deviceId?: unknown })?.deviceId
  const row = await rpc<unknown>(a.cfg, a.token, 'af_remote_enqueue', {
    p_project: currentId,
    p_kind: 'run',
    p_payload: run,
    p_device: typeof device === 'string' && device ? device : null
  }).catch((e) => {
    throw remoteError(e)
  })
  return toRemoteJob(row)
}

async function remoteCancel(id: string): Promise<boolean> {
  const a = await acct.cloudAuth()
  return (
    (await rpc<boolean>(a.cfg, a.token, 'af_remote_cancel', { p_id: id }).catch((e) => {
      throw remoteError(e)
    })) === true
  )
}

const remoteState = (): RemoteState => ({ available: acct.accountState().status === 'signedIn', enabled: false, deviceName: '' })

// --- Kanal tablosu ----------------------------------------------------------------------------------------
const EMPTY = new Set([
  'jobs:list',
  'brief:list',
  'agent:list',
  'animsys:list',
  'animsys:states',
  'batch:list',
  'comfy:servers',
  'comfy:discover',
  'comfy:pack:status',
  'agent:clis',
  'agent:skills',
  'llm:clis',
  'ue:discover',
  'backends:status',
  'release:images',
  'release:trailer:sounds'
])
const FIXED: Record<string, () => unknown> = {
  'library:thumbs': () => ({}),
  'agent:trust:state': () => ({ needs: false, granted: false, servers: [], shell: false }),
  'setup:status': () => ({ blender: false }),
  'ue:status': () => ({ remote: [], mcp: false, python: '' }),
  'comfy:status': () => ({ steps: [], healthy: false, running: false, home: '', url: '', remote: false }),
  'kimodo:status': () => ({ backend: 'native', steps: [], running: false, healthy: false }),
  // Web sürümünde üretim masaüstündedir: tarayıcıda eksik bildirilmez
  'needs:status': () => null,
  'kimodo:precheck': () => ({ backend: 'native', home: '', needsGb: 30, huggingface: false, blender: false, installed: false }),
  'needs:check': () => [],
  'mcp:status': () => ({ servers: [], expose: { running: false, url: '' } }),
  'update:state': () => ({ mode: 'dev', current: __APP_VERSION__, status: 'none' }),
  'web:status': () => ({ running: false, port: 0, urls: [], ownerSet: false, users: [], invites: [], online: [] }),
  'release:build:running': () => false,
  'release:trailer:running': () => false,
  'release:ledger': () => ({ entries: [], steam: '' }),
  'brief:get': () => null,
  'agent:get': () => null
}

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const r = await route(channel, args)
  return r as T
}

/** Hesapsızken proje kanalları bu tarayıcıdaki projelere gider */
function routeLocal(channel: string, a: unknown[]): { hit: boolean; value?: unknown } {
  switch (channel) {
    case 'project:load':
      return { hit: true, value: localLoad() }
    case 'project:save':
      return { hit: true, value: localSave(a[0] as Project) }
    case 'cloud:sync':
      return { hit: true, value: state() }
    case 'cloud:list':
      return { hit: true, value: localList() }
    case 'cloud:download':
      return { hit: true, value: localOpen(String(a[0])) }
    case 'cloud:create':
      return { hit: true, value: localCreate(String(a[0] ?? '')) }
    case 'cloud:delete':
      localRemove(String(a[0]))
      return { hit: true }
  }
  return { hit: false }
}

async function route(channel: string, a: unknown[]): Promise<unknown> {
  if (EMPTY.has(channel)) return []
  if (channel in FIXED) return FIXED[channel]()
  if (isGuest()) {
    const r = routeLocal(channel, a)
    if (r.hit) return r.value
  } else if (channel === 'project:save') {
    const job = migrating.then(() => save(a[0] as Project))
    lastSave = job.catch(() => undefined)
    return job
  } else if (channel.startsWith('project:') || channel.startsWith('cloud:')) await migrating
  switch (channel) {
    // Hesap
    case 'account:state':
      return acct.accountState()
    case 'account:signUp':
      return acct.signUp(a[0] as Parameters<typeof acct.signUp>[0])
    case 'account:signIn':
      return acct.signIn(String(a[0]), String(a[1]))
    case 'account:verify':
      return acct.verify(String(a[0]), String(a[1]), a[2] === 'recovery' ? 'recovery' : 'signup')
    case 'account:resend':
      return acct.resend(String(a[0]))
    case 'account:recover':
      return acct.recover(String(a[0]))
    case 'account:setPassword':
      return acct.setPassword(String(a[0]))
    case 'account:update':
      return acct.update(a[0] as { name?: string; usageStats?: boolean })
    case 'account:signOut':
      setCurrent(null)
      return acct.signOut()
    case 'account:delete':
      setCurrent(null)
      return acct.remove()
    case 'account:track':
      return acct.track(String(a[0]))
    case 'account:guest':
      return acct.continueAsGuest()
    // Masaüstüne özgü: web'de anonim kurulum sayımı ve ilk giriş soruları yok
    case 'account:nudged':
    case 'account:survey':
    case 'account:anon':
      return acct.accountState()
    // Bulut sürümünün içerik güvenliği yalnız hesap sunucusuna izin verir: yerleşik duyurular
    case 'account:news':
      return BUILTIN_FEED
    case 'web:me': {
      const u = acct.accountState().user
      return { name: u?.name || u?.email || '', role: 'owner', web: false } satisfies WebMe
    }
    // Ayarlar
    case 'settings:get':
      return settings()
    case 'settings:set':
      return setSettings(a[0] as SettingsPatch)
    // Proje
    case 'project:load':
      return load()
    case 'project:save':
      return save(a[0] as Project)
    // Bulut
    case 'cloud:state':
      return state()
    case 'cloud:sync':
      await poll().catch((e) => {
        throw friendly(e)
      })
      return state()
    case 'cloud:list':
      return cloudList().catch((e) => {
        throw friendly(e)
      })
    case 'cloud:download':
      return open(String(a[0])).catch((e) => {
        throw friendly(e)
      })
    case 'cloud:create':
      return create(String(a[0] ?? ''))
    case 'cloud:delete':
      return remove(String(a[0])).catch((e) => {
        throw friendly(e)
      })
    // Masaüstünde üretim
    case 'remote:state':
      return remoteState()
    case 'remote:devices':
      return remoteDevices()
    case 'remote:jobs':
      return remoteJobs()
    case 'remote:send':
      return remoteSend(a[0])
    case 'remote:cancel':
      return remoteCancel(String(a[0] ?? ''))
  }
  throw new DesktopOnlyError()
}

export function installCloudBridge(): void {
  const api: ForgeApi = createApi({
    web: true,
    call,
    on: <T>(channel: string, cb: (payload: T) => void) => {
      const set = listeners.get(channel) ?? new Set()
      const fn = cb as (p: unknown) => void
      set.add(fn)
      listeners.set(channel, set)
      return () => set.delete(fn)
    },
    pathForFile: () => '',
    dropFile: () => Promise.reject(new DesktopOnlyError())
  })
  api.isCloud = true
  api.pickFiles = () => Promise.reject(new DesktopOnlyError())
  api.openPath = () => Promise.reject(new DesktopOnlyError())
  api.showItem = () => Promise.reject(new DesktopOnlyError())
  window.forge = api

  let pulledPrefs = false
  acct.onAccountState((s) => {
    if (s.status === 'signedIn' && !pulledPrefs) {
      pulledPrefs = true
      void pullPrefs().catch(() => undefined)
    }
    if (s.status === 'signedIn') migrating = migrating.then(migrateLocal).catch((e) => console.warn('[cloud] taşıma:', (e as Error).message))
    if (s.status === 'signedOut') pulledPrefs = false
  })
  void acct.initCloudAccount()
  // Başka yerdeki değişiklikler: sekme görünürken dakikada bir, sekmeye dönünce hemen
  setInterval(() => {
    if (document.visibilityState === 'visible') void poll().catch(() => undefined)
  }, POLL_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void poll().catch(() => undefined)
  })
}
