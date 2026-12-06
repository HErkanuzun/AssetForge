// SPDX-License-Identifier: AGPL-3.0-only
// İş motoru: bağımsız adımlar aynı anda, aday üretimi, önbellek, bütçe kapısı, hata ve iptal
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, Job, Pipeline, Project } from '../src/shared/types'
import { defaultBible } from '../src/shared/templates'
import { defaultQuality } from '../src/shared/quality'

type Exec = (
  ctx: { candidate?: number; feedback: string[]; signal: AbortSignal; cost: (c: { usd?: number; credits?: number }) => void },
  p: Record<string, unknown>
) => Promise<{ outputs: Record<string, Artifact>; qa?: { pass: boolean; feedback: string; retry?: boolean } }>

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
    // Eşzamanlılığı tepe sayacı kanıtlar; süre yalnız sıralı çalışmayla karşılaştırılır (yavaş CI makinesinde sabit sınır tutmaz)
    let t0 = Date.now()
    const job = await run(p, {}, 3)
    const parallelMs = Date.now() - t0
    expect(job.status).toBe('done')
    expect(peak).toBe(3)
    t0 = Date.now()
    const serial = await run(p, {}, 1)
    const serialMs = Date.now() - t0
    expect(serial.status).toBe('done')
    expect(peak).toBe(3)
    expect(parallelMs).toBeLessThan(serialMs)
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

  it('denetçi “prompt’la düzelmez” derse yeniden denemez', async () => {
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    impl['qa.review'] = async () => ({ outputs: { subject: { kind: 'image', files: [] } }, qa: { pass: false, feedback: 'arka yüz yok', retry: false } })
    const p: Pipeline = {
      id: 'noretry',
      name: 'noretry',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 3 })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const job = await run(p)
    expect(job.status).toBe('failed')
    expect(calls.filter((c) => c === 'image.openai')).toHaveLength(1)
    expect(job.error).toMatch(/1 (denemede|tries)/)
    expect(job.quality).toEqual({ passed: false })
  })

  it('“en iyi denemeyle devam”: denemeler bitince en yüksek puanlı sonuç kullanılır', async () => {
    const scores = [4, 6, 5]
    impl['image.openai'] = async (ctx) => ({ outputs: { image: { kind: 'image', files: [`try${ctx.feedback.length}.png`] } } })
    impl['qa.review'] = async () => {
      const score = scores.shift()!
      return { outputs: { subject: { kind: 'image', files: [] }, report: { kind: 'report', report: { score, pass: false } } as never }, qa: { pass: false, feedback: 'daha iyi' } }
    }
    impl['export.ue'] = async () => ({ outputs: {} })
    const p: Pipeline = {
      id: 'best',
      name: 'best',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 2, on_fail: 'best' })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const job = await run(p)
    expect(job.status).toBe('done')
    expect(calls.filter((c) => c === 'image.openai')).toHaveLength(3)
    expect(job.quality).toEqual({ passed: false, score: 6, kept: true })
    expect(job.warnings.join(' ')).toMatch(/6\/10/)
  })

  it('aynı gruptaki aynı türden işler art arda 3 kez kaliteyi geçemezse kalanlar başlatılmaz', async () => {
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    impl['qa.review'] = async () => ({ outputs: { subject: { kind: 'image', files: [] } }, qa: { pass: false, feedback: 'kötü', retry: false } })
    const p: Pipeline = {
      id: 'streak',
      name: 'streak',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 0 })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const proj = project(p)
    const base = proj.assets[0]
    proj.assets = Array.from({ length: 8 }, (_, i) => ({ ...base, id: `A${i + 1}`, name: `Görsel ${i + 1}` }))
    const quality = defaultQuality()
    const jobs = await new Promise<Job[]>((resolve) => {
      const done: Job[] = []
      const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => 3, useCache: () => false, quality: () => quality })
      r.onFinish((j) => {
        done.push(j)
        if (done.length === 8) resolve(done)
      })
      r.start(
        proj,
        dir,
        p.id,
        proj.assets.map((a) => a.id)
      )
    })
    expect(jobs.filter((j) => j.status === 'failed')).toHaveLength(3)
    const stopped = jobs.filter((j) => j.status === 'canceled')
    expect(stopped).toHaveLength(5)
    expect(stopped[0].error).toMatch(/3/)
    expect(calls.filter((c) => c === 'image.openai')).toHaveLength(3)
  })

  it('geçen bir iş art arda hata sayacını sıfırlar; sınır 0 ise hiç durmaz', async () => {
    const results = [false, false, true, false, false, false]
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    impl['qa.review'] = async () => ({ outputs: { subject: { kind: 'image', files: [] } }, qa: { pass: results.shift() ?? false, feedback: '', retry: false } })
    const p: Pipeline = {
      id: 'streak2',
      name: 'streak2',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 0, on_fail: 'continue' })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const proj = project(p)
    const base = proj.assets[0]
    proj.assets = Array.from({ length: 7 }, (_, i) => ({ ...base, id: `A${i + 1}` }))
    const runAll = (quality: ReturnType<typeof defaultQuality>) =>
      new Promise<Job[]>((resolve) => {
        const done: Job[] = []
        const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => 3, useCache: () => false, quality: () => quality })
        r.onFinish((j) => {
          done.push(j)
          if (done.length === 7) resolve(done)
        })
        r.start(
          proj,
          dir,
          p.id,
          proj.assets.map((a) => a.id)
        )
      })
    const jobs = await runAll(defaultQuality())
    // F F P F F F → 6. işte üçüncü art arda hata: 7. iş başlatılmaz
    expect(jobs.filter((j) => j.status === 'canceled')).toHaveLength(1)
    const off = defaultQuality()
    off.rules.image.stopAfter = 0
    results.push(false, false, false, false, false, false, false)
    calls.length = 0
    const all = await runAll(off)
    expect(all.filter((j) => j.status === 'canceled')).toHaveLength(0)
    expect(calls.filter((c) => c === 'image.openai')).toHaveLength(7)
  })

  it('kalite kuralı hattaki eşiği, deneme sayısını ve davranışı geçersiz kılar', async () => {
    let seen: Record<string, unknown> = {}
    impl['image.openai'] = async () => ({ outputs: { image: { kind: 'image', files: [] } } })
    impl['qa.review'] = async (_ctx, params) => {
      seen = params
      return { outputs: { subject: { kind: 'image', files: [] } }, qa: { pass: true, feedback: '' } }
    }
    const p: Pipeline = {
      id: 'rule',
      name: 'rule',
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { min_score: 7, max_retries: 2, on_fail: 'stop' })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    }
    const quality = defaultQuality()
    quality.rules.image = { stopAfter: 2, minScore: 6, retries: 1, onFail: 'best' }
    quality.criteria.palette = 'ignore'
    const job = await new Promise<Job>((resolve) => {
      const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => 3, useCache: () => false, quality: () => quality })
      r.onFinish(resolve)
      r.start(project(p), dir, p.id, ['A1'])
    })
    expect(job.status).toBe('done')
    expect(seen).toMatchObject({ min_score: 6, max_retries: 1, on_fail: 'best' })
    expect(String(seen.focus)).toMatch(/palette/)
    expect(job.quality).toEqual({ passed: true })
  })

  it('aynı gruptan farklı hatlarla başlatılan aynı türdeki işler art arda hata sayacını paylaşır', async () => {
    impl['image.openai'] = async () => {
      await wait(5)
      return { outputs: { image: { kind: 'image', files: [] } } }
    }
    impl['qa.review'] = async () => ({ outputs: { subject: { kind: 'image', files: [] } }, qa: { pass: false, feedback: '', retry: false } })
    const mk = (id: string): Pipeline => ({
      id,
      name: id,
      description: '',
      nodes: [node('asset', 'asset.input'), node('pr', 'prompt.generate'), node('img', 'image.openai'), node('qa', 'qa.review', { max_retries: 0 })],
      edges: [edge('asset', 'asset', 'pr', 'asset'), edge('pr', 'prompt', 'img', 'prompt'), edge('img', 'image', 'qa', 'subject')]
    })
    const proj = project(mk('h1'))
    proj.pipelines.push(mk('h2'))
    const base = proj.assets[0]
    proj.assets = Array.from({ length: 6 }, (_, i) => ({ ...base, id: `A${i + 1}` }))
    const jobs = await new Promise<Job[]>((resolve) => {
      const done: Job[] = []
      const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => 3, useCache: () => false, quality: () => defaultQuality() })
      r.onFinish((j) => {
        done.push(j)
        if (done.length === 6) resolve(done)
      })
      r.start(proj, dir, 'h1', ['A1', 'A2'], { group: 'brief:x' })
      r.start(proj, dir, 'h2', ['A3', 'A4', 'A5', 'A6'], { group: 'brief:x' })
    })
    expect(jobs.filter((j) => j.status === 'failed')).toHaveLength(3)
    expect(jobs.filter((j) => j.status === 'canceled')).toHaveLength(3)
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
