// SPDX-License-Identifier: AGPL-3.0-only
// Pipeline çalıştırma motoru: bağımsız adımlar aynı anda, QA geri bildirim döngüsü, aday üretimi (en iyisini seç),
// düğüm önbelleği, iş kuyruğu, bütçe kapısı, iptal.
import path from 'node:path'
import { NODE_DEF_MAP } from '../../shared/nodes'
import type { Artifact, AssetSpec, Job, NodeRunState, Pipeline, Project } from '../../shared/types'
import { nodeProvenance } from '../../shared/licenses'
import { assetBaseName } from '../../shared/templates'
import { saveJob } from '../project'
import { ensureDir, newId } from '../util'
import { getExecutor, type ExecCtx, type ExecResult } from './executors'
import { ancestors, candidateBranch, descendants, nearestPrompt, topoSort } from './graph'
import { cacheKey, CACHEABLE, readCache, writeCache } from './nodeCache'
import { L, locale } from '../../shared/i18n'

const freshState = (): NodeRunState => ({ status: 'idle', progress: 0, logs: [], attempts: 0 })

export interface RunOptions {
  /** Aynı girdiyle çalışan düğümde önceki sonucu kullan (varsayılan: Ayarlar) */
  useCache?: boolean
  batchId?: string
  /** Kuyruktaki iş başlamadan önce sorulur; metin dönerse iş başlamadan iptal edilir (ör. bütçe tavanı) */
  gate?: () => string | null
}

export interface RunnerConfig {
  concurrency: () => number
  parallelSteps?: () => number
  useCache?: () => boolean
  /** Ticari mod: hat başlamadan lisans denetimi; blocked doluysa iş açılmaz, warnings işe yazılır */
  licenseGate?: (pipeline: Pipeline) => { blocked: string[]; warnings: string[] }
}

type Snapshot = { pipeline: Pipeline; asset: AssetSpec; bible: Project['bible']; parent?: AssetSpec }
type Candidate = { score: number; result: ExecResult; outputs: Record<string, Record<string, Artifact> | undefined> }

export class Runner {
  private active = new Map<string, AbortController>()
  private queue: { job: Job; run: () => Promise<void>; gate?: () => string | null }[] = []
  private running = 0
  private lastEmit = new Map<string, number>()
  private finishListeners = new Set<(job: Job) => void>()
  private cfg: RunnerConfig

  /** Sırada ya da çalışmakta olan iş var mı */
  busy(): boolean {
    return this.running > 0 || this.queue.length > 0 || this.active.size > 0
  }

  /** İş bu oturumda sırada ya da çalışıyor mu (kapanışta yarıda kalmış eski kayıtları ayırmak için) */
  has(jobId: string): boolean {
    return this.active.has(jobId) || this.queue.some((q) => q.job.id === jobId)
  }

  /** Çalışan ve sırada bekleyen iş sayısı (kapanış sorusu için) */
  counts(): { running: number; queued: number } {
    return { running: Math.max(this.running, this.active.size), queued: this.queue.length }
  }

  constructor(
    private emit: (job: Job) => void,
    cfg: RunnerConfig | (() => number)
  ) {
    this.cfg = typeof cfg === 'function' ? { concurrency: cfg } : cfg
  }

  /** İş bittiğinde (başarılı, başarısız ya da iptal) çağrılır */
  onFinish(fn: (job: Job) => void): () => void {
    this.finishListeners.add(fn)
    return () => this.finishListeners.delete(fn)
  }

  start(project: Project, projectDir: string, pipelineId: string, assetIds: string[], opts: RunOptions = {}): Job[] {
    const pipeline = project.pipelines.find((p) => p.id === pipelineId)
    if (!pipeline) throw new Error(L('Pipeline bulunamadı', 'Pipeline not found'))
    topoSort(pipeline) // döngü kontrolü
    const assets = assetIds.map((id) => project.assets.find((a) => a.id === id)).filter((a): a is AssetSpec => !!a)
    if (!assets.length) throw new Error(L('Çalıştırılacak asset seçilmedi', 'No asset selected to run'))
    const lic = this.cfg.licenseGate?.(pipeline)
    if (lic?.blocked.length)
      throw new Error(
        L(
          `Ticari mod açık: bu hat ticari kullanılamayan servis / model içeriyor — ${lic.blocked.join('; ')}. Hattı değiştirin ya da Ayarlar’da ticari modu kapatın.`,
          `Commercial mode is on: this pipeline contains services / models that cannot be used commercially — ${lic.blocked.join('; ')}. Change the pipeline or turn off commercial mode in Settings.`
        )
      )

    const jobs = assets.map((asset) => {
      const id = newId('job')
      const job: Job = {
        id,
        pipelineId,
        pipelineName: pipeline.name,
        assetId: asset.id,
        assetName: asset.name,
        status: 'queued',
        createdAt: Date.now(),
        outDir: path.join(projectDir, 'output', assetBaseName(asset), id),
        nodes: Object.fromEntries(pipeline.nodes.map((n) => [n.id, freshState()])),
        cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
        warnings: [...(lic?.warnings ?? [])],
        batchId: opts.batchId
      }
      const parent = asset.parentId ? project.assets.find((a) => a.id === asset.parentId) : undefined
      const snapshot: Snapshot = structuredClone({ pipeline, asset, bible: project.bible, parent })
      this.queue.push({ job, gate: opts.gate, run: () => this.execute(job, snapshot, projectDir, opts) })
      saveJob(projectDir, job)
      this.emit(job)
      return job
    })
    this.pump()
    return jobs
  }

