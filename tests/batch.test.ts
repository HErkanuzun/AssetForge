// SPDX-License-Identifier: AGPL-3.0-only
// Maliyet / süre tahmini, toplu üretim planı ve özet rapor
import { describe, expect, it } from 'vitest'
import { estimatePipeline, fmtDuration, learnHistory, nodeCost, usdOf } from '../src/shared/estimate'
import { planBatch, renderReport } from '../src/main/engine/batch'
import { defaultBible, PIPELINE_TEMPLATES } from '../src/shared/templates'
import type { AssetSpec, BatchRecord, Job, Pipeline, Project } from '../src/shared/types'

const tpl = (id: string) => structuredClone(PIPELINE_TEMPLATES.find((t) => t.id === id)!)
const asset = (id: string, kind: string, patch: Partial<AssetSpec> = {}): AssetSpec =>
  ({ id, name: id, kind, category: '', subcategory: '', description: '', extra: {}, status: '', ...patch }) as unknown as AssetSpec
const project = (assets: AssetSpec[]): Project => ({ name: 't', assets, pipelines: PIPELINE_TEMPLATES.map((p) => structuredClone(p)), bible: defaultBible() }) as unknown as Project

describe('estimatePipeline', () => {
  it('Meshy hattı kredi, ses hattı karakter harcar; yerel hat yalnız süre', () => {
    const meshy = estimatePipeline(tpl('tpl_prop_text3d'))
    expect(meshy.expected.credits).toBeGreaterThan(20)
    const sfx = estimatePipeline(tpl('tpl_sfx'))
    expect(sfx.expected.chars).toBeGreaterThanOrEqual(800)
    const local = estimatePipeline(tpl('tpl_music_local'))
    expect(local.expected.credits + local.expected.chars).toBe(0)
    expect(local.expected.seconds).toBeGreaterThan(60)
  })
  it('en kötü durum tüm yeniden denemeleri, beklenen kısmını sayar', () => {
    const e = estimatePipeline(tpl('tpl_prop_text3d'))
    expect(e.worst.credits).toBeGreaterThan(e.expected.credits)
    expect(usdOf(e.worst)).toBeGreaterThan(usdOf(e.expected))
  })
  it('aday sayısı üretim adımlarını çarpar', () => {
    const p = tpl('tpl_prop_text3d')
    const one = estimatePipeline(p).expected.credits
    for (const n of p.nodes) if (n.type === 'qa.review') n.params.candidates = 3
    expect(estimatePipeline(p).expected.credits).toBeCloseTo(one * 3, 5)
  })
  it('süre paralel dallarda en uzun yoldan hesaplanır', () => {
    const p: Pipeline = {
      id: 'x',
      name: 'x',
      description: '',
      nodes: [
        { id: 'a', type: 'asset.input', position: { x: 0, y: 0 }, params: {} },
        { id: 'm', type: 'model.meshy.text3d', position: { x: 1, y: 0 }, params: {} },
        { id: 's', type: 'audio.elevenlabs', position: { x: 1, y: 1 }, params: {} }
      ],
      edges: [
        { id: '1', source: 'a', sourceHandle: 'asset', target: 'm', targetHandle: 'prompt' },
        { id: '2', source: 'a', sourceHandle: 'asset', target: 's', targetHandle: 'prompt' }
      ]
    }
    expect(estimatePipeline(p).expected.seconds).toBe(nodeCost('model.meshy.text3d', {}).seconds)
  })
  it('geçmişten öğrenir (en az 3 gerçek çalışma, önbellekten gelenler sayılmaz)', () => {
    const p = tpl('tpl_sfx')
    const sfxNode = p.nodes.find((n) => n.type === 'audio.elevenlabs')!.id
    const job = (cached = false): Job =>
      ({ pipelineId: p.id, status: 'done', nodes: { [sfxNode]: { status: 'done', attempts: 1, ms: 9000, cached, cost: { usd: 0, credits: 0, chars: 500 } } } }) as unknown as Job
    const h = learnHistory([job(), job(), job(), job(true)], [p])
    expect(h['audio.elevenlabs'].n).toBe(3)
    expect(nodeCost('audio.elevenlabs', {}, false, h)).toEqual({ usd: 0, credits: 0, chars: 500, seconds: 9 })
  })
  it('süreyi okunur yazar', () => {
    expect(fmtDuration(42)).toBe('42 sn')
    expect(fmtDuration(600)).toBe('10 dk')
    expect(fmtDuration(4800)).toBe('1 sa 20 dk')
  })
})

