// SPDX-License-Identifier: AGPL-3.0-only
// İş listesi, dosyası değişmeyen kayıtları yeniden okumaz: Animasyon Sistemleri listeyi birkaç saniyede bir ister ve
// binlerce işlik projede hepsini okumak ana süreci donduruyordu. Değişen, silinen ve bozuk kayıtlar doğru izlenmeli.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { jobsDir, listJobs, saveJob, setLiveJobCheck } from '../src/main/project'
import type { Job } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'forge-jobcache-'))
const job = (id: string, status: Job['status'], createdAt = Date.now()): Job => ({
  id,
  pipelineId: 'p',
  pipelineName: 'P',
  assetId: 'A1',
  assetName: 'Asset',
  status,
  createdAt,
  outDir: '',
  nodes: { a: { status: status === 'done' ? 'done' : 'running', progress: 0.5, logs: [], attempts: 1 } },
  cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
  warnings: []
})

afterEach(() => setLiveJobCheck(null))

describe('iş listesi önbelleği', () => {
  it('değişmeyen kaydı yeniden okumaz, değişeni okur', () => {
    const dir = tmp()
    saveJob(dir, job('j1', 'done', 1))
    saveJob(dir, job('j2', 'done', 2))
    const a = listJobs(dir)
    const b = listJobs(dir)
    expect(b.find((j) => j.id === 'j1')).toBe(a.find((j) => j.id === 'j1'))
    saveJob(dir, { ...job('j2', 'failed', 2), error: 'patladı' })
    const c = listJobs(dir)
    expect(c.find((j) => j.id === 'j1')).toBe(a.find((j) => j.id === 'j1'))
    expect(c.find((j) => j.id === 'j2')?.status).toBe('failed')
    expect(c.map((j) => j.id)).toEqual(['j2', 'j1'])
  })

  it('silinen kayıt listeden düşer, yeni kayıt eklenir', () => {
    const dir = tmp()
    saveJob(dir, job('j1', 'done', 1))
    expect(listJobs(dir)).toHaveLength(1)
    fs.rmSync(path.join(jobsDir(dir), 'j1.json'))
    saveJob(dir, job('j3', 'done', 3))
    expect(listJobs(dir).map((j) => j.id)).toEqual(['j3'])
  })

  it('bozuk kayıt atlanır, düzelince görünür', () => {
    const dir = tmp()
    const file = path.join(jobsDir(dir), 'j1.json')
    fs.writeFileSync(file, '{"id": "j1", "stat')
    expect(listJobs(dir)).toHaveLength(0)
    saveJob(dir, job('j1', 'done', 1))
    expect(listJobs(dir).map((j) => j.id)).toEqual(['j1'])
  })

  it('önbellekteki "çalışıyor" kaydı sonradan da düzeltilir, paylaşılan nesneye dokunmadan', () => {
    const dir = tmp()
    saveJob(dir, job('j1', 'running', 1))
    const before = listJobs(dir)[0]
    expect(before.status).toBe('running')
    setLiveJobCheck(() => false)
    const after = listJobs(dir)[0]
    expect(after.status).toBe('canceled')
    expect(before.status).toBe('running')
    expect(listJobs(dir)[0].status).toBe('canceled')
    expect((JSON.parse(fs.readFileSync(path.join(jobsDir(dir), 'j1.json'), 'utf8')) as Job).status).toBe('canceled')
  })

  it('başka bir projeye geçince o projenin işleri okunur', () => {
    const one = tmp()
    const two = tmp()
    saveJob(one, job('a', 'done', 1))
    saveJob(two, job('b', 'done', 1))
    expect(listJobs(one).map((j) => j.id)).toEqual(['a'])
    expect(listJobs(two).map((j) => j.id)).toEqual(['b'])
    expect(listJobs(one).map((j) => j.id)).toEqual(['a'])
  })
})
