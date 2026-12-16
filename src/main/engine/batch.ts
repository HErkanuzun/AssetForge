// SPDX-License-Identifier: AGPL-3.0-only
// Toplu üretim: asset listesinin tamamı (ya da seçilenler) tek seferde, her asset kendi önerilen hattıyla.
// Önce maliyet ve süre tahmini; bütçe tavanı dolunca kalan işler başlamaz. Bitince özet rapor yazılır
// (biten, kalite uyarısıyla geçen, başarısız ve başlamayan işler).
import fs from 'node:fs'
import path from 'node:path'
import { estimatePipeline, fmtDuration, jobUsd, learnHistory, RATES, usdOf, ZERO, type Cost, type History } from '../../shared/estimate'
import { suggestPipeline } from '../../shared/templates'
import type { AssetSpec, BatchPlan, BatchPlanItem, BatchRecord, Job, Project } from '../../shared/types'
import { listJobs, saveJob } from '../project'
import { ensureDir, newId } from '../util'
import type { Runner } from './runner'
import { L, locale } from '../../shared/i18n'

const sum = (list: Cost[]): Cost => list.reduce((a, b) => ({ usd: a.usd + b.usd, credits: a.credits + b.credits, chars: a.chars + b.chars, seconds: a.seconds + b.seconds }), { ...ZERO })

export interface PlanOptions {
  /** Boş: her asset kendi hattı (asset’e atanmış ya da türüne göre önerilen) */
  pipelineId?: string
  /** "Üretildi" durumundaki asset’leri atla */
  skipDone?: boolean
  concurrency: number
}

export function pipelineFor(project: Project, a: AssetSpec, override?: string): string | undefined {
  const want = override || a.pipelineId || suggestPipeline(a)
  return project.pipelines.some((p) => p.id === want) ? want : undefined
}

export function planBatch(project: Project, assetIds: string[], o: PlanOptions, history?: History): BatchPlan {
  const items: BatchPlanItem[] = []
  const cache = new Map<string, ReturnType<typeof estimatePipeline>>()
  for (const id of assetIds) {
    const a = project.assets.find((x) => x.id === id)
    if (!a) continue
    const base = { assetId: a.id, assetName: a.name, kind: a.kind }
    if (o.skipDone && a.status === 'Üretildi') {
      items.push({ ...base, pipelineId: '', pipelineName: '', expected: { ...ZERO }, worst: { ...ZERO }, skip: L('zaten üretildi', 'already generated', '已生成') })
      continue
    }
    const pid = pipelineFor(project, a, o.pipelineId)
    const pl = pid ? project.pipelines.find((p) => p.id === pid) : undefined
    if (!pl) {
      items.push({ ...base, pipelineId: '', pipelineName: '', expected: { ...ZERO }, worst: { ...ZERO }, skip: 'uygun hat yok' })
      continue
    }
    let est = cache.get(pl.id)
    if (!est) {
      try {
        est = estimatePipeline(pl, history)
      } catch (e) {
        items.push({ ...base, pipelineId: pl.id, pipelineName: pl.name, expected: { ...ZERO }, worst: { ...ZERO }, skip: (e as Error).message })
        continue
      }
      cache.set(pl.id, est)
    }
    items.push({ ...base, pipelineId: pl.id, pipelineName: pl.name, expected: est.expected, worst: est.worst })
  }
  const run = items.filter((x) => !x.skip)
  const expected = sum(run.map((x) => x.expected))
  const worst = sum(run.map((x) => x.worst))
  const conc = Math.max(1, o.concurrency)
  return {
    items,
    expected,
    worst,
    expectedUsd: usdOf(expected),
    worstUsd: usdOf(worst),
    // İşler kuyrukta "aynı anda çalışacak iş sayısı" kadar paralel; en uzun iş de bir alt sınır
    wallSeconds: Math.max(expected.seconds / conc, ...run.map((x) => x.expected.seconds), 0),
    learned: !!history && Object.values(history).some((h) => h.n >= 3)
  }
}

const batchesDir = (dir: string) => ensureDir(path.join(dir, 'batches'))

