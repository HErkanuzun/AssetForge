// SPDX-License-Identifier: AGPL-3.0-only
// Resim içinde resim üretim penceresi: oturum özeti, gösterilen işin kararlılığı, adımlar
import { describe, expect, it } from 'vitest'
import { activeStep, jobSteps, pipSession, shortStepLabel } from '../src/shared/pipView'
import type { Job, NodeRunState } from '../src/shared/types'

const st = (status: NodeRunState['status'], progress = 0): NodeRunState => ({ status, progress, logs: [], attempts: 0 })
const job = (id: string, status: Job['status'], createdAt: number, nodes: Record<string, NodeRunState> = {}, finishedAt?: number): Job =>
  ({
    id,
    status,
    createdAt,
    finishedAt,
    assetName: id,
    pipelineName: 'p',
    pipelineId: 'p',
    assetId: id,
    outDir: '',
    nodes,
    cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
    warnings: []
  }) as Job

describe('PiP oturumu', () => {
  it('yalnız oturum başladıktan sonraki işleri sayar, bitenler dahil', () => {
    const jobs = [job('eski', 'done', 5), job('a', 'done', 10, {}, 20), job('b', 'failed', 11, {}, 25), job('c', 'running', 12), job('d', 'queued', 13), job('e', 'queued', 14)]
    const s = pipSession(jobs, 10)
    expect(s.total).toBe(5)
    expect([s.done, s.failed, s.running, s.queued]).toEqual([1, 1, 1, 2])
    expect(s.current?.id).toBe('c')
    expect(s.next?.id).toBe('d')
    expect(s.finished).toBe(false)
  })

  it('aynı anda çalışan işlerde ilerlemeden bağımsız olarak hep en eskisini gösterir', () => {
    const a = job('a', 'running', 10, { x: st('running', 10) })
    const b = job('b', 'running', 11, { x: st('running', 90) })
    expect(pipSession([b, a], 0).current?.id).toBe('a')
    b.nodes.x.progress = 5
    a.nodes.x.progress = 95
    expect(pipSession([a, b], 0).current?.id).toBe('a')
  })

  it('hepsi bitince son biteni gösterir ve bitti der', () => {
    const s = pipSession([job('a', 'done', 1, {}, 50), job('b', 'canceled', 2, {}, 60)], 0)
    expect(s.finished).toBe(true)
    expect(s.current?.id).toBe('b')
    expect(s.next).toBeUndefined()
    expect(pipSession([], 0).finished).toBe(false)
  })
})

describe('PiP adımları', () => {
  it('hat sırasıyla kısa adlar verir, girdi düğümünü atlar ve şu anki adımı bulur', () => {
    const j = job('a', 'running', 1, { asset: st('done'), prompt: st('done'), img: st('done'), qa_img: st('retrying', 40), gen: st('idle'), export: st('idle') })
    const pipeline = {
      nodes: [
        { id: 'asset', type: 'asset.input' },
        { id: 'prompt', type: 'prompt.generate' },
        { id: 'img', type: 'image.meshy' },
        { id: 'qa_img', type: 'qa.review' },
        { id: 'gen', type: 'model.meshy.image3d' },
        { id: 'export', type: 'export.ue' }
      ].map((n) => ({ ...n, position: { x: 0, y: 0 }, params: {} }))
    }
    const steps = jobSteps(j, pipeline)
    expect(steps.map((s) => s.id)).toEqual(['prompt', 'img', 'qa_img', 'gen', 'export'])
    expect(steps.map((s) => s.label)).toEqual(['Prompt', shortStepLabel('image.meshy'), shortStepLabel('qa.review'), '3D', 'Unreal'])
    expect(activeStep(steps)?.id).toBe('qa_img')
    for (const s of steps) s.status = 'done'
    expect(activeStep(steps)?.id).toBe('export')
    steps[3].status = 'idle'
    expect(activeStep(steps)?.id).toBe('gen')
  })
})
