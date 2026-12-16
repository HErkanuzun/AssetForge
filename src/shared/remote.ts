// SPDX-License-Identifier: AGPL-3.0-only
// Web'den istenen üretim: sunucu satırlarını okuma (web ve masaüstü aynı biçimi kullanır), iş yükünü temizleme ve
// masaüstünün geri yazdığı özeti kurma. Sunucu tarafı: server/remote.sql.
import { L } from './i18n'
import type { RemoteDevice, RemoteJob, RemoteJobStatus, RemoteJobSummary } from './types'

/** Tek web isteğinde en fazla asset */
export const REMOTE_MAX_ASSETS = 50
const ID_RE = /^[\w.:-]{1,80}$/
const STATUSES: RemoteJobStatus[] = ['queued', 'running', 'done', 'failed', 'canceled']

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)

/** "Bu hatla şu asset'leri üret": tanınmayan, yinelenen ve fazla kimlikler atılır; geçersizse null */
export function cleanRunPayload(p: unknown): { pipelineId: string; assetIds: string[] } | null {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>
  const pipelineId = typeof o.pipelineId === 'string' && ID_RE.test(o.pipelineId) ? o.pipelineId : ''
  const ids = Array.isArray(o.assetIds) ? [...new Set(o.assetIds.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))] : []
  if (!pipelineId || !ids.length) return null
  return { pipelineId, assetIds: ids.slice(0, REMOTE_MAX_ASSETS) }
}

function toSummary(v: unknown): RemoteJobSummary | undefined {
  if (!v || typeof v !== 'object') return undefined
  const r = v as Record<string, unknown>
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  const assets = Array.isArray(r.assets)
    ? (r.assets as Record<string, unknown>[]).filter((a) => a && typeof a.id === 'string').map((a) => ({ id: String(a.id), name: String(a.name ?? a.id), status: String(a.status ?? '') }))
    : []
  return { total: n(r.total), done: n(r.done), failed: n(r.failed), assets }
}

export function toRemoteJob(raw: unknown): RemoteJob {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const run = cleanRunPayload(r.payload)
  const status = STATUSES.includes(r.status as RemoteJobStatus) ? (r.status as RemoteJobStatus) : 'failed'
  return {
    id: String(r.id ?? ''),
    projectId: String(r.project_id ?? ''),
    projectName: String(r.project_name ?? ''),
    deviceId: str(r.device_id),
    deviceName: str(r.device_name),
    kind: 'run',
    pipelineId: run?.pipelineId ?? '',
    assetIds: run?.assetIds ?? [],
    status,
    result: toSummary(r.result),
    error: str(r.error),
    createdAt: String(r.created_at ?? ''),
    updatedAt: String(r.updated_at ?? r.created_at ?? ''),
    finishedAt: str(r.finished_at)
  }
}

export function toRemoteDevice(raw: unknown): RemoteDevice {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    id: String(r.id ?? ''),
    name: String(r.name ?? '') || 'AssetForge',
    platform: str(r.platform),
    appVersion: str(r.app_version),
    accepts: r.accepts !== false,
    lastSeen: String(r.last_seen ?? ''),
    online: r.online === true
  }
}

/** İşin sonucu: kaç asset bitti / başarısız; asset adları projeden (yol ya da dosya yok) */
export function summarize(assets: { id: string; name: string }[], statusOf: (id: string) => string | undefined): RemoteJobSummary {
  const rows = assets.map((a) => ({ id: a.id, name: a.name, status: statusOf(a.id) ?? 'queued' }))
  return {
    total: rows.length,
    done: rows.filter((r) => r.status === 'done').length,
    failed: rows.filter((r) => r.status === 'failed' || r.status === 'canceled').length,
    assets: rows
  }
}

/** Web'de işi alacak masaüstü: önce çevrimiçi ve kabul eden, yoksa kabul eden herhangi biri (açılınca alır) */
export function pickDevice(devices: RemoteDevice[]): RemoteDevice | undefined {
  return devices.find((d) => d.accepts && d.online) ?? devices.find((d) => d.accepts)
}

export const remoteStatusLabel = (s: RemoteJobStatus): string =>
  ({
    queued: L('Sırada', 'Queued', '排队中'),
    running: L('Üretiliyor', 'Producing', '生成中'),
    done: L('Bitti', 'Done', '完成'),
    failed: L('Başarısız', 'Failed', '失败'),
    canceled: L('İptal edildi', 'Canceled', '已取消')
  })[s]
