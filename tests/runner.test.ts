// SPDX-License-Identifier: AGPL-3.0-only
// İş motoru: bağımsız adımlar aynı anda, aday üretimi, önbellek, bütçe kapısı, hata ve iptal
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Job, Pipeline, Project } from '../src/shared/types'
import { defaultBible } from '../src/shared/templates'

type Exec = (
  ctx: { candidate?: number; feedback: string[]; signal: AbortSignal; cost: (c: { usd?: number; credits?: number }) => void },
  p: Record<string, unknown>
) => Promise<{ outputs: Record<string, Artifact>; qa?: { pass: boolean; feedback: string } }>

const calls: string[] = []
let active = 0
let peak = 0
const impl: Record<string, Exec> = {}

vi.mock('../src/main/engine/executors', () => ({
  getExecutor: (type: string) => async (ctx: never, params: Record<string, unknown>) => {
    calls.push(type)
    active++
    peak = Math.max(peak, active)
    try {
      return await impl[type](ctx, params)
    } finally {
      active--
    }
  }
}))
vi.mock('../src/main/project', () => ({ saveJob: () => undefined }))

const { Runner } = await import('../src/main/engine/runner')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-runner-'))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const prompt = (text: string): Artifact => ({ kind: 'prompt', prompt: { prompt: text, negative_prompt: '', texture_prompt: '', rationale: '', duration_seconds: 0, loop: false } as never })

function node(id: string, type: string, params: Record<string, unknown> = {}, x = 0) {
  return { id, type, position: { x, y: 0 }, params }
}
function edge(source: string, sourceHandle: string, target: string, targetHandle: string) {
  return { id: `${source}-${target}-${targetHandle}`, source, sourceHandle, target, targetHandle }
}

function project(p: Pipeline): Project {
  return {
    name: 't',
    assets: [
      {
        id: 'A1',
        name: 'Sandık',
        kind: 'model',
        category: '',
        subcategory: '',
        description: '',
        size: '',
        materials: '',
        variants: '',
        triBudget: 0,
        budgetNote: '',
        priority: '',
        status: '',
        extra: {}
      }
    ],
    pipelines: [p],
    bible: defaultBible()
  } as unknown as Project
}

function run(p: Pipeline, opts: Parameters<InstanceType<typeof Runner>['start']>[4] = {}, parallel = 3): Promise<Job> {
  return new Promise((resolve) => {
    const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => parallel, useCache: () => false })
    r.onFinish((j) => resolve(j))
    r.start(project(p), dir, p.id, ['A1'], opts)
  })
}

beforeEach(() => {
  calls.length = 0
  peak = 0
  for (const k of Object.keys(impl)) delete impl[k]
  impl['asset.input'] = async () => ({ outputs: { asset: { kind: 'asset' } as never } })
  impl['prompt.generate'] = async (ctx) => ({ outputs: { prompt: prompt(`p${ctx.feedback.length}`) } })
})

