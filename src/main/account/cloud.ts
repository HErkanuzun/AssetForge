// SPDX-License-Identifier: AGPL-3.0-only
// Bulut depolama: açık proje hesaba (Supabase, server/cloud.sql) yedeklenir ve başka bilgisayarlarda / web'de
// yapılan değişiklikler geri alınıp birleştirilir. Yalnız planlama verisi gider (shared/cloudData.ts ayıklar):
// API anahtarları, token'lar, model / görsel / ses dosyaları ve gömülü içerik gitmez.
//
// Sürüm: sunucu her kayıtta rev'i bir artırır. Gönderirken bilinen rev verilir; sunucu daha yeniyse önce
// buluttaki hal alınır, son eşitlenen hal (base) üzerinden üç yollu birleştirilir (projectSync.merge3), sonra gönderilir.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { CLOUD_LIMITS, jsonBytes, pickCloudSettings, sanitizeProject, type CloudSettings } from '../../shared/cloudData'
import { L } from '../../shared/i18n'
import { PROJECT_FILE } from '../../shared/projectFormat'
import type { CloudProject, CloudState, Project, SettingsPublic } from '../../shared/types'
import { loadProject, saveProject } from '../project'
import { merge3, same } from '../projectSync'
import { cloudAuth } from './account'
import { AccountError, rpc, type AccountConfig } from './client'

const PUSH_DELAY_MS = 4_000
const PULL_EVERY_MS = 3 * 60_000
const SETTINGS_DELAY_MS = 3_000

interface Link {
  id: string
  rev: number
  userId: string
  at: number
  /** Klasörün bağlandığı andaki yazılışı (anahtar Windows'ta küçük harflidir); eski bağlarda yok */
  dir?: string
}
interface Store {
  links: Record<string, Link>
  /** Bu bilgisayarda bulut ayarları hangi hesap için bir kez alındı */
  settingsPulledFor?: string
}

interface Deps {
  enabled: () => boolean
  dir: () => string
  /** Buluttan gelen değişiklik diske yazıldı: arayüze yeni hali gönder */
  onPulled: (dir: string, p: Project) => void
  emit: (s: CloudState) => void
}

let deps: Deps | null = null
let state: CloudState = { status: 'off' }
let chain: Promise<unknown> = Promise.resolve()
let pushTimer: NodeJS.Timeout | null = null
let settingsTimer: NodeJS.Timeout | null = null
let pullTimer: NodeJS.Timeout | null = null

const root = () => path.join(app.getPath('userData'), 'cloud')
const storeFile = () => path.join(root(), 'links.json')
const baseFile = (id: string) => path.join(root(), `base-${id.replace(/[^a-f0-9-]/gi, '')}.json`)
const keyOf = (dir: string) => {
  const r = path.resolve(dir)
  return process.platform === 'win32' ? r.toLowerCase() : r
}

function readStore(): Store {
  try {
    const s = JSON.parse(fs.readFileSync(storeFile(), 'utf8')) as Store
    return { links: s.links ?? {}, settingsPulledFor: s.settingsPulledFor }
  } catch {
    return { links: {} }
  }
}
function writeStore(s: Store): void {
  fs.mkdirSync(root(), { recursive: true })
  fs.writeFileSync(storeFile(), JSON.stringify(s, null, 1))
}
function readBase(id: string): Project | null {
  try {
    return JSON.parse(fs.readFileSync(baseFile(id), 'utf8')) as Project
  } catch {
    return null
  }
}
function writeBase(id: string, p: Project): void {
  fs.mkdirSync(root(), { recursive: true })
  fs.writeFileSync(baseFile(id), JSON.stringify(p))
}

// Proje klasöründeki işaret: uygulama yeniden kurulsa (bağlar silinse) de klasör aynı bulut kopyasına bağlanır
const MARKER = '.forge-cloud.json'
function readMarker(dir: string): { id: string; userId: string } | null {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, MARKER), 'utf8')) as { id?: string; userId?: string }
    return m.id && m.userId ? { id: m.id, userId: m.userId } : null
  } catch {
    return null
  }
}
function writeMarker(dir: string, id: string, userId: string): void {
  const m = readMarker(dir)
  if (m?.id === id && m.userId === userId) return
  try {
    fs.writeFileSync(path.join(dir, MARKER), JSON.stringify({ id, userId, note: 'AssetForge cloud backup link' }, null, 1))
  } catch {
    /* salt okunur klasör: bağ yalnız bu bilgisayarda tutulur */
  }
}

