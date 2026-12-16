// SPDX-License-Identifier: AGPL-3.0-only
// Web'den (ya da başka bir bilgisayardan) istenen üretim. Hesapla açık masaüstü birkaç saniyede bir sunucuya kendini
// bildirir ve sıradaki işi alır (server/remote.sql). İşin bulut projesi bu bilgisayarda yoksa Belgeler/AssetForge altına
// indirilir, varsa önce web'deki değişiklikler alınır; üretim burada yapılır, dosyalar burada kalır. Sunucuya yalnızca
// durum ve kısa özet (asset adları, kaçı bitti) gider; bitince projenin yeni hali bulut yedeğiyle web'e ulaşır.
// Kapatılabilir: Ayarlar → Hesabım → "Web'den gelen üretimi bu bilgisayarda çalıştır".
import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { L } from '../../shared/i18n'
import { cleanRunPayload, summarize, toRemoteDevice, toRemoteJob } from '../../shared/remote'
import type { Job, Project, RemoteDevice, RemoteJob, RemoteState } from '../../shared/types'
import { cloudAuth } from './account'
import { AccountError, rpc } from './client'

const POLL_MS = 15_000
/** Sunucuda işlevler yoksa (remote.sql çalıştırılmamış) bu kadar beklenir */
const MISSING_RETRY_MS = 10 * 60_000
const TERMINAL = new Set(['done', 'failed', 'canceled'])

export interface RemoteDeps {
  /** Bulut desteği açık mı (Ayarlar → Hesabım → bulut yedeği) */
  cloudOn: () => boolean
  /** İşin projesi: bu bilgisayardaki klasörü (yoksa indirilir) ve en son hali */
  prepare: (projectId: string, name: string) => Promise<{ dir: string; project: Project; downloaded: boolean }>
  start: (project: Project, dir: string, pipelineId: string, assetIds: string[]) => Job[]
  /** İş bitti: üretilen asset'lerin durumu projeye yazılır, projenin yeni hali buluta gider */
  finished: (dir: string, doneIds: string[]) => void
  notify: (title: string, body: string) => void
  emit: (s: RemoteState) => void
}

interface Active {
  row: RemoteJob
  dir: string
  assets: { id: string; name: string }[]
  /** Runner iş kimliği → asset kimliği */
  jobs: Map<string, string>
  status: Map<string, string>
}

interface StoreFile {
  /** Hesap kimliği → bu bilgisayarın o hesaptaki cihaz kimliği */
  devices?: Record<string, string>
  enabled?: boolean
}

type Auth = NonNullable<Awaited<ReturnType<typeof cloudAuth>>>

let deps: RemoteDeps | null = null
let timer: NodeJS.Timeout | null = null
let ticking: Promise<void> | null = null
let active: Active | null = null
let missingUntil = 0
let lastError: string | undefined
let available = false

const storeFile = () => path.join(app.getPath('userData'), 'remote.json')
function readStore(): StoreFile {
  try {
    return JSON.parse(fs.readFileSync(storeFile(), 'utf8')) as StoreFile
  } catch {
    return {}
  }
}
function writeStore(s: StoreFile): void {
  try {
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true })
    fs.writeFileSync(storeFile(), JSON.stringify(s))
  } catch (e) {
    console.warn('[remote] ayar kaydedilemedi:', (e as Error).message)
  }
}

const enabled = () => readStore().enabled !== false
/** Bilgisayarın adı: yalnızca bu hesabın web sayfasında görünür */
const deviceName = () => (os.hostname() || 'AssetForge').slice(0, 60)
const platformLabel = () => `${process.platform} ${os.release()}`.slice(0, 40)

function deviceIdFor(userId: string): string {
  const s = readStore()
  const id = s.devices?.[userId]
  if (id) return id
  const fresh = randomUUID()
  writeStore({ ...s, devices: { ...s.devices, [userId]: fresh } })
  return fresh
}

