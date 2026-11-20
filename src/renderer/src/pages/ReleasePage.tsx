// SPDX-License-Identifier: AGPL-3.0-only
// Yayın: köken ve lisans defteri (her asset hangi servis / modelle, hangi lisansla üretildi), ticari mod,
// Steam AI içerik beyanı taslağı ve dışa aktarım.
import { useEffect, useMemo, useState } from 'react'
import { COMMERCIAL_LABEL, type Commercial, type LedgerEntry } from '../../../shared/licenses'
import { AsyncButton, Toggle } from '../components/ui'
import { useStore } from '../store'

const PILL: Record<Commercial, string> = { yes: 's-done', conditional: 's-retrying', unknown: 's-canceled', no: 's-failed' }
const PLANS = [
  { id: 'meshy', label: 'Meshy ücretli plan' },
  { id: 'elevenlabs', label: 'ElevenLabs ücretli plan' }
]

export default function ReleasePage() {
  const { project, settings, setSettings, jobs, toast, saveNow } = useStore()
  const [data, setData] = useState<{ entries: LedgerEntry[]; steam: string } | null>(null)
  const [filter, setFilter] = useState<'all' | 'issues' | 'ai'>('issues')
  const plansKey = (settings?.paidPlans ?? []).join(',')

  useEffect(() => {
    if (!project) return
    let alive = true
    window.forge.release
      .ledger(project)
      .then((r) => alive && setData(r))
      .catch((e: Error) => toast(e.message, 'error'))
    return () => {
      alive = false
    }
    // İş bitince ve plan değişince defter yenilenir
  }, [project, jobs.length, plansKey, toast])

  const rows = useMemo(() => {
    const all = data?.entries ?? []
    if (filter === 'ai') return all.filter((e) => e.ai)
    if (filter === 'issues') return all.filter((e) => e.produced && e.commercial !== 'yes')
    return all
  }, [data, filter])

  if (!project || !settings) return null
  const produced = data?.entries.filter((e) => e.produced) ?? []
  const count = (c: Commercial) => produced.filter((e) => e.commercial === c).length
  const patch = async (p: Parameters<typeof window.forge.settings.set>[0]) => setSettings(await window.forge.settings.set(p))

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Yayın</h1>
          <p className="muted">
            Köken ve lisans defteri: her asset’in hangi servis ve modelle, hangi lisansla üretildiği, prompt’u ve seed’i. Steam ve Fab’ın istediği yapay zekâ beyanı bu defterden hazırlanır. Lisans
            notları yol göstericidir; yayından önce güncel lisans metinlerini okuyun.
          </p>
        </div>
        <AsyncButton
          className="primary"
          onClick={async () => {
            await saveNow()
            const dir = await window.forge.release.export(project)
            toast(`Defter ve beyan yazıldı: ${dir}`, 'ok')
          }}
        >
          Defteri dışa aktar
        </AsyncButton>
      </header>

      <div className="grid2">
        <section className="card">
          <h3>Ticari kullanım</h3>
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <Toggle value={settings.commercialMode} onChange={(v) => patch({ commercialMode: v })} label={settings.commercialMode ? 'Ticari mod açık' : 'Ticari mod kapalı'} />
          </div>
          <p className="muted small">Açıkken ticari kullanılamayan servis ya da modelle hat başlatılmaz; koşullu lisanslar işe uyarı olarak yazılır.</p>
          <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
            {PLANS.map((pl) => (
              <label key={pl.id} className="small">
                <input
                  type="checkbox"
                  checked={settings.paidPlans.includes(pl.id)}
                  onChange={(e) => patch({ paidPlans: e.target.checked ? [...settings.paidPlans, pl.id] : settings.paidPlans.filter((x) => x !== pl.id) })}
                />{' '}
                {pl.label}
              </label>
            ))}
          </div>
          <p className="muted small">Ücretsiz planlarda Meshy varlıkları atıf ister (CC BY 4.0), ElevenLabs çıktıları ticari kullanılamaz.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {(['yes', 'conditional', 'unknown', 'no'] as Commercial[]).map((c) => (
              <span key={c} className={`pill ${PILL[c]}`}>
                {COMMERCIAL_LABEL[c]}: {count(c)}
              </span>
            ))}
            <span className="muted small">
              {produced.length} üretilen asset · {produced.filter((e) => e.ai).length} yapay zekâ ile
            </span>
          </div>
        </section>

        <section className="card">
          <div className="row between">
            <h3>Steam AI içerik beyanı (taslak)</h3>
            <button
              className="btn ghost small"
              onClick={async () => {
                await navigator.clipboard.writeText(data?.steam ?? '')
                toast('Kopyalandı', 'ok')
              }}
            >
              Kopyala
            </button>
          </div>
          <textarea className="gd-in gd-text" rows={10} readOnly value={data?.steam ?? ''} />
          <p className="muted small">Steamworks → Yayın formu → “AI Generated Content Disclosure” bölümüne yapıştırıp kendi sürecinize göre düzenleyin.</p>
        </section>
      </div>

      <section className="card">
        <div className="row between">
          <h3>Defter</h3>
          <div className="seg">
            {(
              [
                ['issues', 'Dikkat gerekenler'],
                ['ai', 'Yapay zekâ ile'],
                ['all', 'Tümü']
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {!rows.length && <p className="muted">{filter === 'issues' ? 'Dikkat gerektiren üretilmiş asset yok.' : 'Gösterilecek asset yok.'}</p>}
        {rows.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Servis / model</th>
                <th>Lisans</th>
                <th>Ticari</th>
                <th>Not</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const content = e.steps.filter((s) => s.ai)
                return (
                  <tr key={e.assetId}>
                    <td>
                      <div>{e.assetName}</div>
                      <div className="muted small">
                        {e.kind}
                        {e.date ? ` · ${new Date(e.date).toLocaleDateString('tr-TR')}` : ''}
                      </div>
                    </td>
                    <td className="small">{[...new Set(content.map((s) => (s.model ? `${s.service} / ${s.model}` : s.service)))].join(', ') || '—'}</td>
                    <td className="small">{[...new Set(content.map((s) => s.license.name))].join(', ') || '—'}</td>
                    <td>
                      <span className={`pill ${PILL[e.commercial]}`}>{e.produced ? COMMERCIAL_LABEL[e.commercial] : 'Üretilmedi'}</span>
                    </td>
                    <td className="small muted">{e.notes.join(' · ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