/** Açık proje dışındaki bir klasör eşitlenirken (web'den gelen iş) görünen durum değişmez */
let quiet = false

function set(patch: Partial<CloudState>, replace = false): void {
  if (quiet) return
  state = replace ? (patch as CloudState) : { ...state, ...patch }
  deps?.emit(state)
}

export const cloudState = (): CloudState => state

/** Sıradaki iş öncekinin bitmesini bekler: gönderme ve alma aynı anda çalışmaz */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

/** Sunucu hatasını duruma çevirir */
function fail(e: unknown): void {
  if (e instanceof AccountError) {
    if (e.network) return set({ status: 'offline', error: undefined })
    // İşlev yok: cloud.sql sunucuda çalıştırılmamış
    if (e.code === 'PGRST202' || e.status === 404)
      return set({
        status: 'missing',
        error: L('Sunucuda bulut depolama kurulu değil (server/cloud.sql)', 'Cloud storage is not set up on the server (server/cloud.sql)', '服务器上没有配置云存储（server/cloud.sql）')
      })
    if (/too large/i.test(e.message))
      return set({ status: 'error', error: L('Proje bulut sınırından büyük (4 MB)', 'The project is larger than the cloud limit (4 MB)', '项目超过了云端 4 MB 的大小限制') })
    if (/limit reached/i.test(e.message))
      return set({
        status: 'error',
        error: L(`Bulutta en çok ${CLOUD_LIMITS.projects} proje tutulabilir`, `The cloud holds at most ${CLOUD_LIMITS.projects} projects`, `云端最多可保存 ${CLOUD_LIMITS.projects} 个项目`)
      })
  }
  set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
}

type Auth = { cfg: AccountConfig; token: string; userId: string }
async function auth(): Promise<Auth | null> {
  if (!deps?.enabled()) {
    set({ status: 'off' }, true)
    return null
  }
  const a = await cloudAuth().catch(() => null)
  if (!a) set({ status: 'signedOut' }, true)
  return a
}

interface SaveReply {
  id: string
  rev: number
  conflict: boolean
  created: boolean
}
interface GetReply {
  id: string
  name: string
  rev: number
  data: Project
  updated_at: string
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

/** Açık projeyi gönderir; bulutta daha yeni hal varsa önce birleştirir */
async function pushNow(dir: string, mergedBefore = false): Promise<void> {
  const a = await auth()
  if (!a) return
  const store = readStore()
  const key = keyOf(dir)
  let link: Link | undefined = store.links[key]
  if (link && link.userId !== a.userId) link = undefined // başka hesabın kopyası: bu hesapta yeni proje
  let adopted = false
  if (!link) {
    const r = await adopt(a, dir, store)
    link = r?.link
    adopted = !!r?.merged
  }
  let local = loadProject(dir)
  let { data, dropped } = sanitizeProject(local)
  if (jsonBytes(data) > CLOUD_LIMITS.projectBytes) throw new AccountError('project too large', 'P0001', 400)
  const base = link ? readBase(link.id) : null
  if (link && base && same(base, data)) {
    writeMarker(dir, link.id, a.userId)
    const m = mergedBefore || adopted
    set({ status: 'idle', projectId: link.id, dropped: dropped.length, merged: m, lastSync: m ? Date.now() : state.lastSync, error: undefined })
    return
  }
  set({ status: 'syncing', error: undefined })
  let merged = mergedBefore || adopted
  let r = await rpc<SaveReply>(a.cfg, a.token, 'af_project_save', { p_id: link?.id ?? null, p_name: local.name, p_data: data, p_base_rev: link?.rev ?? null, p_source: 'desktop' })
  for (let tries = 0; r.conflict && tries < 3; tries++) {
    const remote = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: r.id })
    local = merge3(base ?? remote.data, local, remote.data)
    saveProject(dir, local)
    deps?.onPulled(dir, local)
    merged = true
    ;({ data, dropped } = sanitizeProject(local))
    r = await rpc<SaveReply>(a.cfg, a.token, 'af_project_save', { p_id: r.id, p_name: local.name, p_data: data, p_base_rev: remote.rev, p_source: 'desktop' })
  }
  if (r.conflict) throw new Error(L('Bulut kopyası sürekli değişiyor; sonra yeniden denenecek', 'The cloud copy keeps changing; will retry later', '云端副本不断变化；稍后将重试'))
  writeBase(r.id, data)
  const s = readStore()
  s.links[key] = { id: r.id, rev: r.rev, userId: a.userId, at: Date.now(), dir: path.resolve(dir) }
  writeStore(s)
  writeMarker(dir, r.id, a.userId)
  set({ status: 'idle', projectId: r.id, lastSync: Date.now(), dropped: dropped.length, merged, error: undefined })
}