describe('Runner', () => {
  it('bağımsız dalları aynı anda çalıştırır, sınırı aşmaz', async () => {
    impl['image.openai'] = async () => {
      await wait(40)
      return { outputs: { image: { kind: 'image', files: [] } } }
    }
    const p: Pipeline = {
      id: 'par',
      name: 'par',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('a', 'image.openai'), node('b', 'image.openai'), node('c', 'image.openai'), node('d', 'image.openai')],
      edges: [edge('asset', 'asset', 'pr', 'asset'), ...['a', 'b', 'c', 'd'].map((id) => edge('pr', 'prompt', id, 'prompt'))]
    }
    const t0 = Date.now()
    const job = await run(p, {}, 3)
    expect(job.status).toBe('done')
    expect(peak).toBe(3)
    expect(Date.now() - t0).toBeLessThan(150)
    const serial = await run(p, {}, 1)
    expect(serial.status).toBe('done')
    expect(peak).toBe(3)
  })

  it('aday üretir ve en yüksek puanlıyı seçer, prompt tekrar yazılmaz', async () => {
    const scores = [5, 9, 7]
    impl['image.openai'] = async (ctx) => ({ outputs: { image: { kind: 'image', files: [`c${ctx.candidate}.png`] } } })
    impl['qa.review'] = async () => {
      const score = scores.shift()!
      return { outputs: { subject: { kind: 'image', files: [] }, report: { kind: 'report', report: { score, pass: score >= 7 } } as never }, qa: { pass: score >= 7, feedback: 'daha iyi' } }
    }
    const p: Pipeline = {
      id: 'cand',
      name: 'cand',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { candidates: 3, max_retries: 0 })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const job = await run(p)
    expect(job.status).toBe('done')
    expect(calls.filter((c) => c === 'prompt.generate')).toHaveLength(1)
    expect(calls.filter((c) => c === 'image.openai')).toHaveLength(3)
    expect(job.nodes.img.outputs?.image).toEqual({ kind: 'image', files: ['c1.png'] })
    expect(job.nodes.qa.candidates).toEqual([
      { score: 5, chosen: false },
      { score: 9, chosen: true },
      { score: 7, chosen: false }
    ])
  })

  it('kalite kontrol geçilmezse geri bildirimle prompt’u yeniden yazdırır', async () => {
    let n = 0
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    impl['qa.review'] = async () => {
      const pass = ++n > 1
      return { outputs: { subject: { kind: 'image', files: [] } }, qa: { pass, feedback: 'renk yanlış' } }
    }
    const p: Pipeline = {
      id: 'retry',
      name: 'retry',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 2 })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const job = await run(p)
    expect(job.status).toBe('done')
    expect(calls.filter((c) => c === 'prompt.generate')).toHaveLength(2)
    const pr = job.nodes.pr.outputs!.prompt as Extract<Artifact, { kind: 'prompt' }>
    expect(pr.prompt.prompt).toBe('p1')
  })

  it('bir adım başarısız olunca aynı anda çalışan kardeşini durdurur', async () => {
    impl['image.openai'] = async (ctx) => {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, 2000)
        ctx.signal.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new Error('durdu'))
        })
      })
      return { outputs: { image: { kind: 'image', files: [] } } }
    }
    impl['audio.speech'] = async () => {
      await wait(20)
      throw new Error('anahtar yok')
    }
    const p: Pipeline = {
      id: 'fail',
      name: 'fail',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('tts', 'audio.speech')],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('pr', 'prompt', 'tts', 'prompt')]
    }
    const t0 = Date.now()
    const job = await run(p)
    expect(job.status).toBe('failed')
    expect(job.error).toMatch(/anahtar yok/)
    expect(job.nodes.img.error).toMatch(/Başka bir adım/)
    expect(Date.now() - t0).toBeLessThan(1000)
  })

  it('önbellek açıkken aynı girdili düğüm yeniden çalışmaz', async () => {
    let credits = 0
    impl['image.openai'] = async (ctx) => {
      ctx.cost({ credits: 10 })
      credits += 10
      fs.writeFileSync(path.join(dir, 'out.png'), 'x')
      return { outputs: { image: { kind: 'image', files: [path.join(dir, 'out.png')] } } }
    }
    const p: Pipeline = {
      id: 'cache',
      name: 'cache',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai')],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt')]
    }
    const a = await run(p, { useCache: true })
    const b = await run(p, { useCache: true })
    expect(a.status).toBe('done')
    expect(b.status).toBe('done')
    expect(credits).toBe(10)
    expect(b.nodes.img.cached).toBe(true)
    expect(b.cost.meshyCredits).toBe(0)
    // Çıktı dosyası silinince önbellek geçersiz
    fs.rmSync(path.join(dir, 'out.png'))
    await run(p, { useCache: true })
    expect(credits).toBe(20)
    // Önbellek kapalıyken her seferinde üretir
    await run(p, { useCache: false })
    expect(credits).toBe(30)
  })

  it('bütçe kapısı kapalıysa iş hiç başlamaz', async () => {
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    const p: Pipeline = { id: 'gate', name: 'gate', description: '', nodes: [node('asset', 'asset.input')], edges: [] }
    const job = await run(p, { gate: () => 'Bütçe tavanına ulaşıldı' })
    expect(job.status).toBe('canceled')
    expect(job.error).toMatch(/Bütçe/)
    expect(calls).toHaveLength(0)
  })
})
