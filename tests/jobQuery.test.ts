// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { fold, jobCounts, queryJobs } from '../src/shared/jobQuery'
import type { Job, JobStatus } from '../src/shared/types'

const job = (id: string, assetName: string, status: JobStatus, createdAt: number, extra: Partial<Job> = {}): Job => ({
  id,
  pipelineId: 'p',
  pipelineName: 'Prop — Metin→3D (QA)',
  assetId: id,
  assetName,
  status,
  createdAt,
  outDir: '',
  nodes: {},
  cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
  warnings: [],
  ...extra
})

const jobs = [
  job('a', 'Paslı pikap', 'done', 1000, { finishedAt: 61000, cost: { claudeUsd: 0.1, meshyCredits: 30, audioChars: 0 } }),
  job('b', 'Çöl kayası', 'failed', 3000, {
    finishedAt: 4000,
    nodes: { qa: { status: 'failed', progress: 0, logs: [], error: 'Kalite kontrol eşiği aşılamadı' } as Job['nodes'][string] }
  }),
  job('c', 'IŞIK direği', 'running', 5000),
  job('d', 'Ağaç', 'queued', 6000),
  job('e', 'Kutu 10', 'canceled', 2000),
  job('f', 'Kutu 9', 'done', 7000, { finishedAt: 8000 })
]

describe('üretim kuyruğu: arama, süzgeç, sıralama', () => {
  it('Türkçe işaret ve büyük/küçük harf aramayı etkilemez', () => {
    expect(fold('IŞIK Çöl ağaç')).toBe('isik col agac')
    expect(queryJobs(jobs, { text: 'col' }).map((j) => j.id)).toEqual(['b'])
    expect(queryJobs(jobs, { text: 'isik' }).map((j) => j.id)).toEqual(['c'])
  })

  it('adım hatalarında ve hat adında da arar; kelimelerin hepsi geçmeli', () => {
    expect(queryJobs(jobs, { text: 'kalite kontrol' }).map((j) => j.id)).toEqual(['b'])
    expect(queryJobs(jobs, { text: 'metin kutu' }).map((j) => j.id)).toEqual(['f', 'e'])
  })

  it('duruma göre süzer ve sayar', () => {
    expect(queryJobs(jobs, { filter: 'done' }).map((j) => j.id)).toEqual(['f', 'a'])
    expect(jobCounts(jobs)).toEqual({ all: 6, running: 1, queued: 1, failed: 1, done: 2, canceled: 1 })
  })

  it('sıralar: en yeni, en eski, durum, ad (sayılar doğal), süre, maliyet', () => {
    expect(queryJobs(jobs, {}).map((j) => j.id)).toEqual(['f', 'd', 'c', 'b', 'e', 'a'])
    expect(queryJobs(jobs, { sort: 'oldest' }).map((j) => j.id)).toEqual(['a', 'e', 'b', 'c', 'd', 'f'])
    expect(queryJobs(jobs, { sort: 'status' }).map((j) => j.status)).toEqual(['running', 'queued', 'failed', 'done', 'done', 'canceled'])
    expect(queryJobs(jobs, { sort: 'name' }).map((j) => j.assetName)).toEqual(['Ağaç', 'Çöl kayası', 'IŞIK direği', 'Kutu 9', 'Kutu 10', 'Paslı pikap'])
    expect(queryJobs(jobs, { sort: 'duration' }, 9000)[0].id).toBe('a')
    expect(queryJobs(jobs, { sort: 'cost' })[0].id).toBe('a')
  })

  it('girdi dizisini değiştirmez', () => {
    const before = jobs.map((j) => j.id)
    queryJobs(jobs, { sort: 'name' })
    expect(jobs.map((j) => j.id)).toEqual(before)
  })
})
