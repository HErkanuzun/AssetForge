// SPDX-License-Identifier: AGPL-3.0-only
// Üretim kuyruğu: arama, durum süzgeci ve sıralama (arayüzden bağımsız, test edilir)
import type { Job, JobStatus } from './types'

export type JobFilter = 'all' | JobStatus
export type JobSort = 'newest' | 'oldest' | 'status' | 'name' | 'duration' | 'cost'

export const JOB_FILTERS: JobFilter[] = ['all', 'running', 'queued', 'failed', 'done', 'canceled']
export const JOB_SORTS: JobSort[] = ['newest', 'oldest', 'status', 'name', 'duration', 'cost']

/** "Duruma göre" sıralamada önce dikkat isteyenler: çalışan, sıradaki, hatalı, biten, iptal */
const STATUS_RANK: Record<JobStatus, number> = { running: 0, queued: 1, failed: 2, done: 3, canceled: 4 }

/** Aramada büyük/küçük harf ve Türkçe işaretler fark etmez: "Çöl" = "col", "IŞIK" = "isik" */
export function fold(s: string): string {
  return s
    .replace(/[İIı]/g, 'i')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Aranan metnin bakıldığı alanlar: asset, hat, iş kimliği, hata ve adım hataları */
function haystack(j: Job): string {
  const nodeErrors = Object.values(j.nodes)
    .map((n) => n.error ?? '')
    .filter(Boolean)
  return fold([j.assetName, j.pipelineName, j.id, j.error ?? '', ...nodeErrors].join(' \n '))
}

export const jobDuration = (j: Job, now = Date.now()): number => (j.finishedAt ?? (j.status === 'running' ? now : j.createdAt)) - j.createdAt
const jobCost = (j: Job): number => j.cost.claudeUsd + j.cost.meshyCredits / 100

export function queryJobs(jobs: Job[], q: { text?: string; filter?: JobFilter; sort?: JobSort }, now = Date.now()): Job[] {
  const words = fold(q.text ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const filter = q.filter ?? 'all'
  const list = jobs.filter((j) => {
    if (filter !== 'all' && j.status !== filter) return false
    if (!words.length) return true
    const h = haystack(j)
    return words.every((w) => h.includes(w))
  })
  const byNewest = (a: Job, b: Job): number => b.createdAt - a.createdAt
  const cmp: Record<JobSort, (a: Job, b: Job) => number> = {
    newest: byNewest,
    oldest: (a, b) => a.createdAt - b.createdAt,
    status: (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || byNewest(a, b),
    name: (a, b) => a.assetName.localeCompare(b.assetName, undefined, { sensitivity: 'base', numeric: true }) || byNewest(a, b),
    duration: (a, b) => jobDuration(b, now) - jobDuration(a, now) || byNewest(a, b),
    cost: (a, b) => jobCost(b) - jobCost(a) || byNewest(a, b)
  }
  return list.sort(cmp[q.sort ?? 'newest'])
}

export function jobCounts(jobs: Job[]): Record<JobFilter, number> {
  const c: Record<JobFilter, number> = { all: jobs.length, running: 0, queued: 0, failed: 0, done: 0, canceled: 0 }
  for (const j of jobs) c[j.status]++
  return c
}