/** isLive: toplu üretim bu oturumda sürüyor mu; değilse "sürüyor" kalmış kayıt (uygulama kapandı) durdurulmuş sayılır */
export function listBatches(dir: string, isLive?: (id: string) => boolean): BatchRecord[] {
  const d = batchesDir(dir)
  return fs
    .readdirSync(d)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')) as BatchRecord
        if (isLive && r.status === 'running' && !isLive(r.id)) {
          r.status = 'stopped'
          r.stoppedReason = L('AssetForge kapandığı için yarıda kaldı', 'Stopped halfway because AssetForge was closed', '因造物工坊关闭而中途停止')
          r.finishedAt = Math.round(fs.statSync(path.join(d, f)).mtimeMs)
          fs.writeFileSync(path.join(d, f), JSON.stringify(r, null, 2))
        }
        return r
      } catch {
        return null
      }
    })
    .filter((b): b is BatchRecord => !!b)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function readReport(dir: string, id: string): string {
  const f = path.join(batchesDir(dir), `${id.replace(/[^\w-]/g, '')}.md`)
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''
}

export interface StartOptions extends PlanOptions {
  name?: string
  budgetUsd: number
  useCache: boolean
}

const qaScore = (j: Job): number | undefined => {
  let best: number | undefined
  for (const s of Object.values(j.nodes)) for (const a of Object.values(s.outputs ?? {})) if (a.kind === 'report') best = best === undefined ? a.report.score : Math.min(best, a.report.score)
  return best
}

const failedStep = (j: Job): string => Object.entries(j.nodes).find(([, s]) => s.status === 'failed')?.[0] ?? ''