export function remoteState(): RemoteState {
  return {
    available,
    enabled: enabled(),
    deviceName: deviceName(),
    active: active?.row,
    error: lastError
  }
}
const emitState = () => deps?.emit(remoteState())

async function update(a: Auth, device: string, job: Active | RemoteJob, status: 'running' | 'done' | 'failed', error?: string): Promise<void> {
  const row = 'row' in job ? job.row : job
  const result = 'row' in job ? summarize(job.assets, (id) => job.status.get(id)) : null
  await rpc(a.cfg, a.token, 'af_remote_update', { p_id: row.id, p_device: device, p_status: status, p_result: result, p_error: error ?? null }, 10_000)
}

/** Alınan işi başlatır; başlatılamazsa iş "başarısız" olarak geri yazılır */
async function begin(a: Auth, device: string, row: RemoteJob, raw: unknown): Promise<void> {
  const run = cleanRunPayload((raw as { payload?: unknown })?.payload)
  try {
    if (!run) throw new Error(L('İşin içeriği okunamadı', 'The job could not be read', '无法读取此任务'))
    const { dir, project, downloaded } = await deps!.prepare(row.projectId, row.projectName || 'AssetForge')
    const pl = project.pipelines.find((p) => p.id === run.pipelineId)
    if (!pl) throw new Error(L(`Hat bulunamadı: ${run.pipelineId}`, `Pipeline not found: ${run.pipelineId}`, `未找到管线：${run.pipelineId}`))
    const assets = run.assetIds.flatMap((id) => project.assets.filter((x) => x.id === id).map((x) => ({ id: x.id, name: x.name })))
    if (!assets.length) throw new Error(L('Projede bu asset’ler yok', 'These assets are not in the project', '这些资产不在项目内'))
    const jobs = deps!.start(
      project,
      dir,
      pl.id,
      assets.map((x) => x.id)
    )
    active = { row: { ...row, status: 'running' }, dir, assets, jobs: new Map(jobs.map((j) => [j.id, j.assetId])), status: new Map() }
    for (const j of jobs) active.status.set(j.assetId, j.status)
    deps!.notify(
      L('Web’den üretim', 'Production from the web', '网页端生成'),
      L(
        `${project.name}: ${assets.length} asset bu bilgisayarda üretiliyor${downloaded ? ` (proje ${dir} klasörüne indirildi)` : ''}`,
        `${project.name}: producing ${assets.length} asset(s) on this computer${downloaded ? ` (project downloaded to ${dir})` : ''}`,
        `${project.name}：正在此电脑上生成 ${assets.length} 个资产${downloaded ? `（项目已下载到 ${dir}）` : ''}`
      )
    )
    emitState()
    await update(a, device, active, 'running').catch(() => undefined)
    if (!jobs.length) await finish()
  } catch (e) {
    const msg = (e as Error).message
    console.warn('[remote] iş başlatılamadı:', msg)
    await update(a, device, row, 'failed', msg).catch(() => undefined)
  }
}

/** Runner'dan her iş güncellemesi: web işine aitse durumu tutulur, hepsi bitince sonuç yazılır */
export function remoteOnJob(job: Job): void {
  const act = active
  if (!act || !act.jobs.has(job.id)) return
  act.status.set(act.jobs.get(job.id)!, job.status)
  if ([...act.jobs.values()].every((assetId) => TERMINAL.has(act.status.get(assetId) ?? ''))) void finish()
}

