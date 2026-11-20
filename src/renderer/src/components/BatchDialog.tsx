// SPDX-License-Identifier: AGPL-3.0-only
// Toplu üretim penceresi: her asset için önerilen hat, maliyet ve süre tahmini, bütçe tavanı, önbellek
import { useEffect, useMemo, useState } from 'react'
import type { BatchPlan } from '../../../shared/types'
import { fmtDuration, RATES } from '../../../shared/estimate'
import { useStore } from '../store'
import { AsyncButton, Field, NumberInput, Select, Toggle } from './ui'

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
  const runnable = (plan?.items.length ?? 0) - skipped.length

  const start = async () => {
    await window.forge.batch.start(assetIds, { name, budgetUsd: budget ?? 0, useCache, skipDone, pipelineId: pipelineId || undefined })
    toast(`Toplu üretim başladı: ${runnable} asset`, 'ok')
    onStarted()
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <h2>Toplu üretim — {assetIds.length} asset</h2>
        <p className="muted small">
          Her asset kendi hattıyla üretilir (asset’e atanmış ya da türüne göre önerilen). İşler kuyrukta sırayla ve “aynı anda çalışacak iş sayısı” kadar paralel ilerler; bütçe tavanı dolunca kalanlar
          başlamaz. Bitince özet rapor yazılır.
        </p>
        <div className="grid2">
          <Field label="Hat">
            <Select
              value={pipelineId}
              onChange={setPipelineId}
              options={[{ value: '', label: 'Her asset için önerilen hat' }, ...(project?.pipelines ?? []).map((p) => ({ value: p.id, label: p.name }))]}
            />
          </Field>
          <Field label="Ad (isteğe bağlı)">
            <input className="input" value={name} placeholder="ör. Orman bölümü gece üretimi" onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <div className="row" style={{ gap: 18, margin: '8px 0' }}>
          <Toggle value={skipDone} onChange={setSkipDone} label="“Üretildi” olanları atla" />
          <Toggle value={useCache} onChange={setUseCache} label="Önbelleği kullan (biten adımlar tekrar ödenmez)" />
        </div>

        {err && <div className="error-box">{err}</div>}
        {!plan && !err && <p className="muted">Tahmin hesaplanıyor…</p>}
        {plan && (
          <>
            <table className="table">
              <thead>
                <tr>
                  <th>Hat</th>
                  <th style={{ width: 80 }}>Asset</th>
                  <th style={{ width: 120 }}>Beklenen</th>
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
            {skipped.length > 0 && (
              <p className="muted small">
                Atlanacak {skipped.length}:{' '}
                {skipped
                  .slice(0, 6)
                  .map((x) => `${x.assetName} (${x.skip})`)
                  .join(', ')}
                {skipped.length > 6 ? '…' : ''}
              </p>
            )}
            <div className="cost">
              <b>Beklenen: ~{plan.expectedUsd.toFixed(2)} $</b> (Claude {plan.expected.usd.toFixed(2)} $ · Meshy {Math.round(plan.expected.credits)} kredi · ElevenLabs{' '}
              {Math.round(plan.expected.chars)} karakter) · en kötü ~{plan.worstUsd.toFixed(2)} $ · süre ~{fmtDuration(plan.wallSeconds)}
              <div className="muted small">
                {plan.learned ? 'Tahmin bu projenin geçmiş işlerinden öğrenildi.' : 'Tahmin varsayılan fiyatlarla; birkaç iş bittikçe projenin gerçek harcamasından öğrenir.'} Yerel üreticiler
                (ComfyUI, Blender, Kimodo) ücretsizdir.
              </div>
            </div>
            <div className="row between" style={{ marginTop: 10 }}>
              <label className="row" style={{ gap: 8 }}>
                <span>Bütçe tavanı ($, 0 = sınırsız)</span>
                <span style={{ width: 110 }}>
                  <NumberInput value={budget ?? 0} onChange={(v) => setBudget(Math.max(0, v))} />
                </span>
              </label>
              <div className="row">
                <button className="btn ghost" onClick={onClose}>
                  Vazgeç
                </button>
                <AsyncButton className="primary" disabled={!runnable} onClick={start}>
                  ▶ {runnable} asset’i üret
                </AsyncButton>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