/**
 * Bu bilgisayarda bağı olmayan klasör: içindeki işaret aynı hesabın bir bulut kopyasını gösteriyorsa ona bağlanır
 * (yeniden kurulum). İki taraf birleşir: kimlikli listeler (asset, hat, ekran…) iki yandan da kalır, aynı alan
 * iki yanda farklıysa bu bilgisayardaki kazanır. Aynı kopyaya bağlı başka bir klasör hâlâ duruyorsa bu klasör onun
 * kopyasıdır: bağlanmaz, kendi bulut kopyası açılır.
 */
async function adopt(a: Auth, dir: string, store: Store): Promise<{ link: Link; merged: boolean } | null> {
  const m = readMarker(dir)
  if (!m || m.userId !== a.userId) return null
  const key = keyOf(dir)
  const twin = Object.entries(store.links).some(([k, l]) => l.id === m.id && k !== key && fs.existsSync(path.join(k, PROJECT_FILE)))
  if (twin) return null
  let remote: GetReply
  try {
    remote = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: m.id })
  } catch (e) {
    if (e instanceof AccountError && e.code === 'P0002') return null // bulutta silinmiş: yeni kopya açılır
    throw e
  }
  const local = loadProject(dir)
  const out = merge3({} as Project, local, remote.data)
  const merged = !same(out, local)
  if (merged) {
    saveProject(dir, out)
    deps?.onPulled(dir, out)
  }
  writeBase(m.id, remote.data)
  const link = { id: m.id, rev: remote.rev, userId: a.userId, at: Date.now(), dir: path.resolve(dir) }
  store.links[key] = link
  writeStore(store)
  return { link, merged }
}

/** Bulutta daha yeni hal varsa alır ve bu bilgisayardakiyle birleştirir; sonra yereldeki farkı gönderir */
async function pullNow(dir: string): Promise<void> {
  const a = await auth()
  if (!a) return
  const store = readStore()
  const key = keyOf(dir)
  const link = store.links[key]
  if (!link || link.userId !== a.userId) return pushNow(dir) // henüz bağlı değil: ilk gönderim
  const rows = await rpc<ListRow[]>(a.cfg, a.token, 'af_projects_list')
  const meta = rows.find((x) => x.id === link.id)
  if (!meta) {
    // Bulutta silinmiş: bağ kopar, yerel proje kalır (bir sonraki kayıtta yeni bulut kopyası açılır)
    delete store.links[key]
    writeStore(store)
    if (readMarker(dir)?.id === link.id) fs.rmSync(path.join(dir, MARKER), { force: true })
    set({ status: 'idle', projectId: undefined, error: undefined })
    return
  }
  if (meta.rev === link.rev) return pushNow(dir)
  set({ status: 'syncing', error: undefined })
  const remote = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: link.id })
  const base = readBase(link.id)
  const local = loadProject(dir)
  const out = merge3(base ?? sanitizeProject(local).data, local, remote.data)
  if (!same(out, local)) {
    saveProject(dir, out)
    deps?.onPulled(dir, out)
  }
  writeBase(link.id, remote.data)
  const s = readStore()
  s.links[key] = { ...link, rev: remote.rev, at: Date.now(), dir: link.dir ?? path.resolve(dir) }
  writeStore(s)
  // Yereldeki (bulutta olmayan) değişiklikler varsa hemen gönder
  return pushNow(dir, !same(out, local))
}

export function initCloud(d: Deps): void {
  deps = d
  if (pullTimer) clearInterval(pullTimer)
  pullTimer = setInterval(() => void syncCloud().catch(() => undefined), PULL_EVERY_MS)
  pullTimer.unref?.()
  set({ status: d.enabled() ? 'signedOut' : 'off' }, true)
}

export function stopCloud(): void {
  for (const t of [pushTimer, settingsTimer]) if (t) clearTimeout(t)
  if (pullTimer) clearInterval(pullTimer)
  pushTimer = settingsTimer = pullTimer = null
}