  cancel(jobId: string): void {
    const ctl = this.active.get(jobId)
    if (ctl) return ctl.abort()
    // Henüz başlamamış iş kuyruktan çıkar
    const i = this.queue.findIndex((q) => q.job.id === jobId)
    if (i >= 0) {
      const [q] = this.queue.splice(i, 1)
      this.finishQueued(q.job, 'canceled', L('Başlamadan iptal edildi', 'Canceled before starting'))
    }
  }

  private finishQueued(job: Job, status: Job['status'], error: string): void {
    job.status = status
    job.error = error
    job.finishedAt = Date.now()
    for (const s of Object.values(job.nodes)) s.status = 'skipped'
    this.push(job, true)
    for (const fn of this.finishListeners) fn(job)
  }

  private pump(): void {
    while (this.running < Math.max(1, this.cfg.concurrency()) && this.queue.length) {
      const q = this.queue.shift()!
      const blocked = q.gate?.()
      if (blocked) {
        this.finishQueued(q.job, 'canceled', blocked)
        continue
      }
      this.running++
      q.run().finally(() => {
        this.running--
        this.pump()
      })
    }
  }

  private push(job: Job, force = false): void {
    const now = Date.now()
    if (!force && now - (this.lastEmit.get(job.id) ?? 0) < 250) return
    this.lastEmit.set(job.id, now)
    this.emit(structuredClone(job))
  }

