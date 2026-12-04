// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge iş sürerken kapandıysa iş ve toplu üretim kayıtları "çalışıyor" kalır: bu oturumda süren bir iş değilse
// listede iptal / durduruldu olarak düzeltilip yazılır; bu oturumda gerçekten süren işlere dokunulmaz
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { jobsDir, listJobs, saveJob, setLiveJobCheck } from '../src/main/project'
import { listBatches } from '../src/main/engine/batch'
import type { BatchRecord, Job } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'forge-stale-'))
const job = (id: string, status: Job['status']): Job => ({
  id,
  pipelineId: 'p',
  pipelineName: 'P',
  assetId: 'A1',
  assetName: 'Asset',
  status,
  createdAt: Date.now(),
  outDir: '',
  nodes: { a: { status: 'done', progress: 1, logs: [], attempts: 1 }, b: { status: 'running', progress: 0.4, logs: [], attempts: 1 }, c: { status: 'idle', progress: 0, logs: [], attempts: 0 } },
  cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
  warnings: []
})

afterEach(() => setLiveJobCheck(null))

describe('jobs left running when the app closed', () => {
  it('marks them canceled on disk, keeps finished steps and leaves live jobs alone', () => {
    const dir = tmp()
    saveJob(dir, job('j-old', 'running'))
    saveJob(dir, job('j-queued', 'queued'))
    saveJob(dir, job('j-live', 'running'))
    saveJob(dir, job('j-done', 'done'))
    setLiveJobCheck((id) => id === 'j-live')
    const byId = Object.fromEntries(listJobs(dir).map((j) => [j.id, j]))
    expect(byId['j-old'].status).toBe('canceled')
    expect(byId['j-old'].error).toBeTruthy()
    expect(byId['j-old'].finishedAt).toBeGreaterThan(0)
    expect(byId['j-old'].nodes.a.status).toBe('done')
    expect(byId['j-old'].nodes.b.status).toBe('skipped')
    expect(byId['j-old'].nodes.c.status).toBe('skipped')
    expect(byId['j-queued'].status).toBe('canceled')
    expect(byId['j-live'].status).toBe('running')
    expect(byId['j-done'].status).toBe('done')
    const onDisk = JSON.parse(fs.readFileSync(path.join(jobsDir(dir), 'j-old.json'), 'utf8')) as Job
    expect(onDisk.status).toBe('canceled')
  })

  it('does nothing until a live check is set', () => {
    const dir = tmp()
    saveJob(dir, job('j1', 'running'))
    expect(listJobs(dir)[0].status).toBe('running')
  })

  it('marks a batch that is no longer running as stopped', () => {
    const dir = tmp()
    const bd = path.join(dir, 'batches')
    fs.mkdirSync(bd, { recursive: true })
    const rec = (id: string): BatchRecord => ({ id, name: id, createdAt: Date.now(), status: 'running' }) as unknown as BatchRecord
    fs.writeFileSync(path.join(bd, 'b-old.json'), JSON.stringify(rec('b-old')))
    fs.writeFileSync(path.join(bd, 'b-live.json'), JSON.stringify(rec('b-live')))
    const list = listBatches(dir, (id) => id === 'b-live')
    expect(list.find((b) => b.id === 'b-old')?.status).toBe('stopped')
    expect(list.find((b) => b.id === 'b-old')?.stoppedReason).toBeTruthy()
    expect(list.find((b) => b.id === 'b-live')?.status).toBe('running')
    expect(listBatches(dir).find((b) => b.id === 'b-old')?.status).toBe('stopped')
  })
})
