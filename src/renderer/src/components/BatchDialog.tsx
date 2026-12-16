// SPDX-License-Identifier: AGPL-3.0-only
// Toplu üretim penceresi: her asset için önerilen hat, maliyet ve süre tahmini, bütçe tavanı, önbellek
import { useEffect, useMemo, useState } from 'react'
import type { BatchPlan } from '../../../shared/types'
import { fmtDuration, RATES } from '../../../shared/estimate'
import { useStore } from '../store'
import { AsyncButton, Field, NumberInput, Select, Toggle } from './ui'

import { L } from '../../../shared/i18n'
import { ensureNeeds } from '../needs'
import { NeedsBar } from './Needs'
export default function BatchDialog({ assetIds, onClose, onStarted }: { assetIds: string[]; onClose: () => void; onStarted: () => void }) {
  const { project, toast, saveNow } = useStore()
  const [pipelineId, setPipelineId] = useState('')
  const [skipDone, setSkipDone] = useState(true)
  const [useCache, setUseCache] = useState(true)
  const [plan, setPlan] = useState<BatchPlan | null>(null)
  const [budget, setBudget] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    setErr('')
    saveNow()
      .then(() => window.forge.run.estimate(assetIds, { pipelineId: pipelineId || undefined, skipDone }))
      .then((p) => {
        if (!live) return
        setPlan(p)
        setBudget((b) => b ?? Math.max(1, Math.ceil(p.worstUsd)))
      })
      .catch((e: Error) => live && setErr(e.message))
    return () => {
      live = false
    }
  }, [assetIds, pipelineId, skipDone, saveNow])

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; n: number; usd: number }>()
    for (const it of plan?.items ?? []) {
      if (it.skip) continue
      const g = m.get(it.pipelineId) ?? { name: it.pipelineName, n: 0, usd: 0 }
      g.n++
      g.usd += it.expected.usd + it.expected.credits * RATES.creditUsd + it.expected.chars * RATES.charUsd
      m.set(it.pipelineId, g)
    }
    return [...m.values()].sort((a, b) => b.n - a.n)
  }, [plan])
  const skipped = plan?.items.filter((x) => x.skip) ?? []
  // Kurulum eksikleri pencere açılınca görünsün (Başlat'a basınca değil)
  const runPipelines = useMemo(() => [...new Set((plan?.items ?? []).filter((x) => !x.skip).map((x) => x.pipelineId))], [plan])
  const runnable = (plan?.items.length ?? 0) - skipped.length

  const start = async () => {
    if (!(await ensureNeeds({ assetIds, pipelineId: pipelineId || undefined }))) return
    await window.forge.batch.start(assetIds, { name, budgetUsd: budget ?? 0, useCache, skipDone, pipelineId: pipelineId || undefined })
    toast(L(`Toplu üretim başladı: ${runnable} asset`, `Batch run started: ${runnable} assets`, `批量生成已开始：${runnable} 个资产`), 'ok')
    onStarted()
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wide batch-modal" onClick={(e) => e.stopPropagation()}>
        <h2>{L(`Toplu üretim — ${assetIds.length} asset`, `Batch run — ${assetIds.length} assets`, `批量生成：${assetIds.length} 个资产`)}</h2>
        <p className="muted small">
          {L(
            'Her asset kendi hattıyla üretilir (asset’e atanmış ya da türüne göre önerilen). İşler kuyrukta sırayla ve “aynı anda çalışacak iş sayısı” kadar paralel ilerler; bütçe tavanı dolunca kalanlar başlamaz. Bitince özet rapor yazılır.',
            'Each asset is generated with its own pipeline (assigned to the asset or suggested by its kind). Jobs run in queue order, as many in parallel as “concurrent jobs”; once the budget cap is reached, the rest do not start. A summary report is written at the end.',
            '每个资产都会用各自的管线生成（资产已指定的，或按类型推荐的）。任务按队列顺序执行，同时运行的任务数由“并发任务数”决定；达到预算上限后，剩余任务不再启动。完成后会写入汇总报告。'
          )}
        </p>
        <div className="grid2">
          <Field label={L('Hat', 'Pipeline', '管线')}>
            <Select
              value={pipelineId}
              onChange={setPipelineId}
              options={[
                { value: '', label: L('Her asset için önerilen hat', 'Suggested pipeline for each asset', '每个资产使用推荐管线') },
                ...(project?.pipelines ?? []).map((p) => ({ value: p.id, label: p.name }))
              ]}
            />
          </Field>
          <Field label={L('Ad (isteğe bağlı)', 'Name (optional)', '名称（可选）')}>
            <input
              className="input"
              value={name}
              placeholder={L('ör. Orman bölümü gece üretimi', 'e.g. Forest chapter overnight run', '例如：森林章节通宵生成')}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <div className="row" style={{ gap: 18, margin: '8px 0' }}>
          <Toggle value={skipDone} onChange={setSkipDone} label={L('“Üretildi” olanları atla', 'Skip “Generated” ones', '跳过状态为“已生成”的资产')} />
          <Toggle
            value={useCache}
            onChange={setUseCache}
            label={L('Önbelleği kullan (biten adımlar tekrar ödenmez)', 'Use the cache (finished steps are not paid for again)', '使用缓存（已完成的步骤不会重复计费）')}
          />
        </div>

        {err && <div className="error-box">{err}</div>}
        {runPipelines.length > 0 && <NeedsBar pipelines={runPipelines} title={L('Bu üretim için kurulum eksik', 'Setup is missing for this run', '本次生成缺少必要配置')} />}
        {!plan && !err && <p className="muted">{L('Tahmin hesaplanıyor…', 'Estimating…', '正在估算…')}</p>}
        {plan && (
          <>
            <div className="batch-table">
              <table className="table">
                <thead>
                  <tr>
                    <th>{L('Hat', 'Pipeline', '管线')}</th>
                    <th style={{ width: 80 }}>{L('Asset', 'Asset', '资产')}</th>
                    <th style={{ width: 120 }}>{L('Beklenen', 'Expected', '预期')}</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.name}>
                      <td>{g.name}</td>
                      <td>{g.n}</td>
                      <td>~{g.usd.toFixed(2)} $</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {skipped.length > 0 && (
              <p className="muted small">
                {L(`Atlanacak ${skipped.length}:`, `Will skip ${skipped.length}:`, `将跳过 ${skipped.length} 项：`)}{' '}
                {skipped
                  .slice(0, 6)
                  .map((x) => `${x.assetName} (${x.skip})`)
                  .join(', ')}
                {skipped.length > 6 ? '…' : ''}
              </p>
            )}
            <div className="cost">
              <b>
                {L('Beklenen', 'Expected', '预期')}: ~{plan.expectedUsd.toFixed(2)} $
              </b>{' '}
              ({L('yapay zekâ', 'AI')} {plan.expected.usd.toFixed(2)} $ · Meshy {Math.round(plan.expected.credits)} {L('kredi', 'credits', '额度')} · ElevenLabs {Math.round(plan.expected.chars)}{' '}
              {L('karakter', 'characters', '字符')}) · {L('en kötü', 'worst case', '最坏情况')} ~{plan.worstUsd.toFixed(2)} $ · {L('süre', 'time', '用时')} ~{fmtDuration(plan.wallSeconds)}
              <div className="muted small">
                {plan.learned
                  ? L('Tahmin bu projenin geçmiş işlerinden öğrenildi.', 'The estimate was learned from this project’s past jobs.', '估算参考了本项目过往的任务情况。')
                  : L(
                      'Tahmin varsayılan fiyatlarla; birkaç iş bittikçe projenin gerçek harcamasından öğrenir.',
                      'The estimate uses default prices; it learns from the project’s real spending as jobs finish.',
                      '估算使用默认价格；随着任务陆续完成，会从项目的实际支出中学习。'
                    )}{' '}
                {L('Yerel üreticiler (ComfyUI, Blender, Kimodo) ücretsizdir.', 'Local generators (ComfyUI, Blender, Kimodo) are free.', '本地生成器（ComfyUI、Blender、Kimodo）免费。')}
              </div>
            </div>
            <div className="row between" style={{ marginTop: 10 }}>
              <label className="row" style={{ gap: 8 }}>
                <span>{L('Bütçe tavanı ($, 0 = sınırsız)', 'Budget cap ($, 0 = unlimited)', '预算上限（$，0 = 不限）')}</span>
                <span style={{ width: 110 }}>
                  <NumberInput value={budget ?? 0} onChange={(v) => setBudget(Math.max(0, v))} />
                </span>
              </label>
              <div className="row">
                <button className="btn ghost" onClick={onClose}>
                  {L('Vazgeç', 'Cancel', '取消')}
                </button>
                <AsyncButton className="primary" disabled={!runnable} onClick={start}>
                  ▶ {L(`${runnable} asset’i üret`, `Generate ${runnable} assets`, `生成 ${runnable} 个资产`)}
                </AsyncButton>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