describe('planBatch', () => {
  const pr = project([asset('M1', 'model'), asset('S1', 'sfx'), asset('U1', 'music'), asset('D1', 'model', { status: 'Üretildi' }), asset('X1', 'model', { pipelineId: 'yok' })])
  it('her asset’e önerilen hattı atar, üretilmişleri ve hatsızları atlar', () => {
    const plan = planBatch(pr, ['M1', 'S1', 'U1', 'D1'], { skipDone: true, concurrency: 2 })
    const by = Object.fromEntries(plan.items.map((x) => [x.assetId, x]))
    expect(by.S1.pipelineId).toBe('tpl_sfx')
    expect(by.U1.pipelineId).toBe('tpl_music')
    expect(by.D1.skip).toMatch(/üretildi/)
    expect(plan.expectedUsd).toBeGreaterThan(0)
    expect(plan.worstUsd).toBeGreaterThanOrEqual(plan.expectedUsd)
    expect(plan.wallSeconds).toBeGreaterThan(0)
  })
  it('tek hat seçilince hepsine onu uygular', () => {
    const plan = planBatch(pr, ['M1', 'S1'], { pipelineId: 'tpl_sfx', concurrency: 1 })
    expect(plan.items.every((x) => x.pipelineId === 'tpl_sfx')).toBe(true)
  })
})

describe('renderReport', () => {
  const rec: BatchRecord = {
    id: 'b1',
    name: 'Gece',
    createdAt: Date.UTC(2026, 10, 20, 22),
    finishedAt: Date.UTC(2026, 10, 21, 6),
    status: 'done',
    budgetUsd: 20,
    expectedUsd: 8,
    worstUsd: 15,
    wallSeconds: 3600,
    useCache: true,
    jobIds: [],
    skipped: [{ assetId: 'D1', assetName: 'Eski sandık', reason: 'zaten üretildi' }],
    counts: { total: 3, done: 2, failed: 1, canceled: 0 },
    spentUsd: 1
  }
  const j = (patch: Partial<Job>): Job =>
    ({
      id: 'j',
      pipelineId: 'p',
      pipelineName: 'Hat',
      assetId: 'a',
      assetName: 'A',
      status: 'done',
      createdAt: 0,
      finishedAt: 60000,
      outDir: '',
      nodes: {},
      cost: { claudeUsd: 0.1, meshyCredits: 30, audioChars: 0 },
      warnings: [],
      ...patch
    }) as Job
  it('tamamlananları, kalite uyarılılarını, başarısızları ve atlananları listeler', () => {
    const md = renderReport(rec, [
      j({ assetName: 'Kılıç' }),
      j({ assetName: 'Kalkan', warnings: ['Kalite kontrol geçilemedi ama hat devam ediyor (qa)'] }),
      j({ assetName: 'Mızrak', status: 'failed', error: 'Meshy: kredi yetersiz', nodes: { gen: { status: 'failed', progress: 0, logs: [], attempts: 1 } } })
    ])
    expect(md).toMatch(/# Toplu üretim raporu — Gece/)
    expect(md).toMatch(/3 iş:\*\* 2 tamam \(1 kalite uyarılı\) · 1 başarısız/)
    expect(md).toMatch(/\| Mızrak \| gen \| Meshy: kredi yetersiz \|/)
    expect(md).toMatch(/Kalite uyarısıyla geçenler \(1\)/)
    expect(md).toMatch(/Eski sandık: zaten üretildi/)
    expect(md).toMatch(/Meshy 90 kredi/)
  })
})