/** Markdown rapor (Jobs sayfasında gösterilir, dosya olarak da durur) */
export function renderReport(b: BatchRecord, jobs: Job[]): string {
  const by = (st: Job['status']) => jobs.filter((j) => j.status === st)
  const done = by('done')
  const warned = done.filter((j) => j.warnings.some((w) => /Kalite kontrol geçilemedi|Quality check failed/.test(w)))
  const failed = by('failed')
  const canceled = by('canceled')
  const spent = jobs.reduce((t, j) => ({ usd: t.usd + j.cost.claudeUsd, credits: t.credits + j.cost.meshyCredits, chars: t.chars + j.cost.audioChars }), { usd: 0, credits: 0, chars: 0 })
  const total = usdOf(spent)
  const dur = (j: Job) => (j.finishedAt ? fmtDuration((j.finishedAt - j.createdAt) / 1000) : '–')
  const cached = (j: Job) => Object.values(j.nodes).filter((s) => s.cached).length
  const md: string[] = []
  md.push(L(`# Toplu üretim raporu — ${b.name}`, `# Batch run report — ${b.name}`, `批量生成报告 — ${b.name}`), '')
  md.push(
    L('- Başlangıç: ', '- Started: ', '- 开始时间：') +
      new Date(b.createdAt).toLocaleString(locale()) +
      (b.finishedAt
        ? L(' · bitiş: ', ' · finished: ', ' · 结束时间：') +
          new Date(b.finishedAt).toLocaleString(locale()) +
          L(' · süre: ', ' · duration: ', ' · 耗时：') +
          fmtDuration((b.finishedAt - b.createdAt) / 1000)
        : '')
  )
  md.push(
    L(`- **${jobs.length} iş:** ${done.length} tamam`, `- **${jobs.length} jobs:** ${done.length} done`, `- **共 ${jobs.length} 个任务：** ${done.length} 个完成`) +
      (warned.length ? L(` (${warned.length} kalite uyarılı)`, ` (${warned.length} with quality warnings)`, `（其中 ${warned.length} 个有质量警告）`) : '') +
      L(
        ` · ${failed.length} başarısız · ${canceled.length} başlamadı/iptal`,
        ` · ${failed.length} failed · ${canceled.length} not started/canceled`,
        ` · ${failed.length} 个失败 · ${canceled.length} 个未开始/已取消`
      ) +
      (b.skipped.length ? L(` · ${b.skipped.length} atlandı`, ` · ${b.skipped.length} skipped`, ` · ${b.skipped.length} 个已跳过`) : '')
  )
  md.push(
    L(
      `- **Harcama:** ~${total.toFixed(2)} $ (Claude ${spent.usd.toFixed(2)} $ · Meshy ${Math.round(spent.credits)} kredi ≈ ${(spent.credits * RATES.creditUsd).toFixed(2)} $ · ElevenLabs ${Math.round(spent.chars)} karakter ≈ ${(spent.chars * RATES.charUsd).toFixed(2)} $) — tahmin ~${b.expectedUsd.toFixed(2)} $, tavan ${b.budgetUsd.toFixed(2)} $`,
      `- **Spent:** ~${total.toFixed(2)} $ (Claude ${spent.usd.toFixed(2)} $ · Meshy ${Math.round(spent.credits)} credits ≈ ${(spent.credits * RATES.creditUsd).toFixed(2)} $ · ElevenLabs ${Math.round(spent.chars)} characters ≈ ${(spent.chars * RATES.charUsd).toFixed(2)} $) — estimate ~${b.expectedUsd.toFixed(2)} $, cap ${b.budgetUsd.toFixed(2)} $`,
      `- **已花费：** 约 ${total.toFixed(2)} 美元（Claude ${spent.usd.toFixed(2)} 美元 · Meshy ${Math.round(spent.credits)} 额度，约合 ${(spent.credits * RATES.creditUsd).toFixed(2)} 美元 · ElevenLabs ${Math.round(spent.chars)} 个字符，约合 ${(spent.chars * RATES.charUsd).toFixed(2)} 美元）——预估约 ${b.expectedUsd.toFixed(2)} 美元，上限 ${b.budgetUsd.toFixed(2)} 美元`
    )
  )
  if (b.stoppedReason) md.push(L(`- **Durduruldu:** ${b.stoppedReason}`, `- **Stopped:** ${b.stoppedReason}`, `- **已停止：** ${b.stoppedReason}`))
  md.push('')
  const table = (list: Job[], cols: [string, (j: Job) => string][]) => {
    md.push(`| ${cols.map((c) => c[0]).join(' | ')} |`, `|${cols.map(() => '---').join('|')}|`)
    for (const j of list) md.push(`| ${cols.map((c) => c[1](j).replace(/\|/g, '/').replace(/\n/g, ' ')).join(' | ')} |`)
    md.push('')
  }
  if (done.length) {
    md.push(L(`## Tamamlananlar (${done.length})`, `## Done (${done.length})`, `## 已完成（${done.length}）`), '')
    table(done, [
      ['Asset', (j) => j.assetName],
      [L('Hat', 'Pipeline', '管线'), (j) => j.pipelineName],
      [L('Süre', 'Duration', '时长'), dur],
      [L('Maliyet', 'Cost', '费用'), (j) => `~${jobUsd(j).toFixed(2)} $`],
      ['QA', (j) => (qaScore(j) !== undefined ? `${qaScore(j)}/10` : '–')],
      [L('Önbellek', 'Cache', '缓存'), (j) => (cached(j) ? L(`${cached(j)} adım`, `${cached(j)} steps`, `${cached(j)} 步骤`) : '–')]
    ])
  }
  if (warned.length) {
    md.push(
      L(`## Kalite uyarısıyla geçenler (${warned.length}) — gözden geçirin`, `## Passed with quality warnings (${warned.length}) — review them`, `## 有质量警告但通过（${warned.length}）——请检查`),
      ''
    )
    table(warned, [
      ['Asset', (j) => j.assetName],
      ['QA', (j) => (qaScore(j) !== undefined ? `${qaScore(j)}/10` : '–')],
      [L('Uyarı', 'Warning', '警告'), (j) => j.warnings.slice(-2).join('; ').slice(0, 200)]
    ])
  }
  if (failed.length) {
    md.push(L(`## Başarısız olanlar (${failed.length})`, `## Failed (${failed.length})`, `## 失败（${failed.length}）`), '')
    table(failed, [
      ['Asset', (j) => j.assetName],
      [L('Adım', 'Step', '步骤'), failedStep],
      [L('Hata', 'Error', '错误'), (j) => (j.error ?? '').slice(0, 220)]
    ])
    md.push(
      L(
        '“Başarısızları yeniden üret” biten adımları önbellekten alır; Meshy kredisi ve ElevenLabs karakteri tekrar harcanmaz.',
        '“Regenerate failed ones” takes finished steps from the cache; Meshy credits and ElevenLabs characters are not spent again.',
        '“重新生成失败项”会从缓存中取用已完成的步骤，不会再次消耗 Meshy 额度和 ElevenLabs 字符数。'
      ),
      ''
    )
  }
  if (canceled.length) {
    md.push(L(`## Başlamayan ya da iptal edilenler (${canceled.length})`, `## Not started or canceled (${canceled.length})`, `## 未开始或已取消（${canceled.length}）`), '')
    table(canceled, [
      ['Asset', (j) => j.assetName],
      [L('Neden', 'Reason', '原因'), (j) => j.error ?? '']
    ])
  }
  if (b.skipped.length) {
    md.push(L(`## Atlananlar (${b.skipped.length})`, `## Skipped (${b.skipped.length})`, `## 已跳过（${b.skipped.length}）`), '')
    for (const s of b.skipped) md.push(`- ${s.assetName}: ${s.reason}`)
    md.push('')
  }
  return md.join('\n')
}