async function finish(): Promise<void> {
  const act = active
  if (!act) return
  active = null
  const sum = summarize(act.assets, (id) => act.status.get(id))
  const ok = sum.done > 0
  deps?.finished(
    act.dir,
    sum.assets.filter((x) => x.status === 'done').map((x) => x.id)
  )
  deps?.notify(
    L('Web’den üretim bitti', 'Production from the web finished', '网页端生成已完成'),
    L(
      `${act.row.projectName}: ${sum.done}/${sum.total} asset hazır`,
      `${act.row.projectName}: ${sum.done}/${sum.total} asset(s) ready`,
      `${act.row.projectName}：${sum.done}/${sum.total} 个资产已就绪`
    )
  )
  emitState()
  const a = await cloudAuth().catch(() => null)
  if (!a) return
  await update(a, deviceIdFor(a.userId), act, ok ? 'done' : 'failed', ok ? undefined : L('Hiçbir asset üretilemedi', 'No asset could be produced', '没有任何资产生成成功')).catch((e) =>
    console.warn('[remote] sonuç yazılamadı:', (e as Error).message)
  )
}

/** Bir yoklama: kendini bildir, çalışan işin ilerlemesini yaz, boştaysa sıradaki işi al */
export function remoteTick(): Promise<void> {
  ticking ??= (async () => {
    if (!deps || !deps.cloudOn() || Date.now() < missingUntil) return
    const a = await cloudAuth().catch(() => null)
    if (!a) {
      if (available) {
        available = false
        emitState()
      }
      return
    }
    const device = deviceIdFor(a.userId)
    try {
      await rpc(a.cfg, a.token, 'af_device_hello', { p_device: device, p_name: deviceName(), p_platform: platformLabel(), p_version: app.getVersion(), p_accepts: enabled() }, 10_000)
      if (!available || lastError) {
        available = true
        lastError = undefined
        emitState()
      }
      if (active) {
        await update(a, device, active, 'running').catch(() => undefined)
        return
      }
      if (!enabled()) return
      const raw = await rpc<unknown>(a.cfg, a.token, 'af_remote_claim', { p_device: device }, 10_000)
      if (raw) await begin(a, device, toRemoteJob(raw), raw)
    } catch (e) {
      if (e instanceof AccountError && (e.code === 'PGRST202' || e.status === 404)) {
        // Sunucuda remote.sql çalıştırılmamış: 10 dakika sonra yeniden bakılır
        missingUntil = Date.now() + MISSING_RETRY_MS
        available = false
      } else if (!(e instanceof AccountError && e.network)) lastError = (e as Error).message
      emitState()
    }
  })().finally(() => {
    ticking = null
  })
  return ticking
}

export function initRemote(d: RemoteDeps): void {
  deps = d
  if (timer) clearInterval(timer)
  timer = setInterval(() => void remoteTick(), POLL_MS)
  timer.unref?.()
  void remoteTick()
}

export function stopRemote(): void {
  if (timer) clearInterval(timer)
  timer = null
}

export async function setRemoteEnabled(on: boolean): Promise<RemoteState> {
  writeStore({ ...readStore(), enabled: on === true })
  emitState()
  await remoteTick()
  return remoteState()
}

/** Hesabın masaüstleri (bu bilgisayar dahil) */
export async function remoteDevices(): Promise<RemoteDevice[]> {
  const a = await cloudAuth()
  if (!a) return []
  const rows = await rpc<unknown[] | null>(a.cfg, a.token, 'af_devices_list')
  return (rows ?? []).map(toRemoteDevice)
}

/** Hesabın son web işleri */
export async function remoteJobs(): Promise<RemoteJob[]> {
  const a = await cloudAuth()
  if (!a) return []
  const rows = await rpc<unknown[] | null>(a.cfg, a.token, 'af_remote_list')
  return (rows ?? []).map(toRemoteJob)
}

/** Henüz alınmamış bir işi iptal eder */
export async function remoteCancel(id: string): Promise<boolean> {
  const a = await cloudAuth()
  if (!a) return false
  return (await rpc<boolean>(a.cfg, a.token, 'af_remote_cancel', { p_id: String(id) })) === true
}

/** Testler için: çalışan iş ve bekleme durumu sıfırlanır */
export function resetRemoteForTests(): void {
  active = null
  missingUntil = 0
  lastError = undefined
  available = false
}
