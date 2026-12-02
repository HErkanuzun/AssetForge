// SPDX-License-Identifier: AGPL-3.0-only
// Buluta giden veri: proje dosyası ve gizli olmayan ayarlar. Anahtarlar, token'lar, gömülü dosyalar (data:)
// ve çok büyük metinler ayıklanır; bulutta yalnız planlama verisi (kitap, liste, tasarım, evren, oyun verisi) kalır.
// Masaüstü (src/main/account/cloud.ts) ve web köprüsü (src/renderer/src/cloudBridge.ts) aynı kuralları kullanır.
import type { Project, SettingsPublic } from './types'

/** Sunucudaki sınırlar (server/cloud.sql → af_cloud_limits ile aynı) */
export const CLOUD_LIMITS = { projects: 50, projectBytes: 4 * 1024 * 1024, settingsBytes: 64 * 1024 }

/** Tek metin alanı bundan uzunsa buluta gitmez (gömülü görsel, günlük dökümü gibi) */
const MAX_STRING = 200_000

// Adı gizli bilgi taşıdığını söyleyen alanlar: değerleri hiç gönderilmez
const SECRET_KEY = /(^|[_-])(api[_-]?key|apikey|access[_-]?key|token|secret|password|passwd|pwd|authorization|bearer|cookie|private[_-]?key|credentials?)$/i
// Değeri anahtara benzeyen metinler (bilinen önekler ya da JWT)
const SECRET_VALUE = /^(sk-[A-Za-z0-9_-]{8,}|sk_[A-Za-z0-9]{8,}|sb_secret_\S+|hf_[A-Za-z0-9]{8,}|xi-[A-Za-z0-9]{8,}|gh[pousr]_[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.)/
// Çok satırlı başlık metinlerindeki kimlik satırları ("Authorization: Bearer …")
const SECRET_HEADER = /^\s*(authorization|proxy-authorization|x-api-key|api-key|x-auth-token|cookie|xi-api-key)\s*:.*$/gim

export interface Sanitized<T> {
  data: T
  /** Ayıklanan alanların yolları (ör. "pipelines.0.nodes.3.params.token") */
  dropped: string[]
}

function clean(v: unknown, at: string, dropped: string[]): unknown {
  if (typeof v === 'string') {
    if (v.startsWith('data:')) {
      dropped.push(at)
      return ''
    }
    if (v.length > MAX_STRING) {
      dropped.push(at)
      return ''
    }
    if (SECRET_VALUE.test(v.trim())) {
      dropped.push(at)
      return ''
    }
    if (v.includes(':') && SECRET_HEADER.test(v)) {
      SECRET_HEADER.lastIndex = 0
      dropped.push(at)
      return v
        .replace(SECRET_HEADER, '')
        .replace(/\n{2,}/g, '\n')
        .trim()
    }
    return v
  }
  if (Array.isArray(v)) return v.map((x, i) => clean(x, `${at}.${i}`, dropped))
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const p = at ? `${at}.${k}` : k
      if (SECRET_KEY.test(k) && x !== '' && x !== null && x !== undefined && typeof x !== 'boolean') {
        dropped.push(p)
        continue
      }
      out[k] = clean(x, p, dropped)
    }
    return out
  }
  return v
}

/** Projeyi buluta hazırlar (sürüm numarası gibi oturumluk alanlar da çıkar) */
export function sanitizeProject(p: Project): Sanitized<Project> {
  const { rev: _rev, ...rest } = p
  const dropped: string[] = []
  // JSON'dan geçirilir: tanımsız alanlar düşer, sunucudaki hal ile birebir karşılaştırılabilir
  const data = JSON.parse(JSON.stringify(clean(rest, '', dropped))) as Project
  return { data, dropped }
}

/** Buluta yazılan ayarlar: tercihler. Yollar, sunucular, anahtarlar ve bu bilgisayara özgü olanlar gitmez */
export const CLOUD_SETTINGS_KEYS = [
  'language',
  'claudeModel',
  'audioFormat',
  'concurrency',
  'parallelSteps',
  'nodeCache',
  'commercialMode',
  'paidPlans',
  'llmRoles',
  'webSearch',
  'updateCheck'
] as const satisfies readonly (keyof SettingsPublic)[]
export type CloudSettings = Partial<Pick<SettingsPublic, (typeof CLOUD_SETTINGS_KEYS)[number]>>

export function pickCloudSettings(s: Partial<SettingsPublic>): CloudSettings {
  const out: Record<string, unknown> = {}
  for (const k of CLOUD_SETTINGS_KEYS) if (s[k] !== undefined) out[k] = s[k]
  return clean(out, '', []) as CloudSettings
}

/** JSON boyutu (sunucunun octet_length(data::text) ölçüsüne yakın) */
export const jsonBytes = (v: unknown): number => new TextEncoder().encode(JSON.stringify(v)).length