export class BatchManager {
  private live = new Map<string, { record: BatchRecord; jobs: Job[]; dir: string }>()

  constructor(
    private runner: Runner,
    private emit: (b: BatchRecord) => void,
    private notify?: (title: string, body: string) => void
  ) {
    runner.onFinish((job) => {
      if (!job.batchId) return
      const b = this.live.get(job.batchId)
      if (b) this.progress(b)
    })
  }

  history(dir: string, project: Project): History {
    return learnHistory(listJobs(dir, 400), project.pipelines)
  }

  plan(project: Project, dir: string, assetIds: string[], o: PlanOptions): BatchPlan {
    return planBatch(project, assetIds, o, this.history(dir, project))
  }

  start(project: Project, dir: string, assetIds: string[], o: StartOptions): BatchRecord {
    const plan = this.plan(project, dir, assetIds, o)
    const runnable = plan.items.filter((x) => !x.skip)
    if (!runnable.length)
      throw new Error(plan.items.length ? `Üretilecek asset kalmadı (${plan.items.map((x) => x.skip).filter(Boolean)[0]})` : L('Asset seçilmedi', 'No assets selected', '未选择资产'))
    const id = newId('batch')
    const record: BatchRecord = {
      id,
      name: o.name?.trim() || `${new Date().toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' })} · ${runnable.length} asset`,
      createdAt: Date.now(),
      status: 'running',
      budgetUsd: Math.max(0, o.budgetUsd),
      expectedUsd: plan.expectedUsd,
      worstUsd: plan.worstUsd,
      wallSeconds: plan.wallSeconds,
      useCache: o.useCache,
      jobIds: [],
      skipped: plan.items.filter((x) => x.skip).map((x) => ({ assetId: x.assetId, assetName: x.assetName, reason: x.skip! })),
      counts: { total: runnable.length, done: 0, failed: 0, canceled: 0 },
      spentUsd: 0
    }
    const entry = { record, jobs: [] as Job[], dir }
    this.live.set(id, entry)
    const expectedOf = new Map(runnable.map((x) => [x.assetId, usdOf(x.expected)]))
    const spent = () => entry.jobs.reduce((t, j) => t + jobUsd(j), 0)
    // Sıradaki işin beklenen maliyeti tavanı aşacaksa başlamaz (tavan 0 = sınırsız)
    const gateFor = (assetId: string) => () => {
      if (!record.budgetUsd) return null
      if (record.stoppedReason) return record.stoppedReason
      const s = spent()
      if (s + (expectedOf.get(assetId) ?? 0) > record.budgetUsd) {
        record.stoppedReason = L(
          `Bütçe tavanı (${record.budgetUsd.toFixed(2)} $) doldu: harcanan ~${s.toFixed(2)} $`,
          `Budget cap (${record.budgetUsd.toFixed(2)} $) reached: spent ~${s.toFixed(2)} $`,
          `已达到预算上限（${record.budgetUsd.toFixed(2)} 美元）：已花费约 ${s.toFixed(2)} 美元`
        )
        return record.stoppedReason
      }
      return null
    }
    // Hat başına grupla (her asset ayrı iş; kapı her iş başlamadan sorulur)
    for (const item of runnable) {
      const jobs = this.runner.start(project, dir, item.pipelineId, [item.assetId], { batchId: id, useCache: o.useCache, gate: gateFor(item.assetId) })
      entry.jobs.push(...jobs)
      record.jobIds.push(...jobs.map((j) => j.id))
    }
    this.save(entry)
    return record
  }

