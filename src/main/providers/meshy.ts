// SPDX-License-Identifier: AGPL-3.0-only
// Meshy REST API istemcisi (https://docs.meshy.ai)
import path from 'node:path'
import type { MeshyResource } from '../../shared/types'
import { getSecret } from '../settings'
import { downloadTo, isNetworkError, requestNeverSent, sleep } from '../util'
import { L } from '../../shared/i18n'

const BASE = 'https://api.meshy.ai'
const VERSION: Record<MeshyResource, string> = {
  'text-to-3d': 'v2',
  'image-to-3d': 'v1',
  'multi-image-to-3d': 'v1',
  retexture: 'v1',
  remesh: 'v1',
  rigging: 'v1',
  'text-to-image': 'v1'
}

export interface MeshyTask {
  id: string
  status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED' | 'CANCELED'
  progress: number
  model_urls?: Record<string, string>
  thumbnail_url?: string
  texture_urls?: Record<string, string>[]
  image_urls?: string[]
  result?: {
    rigged_character_glb_url?: string
    rigged_character_fbx_url?: string
    basic_animations?: Record<string, string> | null
  }
  task_error?: { message?: string }
  consumed_credits?: number
  preceding_tasks?: number
}

const ERRORS: Record<number, string> = {
  400: L('Geçersiz istek', 'Invalid request', '请求无效'),
  401: L('Meshy API anahtarı geçersiz veya eksik', 'The Meshy API key is invalid or missing', 'Meshy API 密钥无效或缺失'),
  402: L('Meshy kredisi yetersiz (veya ücretsiz plan API desteklemiyor)', 'Not enough Meshy credits (or the free plan has no API access)', 'Meshy 额度不足（或免费套餐不支持 API）'),
  403: L('Bu işlem için yetki yok', 'Not allowed to do this', '无权执行此操作'),
  404: L('Görev bulunamadı', 'Task not found', '未找到任务'),
  429: L('Meshy istek sınırı aşıldı', 'Meshy rate limit reached', '已达到 Meshy 速率限制')
}

async function request<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const key = getSecret('meshy')
  if (!key) throw new Error(L('Meshy API anahtarı yok (Ayarlar)', 'No Meshy API key (Settings)', '未设置 Meshy API 密钥（设置）'))
  for (let attempt = 0; ; attempt++) {
    let res: Response
    try {
      res = await fetch(BASE + url, {
        method,
        signal,
        headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined
      })
    } catch (e) {
      // Anlık bağlantı kopması: okuma (GET) yinelenir; görev açan POST yalnızca istek sunucuya hiç gitmediyse (çift ücret olmasın)
      const safe = method === 'GET' ? isNetworkError(e) : requestNeverSent(e)
      if (safe && attempt < 5 && !signal?.aborted) {
        await sleep(2000 * 2 ** attempt, signal)
        continue
      }
      throw e
    }
    if (res.ok) return (await res.json()) as T
    const retryable = res.status === 429 || res.status >= 500
    if (retryable && attempt < 4) {
      await sleep(2000 * 2 ** attempt, signal)
      continue
    }
    const detail = await res.text().catch(() => '')
    throw new Error(`${ERRORS[res.status] ?? L('Meshy hatası', 'Meshy error', 'Meshy 错误')} (${res.status}) ${detail.slice(0, 300)}`)
  }
}

export async function createTask(resource: MeshyResource, body: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
  const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== ''))
  const r = await request<{ result: string }>('POST', `/openapi/${VERSION[resource]}/${resource}`, clean, signal)
  return r.result
}

export function getTask(resource: MeshyResource, id: string, signal?: AbortSignal): Promise<MeshyTask> {
  return request<MeshyTask>('GET', `/openapi/${VERSION[resource]}/${resource}/${id}`, undefined, signal)
}

export async function waitTask(resource: MeshyResource, id: string, onProgress: (p: number, note: string) => void, signal?: AbortSignal, timeoutMs = 40 * 60 * 1000): Promise<MeshyTask> {
  const start = Date.now()
  let lastOk = start
  let progress = 0
  for (;;) {
    let t: MeshyTask
    try {
      t = await getTask(resource, id, signal)
      lastOk = Date.now()
    } catch (e) {
      // Bağlantı uzun sürse de kopsa görev Meshy'de sürer (kredisi ödendi): 10 dakika boyunca sormaya devam
      if (!isNetworkError(e) || signal?.aborted) throw e
      if (Date.now() - lastOk > 10 * 60 * 1000)
        throw new Error(L(`Meshy'ye 10 dakikadır ulaşılamıyor (görev ${id})`, `Meshy has been unreachable for 10 minutes (task ${id})`, `Meshy 已连续 10 分钟无法连接（任务 ${id}）`), { cause: e })
      onProgress(progress, L('bağlantı koptu, yeniden deneniyor', 'connection lost, retrying', '连接中断，正在重试'))
      await sleep(10000, signal)
      continue
    }
    progress = t.progress ?? progress
    if (t.status === 'SUCCEEDED') return t
    if (t.status === 'FAILED' || t.status === 'CANCELED') {
      throw new Error(
        (t.status === 'FAILED' ? L('Meshy görevi başarısız', 'The Meshy task failed', 'Meshy 任务失败') : L('Meshy görevi iptal edildi', 'The Meshy task was cancelled', 'Meshy 任务已取消')) +
          `: ${t.task_error?.message ?? L('bilinmeyen hata', 'unknown error', '未知错误')}`
      )
    }
    onProgress(t.progress ?? 0, t.status === 'PENDING' ? `sırada (${t.preceding_tasks ?? '?'} görev önde)` : L('işleniyor', 'processing', '处理'))
    if (Date.now() - start > timeoutMs) throw new Error(L(`Meshy görevi zaman aşımına uğradı (${id})`, `The Meshy task timed out (${id})`, `Meshy 任务超时（${id}）`))
    await sleep(5000, signal)
  }
}

export async function balance(): Promise<number> {
  const r = await request<{ balance: number }>('GET', '/openapi/v1/balance')
  return r.balance
}

const TEXTURE_NAMES: Record<string, string> = {
  base_color: 'BaseColor',
  normal: 'Normal',
  roughness: 'Roughness',
  metallic: 'Metallic',
  emission: 'Emissive'
}

/** Görev sonucundaki model, önizleme ve dokuları klasöre indirir. */
export async function downloadModelTask(
  task: MeshyTask,
  dir: string,
  base: string,
  signal?: AbortSignal
): Promise<{ glb?: string; fbx?: string; thumbnail?: string; textures: Record<string, string> }> {
  const out: { glb?: string; fbx?: string; thumbnail?: string; textures: Record<string, string> } = { textures: {} }
  if (task.model_urls?.glb) out.glb = await downloadTo(task.model_urls.glb, path.join(dir, `${base}.glb`), signal)
  if (task.model_urls?.fbx) out.fbx = await downloadTo(task.model_urls.fbx, path.join(dir, `${base}.fbx`), signal)
  if (task.thumbnail_url) out.thumbnail = await downloadTo(task.thumbnail_url, path.join(dir, `${base}_thumb.png`), signal)
  const tex = task.texture_urls?.[0] ?? {}
  for (const [k, url] of Object.entries(tex)) {
    if (!url || !TEXTURE_NAMES[k]) continue
    out.textures[TEXTURE_NAMES[k]] = await downloadTo(url, path.join(dir, `T_${base}_${TEXTURE_NAMES[k]}.png`), signal)
  }
  return out
}
