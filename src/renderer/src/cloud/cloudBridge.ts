// SPDX-License-Identifier: AGPL-3.0-only
// Herkese açık web sürümü (npm run build:cloud): window.forge, masaüstü yerine doğrudan Supabase'e bağlanır.
// Hesap, projeler (server/cloud.sql) ve tercihler bulutta; tasarım, evren, oyun verisi, Proje Kitabı ve hatlar tarayıcıda
// düzenlenir. Üretim (Blender, Unreal, ComfyUI, Meshy…), yapay zekâ ve dosya işlemleri masaüstü uygulamasında kalır:
// bu işlemler anlaşılır bir hatayla döner, durum sorguları ise "bağlı değil" yanıtı verir ki sayfalar açılsın.
import type { ForgeApi } from '../../../preload/api'
import { BUILTIN_FEED } from '../../../shared/news'
import { defaultQuality } from '../../../shared/quality'
import { AccountError, rpc } from '../../../shared/accountClient'
import { CLOUD_LIMITS, jsonBytes, pickCloudSettings, sanitizeProject, type CloudSettings } from '../../../shared/cloudData'
import { createApi } from '../../../shared/forgeApi'
import { getLang, L, LANG_STORAGE_KEY, langFromSetting } from '../../../shared/i18n'
import { merge3, same } from '../../../shared/merge'
import { upgradeProject } from '../../../shared/projectFormat'
import { defaultProject } from '../../../shared/templates'
import type { CloudProject, CloudState, Project, SettingsPatch, SettingsPublic, WebMe } from '../../../shared/types'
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

function savedLang(): 'tr' | 'en' | undefined {
  try {
    const v = localStorage.getItem(LANG_STORAGE_KEY)
    return v === 'tr' || v === 'en' ? v : undefined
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
    return new Error(L('Sunucuda bulut depolama kurulu değil (server/cloud.sql)', 'Cloud storage is not set up on the server (server/cloud.sql)'))
  if (/too large/i.test(m)) return new Error(L('Proje bulut sınırından büyük (4 MB)', 'The project is larger than the cloud limit (4 MB)'))
  if (/limit reached/i.test(m)) return new Error(L(`Bulutta en çok ${CLOUD_LIMITS.projects} proje tutulabilir`, `The cloud holds at most ${CLOUD_LIMITS.projects} projects`))
  return e instanceof Error ? e : new Error(m)
}

async function list(): Promise<ListRow[]> {
  const a = await acct.cloudAuth()
  return rpc<ListRow[]>(a.cfg, a.token, 'af_projects_list')
}

async function create(name: string): Promise<Project> {
  const a = await acct.cloudAuth()
  const p = defaultProject(name.trim().slice(0, 120) || L('Yeni proje', 'New project'))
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
    return await create(L('İlk projem', 'My first project'))
  } catch (e) {
    throw friendly(e)
  }
}

async function save(p: Project): Promise<{ rev: number; project?: Project }> {
  const run = async () => {
    const a = await acct.cloudAuth()
    if (!currentId) throw new Error(L('Açık bulut projesi yok', 'No cloud project is open'))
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
    throw new Error(L('Bulut kopyası sürekli değişiyor; birazdan yeniden deneyin', 'The cloud copy keeps changing; try again in a moment'))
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

const state = (): CloudState => ({ status: acct.accountState().status === 'signedIn' ? 'idle' : 'signedOut', projectId: currentId ?? undefined, lastSync: lastSync || undefined })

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
  'llm:clis',
  'ue:discover',
  'backends:status',
  'release:images',
  'release:trailer:sounds'
])
const FIXED: Record<string, () => unknown> = {
  'library:thumbs': () => ({}),
  'setup:status': () => ({ blender: false }),
  'ue:status': () => ({ remote: [], mcp: false, python: '' }),
  'comfy:status': () => ({ steps: [], healthy: false, running: false, home: '', url: '', remote: false }),
  'kimodo:status': () => ({ backend: 'native', steps: [], running: false, healthy: false }),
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

async function route(channel: string, a: unknown[]): Promise<unknown> {
  if (EMPTY.has(channel)) return []
  if (channel in FIXED) return FIXED[channel]()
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