/** Proje diske yazıldı: kısa bir beklemeden sonra gönder (art arda kayıtlar tek gönderim olur) */
export function noteProjectSaved(dir: string): void {
  if (!deps?.enabled() || keyOf(dir) !== keyOf(deps.dir())) return
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushTimer = null
    void serial(() => pushNow(dir)).catch(fail)
  }, PUSH_DELAY_MS)
  pushTimer.unref?.()
}

/** Gönderilmeyi bekleyen kayıt var mı (kapanırken beklenir) */
export const cloudPending = (): boolean => !!pushTimer || !!settingsTimer

/** Bekleyen gönderimleri (proje ve ayarlar) beklemeden çalıştırır */
export async function flushCloud(): Promise<void> {
  const jobs: Promise<unknown>[] = []
  if (settingsTimer && pendingSettings) {
    clearTimeout(settingsTimer)
    settingsTimer = null
    jobs.push(saveSettingsNow(pendingSettings))
  }
  if (pushTimer && deps) {
    clearTimeout(pushTimer)
    pushTimer = null
    const dir = deps.dir()
    jobs.push(serial(() => pushNow(dir)).catch(fail))
  }
  await Promise.all(jobs)
}

/** Şimdi eşitle: bulutta yeni hal varsa al ve birleştir, yereldeki farkı gönder */
export function syncCloud(): Promise<CloudState> {
  if (!deps) return Promise.resolve(state)
  const dir = deps.dir()
  return serial(() => pullNow(dir))
    .catch(fail)
    .then(() => state)
}

export async function listCloudProjects(): Promise<CloudProject[]> {
  const a = await cloudAuth()
  if (!a) return []
  const rows = await rpc<ListRow[]>(a.cfg, a.token, 'af_projects_list')
  const links = readStore().links
  const dirOf = new Map(Object.entries(links).flatMap(([key, l]) => (l.userId === a.userId ? [[l.id, linkDir(key, l)] as const] : [])))
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    rev: r.rev,
    bytes: r.bytes,
    source: r.source,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    localDir: dirOf.get(r.id)
  }))
}

/** Açık olmayabilecek bir klasörde sıradaki eşitleme işi; açık proje değilse görünen bulut durumu değişmez */
function background<T>(dir: string, fn: () => Promise<T>): Promise<T> {
  return serial(async () => {
    quiet = !deps || keyOf(deps.dir()) !== keyOf(dir)
    try {
      return await fn()
    } finally {
      quiet = false
    }
  })
}

/**
 * Bağlı klasörün yazılışı: bağlanırken kaydedilen, yoksa açık proje ya da gerçek yol; hangisi olursa olsun aynı bağ
 * anahtarına varmalı. Kısa ad (RUNNER~1) ya da bağlantı (junction, yönlendirilmiş Belgeler) çözülürse anahtar değişir,
 * klasör bağsız sanılır ve bulutta ikinci bir kopya açılırdı.
 */
function linkDir(key: string, l: Link): string {
  const same = (p: string | undefined) => (p && keyOf(p) === key ? p : undefined)
  let real: string | undefined
  try {
    real = fs.realpathSync.native(key)
  } catch {
    /* okunamadı */
  }
  return same(l.dir) ?? same(deps?.dir()) ?? same(real) ?? key
}

const safeFolder = (name: string) =>
  [...name]
    .map((c) => (c.charCodeAt(0) < 32 || '<>:"/\\|?*'.includes(c) ? ' ' : c))
    .join('')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 60) || 'AssetForge'

/**
 * Web'den gelen iş için: bulut projesinin bu bilgisayardaki klasörü ve en son hali. Bu bilgisayarda hiç yoksa
 * Belgeler/AssetForge altına (adıyla, gerekirse numaralı) indirilir; varsa önce buluttaki değişiklikler alınır.
 */
export async function prepareCloudProject(id: string, name: string): Promise<{ dir: string; project: Project; downloaded: boolean }> {
  const a = await cloudAuth()
  if (!a) throw new Error(L('Bulut projeleri için giriş yapın', 'Sign in to use cloud projects', '请登录后使用云端项目'))
  const linked = Object.entries(readStore().links).find(([k, l]) => l.id === id && l.userId === a.userId && fs.existsSync(path.join(k, PROJECT_FILE)))
  if (linked) {
    const dir = linkDir(...linked)
    await background(dir, () => pullNow(dir))
    return { dir, project: loadProject(dir), downloaded: false }
  }
  const root = path.join(app.getPath('documents'), 'AssetForge')
  const base = safeFolder(name)
  let dir = path.join(root, base)
  for (let i = 2; fs.existsSync(dir) && fs.readdirSync(dir).length > 0; i++) dir = path.join(root, `${base} (${i})`)
  await downloadCloudProject(id, dir)
  return { dir, project: loadProject(dir), downloaded: true }
}

