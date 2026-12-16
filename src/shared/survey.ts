// SPDX-License-Identifier: AGPL-3.0-only
// İlk giriş soruları: seçenek kimlikleri (sunucudaki server/guests.sql ile aynı), etiketleri, gönderilmeden önce
// temizleme ve yöneticinin özetini okuma. Hepsi isteğe bağlı; ad ve e-posta sorulmaz.
import { L } from './i18n'
import type { AdminInstalls, SurveyAnswers } from './types'

export const PURPOSES = ['game', 'studio', 'freelance', 'learning', 'mod', 'prototype', 'other'] as const
export const ORG_SIZES = ['solo', '2-5', '6-20', '21-100', '100+'] as const
export const HEARD = ['friend', 'youtube', 'reddit', 'discord', 'github', 'x', 'search', 'ai', 'other'] as const
export const SURVEY_TEXT_MAX = 80

export const purposeLabel = (id: string): string =>
  ({
    game: L('Kendi oyunum', 'My own game', '我自己的游戏'),
    studio: L('Stüdyo / ekip projesi', 'Studio or team project', '工作室或团队项目'),
    freelance: L('Müşteri işi', 'Client work', '客户工作'),
    learning: L('Öğreniyorum', 'Learning', '学习'),
    mod: L('Mod', 'Modding', '模组制作'),
    prototype: L('Hızlı prototip', 'Quick prototype', '快速原型'),
    other: L('Başka', 'Something else', '其他')
  })[id] ?? id

export const orgSizeLabel = (id: string): string =>
  ({
    solo: L('Yalnızım', 'Just me', '只有我一个人'),
    '2-5': L('2–5 kişi', '2–5 people', '2–5 人'),
    '6-20': L('6–20 kişi', '6–20 people', '6–20 人'),
    '21-100': L('21–100 kişi', '21–100 people', '21–100 人'),
    '100+': L('100+ kişi', '100+ people', '100 人以上')
  })[id] ?? id

export const heardLabel = (id: string): string =>
  ({
    friend: L('Arkadaş / iş arkadaşı', 'Friend or colleague', '朋友或同事'),
    youtube: 'YouTube',
    reddit: 'Reddit',
    discord: 'Discord',
    github: 'GitHub',
    x: 'X (Twitter)',
    search: L('Arama motoru', 'Search engine', '搜索引擎'),
    ai: L('Bir yapay zekâ asistanı', 'An AI assistant', 'AI 助手'),
    other: L('Başka', 'Somewhere else', '其他地方')
  })[id] ?? id

const pick = <T extends string>(list: readonly T[], v: unknown): T | undefined => ((list as readonly string[]).includes(v as string) ? (v as T) : undefined)
/** Denetim karakterleri (satır sonu, sekme, NUL…) boşluğa döner; metin en fazla SURVEY_TEXT_MAX karakter */
const text = (v: unknown): string => {
  if (typeof v !== 'string') return ''
  const plain = [...v].map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c)).join('')
  return plain.trim().slice(0, SURVEY_TEXT_MAX).trim()
}

/** Tanınmayan seçenekleri ve fazla metni atar; hiçbir şey seçilmediyse null (gönderilecek bir şey yok) */
export function cleanSurvey(a: Partial<SurveyAnswers> | null | undefined): SurveyAnswers | null {
  if (!a || typeof a !== 'object') return null
  const purpose = Array.isArray(a.purpose) ? [...new Set(a.purpose.map((p) => pick(PURPOSES, p)).filter((p): p is (typeof PURPOSES)[number] => !!p))] : []
  const orgSize = pick(ORG_SIZES, a.orgSize)
  const heard = pick(HEARD, a.heard)
  const orgName = text(a.orgName) || undefined
  const heardOther = heard === 'other' ? text(a.heardOther) || undefined : undefined
  if (!purpose.length && !orgSize && !orgName && !heard) return null
  return { purpose, orgSize, orgName, heard, heardOther }
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0)
const counts = (v: unknown): Record<string, number> =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, n]) => [k, num(n)])) : {}

/** Sunucunun af_admin_installs yanıtı (eksik ya da bozuk alanlar sıfır sayılır) */
export function toAdminInstalls(raw: unknown): AdminInstalls {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const orgs = Array.isArray(r.orgs) ? (r.orgs as Record<string, unknown>[]) : []
  return {
    installs: num(r.installs),
    guests: num(r.guests),
    members: num(r.members),
    converted: num(r.converted),
    active7: num(r.active7),
    active30: num(r.active30),
    guests7: num(r.guests7),
    new7: num(r.new7),
    versions: counts(r.versions),
    locales: counts(r.locales),
    answered: num(r.answered),
    purpose: counts(r.purpose),
    orgSize: counts(r.orgSize),
    heard: counts(r.heard),
    orgs: orgs
      .filter((o) => o && typeof o.name === 'string')
      .map((o) => ({ name: String(o.name), size: typeof o.size === 'string' ? o.size : undefined, member: o.member === true, at: String(o.at ?? '') })),
    heardOther: Array.isArray(r.heardOther) ? (r.heardOther as unknown[]).filter((x): x is string => typeof x === 'string') : []
  }
}

/** Sayımı büyükten küçüğe sıralı satırlar (yönetici görünümündeki çubuklar) */
export const ranked = (c: Record<string, number>): [string, number][] => Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
