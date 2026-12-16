// SPDX-License-Identifier: AGPL-3.0-only
// Yönetici görünümünün hesapları: özet sayılar, CSV ve "x gün önce" (arayüzden bağımsız, testli)
import type { AdminUserRow } from './types'
import { L } from './i18n'

const DAY = 86_400_000

export function ago(iso: string | undefined, now = Date.now()): string {
  if (!iso) return L('hiç', 'never', '从未')
  const ms = now - new Date(iso).getTime()
  if (!Number.isFinite(ms)) return ''
  const m = Math.round(ms / 60_000)
  if (m < 2) return L('şimdi', 'just now', '刚才')
  if (m < 60) return L(`${m} dk önce`, `${m} min ago`, `${m} 分钟前`)
  const h = Math.round(m / 60)
  if (h < 24) return L(`${h} sa önce`, `${h} h ago`, `${h} 小时前`)
  const d = Math.round(h / 24)
  return L(`${d} gün önce`, `${d} days ago`, `${d} 天前`)
}

/** Özet: toplam, son 7 / 30 günde görülen, bu hafta katılan, doğrulamayan */
export function summarize(rows: AdminUserRow[], now = Date.now()) {
  const within = (iso: string | undefined, days: number) => !!iso && now - new Date(iso).getTime() <= days * DAY
  return {
    total: rows.length,
    active7: rows.filter((r) => within(r.lastSeenAt, 7)).length,
    active30: rows.filter((r) => within(r.lastSeenAt, 30)).length,
    new7: rows.filter((r) => within(r.createdAt, 7)).length,
    unconfirmed: rows.filter((r) => !r.confirmed).length
  }
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function usersCsv(rows: AdminUserRow[]): string {
  const head = ['email', 'name', 'role', 'confirmed', 'created_at', 'last_seen_at', 'app_version', 'os', 'locale', 'opens', 'active_days_30', 'pages_30']
  const lines = rows.map((r) =>
    [
      r.email,
      r.name,
      r.role,
      r.confirmed,
      r.createdAt,
      r.lastSeenAt ?? '',
      r.appVersion ?? '',
      r.os ?? '',
      r.locale ?? '',
      r.opens,
      r.activeDays30,
      Object.entries(r.pages30)
        .map(([k, v]) => `${k}:${v}`)
        .join(' ')
    ]
      .map(csvCell)
      .join(',')
  )
  return [head.join(','), ...lines].join('\n')
}