  stop(id: string): void {
    const b = this.live.get(id)
    if (!b) return
    b.record.stoppedReason = L('Kullanıcı durdurdu', 'Stopped by the user', '用户已停止')
    for (const j of b.jobs) if (j.status === 'queued' || j.status === 'running') this.runner.cancel(j.id)
    this.progress(b)
  }

  /** Başarısız ve başlamamış işleri aynı ayarlarla yeni bir toplu üretim olarak başlatır (biten adımlar önbellekten) */
  retry(project: Project, dir: string, id: string, budgetUsd?: number): BatchRecord {
    const rec = listBatches(dir).find((b) => b.id === id)
    if (!rec) throw new Error(L('Toplu üretim bulunamadı', 'Batch run not found', '未找到批量生成记录'))
    const jobs = listJobs(dir, 2000).filter((j) => j.batchId === id)
    const ids = [...new Set(jobs.filter((j) => j.status === 'failed' || j.status === 'canceled').map((j) => j.assetId))]
    if (!ids.length) throw new Error(L('Yeniden üretilecek başarısız iş yok', 'No failed jobs to regenerate', '没有可重新生成的失败任务'))
    return this.start(project, dir, ids, {
      name: `${rec.name} · yeniden`,
      budgetUsd: budgetUsd ?? rec.budgetUsd,
      useCache: true,
      skipDone: false,
      concurrency: 1
    })
  }

  private progress(b: { record: BatchRecord; jobs: Job[]; dir: string }): void {
    const r = b.record
    r.counts = {
      total: b.jobs.length,
      done: b.jobs.filter((j) => j.status === 'done').length,
      failed: b.jobs.filter((j) => j.status === 'failed').length,
      canceled: b.jobs.filter((j) => j.status === 'canceled').length
    }
    r.spentUsd = b.jobs.reduce((t, j) => t + jobUsd(j), 0)
    const finished = b.jobs.every((j) => j.status === 'done' || j.status === 'failed' || j.status === 'canceled')
    if (finished && r.status === 'running') {
      r.status = r.stoppedReason ? 'stopped' : 'done'
      r.finishedAt = Date.now()
      for (const j of b.jobs) saveJob(b.dir, j)
      fs.writeFileSync(path.join(batchesDir(b.dir), `${r.id}.md`), renderReport(r, b.jobs))
      r.report = true
      this.notify?.(
        L('Toplu üretim bitti', 'Batch run finished', '批量生成已完成'),
        `${r.name}: ${r.counts.done} tamam, ${r.counts.failed} başarısız${r.counts.canceled ? `, ${r.counts.canceled} başlamadı` : ''} · ~${r.spentUsd.toFixed(2)} $`
      )
      this.live.delete(r.id)
    }
    this.save(b)
  }

  /** Toplu üretim bu oturumda sürüyor mu */
  isLive(id: string): boolean {
    return this.live.has(id)
  }

  private save(b: { record: BatchRecord; dir: string }): void {
    fs.writeFileSync(path.join(batchesDir(b.dir), `${b.record.id}.json`), JSON.stringify(b.record, null, 2))
    this.emit(structuredClone(b.record))
  }
}