/** Açık olmayabilecek bir projenin değişikliklerini buluta gönderir (web'den gelen iş bitince) */
export function pushProject(dir: string): Promise<void> {
  return background(dir, () => pushNow(dir)).catch((e) => {
    if (deps && keyOf(deps.dir()) === keyOf(dir)) fail(e)
    else console.warn('[cloud] web işinin projesi gönderilemedi:', (e as Error).message)
  })
}

/** Bulut projesini bir klasöre indirir ve o klasörü bu projeye bağlar */
export async function downloadCloudProject(id: string, dir: string): Promise<Project> {
  const a = await cloudAuth()
  if (!a) throw new Error(L('Bulut projeleri için giriş yapın', 'Sign in to use cloud projects', '请登录后使用云端项目'))
  return serial(async () => {
    const remote = await rpc<GetReply>(a.cfg, a.token, 'af_project_get', { p_id: id })
    if (fs.existsSync(path.join(dir, PROJECT_FILE))) {
      throw new Error(L('Bu klasörde zaten bir proje var; boş bir klasör seçin', 'This folder already has a project; choose an empty folder', '此文件夹中已有项目；请选择一个空文件夹'))
    }
    saveProject(dir, remote.data)
    writeBase(id, remote.data)
    const s = readStore()
    s.links[keyOf(dir)] = { id, rev: remote.rev, userId: a.userId, at: Date.now(), dir: path.resolve(dir) }
    writeStore(s)
    writeMarker(dir, id, a.userId)
    return remote.data
  })
}

export async function deleteCloudProject(id: string): Promise<void> {
  const a = await cloudAuth()
  if (!a) throw new Error(L('Bulut projeleri için giriş yapın', 'Sign in to use cloud projects', '请登录后使用云端项目'))
  await serial(async () => {
    await rpc<boolean>(a.cfg, a.token, 'af_project_delete', { p_id: id })
    const s = readStore()
    for (const [k, l] of Object.entries(s.links)) {
      if (l.id !== id) continue
      delete s.links[k]
      if (readMarker(k)?.id === id) fs.rmSync(path.join(k, MARKER), { force: true })
    }
    writeStore(s)
    fs.rmSync(baseFile(id), { force: true })
    if (state.projectId === id) set({ projectId: undefined })
  })
}

/** Ayarlar değişti: tercihleri (yol ve anahtar olmadan) kısa bir beklemeden sonra buluta yaz */
let pendingSettings: CloudSettings | null = null
let lastSettings = ''

async function saveSettingsNow(data: CloudSettings): Promise<void> {
  pendingSettings = null
  const json = JSON.stringify(data)
  if (json === lastSettings) return
  const a = await cloudAuth().catch(() => null)
  if (!a) return
  await rpc(a.cfg, a.token, 'af_settings_save', { p_data: data }).catch(() => undefined)
  lastSettings = json
}

export function noteSettingsChanged(s: SettingsPublic): void {
  if (!deps?.enabled()) return
  pendingSettings = pickCloudSettings(s)
  if (settingsTimer) clearTimeout(settingsTimer)
  settingsTimer = setTimeout(() => {
    settingsTimer = null
    if (pendingSettings) void saveSettingsNow(pendingSettings)
  }, SETTINGS_DELAY_MS)
  settingsTimer.unref?.()
}

/**
 * Bu bilgisayarda bu hesapla ilk girişte buluttaki tercihleri döndürür (bir kez); sonra yerel ayarlar esastır.
 * Buluttan gelenler yalnız CLOUD_SETTINGS_KEYS'tir.
 */
export async function takeCloudSettingsOnce(): Promise<CloudSettings | null> {
  if (!deps?.enabled()) return null
  const a = await cloudAuth().catch(() => null)
  if (!a) return null
  const store = readStore()
  if (store.settingsPulledFor === a.userId) return null
  const r = await rpc<{ data: Record<string, unknown>; updated_at: string | null }>(a.cfg, a.token, 'af_settings_get')
  store.settingsPulledFor = a.userId
  writeStore(store)
  if (!r.updated_at) return null
  return pickCloudSettings(r.data as Partial<SettingsPublic>)
}