  private async execute(job: Job, snap: Snapshot, projectDir: string, opts: RunOptions): Promise<void> {
    const { pipeline, asset, bible, parent } = snap
    const abort = new AbortController()
    // Bir adım başarısız olunca aynı anda çalışan kardeş adımlar durdurulur (kullanıcı iptalinden ayrı)
    const stop = new AbortController()
    abort.signal.addEventListener('abort', () => stop.abort(), { once: true })
    this.active.set(job.id, abort)
    job.status = 'running'
    this.push(job, true)

    const useCache = opts.useCache ?? this.cfg.useCache?.() ?? true
    const maxPar = Math.max(1, Math.min(8, this.cfg.parallelSteps?.() ?? 3))
    const order = topoSort(pipeline)
    const byId = new Map(pipeline.nodes.map((n) => [n.id, n]))
    const ups = new Map(order.map((id) => [id, ancestors(pipeline, id)]))
    const feedback = new Map<string, string[]>()
    const retries = new Map<string, number>()
    const candIndex = new Map<string, number>()
    const cands = new Map<string, Candidate[]>()
    const dirty = new Set(order)
    const running = new Map<string, Promise<void>>()
    let failure: Error | null = null

    const ready = (id: string) => {
      if (!dirty.has(id) || running.has(id)) return false
      for (const u of ups.get(id)!) if (dirty.has(u) || running.has(u)) return false
      return true
    }

    const markRerun = (ids: Iterable<string>, except: string) => {
      for (const id of ids) {
        dirty.add(id)
        if (id !== except) job.nodes[id].status = 'retrying'
      }
    }

    /** QA sonucu: aday topla / en iyisini seç / geri bildirimle yeniden dene / devam ya da dur */
    const afterQa = (nodeId: string, first: ExecResult, ctx: ExecCtx): void => {
      let result = first
      const node = byId.get(nodeId)!
      const state = job.nodes[nodeId]
      const promptId = nearestPrompt(pipeline, nodeId)
      const want = Math.max(1, Math.min(6, Math.round(Number(node.params.candidates ?? 1)) || 1))
      const round = retries.get(nodeId) ?? 0
      // Aday üretimi yalnız ilk turda (geri bildirimli yeniden denemeler tek aday)
      if (want > 1 && round === 0) {
        const branch = candidateBranch(pipeline, nodeId, promptId)
        if (branch.size) {
          const list = cands.get(nodeId) ?? []
          const report = result.outputs.report
          const score = report?.kind === 'report' ? report.report.score : result.qa?.pass ? 10 : 0
          list.push({ score, result, outputs: Object.fromEntries([...branch, nodeId].map((id) => [id, job.nodes[id].outputs])) })
          cands.set(nodeId, list)
          if (list.length < want) {
            for (const id of branch) candIndex.set(id, list.length)
            markRerun(branch, nodeId)
            dirty.add(nodeId)
            state.status = 'retrying'
            state.logs.push(L(`Aday ${list.length}/${want}: puan ${score}. Sıradaki aday üretiliyor`, `Candidate ${list.length}/${want}: score ${score}. Generating the next candidate`))
            return
          }
          const best = list.reduce((a, b) => (b.score > a.score ? b : a))
          for (const [id, outs] of Object.entries(best.outputs)) job.nodes[id].outputs = outs
          state.candidates = list.map((c) => ({ score: c.score, chosen: c === best }))
          state.logs.push(
            L(
              `${want} aday: ${list.map((c) => c.score).join(' · ')} → ${list.indexOf(best) + 1}. aday seçildi (puan ${best.score})`,
              `${want} candidates: ${list.map((c) => c.score).join(' · ')} → candidate ${list.indexOf(best) + 1} picked (score ${best.score})`
            )
          )
          result = best.result
          for (const id of branch) candIndex.delete(id)
          cands.delete(nodeId)
        }
      }
      if (!result.qa || result.qa.pass) return
      const maxRetries = Number(node.params.max_retries ?? 2)
      if (promptId && round < maxRetries) {
        retries.set(nodeId, round + 1)
        const list = feedback.get(promptId) ?? []
        list.push(result.qa.feedback || 'Previous result was rejected by the reviewer; improve fidelity to the brief.')
        feedback.set(promptId, list)
        const rerun = new Set([...descendants(pipeline, promptId)].filter((id) => ups.get(nodeId)!.has(id)))
        rerun.add(promptId)
        markRerun(rerun, nodeId)
        dirty.add(nodeId)
        state.status = 'retrying'
        state.logs.push(
          L(`↻ Yeniden deneme ${round + 1}/${maxRetries}: prompt geri bildirimle yeniden yazılacak`, `↻ Retry ${round + 1}/${maxRetries}: the prompt will be rewritten with the feedback`)
        )
        return
      }
      if (String(node.params.on_fail ?? 'stop') === 'continue') {
        ctx.warn(L(`Kalite kontrol geçilemedi ama hat devam ediyor (${node.id})`, `Quality check failed but the pipeline continues (${node.id})`))
        return
      }
      state.status = 'failed'
      state.error = L('Kalite kontrol eşiği aşılamadı', 'The quality check threshold was not met')
      throw new Error(L(`Kalite kontrol: ${maxRetries} denemede eşik aşılamadı`, `Quality check: threshold not met in ${maxRetries} tries`))
    }

    const runNode = async (nodeId: string): Promise<void> => {
      const node = byId.get(nodeId)!
      const def = NODE_DEF_MAP[node.type]
      const state = job.nodes[nodeId]

      const inputs: Record<string, Artifact | undefined> = {}
      for (const e of pipeline.edges.filter((e) => e.target === nodeId)) inputs[e.targetHandle] = job.nodes[e.source]?.outputs?.[e.sourceHandle]
      const missing = def?.inputs.filter((port) => !port.optional && !inputs[port.id]) ?? []
      if (missing.length) {
        state.status = 'skipped'
        state.logs.push(L(`Atlandı: bağlı olmayan giriş(ler) ${missing.map((m) => m.label).join(', ')}`, `Skipped: unconnected input(s) ${missing.map((m) => m.label).join(', ')}`))
        this.push(job, true)
        return
      }

      state.status = 'running'
      state.progress = 0
      state.error = undefined
      state.cached = false
      state.attempts++
      const started = Date.now()
      const nodeCost = { usd: 0, credits: 0, chars: 0 }
      const dir = ensureDir(path.join(job.outDir, `${nodeId}${state.attempts > 1 ? `_try${state.attempts}` : ''}`))
      const ctx: ExecCtx = {
        job,
        nodeId,
        asset,
        parent,
        bible,
        projectDir,
        dir,
        feedback: feedback.get(nodeId) ?? [],
        candidate: candIndex.get(nodeId) ?? 0,
        signal: stop.signal,
        log: (m) => {
          state.logs.push(`[${new Date().toLocaleTimeString(locale())}] ${m}`)
          this.push(job)
        },
        progress: (p) => {
          state.progress = Math.max(0, Math.min(100, p))
          this.push(job)
        },
        cost: (c) => {
          job.cost.claudeUsd += c.usd ?? 0
          job.cost.meshyCredits += c.credits ?? 0
          job.cost.audioChars += c.chars ?? 0
          nodeCost.usd += c.usd ?? 0
          nodeCost.credits += c.credits ?? 0
          nodeCost.chars += c.chars ?? 0
        },
        warn: (m) => {
          job.warnings.push(m)
          state.logs.push(`⚠ ${m}`)
          this.push(job, true)
        },
        provenance: (p) => {
          state.provenance = { ...(state.provenance ?? nodeProvenance(node.type, node.params)), ...p }
        }
      }
      this.push(job, true)

      const key =
        useCache && CACHEABLE.has(node.type) ? cacheKey({ type: node.type, params: node.params, inputs, feedback: ctx.feedback, candidate: ctx.candidate, asset, parent: parent ?? null, bible }) : ''
      let result: ExecResult
      const hit = key ? readCache(projectDir, key) : null
      if (hit) {
        result = hit.result
        state.cached = true
        state.logs.push(`⚡ Önbellekten: ${new Date(hit.at).toLocaleString(locale())} tarihli sonuç kullanıldı (yeniden üretmek için önbelleği kapatıp başlatın)`)
      } else {
        try {
          result = await getExecutor(node.type)(ctx, node.params, inputs)
        } catch (e) {
          state.status = 'failed'
          state.error = stop.signal.aborted && !abort.signal.aborted ? 'Başka bir adım başarısız olduğu için durduruldu' : (e as Error).message
          state.logs.push(`HATA: ${state.error}`)
          throw new Error(`${def?.label ?? node.type}: ${state.error}`, { cause: e })
        }
        if (key) writeCache(projectDir, key, { at: Date.now(), jobId: job.id, type: node.type, result, cost: nodeCost })
      }
      state.outputs = result.outputs
      state.progress = 100
      state.status = 'done'
      state.provenance = { ...nodeProvenance(node.type, node.params), ...state.provenance }
      state.ms = (state.ms ?? 0) + (Date.now() - started)
      state.cost = {
        usd: (state.cost?.usd ?? 0) + nodeCost.usd,
        credits: (state.cost?.credits ?? 0) + nodeCost.credits,
        chars: (state.cost?.chars ?? 0) + nodeCost.chars
      }
      if (node.type === 'qa.review' || result.qa) afterQa(nodeId, result, ctx)
      this.push(job, true)
      saveJob(projectDir, job)
    }

    try {
      for (;;) {
        if (abort.signal.aborted) throw new Error(L('İptal edildi', 'Canceled'))
        if (!failure) {
          for (const id of order) {
            if (running.size >= maxPar) break
            if (!ready(id)) continue
            dirty.delete(id)
            const p = runNode(id)
              .catch((e: Error) => {
                if (!failure) {
                  failure = e
                  stop.abort()
                }
              })
              .finally(() => running.delete(id))
            running.set(id, p)
          }
        }
        if (!running.size) {
          if (!failure && dirty.size) throw new Error(L(`Çalıştırılamayan adımlar: ${[...dirty].join(', ')}`, `Steps that could not run: ${[...dirty].join(', ')}`))
          break
        }
        await Promise.race(running.values())
        if (failure) {
          // Kardeş adımların durmasını bekle, sonra hatayı bildir
          await Promise.allSettled(running.values())
          break
        }
      }
      if (failure) throw failure
      if (abort.signal.aborted) throw new Error(L('İptal edildi', 'Canceled'))
      job.status = 'done'
    } catch (e) {
      const msg = (e as Error).message
      job.status = abort.signal.aborted ? 'canceled' : 'failed'
      job.error = msg
      for (const s of Object.values(job.nodes)) if (s.status === 'running' || s.status === 'retrying') s.status = abort.signal.aborted ? 'skipped' : 'failed'
    } finally {
      job.finishedAt = Date.now()
      this.active.delete(job.id)
      saveJob(projectDir, job)
      this.push(job, true)
      for (const fn of this.finishListeners) fn(job)
    }
  }
}
